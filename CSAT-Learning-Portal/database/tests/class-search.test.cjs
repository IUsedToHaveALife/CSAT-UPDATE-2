const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const filename = path.resolve(__dirname, '../../features/classes/queries.ts');
function fixture() {
  const calls = [], result = { data: [{ class_id: 'synthetic' }], count: 41, error: null };
  const query = {};
  for (const method of ['select', 'eq', 'in', 'ilike', 'order']) query[method] = (...args) => { calls.push([method, ...args]); return query; };
  query.range = async (...args) => { calls.push(['range', ...args]); return result; };
  const mod = new Module(filename, module), base = mod.require.bind(mod);
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  mod.require = name => name === '@/lib/supabase/server' ? { createClient: async () => ({ from: table => { calls.push(['from', table]); return query; } }) }
    : name === '@/lib/class-programs' ? require('../../lib/class-programs.ts') : base(name);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename);
  return { calls, result, getClasses: mod.exports.getClasses };
}
test('class search combines inclusive OR tags, status, literal name and stable pagination', async () => {
  for (const code of ['A', 'B', 'AB', 'C', 'AC', 'BC', 'ABC', 'E', 'K']) {
    const f = fixture();
    assert.deepEqual(await f.getClasses({ classType: code, search: '  Lớp_100%  ', status: 'archived', page: 2, limit: 20 }), { data: f.result.data, count: 41 });
    const expected = ['A', 'B', 'AB', 'C', 'AC', 'BC', 'ABC', 'E', 'K'].filter(c => [...code].some(tag => c.includes(tag)));
    assert.deepEqual(f.calls.find(c => c[0] === 'in'), ['in', 'program_code', expected]);
    assert.ok(f.calls.some(c => c[0] === 'eq' && c[1] === 'status' && c[2] === 'archived'));
    assert.deepEqual(f.calls.find(c => c[0] === 'ilike'), ['ilike', 'name', '%Lớp\\_100\\%%']);
    assert.deepEqual(f.calls.at(-1), ['range', 20, 39]);
    assert.deepEqual(f.calls.filter(c => c[0] === 'order'), [['order', 'created_at', { ascending: false }], ['order', 'class_id', { ascending: true }]]);
  }
  const all = fixture(); await all.getClasses({ classType: 'Tất cả', status: 'Tất cả', search: ' ' });
  assert.equal(all.calls.filter(c => ['eq', 'in', 'ilike'].includes(c[0])).length, 0);
  const legacy = fixture(); await legacy.getClasses({ classType: 'Lớp Cơ bản' });
  assert.ok(legacy.calls.some(c => c[0] === 'eq' && c[1] === 'class_type' && c[2] === 'Lớp Cơ bản'));
});
