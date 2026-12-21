const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');

// Run the real loader callback with controlled Supabase responses, without copying its logic.
const source = ts.createSourceFile('detail.ts', fs.readFileSync(path.join(root, 'features/classes/use-class-detail.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
let callback;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'refresh') callback = node.initializer.arguments[0];
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(callback);
const code = ts.transpileModule('const load = ' + callback.getText(source) + '; load;', { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

function fixture() {
  const state = { snapshot: null, failure: null, refreshing: false, clients: 0, signals: [] };
  const request = { current: null }, activeClass = { current: 'Class A' };
  let responses = () => ({});
  function loader(classId = 'Class A') {
    return vm.runInNewContext(code, {
      AbortController, Error, classId, request, activeClass,
      setSnapshot: value => { state.snapshot = value; }, setFailure: value => { state.failure = value; }, setRefreshing: value => { state.refreshing = value; },
      createClient() {
        const attempt = ++state.clients;
        function query(table) {
          const q = {
            select() { return q; }, eq() { return q; }, not() { return q; }, order() { return q; }, single() { return q; },
            abortSignal(signal) { state.signals.push(signal); return q; },
            then(resolve, reject) {
              const defaultData = table === 'class_current_state' ? { class_id: classId, name: 'Attempt ' + attempt } : [];
              return Promise.resolve(responses(table, attempt)).then(result => ({ data: defaultData, error: null, ...result })).then(resolve, reject);
            },
          };
          return q;
        }
        return { from: query, rpc: query };
      },
    });
  }
  return { state, request, activeClass, loader, respond: fn => { responses = fn; } };
}

test('class detail loader rejects partial responses and recovers without mixing snapshots', async () => {
  const f = fixture(), load = f.loader();
  f.respond(table => table === 'sessions' ? { error: { message: 'Offline' } } : {});
  await load();
  assert.equal(f.state.snapshot, null); assert.ok(f.state.failure.message); assert.equal(f.state.refreshing, false);
  f.respond(() => ({})); await load();
  assert.equal(f.state.snapshot.classInfo.name, 'Attempt 2'); assert.equal(f.state.failure, null);
  const saved = f.state.snapshot;
  f.respond(table => table === 'admin_class_history' ? { error: { message: 'History unavailable' } } : {});
  await load();
  assert.equal(f.state.snapshot, saved); assert.ok(f.state.failure.message); assert.equal(f.state.refreshing, false);
});

test('class background refresh retains the old snapshot and a late response cannot replace a newer refresh', async () => {
  const f = fixture(), load = f.loader(); await load();
  const saved = f.state.snapshot;
  let release;
  f.respond((table, attempt) => table === 'sessions' && attempt === 2 ? new Promise(resolve => { release = () => resolve({}); }) : {});
  const old = load(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.state.refreshing, true); assert.equal(f.state.snapshot, saved);
  const oldSignal = f.request.current.signal;
  await load(); assert.equal(oldSignal.aborted, true); assert.equal(f.state.snapshot.classInfo.name, 'Attempt 3');
  release(); await old;
  assert.equal(f.state.snapshot.classInfo.name, 'Attempt 3'); assert.equal(f.state.refreshing, false);
  assert.equal(f.state.signals.length, 18);
});

test('a stale class save callback cannot abort the current route request and unmounted loads do not commit', async () => {
  const f = fixture(), oldLoad = f.loader();
  const current = new AbortController(); f.request.current = current; f.activeClass.current = 'Class B';
  await oldLoad(); assert.equal(current.signal.aborted, false); assert.equal(f.state.clients, 0);
  let release;
  f.respond(table => table === 'sessions' ? new Promise(resolve => { release = () => resolve({}); }) : {});
  const next = f.loader('Class B')(); await new Promise(resolve => setImmediate(resolve));
  f.request.current.abort(); f.activeClass.current = null; release(); await next;
  assert.equal(f.state.snapshot, null); assert.equal(f.state.failure, null);
});

test('Vietnam effective dates are stable around midnight across host timezones', () => {
  const file = path.join(root, 'lib/calendar.ts');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {}; vm.runInNewContext(js, { exports, Intl, Date });
  const previous = process.env.TZ;
  try {
    for (const zone of ['UTC', 'Asia/Ho_Chi_Minh', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
      process.env.TZ = zone;
      assert.equal(exports.getVietnamDate(new Date('2026-12-31T16:59:59Z')), '2026-12-31');
      assert.equal(exports.getVietnamDate(new Date('2026-12-31T17:00:00Z')), '2027-01-01');
    }
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});
