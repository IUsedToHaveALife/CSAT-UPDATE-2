// Synthetic transport only. Never import into the application or use real keys here.
function ojContextFixture(request, fixture) {
  if (request.path !== '/rest/v1/rpc/oj_account_context') return null;
  if (request.method !== 'POST') return { status: 405, body: { message: 'Fixture requires POST.' } };
  if (request.headers.authorization !== 'Bearer ' + fixture.serviceKey || request.headers.apikey !== fixture.serviceKey) {
    return { status: 403, body: { message: 'Synthetic service access required.' } };
  }
  const args = request.args;
  if (!args || typeof args !== 'object' || Array.isArray(args) ||
      Object.keys(args).sort().join(',') !== 'p_actor,p_session,p_student' ||
      args.p_actor !== fixture.actor || args.p_student !== fixture.student || args.p_session !== null) {
    return { status: 403, body: { message: 'Synthetic OJ scope denied.' } };
  }
  return { status: 200, body: { mapping: null, access: null, contest_ids: [], contest_revision: null, roster: [], roster_complete: false } };
}
module.exports = { ojContextFixture };
