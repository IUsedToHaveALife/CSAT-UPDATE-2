const { test } = require('node:test');
const assert = require('node:assert/strict');
const { localPortalDB, as, id, value } = require('./portal-upgrade-helper.cjs');
const { planWeek, changeStart } = require('../../lib/class-creation.ts');
const { calcAge } = require('../../lib/calendar.ts');
const row = { dayOfWeek: 1, start_time: '18:00', end_time: '19:30' };
test('Weekly dates, ages, automatic time and manual override', () => {
  assert.equal(calcAge('2010-01-02', '2026-01-01'), 15);
  assert.equal(calcAge('2010-01-02', '2026-01-02'), 16);
  assert.equal(calcAge(null), null);
  const auto = changeStart(changeStart(row, '18:15'), '19:20');
  assert.equal(auto.end_time, '20:50');
  assert.equal(changeStart({ ...row, manual: true }, '18:45').end_time, '19:30');
  assert.equal(changeStart(row, '23:00').end_time, '');
  assert.match(planWeek('2026-06-02', '2026-06-02', [row]).error, /Không có/);
  assert.match(planWeek('2026-06-01', '2026-06-01', [row, row]).error, /trùng/);
  assert.equal(planWeek('2026-06-01', '2026-06-08', [row]).sessions.length, 2);
  assert.ok(planWeek('2026-06-01', '2026-09-03', [row]).error);
  assert.equal(planWeek('2026-06-01', '2026-09-02', [row]).error, '');
});
test('Create, replay, roster capacity, conflict preview and rollback', async () => {
  const db = await localPortalDB();
  try {
    await as(db);
    const member = (n) => ({ student_id: id(n), tuition_fee_per_session: 120000 });
    const day = '2026-08-03';
    const data = {
      name: 'Lớp riêng',
      teaching_format: 'individual',
      class_type: 'Thông thường',
      program_code: 'A1',
      tutor_id: id(20),
      csat_fee_per_session: 0,
      start_date: day,
      end_date: day,
      students: [member(10)],
      fixed_week: [row],
      sessions: planWeek(day, day, [row]).sessions,
    };
    const create = (p, n) =>
      value(db, 'select create_class_with_learning($1,$2)', [JSON.stringify(p), id(n)]);
    const clashes = (p) => value(db, 'select class_conflicts($1)', [JSON.stringify(p)]);
    const list = () => value(db, 'select class_candidates()');
    assert.equal((await list()).length, 2);
    await assert.rejects(create({ ...data, sessions: [] }, 911), /ít nhất/);
    await assert.rejects(create({ ...data, students: [member(10), member(11)] }, 912), /1–1/);
    await assert.rejects(create({ ...data, fixed_week: [{ ...row, dayOfWeek: 2 }] }, 913), /khớp/);
    const cid = (await create(data, 914)).class_id;
    assert.equal((await create(data, 914)).class_id, cid);
    assert.equal(
      await value(db, 'select teaching_format from class_current_state where class_id=$1', [cid]),
      'individual',
    );
    assert.deepEqual((await value(db, 'select class_week($1,null,null)', [cid])).slots, [row]);
    assert.ok((await list()).find((s) => s.id === id(10)).rooms.some((c) => c.id === cid));
    const second = { ...data, tutor_id: id(21), name: 'Trùng lịch' };
    assert.deepEqual((await clashes(second))[0].students, ['Student A']);
    assert.equal((await clashes({ ...data, students: [] }))[0].tutor, true);
    await assert.rejects(create(second, 915), /Student A/);
    assert.equal(await value(db, "select count(*)::int from classes where name='Trùng lịch'"), 0);
    const manage = (action, n, req) =>
      value(db, 'select manage_class($1,$2,$3,$4)', [action, cid, JSON.stringify(member(n)), id(req)]);
    await assert.rejects(manage('enroll', 11, 916), /1–1/);
    const later = { ...row, start_time: '19:30', end_time: '21:00' };
    const group = {
      ...data,
      name: 'Nhóm',
      teaching_format: 'group',
      students: [member(10), member(11)],
      fixed_week: [later],
      sessions: planWeek(day, day, [later]).sessions,
    };
    assert.deepEqual(await clashes(group), []);
    const groupId = (await create(group, 917)).class_id;
    assert.equal(await value(db, 'select count(*)::int from class_students where class_id=$1', [groupId]), 2);
    await db.exec('reset role');
    await db.query('update sessions set tutor_id_snapshot=null where class_id=$1', [groupId]);
    await as(db);
    assert.equal((await clashes({ ...group, students: [] }))[0].tutor, true);
    await manage('drop_student', 10, 918);
    await manage('enroll', 11, 919);
    assert.equal(
      await value(db, "select count(*)::int from class_students where class_id=$1 and status='active'", [
        cid,
      ]),
      1,
    );
    await as(db, 'tutor');
    await assert.rejects(list());
    await assert.rejects(clashes(data));
  } finally {
    await db.close();
  }
});
