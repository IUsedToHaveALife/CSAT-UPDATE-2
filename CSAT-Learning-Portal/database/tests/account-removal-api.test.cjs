const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
process.env.APP_ORIGIN = 'https://portal.test';
const root = path.resolve(__dirname, '../..');
const id = n => '73000000-0000-4000-8000-' + String(n).padStart(12, '0');
const missing = { code: 'user_not_found', status: 404 };
function state(kind = 'student', mode = 'hard') {
  return { user: { id: id(1), app_metadata: { role: 'admin' } }, calls: [],
    target: { id: id(2), app_metadata: { role: kind === 'tutor' ? 'tutor' : 'parent', provider: 'google' } },
    op: { requestId: id(3), kind, id: id(4), mode, state: 'pending', avatarPaths: [],
      authTargets: [{ uid: id(2), role: kind === 'tutor' ? 'tutor' : 'parent', action: mode === 'archive' && kind === 'tutor' ? 'ban' : 'delete' }] },
  };
}
function load(relative, s) {
  const filename = path.join(root, relative), mod = new Module(filename, module);
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const base = mod.require.bind(mod);
  const rpc = async (name, params, service = false) => {
    s.calls.push({ name, params, service });
    return { data: name === 'finish_account_removal' ? { state: 'complete' } : s.op, error: s.rpcError || (name === 'finish_account_removal' ? s.finishError : null) };
  };
  const userClient = { auth: { getUser: async () => ({ data: { user: s.user } }) }, rpc };
  const serviceClient = {
    rpc: (name, params) => rpc(name, params, true),
    storage: { from: bucket => ({ remove: async paths => { s.calls.push({ name: 'storage', bucket, paths }); return { error: s.storageError }; } }) },
    auth: { admin: {
      getUserById: async uid => { s.calls.push({ name: 'lookup', uid }); return { data: { user: s.target }, error: s.lookupError || (!s.target ? missing : null) }; },
      deleteUser: async (uid, soft) => { s.calls.push({ name: 'deleteAuth', uid, soft }); if (!s.authError) s.target = null; return { error: s.authError }; },
      updateUserById: async (uid, data) => { s.calls.push({ name: 'ban', uid, data }); return { error: s.authError }; },
    } },
  };
  mod.require = name => {
    if (name === 'server-only') return {};
    if (name === 'next/server') return { NextResponse: { json: (body, options) => Response.json(body, options) } };
    const source = name.endsWith('.ts') ? name : name + '.ts';
    const file = name.startsWith('@/') ? source.slice(2) : name.startsWith('.') ? path.relative(root, path.resolve(path.dirname(filename), source)).replaceAll('\\', '/') : null;
    if (file === 'lib/supabase/server.ts') return { createClient: async () => userClient };
    if (file === 'lib/supabase/service.ts') return { createAdminClient: () => { s.calls.push({ name: 'service' }); return serviceClient; } };
    if (file) return load(file, s);
    return base(name);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return mod.exports;
}
const endpoint = kind => 'app/api/admin/' + ({ student: 'students', tutor: 'tutors', parent: 'parents' })[kind] + '/route.ts';
const body = s => ({ action: s.op.kind === 'parent' ? 'delete' : s.op.mode === 'hard' ? 'hard_delete' : 'archive',
  [s.op.kind === 'parent' ? 'parentId' : `${s.op.kind}_id`]: s.op.id, requestId: s.op.requestId,
  ...(s.op.kind !== 'tutor' ? { revision: 2 } : {}),
});
const post = (s, payload = body(s), origin = 'https://portal.test') => load(endpoint(s.op.kind), s).POST(new Request('https://portal.test/api', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload),
}));
const calls = (s, name) => s.calls.filter(c => c.name === name);

test('removal routes reject other roles and foreign Origin before database or provider writes', async () => {
  for (const kind of ['student', 'tutor', 'parent']) {
    for (const user of [null, { id: id(1), app_metadata: { role: 'tutor' } }, { id: id(1), user_metadata: { role: 'admin' } }]) {
      const s = state(kind); s.user = user;
      assert.ok([401, 403].includes((await post(s)).status)); assert.equal(s.calls.length, 0);
    }
    const s = state(kind); assert.equal((await post(s, body(s), 'https://foreign.test')).status, 403); assert.equal(s.calls.length, 0);
  }
});
test('explicit actions require request identity and revisions; stale ambiguous deletes cannot purge', async () => {
  for (const kind of ['student', 'tutor']) {
    const s = state(kind);
    assert.equal((await post(s, { ...body(s), action: 'delete' })).status, 422);
    const noId = body(s); delete noId.requestId; assert.equal((await post(s, noId)).status, 422);
    assert.equal((await post(s, { ...body(s), authTargets: [id(99)] })).status, 422);
    assert.equal(s.calls.length, 0);
  }
  for (const kind of ['student', 'parent']) {
    const s = state(kind), payload = body(s); delete payload.revision;
    assert.equal((await post(s, payload)).status, 422);
  }
  const s = state('parent'); assert.equal((await post(s, { ...body(s), action: 'archive' })).status, 422);
});
test('hard removal uses the scoped RPC and exact server-selected Auth UID, with hard-delete flag and confirmation', async () => {
  for (const kind of ['student', 'tutor', 'parent']) {
    const s = state(kind); const response = await post(s);
    assert.equal(response.status, 200); assert.equal((await response.json()).state, 'complete');
    assert.deepEqual(calls(s, 'admin_start_account_removal')[0].params, { p_kind: kind, p_id: id(4), p_mode: 'hard', p_request_id: id(3), p_revision: kind === 'tutor' ? null : 2 });
    assert.deepEqual(calls(s, 'deleteAuth'), [{ name: 'deleteAuth', uid: id(2), soft: false }]);
    assert.equal(calls(s, 'lookup').length, 2); assert.equal(calls(s, 'finish_account_removal').length, 1);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
});
test('archive is rejected without touching Auth', async () => {
  const tutor = state('tutor', 'archive');
  assert.equal((await post(tutor)).status, 422);
  assert.equal(tutor.calls.length, 0);
  assert.equal((await post(tutor,{action:'resume_removal',operationId:tutor.op.requestId})).status,404);
  assert.equal(calls(tutor,'ban').length,0);
  const student = state('student', 'archive'); assert.equal((await post(student)).status, 422); assert.equal(student.calls.length, 0);
  const retry = await post(student, {action:'resume_removal', operationId:student.op.requestId});
  assert.equal(retry.status, 404);
  assert.equal(calls(student, 'deleteAuth').length, 0);
});
test('provider failures keep a durable operation and retries resume without selecting a new target', async () => {
  const s = state(); s.authError = { message: 'provider-private-error' };
  const failed = await post(s); assert.equal(failed.status, 503);
  const payload = await failed.json(); assert.equal(payload.operationId, id(3)); assert.equal(payload.state, 'pending'); assert.ok(!JSON.stringify(payload).includes('provider-private-error'));
  assert.equal(calls(s, 'finish_account_removal').length, 0);
  s.authError = null;
  assert.equal((await post(s, { action: 'resume_removal', operationId: id(3) })).status, 200);
  assert.equal(calls(s, 'admin_start_account_removal').length, 1); assert.equal(calls(s, 'account_removal_operation').length, 1);
});
test('Storage and Auth lookup errors never claim completion or delete an unconfirmed Auth user', async () => {
  const s = state('tutor'); s.op.avatarPaths = [id(4) + '/' + id(8) + '.webp']; s.storageError = { message: 'offline' };
  assert.equal((await post(s)).status, 503); assert.equal(calls(s, 'lookup').length, 0); assert.equal(calls(s, 'finish_account_removal').length, 0);
  assert.equal(calls(s, 'storage')[0].bucket, 'tutor-avatars');
  const uncertain = state(); uncertain.lookupError = { status: 500 };
  assert.equal((await post(uncertain)).status, 503); assert.equal(calls(uncertain, 'deleteAuth').length, 0);
});
test('promoted staff targets are protected and already-absent users can finish a timed-out deletion', async () => {
  const s = state(); s.target.app_metadata.role = 'admin';
  const response = await post(s); assert.equal(response.status, 409); assert.equal((await response.json()).operationId, id(3));
  assert.equal(calls(s, 'deleteAuth').length, 0); assert.equal(calls(s, 'finish_account_removal').length, 0);
  const absent = state(); absent.target = null;
  assert.equal((await post(absent)).status, 200); assert.equal(calls(absent, 'deleteAuth').length, 0);
});
test('completed replays and status reads never repeat provider writes; cross-kind operation IDs are rejected', async () => {
  const s = state(); s.op.state = 'complete';
  assert.equal((await post(s)).status, 200); assert.equal(calls(s, 'service').length, 0);
  const pending = state(); assert.equal((await post(pending, { action: 'removal_status', operationId: id(3) })).status, 200);
  assert.equal(calls(pending, 'service').length, 0);
  pending.op.kind = 'tutor';
  const response = await load(endpoint('student'), pending).POST(new Request('https://portal.test/api', { method: 'POST', headers: { Origin: 'https://portal.test' }, body: JSON.stringify({ action: 'resume_removal', operationId: id(3) }) }));
  assert.equal(response.status, 404);
});
test('database conflicts leave all external providers untouched', async () => {
  const s = state(); s.rpcError = { code: '40001', message: 'Stale revision' };
  assert.equal((await post(s)).status, 409); assert.equal(calls(s, 'service').length, 0);
});
test('an unapplied migration reports unavailable without calling Auth, and failed final confirmation remains recoverable', async () => {
  const missingMigration = state(); missingMigration.rpcError = { code: 'PGRST202', message: 'Function not found' };
  const unavailable = await post(missingMigration);
  assert.equal(unavailable.status, 503); assert.equal((await unavailable.json()).code, 'REMOVAL_MIGRATION_REQUIRED');
  assert.equal(calls(missingMigration, 'service').length, 0);
  const uncertain = state(); uncertain.finishError = { message: 'Confirmation lost' };
  const failed = await post(uncertain); assert.equal(failed.status, 503); assert.equal((await failed.json()).state, 'pending');
  assert.equal(uncertain.target, null);
  uncertain.finishError = null;
  assert.equal((await post(uncertain, { action: 'resume_removal', operationId: id(3) })).status, 200);
  assert.equal(calls(uncertain, 'deleteAuth').length, 1);
});
