// Admin-only local adapter. Runs on the serialized Portal queue.
const { createHash, randomUUID } = require('node:crypto');
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sqlToday = "(now() at time zone 'Asia/Ho_Chi_Minh')::date";
const rows = async (db, sql, args = []) => (await db.query(sql, args)).rows;
const fail = (message) => {
  throw Object.assign(Error(message), { public: true });
};
const validDate = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const ranks = { K: 0, E: 0, A: 1, A1: 1, A2: 1, AB: 2, A1B: 2, A2B: 2, B: 2, AC: 3, ABC: 3, BC: 3, C: 3, PREVOI: 4 };

async function studyPlans(tx, students, classes, enrollments, day) {
  const plans = new Map(students.map(s => [s.id, s.extra]));
  const rooms = new Map(classes.filter(c => c.status === 'active' && (!c.start || c.start <= day)
    && (!c.finish || c.finish >= day)).map(c => [c.id, c.program]));
  const levels = new Map();
  for (const e of enrollments) {
    const code = rooms.get(e.room);
    if (!code || e.finish || e.start > day) continue;
    if (!levels.has(e.student)) levels.set(e.student, new Set());
    levels.get(e.student).add(code);
  }
  for (const [id, extra] of plans) {
    const codes = [...(levels.get(id) || [])];
    const highest = Math.max(...codes.map(code => ranks[code]));
    extra.level = codes.filter(code => ranks[code] === highest).sort().join(' / ');
    extra.goal = '';
  }
  const exams = await rows(tx, `with latest as (
    select distinct on (student_id,class_id,ref) student_id,class_id,ref,revision,published,body
    from csat_internal.learning_progress where kind='exam' and student_id=any($1::uuid[])
    order by student_id,class_id,ref,revision desc)
    select latest.* from latest join public.class_students_current cs using(student_id,class_id)
    join public.classes c using(class_id)
    where latest.published and cs.status='active' and c.status='active'
    and (latest.body->>'library_id' is null or exists(
      select from csat_internal.exam_specs where id::text=latest.body->>'library_id' and active))
    order by latest.student_id,latest.class_id,latest.ref`, [[...plans.keys()]]);
  for (const [id, entries] of Object.entries(Object.groupBy(exams, e => e.student_id))) {
    const root = await require('../../lib/family-storage.ts').familyDirectory(id);
    let config;
    if (root) {
      const read = name => require('node:fs/promises').readFile(require('node:path').join(root,name),'utf8')
        .then(JSON.parse).catch(() => null);
      const settings = await read('settings.json');
      const parsed = require('../../lib/exam-settings.ts').examSettings.safeParse(await read('exams.json'));
      if (parsed.success && parsed.data.student === id && parsed.data.room === settings?.room) config = parsed.data;
    }
    const labels = new Set();
    for (const {class_id, ref, body} of entries) {
      const goal = config?.room === class_id && config.goals.find(g => g.ref === ref);
      if (goal && !goal.visible) continue;
      const label = body.format === 'specialized' ? 'Thi chuyên Tin' :
        body.format === 'competition' ? 'Thi HSG tỉnh' : body.exam;
      labels.add([label, body.school].filter(Boolean).join(' · '));
    }
    plans.get(id).goal = [...labels].join(' / ');
  }
}
const titles = {
  enroll: 'Thêm vào lớp',
  transfer: 'Chuyển lớp',
  pause: 'Tạm dừng',
  resume: 'Học lại',
  leave: 'Nghỉ học',
  finish: 'Hoàn thành',
};
async function install(db) {
  await db.exec('reset role');
  if ((await rows(db, "select to_regclass('csat_internal.student_cards') installed"))[0].installed) return;
  await db.exec(`begin;
 create table csat_internal.student_cards(student uuid primary key, extra jsonb not null default '{}');
 create table csat_internal.student_notes(id uuid primary key, student uuid not null, body text, category text, pinned boolean,
   reminder date, handoff uuid, actor uuid, revision int not null default 1, updated timestamptz default now());
 create table csat_internal.student_events(id bigint generated always as identity primary key, student uuid, actor uuid,
    action text, detail jsonb, stamp timestamptz default clock_timestamp());
 create table csat_internal.student_departures(enrollment uuid primary key, student uuid, room uuid, day date, kind text,
   expected date, keep boolean, reason text, old_fee numeric, resolved date, resolution text);
 create table csat_internal.student_jobs(id uuid primary key, student uuid, due date, payload jsonb, error text);
 revoke all on csat_internal.student_cards,csat_internal.student_notes,csat_internal.student_events,
   csat_internal.student_departures,csat_internal.student_jobs from public,anon,authenticated,service_role;
 -- A class exit is effective before that day's unmarked sessions. Never erase a recorded attendance.
 alter function csat_internal.session_roster(uuid) rename to base_student_roster;
 create function csat_internal.session_roster(sid uuid) returns table(student_id uuid)
 language sql stable security definer set search_path='' as $$
 select r.student_id from csat_internal.base_student_roster(sid) r join public.sessions s on s.session_id=sid
 where s.billing_period is not null or exists(select from public.session_attendance a where a.session_id=sid and a.student_id=r.student_id)
 or not exists(select from csat_internal.student_departures x where x.room=s.class_id and x.student=r.student_id and x.day<=s.date
   and not exists(select from public.class_enrollments e where e.student_id=x.student and e.class_id=x.room
      and not exists(select from csat_internal.student_departures d where d.enrollment=e.enrollment_id and d.day<=s.date)
      and e.enrollment_id<>x.enrollment and e.joined_on>=x.day and e.joined_on<=s.date and (e.left_on is null or e.left_on>=s.date)))
 $$;
 revoke all on function csat_internal.session_roster(uuid) from public,anon,authenticated,service_role;
 alter view csat_internal.oj_edges rename to base_student_edges;
 create view csat_internal.oj_edges as select * from csat_internal.base_student_edges
 union select x.room,x.student,'student' from csat_internal.student_departures x
 where x.kind='pause' and x.keep and x.resolved is null;
 alter view csat_internal.oj_directory rename to base_student_directory;
 create view csat_internal.oj_directory as select d.owner,d.kind,d.name,d.active or
 (d.kind='student' and exists(select from csat_internal.student_departures x join public.students s on s.student_id=x.student
 -- Removing class membership must not revoke an existing personal link.
 where x.student=d.owner and x.kind='pause' and x.resolved is null
 and exists(select from csat_internal.oj_bindings b where b.kind='student' and b.owner=x.student) and s.status='Tạm dừng' and not s.is_deleted)) active
 from csat_internal.base_student_directory d;
 revoke all on csat_internal.oj_edges,csat_internal.oj_directory from public,anon,authenticated,service_role;
 create function csat_internal.enforce_student_hold() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if exists(select from csat_internal.student_departures where student=new.student_id and room=new.class_id and kind='pause' and resolved is null)
 then raise exception 'Hãy xác nhận Học lại trong hồ sơ học sinh trước.' using errcode='22023'; end if;
 return new;
 end $$;
 create trigger enforce_student_hold before insert on public.class_enrollments for each row execute function csat_internal.enforce_student_hold();
 -- When a local server is offline on the effective day, insert the original date once.
 -- Fee records stay immutable after insertion.
 create function csat_internal.student_fee_start() returns trigger language plpgsql set search_path='' as $$
 begin
 if nullif(current_setting('csat.student_due',true),'') is not null then
   new.effective_from:=current_setting('csat.student_due')::date;
 end if;
 return new;
 end $$;
 create trigger student_fee_start before insert on public.student_fee_history for each row execute function csat_internal.student_fee_start();
 revoke all on function csat_internal.enforce_student_hold(),csat_internal.student_fee_start() from public,anon,authenticated,service_role;
 commit;`);
}
// The judge supplies the full problem list. Keep per-student exceptions on the assigned group only.
function scopeHomework(sessions, problems, settings, targets) {
  for (const {student, room, batches} of settings) {
    for (const s of sessions) {
      if (s.room !== room) continue;
      for (const group of s.groups) {
        const id = group.contest_id;
        if (group.category !== 'homework' || !problems[id]?.length) continue;
        const batch = batches?.find(b => b.contests.includes(id));
        if (!batch) continue;
        const minimum = targets[[room, s.id, 'homework', id].join(':')];
        const required = problems[id].filter(p => !batch.exempt?.includes(p) && (minimum || !batch.optional?.includes(p)));
        if (required.length !== problems[id].length) (group.required ??= {})[student] = required;
      }
    }
  }
}
async function students({ db, as, value, save, access, actor, excluded, cfg, oj, homeworkSettings, readTargets }) {
  await install(db);
  const log = (tx, student, action, data) =>
    tx.query('insert into csat_internal.student_events(student,actor,action,detail) values($1,$2,$3,$4)', [
      student,
      actor,
      action,
      JSON.stringify(data),
    ]);
  const today = async (tx) => (await rows(tx, 'select ' + sqlToday + '::text as "day"'))[0].day;
  async function snapshot(tx = db, profileId = null) {
    await tx.exec('reset role');
    const day = await today(tx);
    const list = (
      await rows(
        tx,
        `select s.student_id id,s.name,s.status,s.province,s.date_of_birth::text dob,s.student_contact contact,
    coalesce(p.phone,s.parent_number) phone,coalesce(p.display_name,s.parent_name) parent,s.parent_link,s.notes,s.revision,
    s.parent_opt_out,p.parent_id,p.active parent_active,(select i.state from parent_identity_links i where i.parent_id=p.parent_id) parent_google,
    b.label username,a.profile_id::int profile,(coalesce(x.extra,'{}') - 'grade') || jsonb_build_object('grade',coalesce('Khối '||csat_internal.student_grade(s.date_of_birth)::text,'')) extra
    from students s left join csat_internal.student_cards x on x.student=s.student_id
    left join parent_student_links l using(student_id) left join parent_accounts p using(parent_id)
    left join csat_internal.oj_bindings b on b.owner=s.student_id and b.kind='student' and b.instance=$1
    left join student_oj_accounts a on a.student_id=s.student_id and a.state='active' and a.instance_id=$1
    where s.is_deleted is not true order by s.name,s.student_id`,
        [cfg.instance],
      )
    ).filter((s) => !excluded.has(s.id));
    const person = profileId && list.find((s) => s.id === profileId);
    if (profileId && !person) fail('Không tìm thấy học sinh.');
    const ids = person ? [person.id] : list.map((s) => s.id);
    const classes = (
      await rows(
        tx,
        `select c.class_id id,c.name,c.status,c.teaching_format "teachingFormat",c.class_type "classType",c.program_code program,c.start_date::text as "start",c.end_date::text finish,t.name tutor,t.tutor_id "tutorId",
    (select slots from csat_internal.class_week where room=c.class_id) as "fixedWeek", b.label org from classes c left join tutors t on t.tutor_id=csat_internal.tutor_on(c.class_id,${sqlToday})
    left join csat_internal.oj_bindings b on b.owner=c.class_id and b.kind='class' order by c.name`,
      )
    ).filter((c) => !excluded.has(c.id));
    const enrollments = await rows(
      tx,
      `select e.enrollment_id id,e.student_id student,e.class_id room,e.joined_on::text as "start",e.left_on::text finish,
    coalesce(x.old_fee,csat_internal.tuition_on(e.class_id,e.student_id,coalesce(x.day,e.left_on,${sqlToday})))::float fee,x.day::text as "day",x.kind,x.expected::text expected,x.keep,x.reason,x.resolved::text resolved,x.resolution
    from class_enrollments e left join csat_internal.student_departures x on x.enrollment=e.enrollment_id
    where e.student_id=any($1::uuid[]) order by e.observed_at desc,e.enrollment_id`,
      [ids],
    );
    await studyPlans(tx, person ? [person] : list, classes, enrollments, day);
    const sessions = person
      ? []
      : await rows(
          tx,
          `select s.session_id id,s.class_id room,s.date::text as "day",left(s.start_time::text,5) as "start",left(s.end_time::text,5) finish,
    s.status,s.billing_period is not null locked,csat_internal.oj_groups(s.session_id) groups,
    array(select r.student_id from csat_internal.session_roster(s.session_id) r where r.student_id=any($1::uuid[]) order by r.student_id) roster
    from sessions s where s.class_id=any($2::uuid[]) and s.status<>'cancelled' order by s.date desc,s.start_time desc,s.session_id`,
          [ids, classes.map((c) => c.id)],
        );
    const attendance = await rows(
      tx,
      `select a.student_id student,a.session_id session,s.date::text as "day",s.class_id room,a.status,a.absence_reason absence,
    a.tuition_fee_snapshot::float fee,csat_internal.billable(a.status,a.absence_reason,s.charge_unexcused) billable,a.notes,s.billing_period is not null locked
    from csat_internal.effective_attendance a join sessions s using(session_id) where a.student_id=any($1::uuid[]) order by s.date desc,s.start_time desc,a.session_id`,
      [ids],
    );
    const other = person
      ? []
      : await rows(
          tx,
          `select m.student_id student,c.class_id room,c.contest_id::int contest_id,m.available_from::text as "day"
     from csat_internal.other_members m join csat_internal.other_contests c using(link_id)
     where m.student_id=any($1::uuid[]) and c.class_id=any($2::uuid[])`,
          [ids, classes.map((c) => c.id)],
        );
    const payments = await rows(
      tx,
      `select payment_id id,student_id student,class_id room,billing_period period,
    coalesce((select start_date from billing_periods b where b.label=payments.billing_period),created_at::date)::text as "day",status,
    (amount+coalesce((select sum(x.tuition_delta) from billing_adjustments x where x.payment_id=payments.payment_id),0))::float amount,
    csat_internal.payment_balance(payment_id)::float balance from payments where student_id=any($1::uuid[]) order by created_at desc,payment_id`,
      [ids],
    );
    const jobs = await rows(
      tx,
      'select id,student,due::text as "day",payload,error from csat_internal.student_jobs where student=any($1::uuid[]) order by due,id',
      [ids],
    );
    const reminders = await rows(
      tx,
      'select student,reminder::text as "day" from csat_internal.student_notes where reminder is not null and student=any($1::uuid[]) order by reminder',
      [ids],
    );
    return {
      day,
      list: person
        ? list.filter((s) => s.id === person.id || (person.parent_id && s.parent_id === person.parent_id))
        : list,
      other,
      classes,
      enrollments,
      sessions,
      attendance,
      payments,
      jobs,
      reminders,
    };
  }
  const held = (e) => e.kind === 'pause' && !e.resolved;
  const open = (e) => !e.finish || held(e);
  async function preview(tx, input, scheduled = false) {
    const state = await snapshot(tx);
    const { day, list, classes, enrollments, sessions, attendance, payments, jobs } = state;
    const { kind, student, target, source, date, fee, reason, expected, keep } = input;
    const person = list.find((s) => s.id === student);
    if (
      !person ||
      !Object.hasOwn(titles, kind) ||
      !validDate(date) ||
      (!scheduled && date < day) ||
      !reason?.trim() ||
      reason.length > 500
    )
      fail('Kiểm tra hồ sơ, ngày hiệu lực và lý do.');
    const own = enrollments.filter((e) => e.student === student && open(e));
    const all = kind === 'leave' && source === 'all';
    const exits = kind === 'enroll' ? [] : own.filter((e) => all || e.id === source);
    const join = ['enroll', 'transfer', 'resume'].includes(kind);
    const dest = join ? classes.find((c) => c.id === target) : null;
    if (exits.some((e) => e.start && e.start > date)) fail('Chọn ngày hiệu lực từ khi ghi danh bắt đầu.');
    if (kind !== 'enroll' && !exits.length) fail('Ghi danh đã thay đổi.');
    if (
      (kind === 'resume' && !held(exits[0])) ||
      (['pause', 'transfer', 'finish'].includes(kind) && held(exits[0]))
    )
      fail('Kiểm tra trạng thái tạm dừng.');
    if (kind === 'pause' && (!validDate(expected) || expected <= date || typeof keep !== 'boolean'))
      fail('Ngày dự kiến học lại phải sau ngày tạm dừng.');
    if (join) {
      if (!dest || dest.status !== 'active' || dest.start > date || (dest.finish && dest.finish < date))
        fail('Lớp đích không hoạt động vào ngày đã chọn.');
      if (await value(tx, "select to_regclass('csat_internal.end_plans')") &&
          await value(tx, 'select exists(select from csat_internal.end_plans where room=$1 and due<=$2)', [target,date]))
        fail('Ngày ghi danh phải trước ngày đã hẹn kết thúc lớp.');
      if (dest.teachingFormat === 'individual' && enrollments.some(e =>
        e.room === target && e.student !== student && !e.finish))
        fail('Lớp 1–1 đã có học sinh.');
      if (dest.teachingFormat === 'individual' && !scheduled &&
          jobs.some(j => !j.error && j.student !== student && j.payload.target === target))
        fail('Lớp 1–1 đã có học sinh đặt lịch ghi danh.');
      if (!Number.isSafeInteger(fee) || fee < 0 || fee >= 100000000)
        fail('Học phí phải từ 0 đến dưới 100 triệu đồng.');
      if (own.some((e) => e.room === target && !(kind === 'resume' && e.id === source)))
        fail('Học sinh đã có ghi danh hoặc tạm dừng tại lớp này.');
    }
    if (
      jobs.some(
        (j) =>
          j.student === student &&
          (!scheduled || j.id !== input.jobId) &&
          (all ||
            j.payload.source === 'all' ||
            (source && j.payload.source === source) ||
            (join && j.payload.target === target)),
      )
    )
      fail('Có lịch thay đổi đang chờ. Hãy xử lý hoặc hủy lịch đó trước.');
    const exiting = exits.map((x) => x.room);
    const future = sessions.filter((s) => s.day >= date);
    const affected = future.filter((s) => exiting.includes(s.room) && s.roster.includes(student));
    const { fixed, invited } = join
      ? await require('./legacy-lessons.cjs').enrollmentExceptions(tx, student, date)
      : { fixed: new Set(), invited: new Set() };
    const added = dest ? future.filter(s => s.room === target && !fixed.has(s.id)) : [];
    if (
      [...affected, ...added].some(
        (s) =>
          s.locked ||
          s.status === 'completed' ||
          attendance.some((a) => a.student === student && a.session === s.id),
      )
    )
      fail('Đã có buổi học, điểm danh hoặc kỳ chốt trong khoảng này. Hãy chọn ngày sau buổi đó.');
    const pending = jobs.filter(j => j.student === student && !j.error && j.id !== input.jobId);
    const occupied = added.length ? future.filter(s => {
      if (s.room === target) return false;
      if (invited.has(s.id)) return true;
      if (fixed.has(s.id) || exiting.includes(s.room)) return false;
      let attending = s.roster.includes(student);
      for (const {day, payload} of pending) {
        if (day > s.day) continue;
        if (payload.source === 'all' || own.some(e => e.id === payload.source && e.room === s.room)) attending = false;
        if (payload.target === s.room) attending = true;
      }
      return attending;
    }) : [];
    const conflicts = added.flatMap(a => occupied
      .filter(b => b.day === a.day && b.start < a.finish && b.finish > a.start)
      .map(b => ({ day: a.day, time: a.start, room: b.room, other: b.start })));
    const unpaid = payments.filter(
      (p) =>
        p.student === student &&
        p.status !== 'paid' &&
        p.balance > 0 &&
        (!exits.length || exiting.includes(p.room)),
    );
    const unbilled = attendance.filter(
      (a) => a.student === student && a.billable && !a.locked && exiting.includes(a.room) && a.day < date,
    );
    const clean = {
      kind,
      student,
      source: kind === 'enroll' ? null : source,
      date,
      reason: reason.trim(),
      target: dest?.id || null,
      fee: join ? fee : null,
      expected: kind === 'pause' ? expected : null,
      keep: kind === 'pause' && keep === true,
    };
    const rooms = classes.filter((c) => exiting.includes(c.id) || dest?.id === c.id);
    const view = { clean, person, exits, rooms, affected, added, conflicts, unpaid, unbilled };
    return { ...view, token: hash(view) };
  }
  async function apply(tx, v) {
    const { clean, exits } = v;
    const { kind, student, date, reason, target, fee } = clean;
    if (v.conflicts.length) fail('Trùng lịch với lớp khác. Chọn lớp hoặc ngày khác.');
    const manage = async (action, room) => {
      await as(tx, 'admin');
      await tx.query('select manage_class($1,$2,$3,$4)', [
        action,
        room,
        JSON.stringify({ student_id: student, reason, tuition_fee_per_session: fee }),
        randomUUID(),
      ]);
      await tx.exec('reset role');
    };
    for (const e of exits) {
      if (held(e)) {
        await tx.query(
          'update csat_internal.student_departures set resolved=$2,resolution=$3 where enrollment=$1',
          [e.id, date, kind],
        );
      } else {
        await manage('drop_student', e.room);
        await tx.query(
          'update class_enrollments set left_on=greatest(joined_on,$2::date-1) where enrollment_id=$1',
          [e.id, date],
        );
        await tx.query(
          'insert into csat_internal.student_departures(enrollment,student,room,day,kind,expected,keep,reason,old_fee) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [e.id, student, e.room, date, kind, clean.expected, clean.keep, reason, e.fee],
        );
      }
    }
    if (target) {
      const overdue = date < (await today(tx));
      if (overdue) await tx.query("select set_config('csat.student_due',$1,true)", [date]);
      await manage('enroll', target);
      if (overdue) {
        await tx.query(
          'update class_enrollments set joined_on=$3 where class_id=$1 and student_id=$2 and left_on is null',
          [target, student, date],
        );
        await tx.query("select set_config('csat.student_due','',true)");
      }
    }
    await tx.query(
      `update students set revision=revision+1,status=case
     when exists(select from class_enrollments e where e.student_id=$1 and e.left_on is null) then 'Đang học'
     when exists(select from csat_internal.student_departures where student=$1 and kind='pause' and resolved is null) then 'Tạm dừng'
     when $2='finish' then 'Hoàn thành' else 'Đã nghỉ' end where student_id=$1`,
      [student, kind],
    );
    await log(tx, student, titles[kind], {
      ...clean,
      from: exits.map((e) => e.room),
      oldFees: exits.map((e) => e.fee),
    });
  }
  async function due() {
    await db.exec('reset role');
    const items = await rows(
      db,
      `select * from csat_internal.student_jobs where due<=${sqlToday} and error is null order by due,id`,
    );
    for (const j of items) {
      try {
        await db.transaction(async (tx) => {
          const v = await preview(tx, { ...j.payload, jobId: j.id }, true);
          if (hash(v.exits.map((e) => e.id).sort()) !== j.payload.expectedIds)
            fail('Danh sách lớp đã thay đổi.');
          await apply(tx, v);
          await tx.query('delete from csat_internal.student_jobs where id=$1', [j.id]);
        });
      } catch (e) {
        const message = e.public ? e.message : 'Chưa thực hiện được. Kiểm tra lại dữ liệu lớp.';
        await db.query('update csat_internal.student_jobs set error=$2 where id=$1', [j.id, message]);
        await log(db, j.student, 'Lịch thay đổi bị chặn', { message });
      }
    }
    if (items.length) {
      await save(db);
      await access.tick(true, actor);
    }
  }
  const reviewHistory = `(select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'author',case when e.admin then 'Admin' else coalesce(t.name,'Gia sư') end,
       'stamp',e.stamp,'before',e.previous,'after',e.current_text) order by e.id desc),'[]')
       from csat_internal.period_review_edits e left join tutors t on t.auth_uid=e.author where e.review_id=r.review_id)`;
  async function detail(student) {
    const notes = await rows(
      db,
      'select *,reminder::text as "day" from csat_internal.student_notes where student=$1 order by pinned desc,updated desc',
      [student],
    );
    const history = await rows(
      db,
      'select action,detail,stamp,actor from csat_internal.student_events where student=$1 order by id desc',
      [student],
    );
    const changes = await rows(
      db,
      "select event action,detail,recorded_at stamp,actor from csat_internal.oj_access_log where detail->>'owner'=$1 or detail->>'student'=$1",
      [student],
    );
    const reviews = await rows(
      db,
      `select review_id id,updated_at::text version,learning_attitude attitude,logical_thinking logic,
     ${reviewHistory} history,
     class_id room,month_year,coalesce(period_start,case when review_period='month' and month_year ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then (month_year||'-01')::date end,created_at::date)::text as "day",review_status status,review_period period,
     summary_done done,summary_blocker blocker,summary_next next,general_assessment summary from student_reviews r where student_id=$1 order by created_at desc`,
      [student],
    );
    return {
      notes,
      history: [...history, ...changes.filter((c) => c.action !== 'student')]
        .sort((a, b) => new Date(b.stamp) - new Date(a.stamp))
        .map((e) => ({
          ...e,
          author: e.actor === actor ? 'Quản trị mẫu' : e.actor ? 'Quản trị viên' : 'Hệ thống',
        })),
      reviews,
    };
  }
  async function read(student) {
    const state = await snapshot(db, student);
    const rights = await access.admin?.({ op: 'read' }, actor);
    if (rights) {
      const bindings = new Map(rights.rows.map((r) => [r.owner, r.id]));
      for (const s of state.list) {
        const edges = rights.edges.filter((e) => e.person === s.id);
        s.missing = edges
          .filter(
            (e) =>
              !rights.effective?.some(
                ([o, p, k]) => o === bindings.get(e.org) && p === bindings.get(s.id) && k === 'members',
              ),
          )
          .map((e) => e.org);
        s.pending = rights.pending;
        s.issue = rights.result?.[s.id]?.issue;
        if (!s.profile && bindings.get(s.id) && !s.issue) s.issue = 'unavailable';
      }
    }
    // The profile needs account permissions only. Directory exports still use judge results.
    if (student) return { ...state, ...(await detail(student)), judge: null };
    const users = state.list.filter((s) => s.profile).map((s) => s.profile);
    const contests = [
      ...new Set([
        ...state.sessions.flatMap((s) => s.groups.map((g) => g.contest_id)),
        ...state.other.map((c) => c.contest_id),
      ]),
    ];
    let judge = null;
    try {
      const response = await fetch(oj + '/api/csat/v2/connections/student-results/', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: {
          'X-CSAT-Portal-Key': cfg.manage,
          'X-CSAT-OJ-Instance': cfg.instance,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ op: 'studentResults', users, contests }),
      });
      const r = await response.json();
      if (response.ok && r.instance === cfg.instance) judge = r.data;
    } catch {
      /* Unavailable is not a zero score. */
    }
    if (judge && homeworkSettings) scopeHomework(state.sessions, judge.problems, homeworkSettings(), readTargets());
    return { ...state, judge };
  }
  async function write(tx, data) {
    await tx.exec('reset role');
    const { op, student } = data;
    if (op === 'change') {
      const v = await preview(tx, data.input);
      if (!data.confirm || v.token !== data.confirm) fail('Dữ liệu đã thay đổi. Vui lòng xem lại.');
      if (v.conflicts.length) fail('Lịch bị trùng.');
      if (v.clean.date > (await today(tx))) {
        await tx.query('insert into csat_internal.student_jobs(id,student,due,payload) values($1,$2,$3,$4)', [
          randomUUID(),
          v.clean.student,
          v.clean.date,
          JSON.stringify({ ...v.clean, expectedIds: hash(v.exits.map((e) => e.id).sort()) }),
        ]);
        await log(tx, v.clean.student, 'Đặt lịch · ' + titles[v.clean.kind], v.clean);
      } else await apply(tx, v);
      return v.clean.student;
    }
    if (op === 'bulk') {
      const ids = Object.keys(data.versions);
      if (!ids.length || ids.some((id) => excluded.has(id))) fail('Chọn học sinh.');
      const keys = ['school'];
      const fields = Object.fromEntries(
        keys.filter((k) => data.fields[k]?.trim()).map((k) => [k, data.fields[k].trim().slice(0, 150)]),
      );
      if (!Object.keys(fields).length) fail('Chưa nhập thông tin chung.');
      for (const sid of ids) {
        const r = await rows(
          tx,
          'update students set revision=revision+1 where student_id=$1 and revision=$2 and is_deleted is not true returning student_id',
          [sid, data.versions[sid]],
        );
        if (!r.length) fail('Hồ sơ đã thay đổi, tải lại danh sách.');
        await tx.query(
          'insert into csat_internal.student_cards(student,extra) values($1,$2) on conflict(student) do update set extra=csat_internal.student_cards.extra||excluded.extra',
          [sid, JSON.stringify(fields)],
        );
        await log(tx, sid, 'Cập nhật hàng loạt', fields);
      }
      return null;
    }
    const [current] = student
      ? await rows(tx, 'select * from students where student_id=$1 and is_deleted is not true', [student])
      : [];
    if (student && (excluded.has(student) || !current)) fail('Không tìm thấy hồ sơ.');
    if (op === 'profile') {
      const readField = (k) => String(data.fields[k] || '').trim();
      const base = Object.fromEntries(
        [
          'name',
          'province',
          'student_contact',
          'date_of_birth',
          'parent_number',
          'parent_name',
          'parent_link',
          'notes',
        ].map((k) => [k, readField(k) || null]),
      );
      const extra = Object.fromEntries(
        ['school'].map((k) => [k, readField(k).slice(0, 1000)]),
      );
      if (student) {
        const [parent] = await rows(
          tx,
          'select p.phone,p.display_name from parent_student_links l join parent_accounts p using(parent_id) where l.student_id=$1',
          [student],
        );
        if (parent) {
          base.parent_name = parent.display_name;
          base.parent_number = parent.phone;
        }
      }
      if(!student&&data.family?.parentId&&base.date_of_birth){
        const duplicate=await value(tx,`select exists(select 1 from students s join parent_student_links l using(student_id)
          where l.parent_id=$1 and lower(trim(s.name))=lower(trim($2)) and s.date_of_birth=$3)`,
          [data.family.parentId,base.name,base.date_of_birth]);
        if(duplicate)fail('Học sinh đã có trong hồ sơ phụ huynh.');
      }
      if (data.family !== undefined) base.family = data.family;
      if (data.fields.status !== undefined) {
        const status = data.fields.status;
        if (!['Đang học', 'Đã nghỉ', 'Tạm dừng', 'Hoàn thành'].includes(status))
          fail('Trạng thái học viên không hợp lệ.');
        base.status = status;
      }
      if (!base.name) fail('Cần nhập họ tên.');
      await as(tx, 'admin');
      const result = await value(tx, 'select admin_save_student($1,$2,$3)', [
        student || null,
        JSON.stringify(base),
        data.revision ?? null,
      ]);
      await tx.exec('reset role');
      await tx.query(
        'insert into csat_internal.student_cards(student,extra) values($1,$2) on conflict(student) do update set extra=csat_internal.student_cards.extra||excluded.extra',
        [result.student_id, JSON.stringify(extra)],
      );
      const { family, ...profile } = base;
      await log(tx, result.student_id, current ? 'Sửa hồ sơ' : 'Thêm hồ sơ', {
        ...profile, ...extra, ...(family ? { parent_number: result.parent_number, parent_name: result.parent_name,
          parent_link: result.parent_link, parent_opt_out: result.parent_opt_out } : {})
      });
      return result.student_id;
    }
    if (!current) fail('Cần chọn học sinh.');
    if (op === 'cancel') {
      const r = await rows(
        tx,
        'delete from csat_internal.student_jobs where id=$1 and student=$2 returning payload',
        [data.id, student],
      );
      if (!r.length) fail('Lịch đã thay đổi.');
      await log(tx, student, 'Hủy lịch', r[0].payload);
    } else if (op === 'note') {
      const { id, body, category, pinned, reminder, handoff, revision } = data.note;
      if (
        !body?.trim() ||
        body.length > 4000 ||
        !['Học tập', 'Lịch học', 'Học phí', 'Phụ huynh', 'Bàn giao'].includes(category) ||
        (reminder && !validDate(reminder))
      )
        fail('Kiểm tra nội dung và ngày nhắc.');
      if (
        handoff &&
        (category !== 'Bàn giao' ||
          !(
            await rows(
              tx,
              "select 1 from class_students where student_id=$1 and class_id=$2 and status='active'",
              [student, handoff],
            )
          ).length)
      )
        fail('Chỉ bàn giao cho lớp đang học.');
      const args = [
        id || randomUUID(),
        student,
        body.trim(),
        category,
        !!pinned,
        reminder || null,
        handoff || null,
        actor,
      ];
      if (id) {
        const changed = await rows(
          tx,
          'update csat_internal.student_notes set body=$3,category=$4,pinned=$5,reminder=$6,handoff=$7,actor=$8,updated=now(),revision=revision+1 where id=$1 and student=$2 and revision=$9 returning id',
          [...args, revision],
        );
        if (!changed.length) fail('Ghi chú đã được chỉnh sửa. Hãy tải lại.');
      } else
        await tx.query(
          'insert into csat_internal.student_notes(id,student,body,category,pinned,reminder,handoff,actor) values($1,$2,$3,$4,$5,$6,$7,$8)',
          args,
        );
      await log(tx, student, id ? 'Sửa ghi chú' : 'Thêm ghi chú', {
        id: args[0],
        body,
        category,
        pinned,
        reminder,
        handoff,
      });
    } else fail('Thao tác không hợp lệ.');
    return student;
  }
  async function handle(data) {
    if (data.op === 'review-info') {
      if (excluded.has(data.student) || excluded.has(data.room)) fail('Không tìm thấy nhận xét.');
      await db.exec('reset role');
      const [info] = await rows(db, `
        select r.updated_at::text version, ${reviewHistory} history,
          t.tutor_id current_id, t.name current_name, c.name class_name,
          coalesce(t.status='active' and t.is_deleted is not true and cs.status='active'
            and r.tutor_id is distinct from t.tutor_id and r.review_status='draft',false) transferable
        from student_reviews r join classes c using(class_id)
        left join tutors t on t.tutor_id=csat_internal.tutor_on(c.class_id,${sqlToday})
        left join class_students cs on cs.student_id=r.student_id and cs.class_id=c.class_id
        where r.review_id=$1 and r.student_id=$2 and r.class_id=$3 and r.month_year=$4
          and r.review_period='month' and r.updated_at=$5`,
        [data.id, data.student, data.room, data.month, data.version]);
      if (!info) fail('Nhận xét đã thay đổi. Hãy tải lại để xem bản mới.');
      return info;
    }
    if (data.op === 'review') {
      if (!Array.isArray(data.text) || data.text.length !== 6 || !data.text.every(x => typeof x === 'string') || excluded.has(data.student))
        fail('Kiểm tra lại nhận xét.');
      await as(db,'admin');
      try {
        await db.query('select admin_edit_period_review($1,$2,$3,$4)',[data.student,data.id,data.version,data.text.map(x=>x.trim())]);
      } finally { await db.exec('reset role'); }
      await save(db);
      return {ok:true};
    }
    if (data.op === 'read') return read(data.student);
    if (data.op === 'preview') return preview(db, data.input);
    const student = await db.transaction((tx) => write(tx, data));
    await save(db);
    if (data.op === 'profile' || (data.op === 'change' && data.input.date <= (await today(db)))) {
      await access.record(actor, 'student', { owner: student, action: data.input?.kind || 'profile' });
      await access.tick(true, actor);
    }
    return { ok: true, student };
  }
  async function handoff(student) {
    await as(db, 'tutor');
    const tutor = await value(db, 'select current_tutor_id()');
    await db.exec('reset role');
    return rows(
      db,
      `select n.body,n.updated,c.name from csat_internal.student_notes n join classes c on c.class_id=n.handoff
    join class_students s on s.class_id=c.class_id and s.student_id=n.student where n.student=$1 and s.status='active' and c.status='active'
    and csat_internal.tutor_on(c.class_id,${sqlToday})=$2 order by n.updated desc`,
      [student, tutor],
    );
  }
  return { handle, handoff, due, snapshot };
}
module.exports = { students, scopeHomework };
