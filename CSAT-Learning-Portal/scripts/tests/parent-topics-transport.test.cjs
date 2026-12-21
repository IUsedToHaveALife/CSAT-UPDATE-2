const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ojContextFixture } = require('./parent-topics-transport.cjs');
const fixture = { student: 'synthetic-student', actor: 'synthetic-actor', serviceKey: 'synthetic-service-placeholder' };
const request = () => ({ path: '/rest/v1/rpc/oj_account_context', method: 'POST',
  headers: { authorization: 'Bearer ' + fixture.serviceKey, apikey: fixture.serviceKey },
  args: { p_student: fixture.student, p_actor: fixture.actor, p_session: null } });
test('parent-topic OJ fixture exposes only an unlinked synthetic account to the scoped service request', () => {
  const result = ojContextFixture(request(), fixture);
  assert.equal(result.status, 200);
  assert.equal(result.body.mapping, null);
  assert.deepEqual(result.body.contest_ids, []);
  assert.deepEqual(result.body.roster, []);
});
test('parent-topic OJ fixture rejects browser credentials, wrong identities and extra scope', () => {
  const cases = [
    { headers: {} },
    { headers: { authorization: 'Bearer synthetic-parent-session', apikey: fixture.serviceKey } },
    { headers: { authorization: 'Bearer ' + fixture.serviceKey, apikey: 'synthetic-anon-placeholder' } },
    { args: { ...request().args, p_student: 'another-student' } },
    { args: { ...request().args, p_actor: 'another-actor' } },
    { args: { ...request().args, p_session: 'unexpected-session' } },
    { args: { ...request().args, extra: true } }, { args: null }, { args: [] },
  ];
  for (const change of cases) assert.equal(ojContextFixture({ ...request(), ...change }, fixture).status, 403);
});
test('parent-topic OJ fixture never accepts writes through other methods or unknown RPCs', () => {
  for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) assert.equal(ojContextFixture({ ...request(), method }, fixture).status, 405);
  for (const path of ['/rest/v1/rpc/oj_invalidate_account', '/rest/v1/rpc/oj_account_context?unexpected=1', '/rest/v1/rpc/unlisted']) {
    assert.equal(ojContextFixture({ ...request(), path }, fixture), null);
  }
});
