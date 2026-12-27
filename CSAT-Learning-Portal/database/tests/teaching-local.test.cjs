const test = require('node:test'),
  assert = require('node:assert/strict');
const { localPortalDB, as, value, id } = require('./portal-upgrade-helper.cjs');
test('75 · restore upcoming lessons only and retain independent OJ roles', async () => {
  const db = await localPortalDB('20261231_74');
  try {
    await db.exec(`reset role;
      create table csat_internal.cover(sid uuid primary key,tutor uuid,note text);
      alter view csat_internal.oj_edges rename to student_edges;
      create view csat_internal.oj_edges as select * from csat_internal.student_edges
        union select s.class_id,x.tutor,'secondary' from csat_internal.cover x join sessions s on s.session_id=x.sid;`);
    await db.query(`insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot,csat_fee_snapshot)
      values ($1,$3,current_date+2,'17:00','18:00','scheduled',$4,30000),
             ($2,$3,current_date-2,'17:00','18:00','completed',$4,30000)`,[id(501),id(502),id(30),id(21)]);
    await db.query('insert into csat_internal.cover values($1,$3,null),($2,$3,null)',[id(501),id(502),id(21)]);
    await db.exec(require('node:fs').readFileSync(require.resolve('../migrations/20270101_75_class_tutor_only.sql'),'utf8'));
    const tutor = sid => value(db,'select tutor_id_snapshot from sessions where session_id=$1',[id(sid)]);
    assert.equal(await tutor(501),id(20));
    assert.equal(await tutor(502),id(21));
    assert.equal(await value(db,"select count(*)::int from csat_internal.oj_edges where role='secondary' and person=$1",[id(21)]),0);
    assert.equal(await value(db,'select count(*)::int from csat_internal.retired_cover'),2);
  } finally {
    await db.close();
  }
});

test('Local teaching, history, roster, terms and closure', async () => {
  const db = await localPortalDB();
  try {
    await db.exec('reset role;update classes set end_date=current_date+90');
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
    const ops = await require('../../scripts/local/teaching.cjs').teaching({
      db,
      as,
      value,
      save: async () => {},
      students: service,
      access: { tick: async () => {} },
      actor: id(1),
      excluded: new Set(),
    });
    const snap = () => ops.inspect();
    const run = async (input) => {
      const v = await ops.handle({ op: 'preview', input });
      return ops.handle({ op: 'confirm', input, token: v.token });
    };
    const day = s.day,
      room = id(30),
      tutor = id(21),
      reason = 'Test';
    const original = await snap();
    const card = {
      name: 'Tutor C',
      email: 'tutorc@example.test',
      phone: '',
      skills: 'C++',
      programs: 'Tỉnh',
      accepting: true,
      slots: [{ weekday: 4, start: '20:00', finish: '21:30' }],
    };
    await db.exec('create table csat_internal.local_avatars(path text primary key references public.tutor_avatar_assets(path),content bytea not null)');
    const publication = { school:'Chuyên Tin - THPT chuyên Đại học Vinh',cohort:'2020-2023',
      major:'CNTT',university:'Đại học mẫu',achievements:'Giải Nhì' };
    const create = {kind:'card',card,reason,publication};
    await assert.rejects(run({...create,publication:{...publication,cohort:'2024-2020'}}),/niên khóa/);
    await assert.rejects(run({...create,avatar:'data:image/png;base64,YWJj'}),/Ảnh/);
    const avatar = 'data:image/png;base64,' + require('node:fs').readFileSync(require.resolve('../../public/images/csat-mark.png'),'base64');
    const added = await run({...create, avatar});
    const saved = (await db.query(`select school,cohort,major,university,achievements,state,content from tutor_public_profiles p
      join tutor_avatar_assets a on a.path=p.avatar_path join csat_internal.local_avatars i on a.path=i.path where p.tutor_id=$1`,[added.tutor])).rows[0];
    const {state,content,...fields}=saved;
    assert.deepEqual(fields,publication);
    assert.equal(state,'attached');
    assert.equal((await require('sharp')(content).metadata()).width,512);
    assert.ok(!JSON.stringify((await snap()).events).includes('base64'));
    const minimal = await run({kind:'card',card:{...card,email:'',name:'Minimal'},reason});
    assert.equal(await value(db,'select count(*)::int from tutor_public_profiles where tutor_id=$1',[minimal.tutor]),0);
    const partial = await run({...create,card:{...card,email:'',name:'Partial'},publication:{school:'',cohort:'',major:'',university:'',achievements:'Giải Ba'}});
    assert.equal(await value(db,'select achievements from tutor_public_profiles where tutor_id=$1',[partial.tutor]),'Giải Ba');
    assert.ok((await snap()).tutors.find((x) => x.id === added.tutor).card.accepting);
    await assert.rejects(run({ kind: 'card', card, reason }), /Email/);
    await run({kind:'card',tutor:added.tutor,reason,card:{...card,revision:1,skills:'Scratch'}});
    await run({kind:'card',tutor:added.tutor,reason,workChanged:false,card:{...card,revision:1,phone:'01234'}});
    const newer=(await snap()).tutors.find(x=>x.id===added.tutor).card;
    assert.equal(newer.skills,'Scratch');
    assert.equal(newer.phone,'01234');
    await assert.rejects(run({kind:'card',tutor:added.tutor,reason,card:{...card,revision:1}}),/đã thay đổi/);
    const editEmail = (email, extra = {}) => ({
      kind: 'card', tutor: id(20), reason, workChanged: false,
      card: { ...card, name: 'Tutor A', email }, ...extra,
    });
    const readEmail = async () => (await db.query(
      'select t.email, u.email as login, u.id, u.raw_app_meta_data as meta from tutors t join auth.users u on u.id=t.auth_uid where t.tutor_id=$1',
      [id(20)],
    )).rows[0];
    const before = await readEmail();
    const first = 'first@example.test', secondAddress = 'second@example.test';
    await assert.rejects(run(editEmail('bad@@example.test')), /không hợp lệ/);
    await assert.rejects(run(editEmail(' TUTORC@example.test ')), /đã được sử dụng/);
    await assert.rejects(ops.handle({ op: 'preview', input: editEmail(first) }, true), /phụ trách/);
    const preview = await ops.handle({ op: 'preview', input: editEmail(first) });
    assert.ok(preview.warnings.some((w) => w.includes('đăng nhập Portal')));
    assert.deepEqual(await readEmail(), before);
    await run(editEmail(first));
    assert.deepEqual(await readEmail(), { ...before, email: first, login: first });
    await assert.rejects(run(editEmail('')), /Không thể xóa/);
    await assert.rejects(run(editEmail(secondAddress, { previousEmail: '' })), /đã thay đổi/);
    await assert.rejects(ops.handle({ op:'confirm', input: editEmail(first), token:preview.token }), /đã thay đổi/);
    // Force a failure after the Auth update. Both addresses and the audit log must roll back.
    await db.exec("alter table tutors add constraint reject_second check (email <> 'second@example.test')");
    await assert.rejects(run(editEmail(secondAddress)), /reject_second/);
    assert.deepEqual(await readEmail(), { ...before, email: first, login: first });
    assert.equal((await snap()).events[0].detail.emailChange.to, first);
    await db.exec('alter table tutors drop constraint reject_second');
    await run(editEmail(secondAddress));
    assert.deepEqual(await readEmail(), { ...before, email: secondAddress, login: secondAddress });
    assert.deepEqual((await snap()).events[0].detail.emailChange, { from:first, to:secondAddress });
    // An imported contact can differ from its linked Auth email.
    await db.query('update tutors set email=$1 where tutor_id=$2', ['profile@example.test',id(21)]);
    await assert.rejects(run(editEmail('PROFILE@example.test')), /đã được sử dụng/);
    await db.query('update auth.users set email=$1 where id=$2', ['taken@example.test',id(3)]);
    await assert.rejects(run(editEmail('TAKEN@example.test')), /đã được sử dụng/);
    await assert.rejects(
      ops.handle({ op: 'preview', input: { kind: 'close', room, date: day, reason } }, true),
      /phụ trách/,
    );
    const tomorrow = await value(db, 'select ($1::date+1)::text', [day]);
    const extend = {
      kind: 'extend',
      date: tomorrow,
      slots: [{ weekday: new Date(tomorrow).getUTCDay(), start: '18:00', finish: '19:00' }],
      room,
      reason,
      count: 3,
    };
    const { ids } = await run(extend);
    const sub = { kind: 'one', date: tomorrow, room, tutor, session: ids[0], reason };
    await assert.rejects(run(sub), /không hợp lệ/);
    await assert.rejects(run({...sub,kind:'range',until:tomorrow}), /không hợp lệ/);
    await assert.rejects(ops.handle({op:'prepare',sid:ids[0]},true),/không hợp lệ/);
    const readReview = () => ops.handle({op:'read',room,sid:ids[0]},true);
    assert.deepEqual(await readReview(), {over:false});
    await assert.rejects(ops.handle({op:'read',room:id(31),sid:ids[0]},true), /phụ trách/);
    await assert.rejects(ops.handle({op:'focus',room,sid:ids[0],student:id(10),distracted:true,reason:'Lý do thử nghiệm'},true),/điểm danh/);

    const assigned = (await snap()).sessions.filter((s) => ids.includes(s.id));
    assert.equal(assigned[0].tutor, id(20));
    assert.equal(assigned[1].tutor, id(20));
    assert.equal((await snap()).classes[0].lead, id(20));
    await assert.rejects(run(extend), /Trùng lịch/);
    const coord = await require('../../scripts/local/coordination.cjs').desk({
      db, as, value, teaching: ops, studio: { forecast: async () => [] },
      actor: id(1), save: async () => {}, access: { tick: async () => {} },
    });
    const schedule = async (input) => {
      const month = day.slice(0, 7);
      const { token } = await coord.handle({ op: 'preview', month, input });
      return coord.handle({ op: 'confirm', month, input, token });
    };
    const edit = { kind: 'move', scope: 'one', id: ids[0], day: tomorrow, start: '18:30', finish: '19:30', reason };
    await assert.rejects(run({ ...edit, kind: 'edit' }), /không hợp lệ/);
    await schedule(edit);
    assert.equal((await snap()).sessions.find((s) => s.id === ids[0]).tutor, id(20));
    const transfer = {kind:'transfer',room,tutor,reason,date:assigned[2].day};
    const old = await ops.handle({ op: 'preview', input: transfer });
    await schedule({ ...edit, start: '20:30', finish: '21:30' });
    await assert.rejects(ops.handle({ op: 'confirm', input: transfer, token: old.token }), /đã thay đổi/);
    await run(transfer);
    const changed = (await snap()).events[0];
    assert.equal(changed.tutor, tutor);
    assert.equal(changed.detail.oldTutorId, id(20));
    assert.equal((await snap()).classes[0].lead, id(20));
    assert.equal((await snap()).terms[0].tutor, tutor);
    assert.equal((await snap()).sessions.find((s) => s.id === ids[2]).tutor, tutor);
    const asB = async (tx, role) => {
      if (role !== 'tutor') return as(tx, role);
      await tx.exec('reset role');
      await tx.query("select set_config('request.jwt.claims',$1,false)", [
        JSON.stringify({ role: 'authenticated', sub: id(3), app_metadata: { role: 'tutor' } }),
      ]);
      await tx.exec('set role authenticated');
    };
    const second = await require('../../scripts/local/teaching.cjs').teaching({
      db,
      as: asB,
      value,
      save: async () => {},
      students: service,
      access: { tick: async () => {} },
      actor: id(1),
      excluded: new Set(),
    });
    await service.handle({
      op: 'note',
      student: id(10),
      note: { category: 'Học phí', body: 'ADMIN_PRIVATE_DATA' },
    });
    await assert.rejects(second.handle({ op: 'read', room, sid: ids[0] }, true), /phụ trách/);
    const lessonMark = {
      kind: 'mark',
      room,
      session: ids[0],
      reason,
      marks: [10, 11].map((n) => ({ student_id: id(n), status: 'attended' })),
    };
    await assert.rejects(second.handle({ op: 'preview', input: lessonMark }, true), /phụ trách/);
    await db.exec('reset role');
    await db.query("update sessions set date=$1,start_time='00:00',end_time='00:01' where session_id=$2", [
      day,
      ids[0],
    ]);
    assert.equal(
      await value(
        db,
        "select exists(select from csat_internal.oj_edges where org=$1 and person=$2 and role='secondary')",
        [room, tutor],
      ),
      false,
    );
    await assert.rejects(second.handle({ op: 'preview', input: lessonMark }, true), /phụ trách/);
    if ((await snap()).time > '00:00') {
      const submit = async (input) => {
        const preview = await ops.handle({ op: 'preview', input }, true);
        assert.ok(!JSON.stringify(preview).includes('rate'));
        return ops.handle({ op: 'confirm', input, token: preview.token }, true);
      };
      await as(db,'tutor');
      const {seq,revision,course}=await value(db,'select lesson_content($1,$2)',[room,{sid:ids[0]}]);
      await db.exec('reset role');
      await as(db,'tutor');
      const markFocus=student=>value(db,'select take_attendance_safe($1,$2)',[ids[0],{
        marks:lessonMark.marks,content:{seq,revision,course,mode:'review',items:{},topics:[],reason:''},
        focus:[{student,distracted:true,reason:'Cần nhắc nhở'}]}]);
      await assert.rejects(markFocus(id(12)),{code:'22023'});
      assert.equal((await value(db,'select lesson_content($1,$2)',[room,{sid:ids[0]}])).seq,seq);
      await markFocus(id(10));
      assert.deepEqual((await value(db,'select session_attendance_roster($1)',[ids[0]])).focus,[id(10)]);
      await as(db,'tutor');
      const amended=await value(db,'select lesson_content($1,$2)',[room,{sid:ids[0]}]);
      await db.exec('reset role');
      await submit({...lessonMark,marks:lessonMark.marks.map((m,i)=>i?{...m,status:'absent',absence_reason:'excused'}:m),
        content:{seq:amended.seq,revision:amended.revision,course:amended.course,mode:'review',items:{},topics:[],reason:'Sửa điểm danh'}});
      assert.equal((await readReview()).attended.some(p=>p.id===id(11)),false);
      await assert.rejects(submit({ kind: 'report', room, session: ids[0], reason: 'Đã bỏ' }), /không hợp lệ/);
      const actual = (await snap()).sessions.find((s) => s.id === ids[0]);
      assert.equal(actual.tutor, id(20));
      assert.equal(actual.status, 'completed');
      const review = await readReview();
      const detail = {op:'session', room, sid:ids[0]};
      await as(db,'tutor');
      await value(db,'select student_detail($1)',[id(10)]);
      await assert.rejects(ops.handle(detail,true), /Thao tác không hợp lệ/);
      await as(db,'tutor');
      await value(db,'select student_detail($1)',[id(10)]);
      assert.equal('report' in await ops.handle(detail),false);
      await assert.rejects(ops.handle({...detail,room:id(999)}), /Không tìm thấy/);
      assert.equal(review.canEdit, true);
      assert(!/tuition|salary|rate|fee|ADMIN_PRIVATE_DATA/i.test(JSON.stringify(review)));
      const focus = {op:'focus',room,sid:ids[0],student:id(10),distracted:true,reason:'Cần nhắc nhở'};
      await assert.rejects(second.handle(focus,true), /gia sư chính/);
      await assert.rejects(ops.handle({...focus,student:id(12)},true), /điểm danh/);
      for (const distracted of [true,false]) {
        await ops.handle({...focus,distracted},true);
        assert.equal((await readReview()).attended.find(p=>p.id===id(10)).distracted,distracted);
      }
    }
    const locked = {
      kind: 'mark',
      room,
      session: id(40),
      reason,
      marks: [{ student_id: id(10), status: 'attended' }],
    };
    await assert.rejects(run(locked), /chốt/);
    await assert.rejects(ops.handle({op:'preview',input:locked},true), /chốt/);
    const close = { kind: 'close', room, reason, date: day };
    await assert.rejects(run(close), /điểm danh/);
    await as(db, 'admin');
    await value(db, "select manage_class('verify_session_roster',$1,$2,$3)", [
      room,
      JSON.stringify({ session_id: id(42), student_ids: [id(10)], reason }),
      id(780),
    ]);
    await db.exec('reset role');
    const mark = {
      ...locked,
      session: id(42),
      marks: [{ student_id: id(10), status: 'absent', absence_reason: 'excused' }],
    };
    await run(mark);
    const makeup = {
      kind: 'makeup', id: id(42), day: tomorrow, start: '14:00', finish: '15:00',
      people: [id(10)], fees: { [id(10)]: 0 }, rate: 0, reason, content: 'Ôn tập',
    };
    await assert.rejects(run(makeup), /không hợp lệ/);
    await assert.rejects(schedule(makeup), /không còn được hỗ trợ/);
    await run({ ...close, date: tomorrow });
    assert.equal((await snap()).classes[0].stop.day, tomorrow);
    await run({ kind: 'cancel', room, reason });
    assert.equal((await snap()).classes[0].stop, undefined);
    await run({ ...close, date: tomorrow });
    await db.query('update csat_internal.end_plans set due=$1', [day]);
    // A saved schedule from before the date guard must not keep the class open forever.
    await db.query('insert into csat_internal.student_jobs(id,student,due,payload) values($1,$2,$3,$4)',
      [id(910),id(11),tomorrow,{kind:'enroll',target:room,date:tomorrow}]);
    assert.equal(await ops.due(), true);
    assert.match(await value(db,'select error from csat_internal.student_jobs where id=$1',[id(910)]),/kết thúc/);
    const after = await snap();
    assert.equal(after.classes[0].status, 'archived');
    assert.deepEqual(after.payments, original.payments);
    assert.deepEqual(
      after.attendance.filter((a) => a.locked),
      original.attendance.filter((a) => a.locked),
    );
    assert.ok(
      after.sessions.filter((s) => ids.slice(1).includes(s.id)).every((s) => s.status === 'cancelled'),
    );
    assert.ok(after.enrollments.every((e) => e.kind === 'finish'));
    for (const e of after.enrollments)
      assert.equal(after.list.find(p => p.id === e.student).status, 'Hoàn thành');
  } finally {
    await db.close();
  }
});
