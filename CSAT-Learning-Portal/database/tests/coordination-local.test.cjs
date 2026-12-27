const test = require('node:test'),
  assert = require('node:assert/strict');
const { quality, defaults } = require('../../scripts/local/quality.cjs');
const { localPortalDB, as, value, id } = require('./portal-upgrade-helper.cjs');
test('Local scheduling rejects retired actions and preserves historical guest billing and case history', async () => {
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
    const openDesk = () => require('../../scripts/local/coordination.cjs').desk({
      db,
      as,
      value,
      teaching: ops,
      studio: { forecast: async () => [] },
      actor: id(1),
      save: async () => {},
      access: { tick: async () => {} },
    });
    const coord = await openDesk();
    const month = day.slice(0, 7);
    const read = () => coord.handle({ op: 'read', month });
    const pre = (input) => coord.handle({ op: 'preview', month, input });
    const submit = async (input) =>
      coord.handle({ op: 'confirm', month, input, token: (await pre(input)).token });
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
    const move = {
      kind: 'move',
      id: ids[0],
      scope: 'weekday',
      day: tomorrow,
      start: '16:00',
      finish: '17:00',
      reason,
    };
    const makeup = {
      kind: 'makeup',
      id: id(42),
      day: tomorrow,
      start: '20:00',
      finish: '21:00',
      people: [id(10)],
      fees: { [id(10)]: 0 },
      rate: 0,
      reason,
      content: 'Ôn tập',
    };

    const original = await read();
    assert.equal((await pre(move)).items.length, 3);
    assert.equal((await pre({ ...move, scope: 'one' })).items.length, 1);
    assert.equal(
      (
        await pre({
          ...move,
          scope: 'future',
          id: ids[1],
          day: original.sessions.find((a) => a.id === ids[1]).day,
        })
      ).items.length,
      2,
    );
    assert.equal((await pre({ ...move, scope: 'range', from: tomorrow, to: tomorrow })).items.length, 1);
    const wrong = {
      ...move,
      scope: 'one',
      day: original.sessions.find((a) => a.id === ids[1]).day,
      start: '18:00',
      finish: '19:00',
    };
    const collision = await pre(wrong);
    assert.ok(collision.conflicts[0].reasons.length >= 3);
    assert.ok(collision.options.length);
    await assert.rejects(submit(wrong), /xung đột/);
    await assert.rejects(submit({ ...move, id: id(40), scope: 'one' }));
    const token = (await pre(move)).token;
    await submit({ ...move, scope: 'one', start: '17:00', finish: '18:00' });
    await assert.rejects(coord.handle({ op: 'confirm', month, input: move, token }), /thay đổi/);
    await submit({ ...move, scope: 'one', start: '18:00', finish: '19:00' });
    await submit(move);
    assert.ok((await read()).sessions.filter((a) => ids.includes(a.id)).every((a) => a.start === '16:00'));
    for (const kind of ['join','makeup']) for (const tutor of [false,true]) {
      for (const op of ['preview','confirm'])
        await assert.rejects(coord.handle({op,month,input:{...makeup,kind},token:'stale'},tutor),
          tutor ? /Không có quyền/ : /không còn được hỗ trợ/);
    }
    assert.equal(await value(db,"select to_regclass('csat_internal.lesson_guests')"),null);
    assert.equal(await value(db,"select to_regclass('csat_internal.makeups')"),null);
    assert.equal((await read()).sessions.length,original.sessions.length);
    // Upgrade both an empty and a populated pre-retirement checkpoint.
    assert.ok((await read()).sessions.every(s => !('original' in s) && !('links' in s)));
    const oldSchema = require('./legacy-guests.cjs');
    await db.exec('reset role');
    await oldSchema(db);
    await openDesk();
    assert.equal(await value(db,"select to_regclass('csat_internal.lesson_guests')"),null);
    await oldSchema(db);
    async function oldLesson(source,date,rate=0) {
      const sid = require('node:crypto').randomUUID();
      await db.exec('reset role');
      await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot,csat_fee_snapshot) values($1,$2,$3,'20:00','21:00','scheduled',$4,$5)",[sid,room,date,id(20),rate]);
      await db.query('insert into csat_internal.makeups values($1,$2)',[source,sid]);
      await guest(source,sid,id(10),'makeup',0);
      return sid;
    }
    async function guest(source,sid,pupil,mode,fee){
      await db.query("insert into csat_internal.lesson_guests values($1,$2,$3,$4,$5,'Fixture')",[source,sid,pupil,mode,fee]);
      await db.query("insert into attendance_fee_verifications(session_id,student_id,fee,reason,actor_id) values($1,$2,$3,'Fixture',$4)",[sid,pupil,fee,id(1)]);
    }
    const newId=await oldLesson(id(42),tomorrow);
    await openDesk();
    assert.equal(await value(db,'select tutor_id_snapshot from sessions where session_id=$1',[newId]),id(20));
    assert.deepEqual((await read()).sessions.find((a) => a.id === newId).roster, [id(10)]);
    await submit({ id: ids[2], kind: 'cancel', reason });
    assert.equal((await read()).sessions.find((a) => a.id === ids[2]).status, 'cancelled');
    const other = id(31),
      host = id(150);
    await db.exec('reset role');
    await db.query(
      "insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session) values($1,$2,'Class B',current_date-12,current_date+90,30000)",
      [other, id(20)],
    );
    await db.query(
      "insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,current_date-12,'baseline','Mẫu')",
      [other, id(20)],
    );
    await db.query(
      "insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot,csat_fee_snapshot) values($1,$2,$3,'14:00','15:00','scheduled',$4,30000)",
      [host, other, tomorrow, id(20)],
    );
    await guest(id(41),host,id(11),'join',50000);
    // Only pupil 10 attends the makeup. Pupil 11 joins a different class at 14:00.
    const bulk = {kind:'move',scope:'selected',id:ids[0],ids:[ids[0],newId],
      content:'',setTime:true,start:'17:00',finish:'18:00',reason};
    const conflict = await pre(bulk);
    assert.ok(conflict.conflicts.some(x => x.reasons.includes('Lớp')));
    await assert.rejects(submit(bulk), /xung đột/);
    assert.equal((await pre({...bulk,ids:[ids[0],ids[1]]})).conflicts.length,0);
    await db.exec('reset role');
    const target = id(32), slot = id(232);
    await db.query(`insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session)
      values($1,$2,'Class C',current_date-12,current_date+90,30000)`,[target,tutor]);
    await db.query(`insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason)
      values($1,$2,current_date-12,'baseline','Fixture')`,[target,tutor]);
    await db.query(`insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot,csat_fee_snapshot)
      values($1,$2,$3,'20:00','21:00','scheduled',$4,30000)`,[slot,target,tomorrow,tutor]);
    const enroll = {kind:'enroll',student:id(11),target,date:day,fee:100000,reason};
    const checkJoin = (input) => service.handle({op:'preview',input});
    const commitJoin = (input,v) => service.handle({op:'change',input,confirm:v.token});
    assert.equal((await checkJoin({...enroll,student:id(10)})).conflicts.length,1);
    const clear = await checkJoin(enroll);
    assert.equal(clear.conflicts.length,0);
    await db.query("update sessions set start_time='14:00',end_time='15:00' where session_id=$1",[slot]);
    const blocked = await checkJoin(enroll);
    assert.equal(blocked.conflicts[0].room,other);
    await assert.rejects(commitJoin(enroll,clear),/thay đổi/);
    await assert.rejects(commitJoin(enroll,blocked),/trùng/);
    await db.query("update sessions set start_time='15:00',end_time='16:00' where session_id=$1",[slot]);
    await db.query("update classes set teaching_format='individual' where class_id=$1",[target]);
    const reservation = {...enroll,date:tomorrow};
    const competitor = {...reservation,student:id(10)};
    const stale = await checkJoin(competitor);
    await commitJoin(reservation,await checkJoin(reservation));
    await assert.rejects(checkJoin(competitor),/1–1/);
    await assert.rejects(commitJoin(competitor,stale),/1–1/);
    const pending = (await service.snapshot()).jobs;
    assert.equal(pending.length,1);
    const extra = {...extend,count:1,slots:[{weekday:new Date(tomorrow).getUTCDay(),start:'15:00',finish:'16:00'}]};
    await assert.rejects(run(extra),/Trùng lịch/);
    const slots=[{date:tomorrow,start_time:'15:00',end_time:'16:00'}];
    for (const role of ['admin','tutor']) {
      await assert.rejects(db.transaction(async tx=>{
        await as(tx,role);
        await value(tx,"select manage_class('add_sessions',$1,$2,$3)",[room,JSON.stringify({sessions:slots}),id(role==='admin'?963:964)]);
        await ops.validateAdded(tx,room,slots);
      }),/Trùng lịch học hoặc lịch ghi danh/);
    }
    assert.ok(!(await snap()).sessions.some(s=>s.room===room&&s.day===tomorrow&&s.start==='15:00'));
    await service.handle({op:'cancel',id:pending[0].id,student:enroll.student});
    assert.equal((await checkJoin(competitor)).conflicts.length,0);
    const end = await value(db,'select ($1::date+2)::text',[day]);
    const later = await value(db,'select ($1::date+3)::text',[day]);
    const future = {...enroll,date:later};
    const prior = await checkJoin(future);
    await run({kind:'close',room:target,date:end,reason});
    await assert.rejects(checkJoin({...enroll,date:end}),/kết thúc/);
    await assert.rejects(commitJoin(future,prior),/kết thúc/);
    assert.equal((await service.snapshot()).jobs.length,0);
    await run({kind:'cancel',room:target,reason});
    assert.equal((await checkJoin(future)).conflicts.length,0);
    await commitJoin(enroll,await checkJoin(enroll));
    assert.ok((await read()).sessions.find(a=>a.id===slot).roster.includes(id(11)));
    assert.deepEqual((await read()).sessions.find((a) => a.id === host).roster, [id(11)]);
    assert.equal(await value(db, 'select count(*)::int from class_students where class_id=$1', [other]), 0);
    await db.query('update sessions set date=$1::date-1 where session_id=$2', [day, host]);
    await run({
      kind: 'mark',
      session: host,
      room: other,
      reason,
      marks: [{ student_id: id(11), status: 'attended' }],
    });
    const priorFees = await rowsOfPayment();
    async function rowsOfPayment() {
      return (await db.query('select * from payments order by payment_id')).rows;
    }
    await assert.rejects(
      db.query(
        "update session_attendance set status='attended',absence_reason=null where session_id=$1 and student_id=$2",
        [id(41), id(11)],
      ),
      /đã tính học phí/i,
    );
    assert.deepEqual(await rowsOfPayment(), priorFees);
    const after = await read();
    assert.equal(after.attendance.find((a) => a.session === host).fee, 50000);
    assert.deepEqual(after.payments, original.payments);
    assert.deepEqual(
      after.attendance.filter((a) => a.locked),
      original.attendance.filter((a) => a.locked),
    );
    const save = (input) => coord.handle({ op: 'confirm', month, input });
    const rule = {
      kind: 'rules',
      key: room,
      prior: null,
      body: { ...defaults, requireHomework: false },
      reason,
    };
    await save(rule);
    await assert.rejects(save(rule), /đã thay đổi/);
    assert.equal((await read()).rules[room].requireHomework, false);
    const alert = (await read()).alerts[0];
    assert.ok(alert);
    const watch = {
      kind: 'track',
      key: alert.key,
      alert,
      revision: 0,
      owner: tutor,
      due: tomorrow,
      status: 'watch',
      reason,
    };
    await assert.rejects(save({...watch,alert:{...alert,room:'wrong'}}), /Cảnh báo/);
    await assert.rejects(save({...watch,alert:{...alert,fingerprint:'stale'}}), /Cảnh báo/);
    await assert.rejects(save({...watch,due:'2000-01-01'}), /Ngày kiểm tra/);
    await assert.rejects(save({...watch,owner:'unknown'}), /phụ trách/);
    await save({...watch,alert:{...alert,detail:'untrusted'}});
    await assert.rejects(save(watch), /đã cập nhật/);
    await save({ ...watch, status: 'done', revision: 1 });
    assert.equal((await read()).cases[alert.key].revision, 2);
    assert.equal((await read()).cases[alert.key].alert.detail,alert.detail);
    const history = (before) => coord.handle({ op:'case-history', month, key:alert.key, before });
    await db.query("insert into csat_internal.desk_history(kind,body) select 'track',jsonb_build_object('key','other') from generate_series(1,301)");
    const firstPage=await history();
    assert.equal(firstPage.entries.length,2);
    assert.equal(firstPage.entries[0].body.status,'done');
    await db.query("insert into csat_internal.desk_history(kind,body) select 'track', $1::jsonb from generate_series(1,21)",[JSON.stringify(watch)]);
    const page=await history();
    assert.equal(page.entries.length,20);
    const tail=await history(page.next);
    assert.equal(tail.entries.length,3);
    assert.equal(tail.next,null);
    assert.equal(tail.entries.at(-1).cursor,firstPage.entries.at(-1).cursor);
    await assert.rejects(coord.handle({op:'case-history',month,key:alert.key},true),/quyền/);
    await assert.rejects(save({...rule, prior:(await read()).rules[room],parent:{...defaults,minimum:60}}), /cấp trên/);
    const publish = async n => {
      await as(db,'tutor');
      await value(db,`select save_student_review($1,$2,$3,null,'2026-06','A',$4,'','','published','[]','day',$5,null)`,
        [id(810+n),id(10),room,'Con cần hỗ trợ bài '+n,'2026-06-0'+n]);
    };
    const support = async () => (await coord.handle({op:'read',month:'2026-06'})).alerts.find(a=>a.type==='support');
    await publish(1);
    const first = await support();
    const publishCase = (input)=>coord.handle({op:'confirm',month:'2026-06',input});
    const supportCase={...watch,key:first.key,alert:first,status:'done',revision:0};
    await publishCase(supportCase);
    assert.equal((await support()).fingerprint,first.fingerprint);
    await publish(2);
    assert.notEqual((await support()).fingerprint,first.fingerprint);
    await assert.rejects(publishCase({...supportCase,revision:1,fromQueue:true}),/Cảnh báo/);
    await publishCase({...supportCase,revision:1,fromQueue:false});
    assert.notEqual((await support()).fingerprint,first.fingerprint);
    const guestView = await snap();
    // Local checkpoints already have guest rows. Installing the new guard must preserve them.
    await db.exec('reset role; drop function csat_internal.makeup_already_billed(uuid,uuid)');
    await openDesk();
    await openDesk();
    assert.ok(!('guests' in await read()));
    assert.ok(guestView.sessions.every(s => !('original' in s) && !('links' in s)));
    const onDay = async n => value(db,'select ($1::date+$2::int)::text',[day,n]);
    const lesson = async sid => (await read()).sessions.find(x=>x.id===sid);
    await submit({...bulk,id:newId,ids:[newId],setTime:false,content:'Updated'});
    assert.equal((await lesson(newId)).rate,0);
    const replacement=await oldLesson(ids[2],await onDay(17),12345);
    const earlier={...move,id:replacement,scope:'one',day:await onDay(4)};
    assert.ok((await pre(earlier)).blocked.some(x=>x.includes('sau buổi học đã liên kết')));
    await assert.rejects(submit(earlier),/xung đột/);
    await submit({...earlier,day:await onDay(18)});
    assert.equal((await lesson(replacement)).rate,12345);
    await submit({kind:'cancel',id:replacement,reason});
    const teacherView = await coord.handle({op:'read',room,month},true);
    assert.deepEqual(teacherView.sessions.find(s=>s.id===replacement).roster,[]);
    assert.deepEqual(teacherView.sessions.find(s=>s.id===ids[2]).roster,[]);
    const redo=await oldLesson(ids[2],await onDay(19));
    // An older checkpoint can contain a second branch through a cancelled replacement.
    await db.exec('reset role');
    await db.query("insert into csat_internal.lesson_guests values($1,$2,$3,'makeup',100000,'Fixture')",
      [replacement,ids[1],id(10)]);
    await db.query("insert into session_attendance(session_id,student_id,status,tuition_fee_snapshot) values($1,$2,'attended',100000)",[redo,id(10)]);
    await assert.rejects(submit({kind:'cancel',id:redo,reason}),/điểm danh/);
    assert.equal(await value(db,'select csat_internal.makeup_already_billed($1,$2)',[ids[1],id(10)]),true);
    assert.equal(await value(db,'select csat_internal.makeup_already_billed($1,$2)',[ids[1],id(11)]),false);
    await assert.rejects(db.query("insert into session_attendance(session_id,student_id,status,tuition_fee_snapshot) values($1,$2,'attended',100000)",[ids[1],id(10)]),/đã tính học phí/i);
    assert.doesNotMatch(JSON.stringify(guestView.sessions), /makeupStudents|makeups|\"links\"/);
    await as(db, 'tutor');
    await assert.rejects(db.query('select * from csat_internal.quality_cases'), /permission denied/);
  } finally {
    await db.close();
  }
});
test('Quality uses eligible assignments, known OJ data, thresholds, exemptions and review deadlines', () => {
  const d = {
    day: '2026-12-22',
    list: [{ id: 's', profile: 1 }],
    sessions: [],
    attendance: [],
    classes: [{ id: 'c', status: 'active', lead: 't' }],
    terms: [],
    enrollments: [],
    reviews: [],
    judge: null,
  };
  for (let n = 1; n <= 4; n++) {
    const day = '2026-12-0' + n;
    d.sessions.push({
      id: n,
      day,
      room: 'c',
      tutor: 't',
      over: true,
      roster: ['s'],
      status: 'completed',
      groups: n === 4 ? [] : [{ category: 'homework', contest_id: n }],
    });
    d.attendance.push({ room: 'c', session: n, student: 's', status: 'attended', day });
  }
  const issues = (r = {}, over = {}) =>
    quality(d, '2026-12', { all: { ...defaults, ...r } }, over).map((a) => a.type);
  assert.ok(!issues().includes('noWork'));
  assert.ok(!issues().includes('review'));
  assert.ok(issues({ due: 15 }).includes('review'));
  assert.ok(issues({ target: 15 }).includes('progress'));
  assert.ok(!issues({}, { 4: false }).includes('homework'));
  d.judge = { users: [1], problems: { 1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9] }, attempts: [] };
  assert.ok(issues().includes('noWork'));
  const evidence=(type,over={})=>quality(d,'2026-12',{},over).find(a=>a.type===type)?.evidence;
  assert.deepEqual(evidence('noWork'),[1,2,3]);
  assert.deepEqual(evidence('noWork',{2:false}),[1,3]);
  d.judge.attempts = [1, 2, 3, 4, 5, 7].map((problem) => ({
    problem,
    user: 1,
    contest: Math.ceil(problem / 3),
    day: '2026-12-10',
    result: 'AC',
  }));
  assert.ok(issues().includes('decline'));
  assert.deepEqual(evidence('decline'),[1,2,3]);
  assert.ok(!issues().includes('noWork'));
  d.list[0].profile = null;
  assert.ok(!issues().includes('decline'));
  d.attendance.slice(1).forEach((a) => (a.status = 'absent'));
  assert.ok(issues().includes('absence') && issues().includes('low'));
  d.attendance.splice(2, 1);
  assert.ok(!issues().includes('absence'));
});
