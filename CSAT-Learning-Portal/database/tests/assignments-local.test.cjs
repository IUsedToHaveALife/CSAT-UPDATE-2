const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { assignments } = require('../../scripts/local/assignments.cjs');

test('Giao theo mẫu, thử lại khi lưu Portal lỗi và giữ nhóm khác khi gỡ', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'csat-assign-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const origin = 'https://127.0.0.1:19766';
  const room = { id: 'room', name: 'Lớp A', program: 'A', org: 3, active: true, other: [] };
  const slot = {
    id: 's',
    class_id: room.id,
    day: '2026-12-15',
    time: '19:00',
    status: 'scheduled',
    ids: [],
    labels: [],
  };
  const db = {
    exec: async () => {},
    query: async (sql) => {
      if (sql.includes('oj_directory d')) return { rows: [room] };
      if (sql.includes('from sessions s left join')) return { rows: [slot] };
      if (sql.includes('csat_internal.course_state(h)')) return { rows: [] };
      if (sql.includes('with members as')) return { rows: [] };
      if (sql.includes('count(*)::int total')) return { rows: [{ total: 1 }] };
      if (sql.includes('from students st')) return { rows: [{ id: 12, name: 'An', revision: 1 }] };
      throw Error('Unexpected query');
    },
  };
  let revision = 0,
    created = 0,
    failOnce = true;
  const sql = async (db, query, args) => {
    if (query.includes('oj_grants_workspace'))
      return {
        sessions: [{ session_id: 's', contest_ids: slot.ids, contest_groups: slot.labels, revision }],
      };
    assert.match(query, /oj_save_session_groups/);
    if (failOnce) {
      failOnce = false;
      throw Error('Gián đoạn sau khi tạo bản OJ');
    }
    assert.equal(args[2], revision++);
    slot.ids = args[1];
    slot.labels = JSON.parse(args[3]);
  };
  const logs = [];
  const { mock } = t;
  mock.method(global, 'fetch', async (url, req) => {
    assert.equal(url, origin + '/api/csat/v2/connections/assignments/');
    const d = JSON.parse(req.body);
    let data;
    if (d.op === 'plan') {
      assert.equal(d.org, 3);
      assert.deepEqual(d.students, [12]);
      if (d.source === 'a:25') {
        assert.equal(d.follow, false);
        data = { existing: true, id: 25, name: 'Mẫu', signature: 'ref' };
      } else {
        assert.equal(d.version, 2);
        if (d.confirm) {
          assert.equal(d.confirm, 'preview');
          created++;
        }
        data = created
          ? { id: 25, existing: true, name: 'Mẫu', course: 'A1', lesson: 5 }
          : { signature: 'preview', name: 'Mẫu', course: 'A1', lesson: 5 };
      }
    } else if (d.op === 'impact') data = { key: 'a1', submissions: 3 };
    else if (d.op === 'links') data = { ok: true };
    else if (d.op === 'portalLog') {
      logs.push(d.item);
      data = { ok: true };
    } else throw Error(d.op);
    return Response.json({ instance: 'qa', data });
  });
  const { handle } = assignments(
    db,
    { instance: 'qa', manage: 'fixture' },
    origin,
    async () => {},
    sql,
    { persist: async () => {} },
    'admin',
    path.join(tmp, 'state'),
  );
  for (const op of ['grade', 'contest', 'template', 'restore', 'index', 'problem', 'links'])
    await assert.rejects(handle({ op }), /CSATOJ/);
  const draft = {
    op: 'assign',
    session: 's',
    classId: 'room',
    category: 'classwork',
    source: 't:a1',
    version: 2,
    follow: true,
    offset: 0,
    duration: 90,
  };
  const confirm = async (d) => handle({ ...d, confirm: (await handle(d)).signature });
  const flag = process.env.CSAT_QA_ASSIGNMENTS;
  try {
    process.env.CSAT_QA_ASSIGNMENTS = '0';
    assert.equal((await handle({ op: 'context' })).paused, true);
    await assert.rejects(confirm(draft), /tạm dừng giao bài/);
    assert.equal(created, 0);
  } finally {
    if (flag === undefined) delete process.env.CSAT_QA_ASSIGNMENTS;
    else process.env.CSAT_QA_ASSIGNMENTS = flag;
  }
  await assert.rejects(confirm(draft), /Gián đoạn/);
  assert.equal(created, 1);
  assert.equal((await confirm(draft)).done, true);
  assert.equal((await confirm(draft)).exists, true);
  assert.equal(created, 1);
  assert.equal((await handle({ op: 'context' })).sessions[0].mapping.lesson, 5);
  await confirm({ ...draft, category: 'homework', source: 'a:25' });
  assert.deepEqual(slot.ids, [25]);
  assert.equal(slot.labels.length, 2);
  await confirm({ op: 'unlink', session: 's', classId: 'room', category: 'classwork', contestId: 25 });
  assert.deepEqual(slot.ids, [25]);
  assert.deepEqual(slot.labels, [{ contest_id: 25, category: 'homework' }]);
  assert.deepEqual(
    logs.map((l) => l.outcome),
    ['failed', 'ok', 'existing', 'ok', 'ok'],
  );
});

test('Một truy vấn đồng bộ nhiều lớp, tách đúng học sinh khi trùng mã contest', async t => {
  const { PGlite } = require('@electric-sql/pglite');
  const pg = new PGlite();
  t.after(() => pg.close());
  const ids = [1,2,3].map(n => '00000000-0000-0000-0000-00000000000' + n);
  await pg.exec(`
    create schema csat_internal;
    create table sessions(class_id uuid, session_id int, status text);
    create table oj_session_contests(session_id int, contest_ids int[]);
    create function csat_internal.session_roster(int) returns table(student_id int)
      language sql as 'select $1';
    create table csat_internal.other_contests(class_id uuid, link_id int, contest_id int);
    create table csat_internal.other_members(link_id int, student_id int);
    create table student_oj_accounts(student_id int, profile_id int, instance_id text, state text);
    insert into sessions values ('${ids[0]}',1,'completed'),('${ids[1]}',2,'scheduled'),('${ids[2]}',3,'cancelled');
    insert into oj_session_contests values (1,'{5,6}'),(2,'{5}'),(3,'{5}');
    insert into csat_internal.other_contests values ('${ids[0]}',9,5);
    insert into csat_internal.other_members values (9,1),(9,3),(9,4),(9,5);
    insert into student_oj_accounts values (1,11,'qa','active'),(2,22,'qa','active'),(3,33,'qa','active'),
      (4,44,'qa','unavailable'),(5,55,'other','active');
  `);
  let queries = 0, links;
  const db = { exec: async () => {}, query: async (sql, args) => {
    if (sql.includes('oj_directory d')) return { rows: ids.map(id => ({id})) };
    if (sql.includes('from sessions s left join')) return { rows: [] };
    if (sql.includes('csat_internal.replace_oj_goals')) return { rows: [] };
    queries++;
    return pg.query(sql, args);
  }};
  t.mock.method(global, 'fetch', async (_, {body}) => {
    links = JSON.parse(body).links;
    return Response.json({instance:'qa',data:{ok:true}});
  });
  await assignments(db, {instance:'qa',manage:'test'}, 'https://127.0.0.1:19766').tick();
  assert.equal(queries, 1);
  assert.deepEqual(links.classes.map(c=>c.mapped), [
    [{id:5,profiles:[11,33]},{id:6,profiles:[11]}], [{id:5,profiles:[22]}], [],
  ]);
});
