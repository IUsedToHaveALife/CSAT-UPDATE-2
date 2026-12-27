const test = require('node:test'),
  assert = require('node:assert/strict');
const { localPortalDB, as, value, id } = require('./portal-upgrade-helper.cjs');
test('Local student lifecycle and private notes', async (t) => {
  const db = await localPortalDB();
  try {
    await db.exec("reset role;update classes set program_code='B',start_date=current_date-30,end_date=current_date+90");
    await require('../../scripts/local/class-settings.cjs').settings({ db, as, value });
    const service = await require('../../scripts/local/student-admin.cjs').students({
      db,
      as,
      value,
      save: async () => {},
      access: { record: async () => {}, tick: async () => {} },
      actor: id(1),
      excluded: new Set(),
      cfg: { instance: id(900) },
    });
    const s = await service.snapshot();
    assert.equal(s.classes.find((room) => room.id === id(30)).tutorId, id(20));
    const student = id(10),
      e = s.enrollments.find((x) => x.student === student),
      other = id(31),
      today = s.day;
    const handle = service.handle;
    const publish = revision => db.query(
      `insert into csat_internal.learning_progress(class_id,student_id,kind,ref,revision,published,body,actor)
       values($1,$2,'exam',$3,$4,$5,$6,$7)`,
      [id(30),student,id(88),revision,revision === 1,{format:'specialized',school:'Trường mẫu'},id(1)]);
    await publish(1);
    assert.equal((await service.snapshot()).list.find(p => p.id === student).extra.goal,'Thi chuyên Tin · Trường mẫu');
    await publish(2);
    const request = t.mock.method(global, 'fetch', async () => ({ ok: false, json: async () => ({}) }));
    const profile = await handle({ op: 'read', student });
    assert.equal(request.mock.callCount(), 0);
    assert.equal(profile.list.find(p => p.id === student).extra.goal,'');
    assert.deepEqual(profile.sessions, []);
    assert.equal(profile.judge, null);
    assert.ok(profile.attendance.every((a) => a.student === student));
    assert.deepEqual(profile.enrollments, s.enrollments.filter((x) => x.student === student));
    await handle({ op: 'read' });
    assert.equal(request.mock.callCount(), 1);
    assert.match(request.mock.calls[0].arguments[0], /student-results/);
    request.mock.restore();
    const input = {
      kind: 'pause',
      source: e.id,
      student,
      date: today,
      reason: 'Thử tạm dừng',
      expected: '2099-01-01',
      keep: true,
    };
    const preview = (input) => handle({ op: 'preview', input });
    const apply = async (input) => {
      const v = await preview(input);
      return handle({ op: 'change', input: v.clean, confirm: v.token });
    };
    const state = () => service.snapshot();
    const edges = async () => {
      await db.exec('reset role');
      return (
        await db.query('select org from csat_internal.oj_edges where person=$1 order by org', [student])
      ).rows.map((r) => r.org);
    };
    await db.query(
      "insert into csat_internal.oj_bindings(owner,kind,target,label,actor,instance) values($1,'student',10,'qa_student',$2,$3)",
      [student, id(1), id(900)],
    );
    const first = s.list.find((x) => x.id === student);
    await assert.rejects(handle({ op: 'profile', student, revision: first.revision,
      fields: { name: first.name, status: 'Đã nghỉ' } }), /thao tác của lớp/);
    const year = await value(db, 'select csat_internal.peer_year($1)', [today]);
    const stale = await preview(input);
    await handle({
      op: 'profile',
      student,
      revision: first.revision,
      fields: { name: 'Thử nghiệm', date_of_birth: (year - 13) + '-01-01', grade: '9', school: 'A', level: 'A', goal: 'Thi chuyên' },
    });
    await assert.rejects(handle({ op: 'change', input, confirm: stale.token }), /đã thay đổi/);
    const changed = (await state()).list.find((x) => x.id === student);
    assert.equal(changed.extra.goal, '');
    assert.equal(changed.extra.level, 'B');
    await assert.rejects(
      handle({ op: 'profile', student, revision: first.revision, fields: { name: first.name } }),
      /đã thay đổi/,
    );
    assert.equal(changed.extra.grade, 'Khối 8');
    await assert.rejects(
      handle({ op: 'bulk', fields: { school: 'B' }, versions: { [student]: changed.revision, [id(11)]: -1 } }),
      /đã thay đổi/,
    );
    assert.equal((await state()).list.find((x) => x.id === student).extra.school, 'A');
    await assert.rejects(handle({ op: 'bulk', fields: { level: 'A1' }, versions: { [student]: changed.revision } }), /Chưa nhập/);
    assert.equal((await state()).list.find((x) => x.id === student).extra.level, 'B');
    const note = { body: 'Riêng', category: 'Học phí', pinned: true, reminder: today };
    await handle({ op: 'note', student, note });
    assert.deepEqual(await service.handoff(student), []);
    await handle({
      op: 'note',
      student,
      note: { ...note, body: 'Đọc trước buổi học', category: 'Bàn giao', handoff: e.room },
    });
    assert.deepEqual(
      (await service.handoff(student)).map((n) => n.body),
      ['Đọc trước buổi học'],
    );
    await db.exec('reset role');
    await db.query(
      "insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session) values($1,$2,'Class B',current_date-12,current_date+90,30000)",
      [other, id(20)],
    );
    await db.query(
      "insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,current_date-12,'baseline','Lớp mẫu')",
      [other, id(20)],
    );
    for (const [n, c] of [
      [70, e.room],
      [71, other],
    ])
      await db.query(
        "insert into sessions(session_id,class_id,date,start_time,end_time,status) values($1,$2,$3::date+7,'19:00','20:30','scheduled')",
        [id(n), c, today],
      );
    const add = { kind: 'enroll', student, date: today, reason: 'Học thêm', target: other, fee: 90000 };
    assert.equal((await preview(add)).conflicts.length, 1);
    await assert.rejects(apply(add), /trùng/);
    await db.query("update sessions set start_time='17:00',end_time='18:30' where session_id=$1", [id(71)]);
    await apply(add);
    await db.exec('reset role');
    await db.query("update classes set teaching_format='individual' where class_id=$1", [other]);
    const secondStudent = s.enrollments.find(x => x.student === id(11) && x.room === id(30));
    assert.equal((await state()).classes.find(c => c.id === other).teachingFormat, 'individual');
    await assert.rejects(preview({ ...add, student: id(11) }), /1–1/);
    await assert.rejects(preview({ ...add, kind:'transfer', student:id(11), source:secondStudent.id }), /1–1/);
    await db.exec('reset role');
    await db.query("update classes set teaching_format='group' where class_id=$1", [other]);
    const v = await preview(input);
    assert.equal(v.affected.length, 1);
    assert.ok(v.unbilled.length > 0);
    await apply(input);
    const held = await state();
    assert.equal(held.list.find((p) => p.id === student).status, 'Đang học');
    assert.ok(!held.sessions.find((a) => a.id === id(70)).roster.includes(student));
    assert.ok(held.sessions.find((a) => a.id === id(71)).roster.includes(student));
    assert.deepEqual(await edges(), [e.room, other]);
    assert.deepEqual(await service.handoff(student), []);
    await assert.rejects(apply({ ...add, target: e.room }), /tạm dừng/);
    await as(db, 'admin');
    await assert.rejects(
      db.query("select manage_class('enroll',$1,$2,$3)", [
        e.room,
        JSON.stringify({ student_id: student, tuition_fee_per_session: 100000, reason: 'Test' }),
        id(78),
      ]),
      /Học lại/,
    );
    await db.exec('reset role');
    const resume = { ...input, kind: 'resume', fee: 115000, target: e.room };
    await apply(resume);
    assert.ok((await state()).sessions.find((a) => a.id === id(70)).roster.includes(student));
    const exit = { kind: 'leave', student, date: today, reason: 'Nghỉ', source: 'all' };
    await apply(exit);
    assert.deepEqual(await edges(), []);
    assert.equal((await state()).list.find((p) => p.id === student).status, 'Đã nghỉ');
    await apply(add);
    const latest = (await state()).enrollments.find((x) => x.student === student && !x.finish);
    await apply({ ...add, kind: 'transfer', source: latest.id, target: e.room });
    assert.deepEqual(await edges(), [e.room]);
    const current = (await state()).enrollments.find((x) => x.student === student && !x.finish);
    const future = { ...input, keep: false, source: current.id, date: '2098-12-01' };
    await apply(future);
    const [job] = (await state()).jobs;
    await handle({ op: 'cancel', student, id: job.id });
    assert.equal((await state()).jobs.length, 0);
    await apply(future);
    await db.query(
      "update csat_internal.student_jobs set due=$1::date,payload=jsonb_set(payload,'{date}',to_jsonb($1::date::text))",
      [today],
    );
    await service.due();
    const after = await state();
    assert.deepEqual(after.jobs, []);
    assert.deepEqual(await edges(), []);
    assert.deepEqual(after.attendance, s.attendance);
    assert.deepEqual(after.payments, s.payments);
    assert.equal(after.list.find((p) => p.id === student).status, 'Tạm dừng');
    assert.equal(
      await value(db, 'select active from csat_internal.oj_directory where owner=$1', [student]),
      true,
    );
    await apply({ ...resume, source: current.id, target: other });
    assert.deepEqual(await edges(), [other]);
    const account = await handle({ op: 'profile', fields: { name: 'Hồ sơ mới', grade: '10' } });
    assert.ok(account.student);
    const last = after.enrollments.find((x) => x.id === current.id);
    assert.equal(last.fee, 90000);
    const jobInput = {
      ...add,
      student: account.student,
      date: await value(db, 'select (current_date+10)::text'),
    };
    await apply(jobInput);
    await db.exec(
      "update csat_internal.student_jobs set due=current_date-1,payload=jsonb_set(payload,'{date}',to_jsonb((current_date-1)::text))",
    );
    await service.due();
    const backfill = await state();
    assert.deepEqual(backfill.jobs, []);
    const newEnrollment = backfill.enrollments.find((v) => v.student === account.student);
    assert.equal(newEnrollment.fee, 90000);
    assert.equal(newEnrollment.start, await value(db, 'select (current_date-1)::text'));
    await apply({
      kind: 'finish',
      source: newEnrollment.id,
      student: account.student,
      date: today,
      reason: 'Hoàn thành chương trình',
    });
    assert.equal((await state()).enrollments.find((v) => v.student === account.student).kind, 'finish');
    const finished = (await state()).list.find((p) => p.id === account.student);
    assert.equal(finished.status, 'Hoàn thành');
    await handle({ op: 'profile', student: finished.id, revision: finished.revision,
      fields: { name: finished.name, status: 'Tạm dừng' } });
    assert.equal((await state()).list.find((p) => p.id === finished.id).status, 'Tạm dừng');
    await as(db, 'tutor');
    await assert.rejects(db.query('select * from csat_internal.student_notes'), /permission denied/);
  } finally {
    await db.close();
  }
});
