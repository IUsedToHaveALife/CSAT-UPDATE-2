const { lessonRoster } = require('./roster.cjs');
const { available, matches, selected, templates } = require('../../lib/tutor-week.ts');
// Local-only. All reads and writes share the QA Portal's serialized database queue.
const { createHash, randomUUID } = require('node:crypto');
const rows = async (tx, sql, params = []) => (await tx.query(sql, params)).rows;
const hash = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex');
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { public: true });
}
const clock = "(now() at time zone 'Asia/Ho_Chi_Minh')";
const validDay = (x) =>
  typeof x === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x;
const next = (d, n = 1) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const weekday = (d) => new Date(d).getUTCDay();
const hm = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const slot = (s) => hm(s.start) && hm(s.finish) && s.start < s.finish;
const overlap = (x, y) => x.day === y.day && x.start < y.finish && y.start < x.finish;
const titles = {
  card: 'Hồ sơ gia sư',
  transfer: 'Đổi gia sư phụ trách',
  extend: 'Gia hạn',
  close: 'Kết thúc lớp',
  cancel: 'Hủy lịch kết thúc',
  mark: 'Điểm danh',
};
async function teaching({ db, as, value, students, access, actor, save, excluded }) {
  await db.exec('reset role');
  if (!(await value(db, "select to_regclass('csat_internal.teaching_events')")))
    await db.exec(`
 begin;
 create table csat_internal.teaching_events(id bigint generated always as identity primary key,room uuid,tutor uuid,kind text,detail jsonb,actor uuid,stamp timestamptz default clock_timestamp());
 create table csat_internal.end_plans(room uuid primary key,due date,reason text,error text);
 revoke all on csat_internal.teaching_events,csat_internal.end_plans from public,anon,authenticated,service_role;
 commit;`);
  const record = (tx, room, tutor, kind, detail, who = actor) =>
    tx.query(
      'insert into csat_internal.teaching_events(room,tutor,kind,detail,actor) values($1,$2,$3,$4,$5)',
      [room, tutor, kind, JSON.stringify(detail), who],
    );
  async function inspect(tx = db, full = false) {
    const base = full ? await students.handle({ op: 'read' }) : await students.snapshot(tx);
    await tx.exec('reset role');
    const ids = base.classes.map((x) => x.id);
    const time = await value(tx, 'select to_char(' + clock + ",'HH24:MI')");
    const tutors = (
      await rows(
        tx,
        `select csat_internal.tutor_busy(t.tutor_id) busy,t.tutor_id id,t.name,t.email,t.status,t.auth_uid is not null connected,b.label username,
       coalesce(x.body,'{}')||jsonb_build_object('phone',x.phone,'revision',coalesce(x.revision,0)) card,p.university from tutors t
       left join csat_internal.tutor_work x on x.tutor=t.tutor_id left join tutor_public_profiles p using(tutor_id)
       left join csat_internal.oj_bindings b on b.kind='tutor' and b.owner=t.tutor_id
       where t.is_deleted is not true order by t.name,t.tutor_id`,
      )
    ).filter((t) => !excluded.has(t.id));
    const terms = await rows(
      tx,
      `select class_id room,tutor_id tutor,effective_from::text as "day",reason from class_tutor_history
     where class_id=any($1::uuid[]) order by effective_from desc,history_id desc`,
      [ids],
    );
    const rates = await rows(
      tx,
      `select class_id room,effective_from::text as "day",fee::float fee,reason from class_fee_history where class_id=any($1::uuid[]) order by effective_from desc,history_id desc`,
      [ids],
    );
    const stops = await rows(
      tx,
      'select room,due::text as "day",reason,error from csat_internal.end_plans order by room',
    );
    const tracking = full ? await rows(tx,
      `select h.class_id room,csat_internal.course_state(h)->'stats' pace from csat_internal.class_courses h
       where h.closed is null and h.class_id=any($1::uuid[])`,[ids]) : [];
    const classes = base.classes.map((c) => ({
      pace: tracking.find(x=>x.room===c.id)?.pace,
      ...c,
      lead: terms.find((a) => a.room === c.id && a.day <= base.day)?.tutor,
      stop: stops.find((x) => x.room === c.id),
    }));
    const sessions = await rows(
      tx,
      `select s.session_id id,s.class_id room,s.date::text as "day",left(s.start_time::text,5) as "start",left(s.end_time::text,5) finish,
     s.tutor_id_snapshot tutor,s.status,s.billing_period is not null locked,s.billing_period period,s.csat_fee_snapshot::float rate,
     s.charge_unexcused charge,s.planned_content content,s.cancellation_reason cancellation,
     case when s.status='cancelled' then array(select r.student_id from csat_internal.session_roster(s.session_id) r
       where r.student_id=any($2::uuid[]) order by r.student_id) end roster,
     (select l.published from learning_records l where l.session_id=s.session_id and l.kind='session' limit 1) published
     from sessions s
     where s.class_id=any($1::uuid[]) order by s.date,s.start_time,s.session_id`,
      [ids, base.list.map(p => p.id)],
    );
    const byId = new Map(base.sessions.map((s) => [s.id, s]));
    for (const s of sessions) {
      const data = byId.get(s.id);
      if (s.status === 'scheduled' && !s.locked) {
        s.tutor ??= terms.find((a) => a.room === s.room && a.day <= s.day)?.tutor;
        s.rate ??=
          rates.find((a) => a.room === s.room && a.day <= s.day)?.fee ??
          (await value(tx, 'select csat_internal.csat_on($1,$2)::float', [s.room, s.day]));
      }
      s.groups = data?.groups || [];
      s.roster = data?.roster || s.roster || [];
      s.over = s.day < base.day || (s.day === base.day && s.finish <= time);
      s.missing =
        s.status !== 'cancelled' &&
        s.over &&
        (s.status !== 'completed' ||
          s.roster.some((id) => !base.attendance.some((a) => a.student === id && a.session === s.id)));
    }
    await require('./legacy-lessons.cjs').loadConstraints(tx, sessions);
    const reviews = await rows(
      tx,
      `select review_id id,updated_at::text revision,tutor_id tutor,month_year as month,review_tags tags,session_id session,class_id room,student_id student,coalesce(period_start,created_at::date)::text as "day",review_status status,review_period period,
     summary_done done,summary_blocker blocker,summary_next as "next",general_assessment summary from student_reviews where class_id=any($1::uuid[]) order by created_at desc,review_id`,
      [ids],
    );
    const events = await rows(
      tx,
      `select room,tutor,kind,detail,stamp from csat_internal.teaching_events where kind <> 'Nhận xét buổi học' order by id desc`,
    );
    const history = full
      ? await rows(
          tx,
          `select entity_id::text id,entity_table entity,operation,occurred_at stamp,actor_role as role,
      coalesce(after_data->>'session_id',before_data->>'session_id') session from business_audit_events
      where entity_table in ('sessions','session_attendance','classes','class_enrollments','class_students') order by event_id desc`,
        )
      : [];
    const payouts = full
      ? await rows(
          tx,
          `select tutor_id tutor,paid_on::text as "day",amount::float amount,b.label period from csat_internal.tutor_payouts p join billing_periods b using(period_id) order by paid_on desc`,
        )
      : [];
    if (full) {
      await as(tx, 'admin');
      try {
        for (const t of tutors) t.salary = await value(tx, 'select admin_tutor_salary_history($1)', [t.id]);
      } finally {
        await tx.exec('reset role');
      }
    }
    return { ...base, time, tutors, terms, rates, classes, sessions, reviews, events, history, payouts,
    };
  }
  const teacherAt = (d, c, day) => d.terms.find((t) => t.room === c && t.day <= day)?.tutor;
  function verifyCard(x) {
    const a = x.card;
    check(
      a &&
        a.name?.trim() &&
        a.name.length <= 150 &&
        (typeof a.accepting === 'boolean' || a.accepting === null) &&
        Array.isArray(a.slots) &&
        a.slots.length <= templates.length,
      'Kiểm tra tên và lịch rảnh.',
    );
    for (const key of ['skills', 'programs', 'phone', 'email'])
      check(typeof a[key] === 'string' && a[key].length <= 400, 'Kiểm tra thông tin hồ sơ.');
    for (const s of a.slots)
      check(
        s && selected(templates, s),
        'Khung giờ không hợp lệ.',
      );
    a.email = a.email.trim();
    check(!a.email || require('zod').z.string().email().safeParse(a.email).success, 'Email không hợp lệ.');
  }
  function conflict(d, lesson) {
    const roster = lessonRoster(d, lesson);
    return d.sessions.find(other => {
      if (other.id === lesson.id || other.status === 'cancelled' || !overlap(lesson, other)) return false;
      if (other.room === lesson.room || other.tutor === lesson.tutor) return true;
      const attending = lessonRoster(d, other);
      return roster.some(id => attending.includes(id));
    });
  }
  // Single-session RPCs bypass the series preview. Recheck before the transaction commits.
  async function validateAdded(tx, room, slots) {
    await tx.exec('reset role');
    if (!await value(tx, 'select exists(select from csat_internal.student_jobs where error is null)')) return;
    const d = await inspect(tx);
    for (const s of d.sessions) {
      if (s.room !== room || s.status !== 'scheduled') continue;
      if (slots && !slots.some(a => a.date === s.day && a.start_time.slice(0,5) === s.start)) continue;
      check(!conflict(d, s), 'Trùng lịch học hoặc lịch ghi danh đang chờ.');
    }
  }
  async function plan(tx, input, automatic = false, teacher = null) {
    const d = await inspect(tx);
    const { kind, room, tutor, session, reason } = input;
    check(Object.hasOwn(titles, kind), 'Thao tác không hợp lệ.');
    check(
      typeof reason === 'string' && reason.trim() && reason.length <= 2000,
      'Hãy nhập lý do hợp lệ.',
    );
    const c = d.classes.find((c) => c.id === room),
      t = d.tutors.find((t) => t.id === tutor);
    const v = {
      kind,
      title: titles[kind],
      name: c?.name,
      org: c?.org,
      old: c?.tutor,
      oldTutorId: c?.lead,
      teacher: t?.name,
      reason,
      items: [],
      warnings: [],
      blocked: [],
      members: [],
      summary: [],
    };
    const team = d.enrollments.filter((e) => e.room === room && !e.finish);
    const name = (id) => d.list.find((p) => p.id === id)?.name || 'Học sinh';
    const lessons = d.sessions.filter((s) => s.room === room);
    const s = lessons.find((s) => s.id === session);
    const live = lessons.filter((s) => s.status !== 'cancelled');
    const open = (s) =>
      s.status === 'scheduled' && !s.locked && !d.attendance.some((a) => a.session === s.id) && !s.over;
    const warn = v.warnings,
      stop = v.blocked;
    const future = (x) => validDay(x) && x >= d.day;
    if(teacher&&kind==='mark'){
      check(c?.status==='active'&&c.lead===teacher&&s?.tutor===teacher,'Chỉ gia sư phụ trách được điểm danh.');
    }else if(teacher)check(kind==='extend'&&c?.lead===teacher&&!input.tutor&&!input.contests&&
      !input.count&&validDay(input.date)&&validDay(input.until)&&input.until<=next(input.date,93),
      'Chỉ được tạo lịch trong 93 ngày cho lớp đang phụ trách.');
    if (kind === 'card') {
      check(!tutor || t, 'Không tìm thấy gia sư.');
      verifyCard(input);
      if (input.publication || input.avatar) {
        check(!t && input.publication, 'Chỉ nhập hồ sơ này khi thêm gia sư.');
        const {profileSchema}=require('../../lib/tutor-profile.ts');
        const data=profileSchema.safeParse({...input.publication,revision:0,avatar_action:input.avatar?'replace':'keep'});
        check(data.success && !('work' in data.data), 'Kiểm tra thông tin hồ sơ và niên khóa.');
        if(input.avatar) {
          const match=typeof input.avatar==='string' && /^data:(image\/(?:jpeg|png|webp));base64,([a-zA-Z0-9+/]+=*)$/.exec(input.avatar);
          check(match,'Ảnh không hợp lệ.');
          const {normalizeTutorAvatar}=require('../../lib/tutor-avatar.ts');
          const file=new File([Buffer.from(match[2],'base64')],'avatar',{type:match[1]});
          try {
            const bytes=await normalizeTutorAvatar(file);
            Object.defineProperty(v,'avatarBytes',{value:bytes,enumerable:false});
          } catch(e) { check(false,e.message); }
        }
      }
      const email = input.card.email;
      const previous = t?.email || '';
      if (input.previousEmail !== undefined)
        check(input.previousEmail === previous, 'Email đã thay đổi. Tải lại hồ sơ.');
      if (email !== previous) {
        check(!t?.connected || email, 'Không thể xóa email đăng nhập Portal.');
        if (email)
          check(!(await value(tx, `select exists(
            select 1 from auth.users where lower(trim(email))=lower($1)
              and id is distinct from (select auth_uid from tutors where tutor_id=$2)
            union all select 1 from tutors where lower(trim(email))=lower($1)
              and tutor_id is distinct from $2
          )`, [email, tutor || null])), 'Email đã được sử dụng.');
        if (t?.connected) {
          const [account] = await rows(tx, `select id,email from auth.users
            where id=(select auth_uid from tutors where tutor_id=$1)
              and raw_app_meta_data->>'role'='tutor' for update`, [tutor]);
          check(account, 'Không tìm thấy tài khoản gia sư hợp lệ.');
          v.login = hash([account.id, account.email]);
          warn.push('Xác nhận sẽ cập nhật cả email đăng nhập Portal' +
            (account.email && account.email !== previous ? ' (hiện tại: ' + account.email + ')' : '') + '.');
        }
        v.emailChange = { from: previous, to: email };
        v.summary.push('Email: ' + (previous || 'Chưa có') + ' → ' + (email || 'Chưa có'));
      }
      v.teacher = input.card.name;
      v.summary.push(input.card.skills, input.card.programs, input.card.slots.length + ' khung giờ rảnh');
      if (!t) warn.push('Tạo hồ sơ mẫu local, không gửi thư hoặc cấp thông tin đăng nhập.');
    } else {
      check(c && (kind==='mark'||c.status === 'active'), 'Lớp không hoạt động.');
      if (kind === 'transfer') {
        check(t?.status === 'active' && t.connected, 'Chọn gia sư đang hoạt động và có tài khoản.');
        check(future(input.date), 'Ngày hiệu lực không hợp lệ.');
        v.oldTutorId = teacherAt(d, room, input.date);
        v.old = d.tutors.find((person) => person.id === v.oldTutorId)?.name;
        check(tutor !== v.oldTutorId, 'Gia sư đã phụ trách lớp này.');
        check(
          !d.terms.some((a) => a.room === room && a.day > input.date),
          'Đã có lịch đổi gia sư sau ngày này.',
        );
        check(
          input.date >= c.start && (!c.finish || input.date <= c.finish),
          'Ngày áp dụng ngoài thời hạn lớp.',
        );
        const affected = live.filter((x) => x.day >= input.date && x.status === 'scheduled');
        if (c.stop)
          check(
            input.date < c.stop.day && affected.every((a) => a.day < c.stop.day),
            'Xử lý lịch kết thúc lớp trước.',
          );
        check(affected.every(open), 'Có buổi đã khóa, đã điểm danh hoặc quá giờ.');
        if (!t.username || !c.org) warn.push('Chưa đủ liên kết để cấp quyền OJ. Kiểm tra mục CSATOJ.');
        if (t.card.accepting === false) warn.push('Gia sư đang tạm ngừng nhận lớp.');
        const free = available(t.card.slots, t.busy);
        if (affected.some((x) => !matches(free, { ...x, weekday: weekday(x.day) })))
          warn.push('Có buổi ngoài lịch rảnh của gia sư.');
        v.items = affected.map((x) => ({ ...x, tutor }));
        v.summary.push('Chuyển quyền phụ trách lớp từ ' + input.date);
        v.summary.push('Thù lao tính theo người thực dạy. Không thay đổi kỳ đã chốt.');
      } else if (kind === 'extend') {
        check(future(input.date), 'Chọn ngày từ hôm nay.');
        const slots = input.slots;
        check(
          Array.isArray(slots) && slots.length && (!teacher||slots.length<=21) && slots.every(slot),
          'Kiểm tra khung giờ.',
        );
        const add = (day, w) => {
          const tid = teacherAt(d, room, day);
          const rate = d.rates.find((a) => a.room === room && a.day <= day)?.fee ?? null;
          if (!tid || !d.tutors.some((t) => t.id === tid && t.status === 'active'))
            stop.push('Thiếu gia sư ngày ' + day);
          if (day === d.day && w.start <= d.time) stop.push('Giờ bắt đầu đã qua.');
          if (day < c.start)
            stop.push('Ngoài thời hạn lớp.');
          if (c.stop && c.stop.day <= day) stop.push('Lớp đã có lịch kết thúc.');
          v.items.push({ day, start: w.start, finish: w.finish, tutor: tid, rate });
        };
        const count = input.count;
        check(
          count
            ? Number.isInteger(count) && count > 0 && count <= 100
            : validDay(input.until) && input.until >= input.date && input.until <= next(input.date, 730),
          'Chọn từ 1–100 buổi hoặc ngày kết thúc trong 2 năm.',
        );
        check(
          slots.every((w) => Number.isInteger(w.weekday) && w.weekday >= 0 && w.weekday <= 6),
          'Chọn thứ trong tuần.',
        );
        for (let i = 0; i <= 730; i++) {
          const day = next(input.date, i);
          if (count ? v.items.length >= count : day > input.until) break;
          for (const w of slots
            .filter((w) => w.weekday === weekday(day))
            .sort((a, b) => a.start.localeCompare(b.start)))
            if (!count || v.items.length < count) add(day, w);
        }
        check(
          v.items.length && (!count || v.items.length <= 100) && (!count || v.items.length === count),
          'Không tạo được dải buổi học. Kiểm tra lịch và số buổi.',
        );
        const prices = await rows(
          tx,
          `select a.student, array_agg(distinct csat_internal.tuition_on($1,a.student,b.day)::float) fees
         from unnest($2::uuid[]) a(student) cross join unnest($3::date[]) b(day) group by a.student order by a.student`,
          [room, team.map((e) => e.student), v.items.map((a) => a.day)],
        );
        v.members = prices.map(
          (e) =>
            name(e.student) +
            ' · ' +
            e.fees.map((f) => (f == null ? 'Chưa có giá' : f.toLocaleString('vi-VN') + ' đ/buổi')).join(', '),
        );
        if (prices.some((e) => e.fees.includes(null))) stop.push('Thiếu đơn giá học sinh.');
        if (!team.length) warn.push('Chưa có học sinh đang học.');
        if (input.contests)
          warn.push('Sau khi lưu, mở Kho contest để kiểm tra và xác nhận giao theo giáo trình.');
      } else if (kind === 'mark') {
        check(s && s.status !== 'cancelled' && s.over, 'Buổi chưa kết thúc hoặc đã hủy.');
          check(!s.locked, 'Đã chốt sổ. Hãy lập điều chỉnh tại Kế toán.');
          check(
            Array.isArray(input.marks) &&
              input.marks.length>0 && new Set(input.marks.map(m=>m.student_id)).size===input.marks.length &&
              input.marks.every(m=>s.roster.includes(m.student_id)&&(!m.session_id||m.session_id===session)&&
                ['attended','absent'].includes(m.status)&&(!m.notes||typeof m.notes==='string'&&m.notes.length<=10000)&&
                (m.status==='absent'||!m.absence_reason)),
            'Kiểm tra danh sách điểm danh.',
          );
          const absent = input.marks.filter((m) => m.status === 'absent');
          if (absent.length)
            check(
              absent.every((m) => ['excused', 'unexcused', 'unknown'].includes(m.absence_reason)),
              'Chọn lý do vắng.',
            );
          v.members = input.marks.map(
            (m) =>
              name(m.student_id) +
              ' · ' +
              (m.status === 'attended'
                ? 'Có mặt'
                : m.absence_reason === 'excused'
                  ? 'Vắng có phép'
                  : m.absence_reason === 'unexcused'
                    ? 'Vắng không phép'
                    : 'Vắng'),
          );
        v.items = [s];
      } else if (kind === 'close') {
        check(automatic || future(input.date), 'Ngày kết thúc không hợp lệ.');
        const holds = d.enrollments.filter((e) => e.room === room && e.kind === 'pause' && !e.resolved);
        const debts = d.payments.filter((a) => a.room === room && a.balance > 0 && a.status !== 'paid');
        v.members = [...team, ...holds].map(
          (e) => name(e.student) + (e.finish ? ' · đang tạm dừng' : ' · cần kiểm tra lớp tiếp theo'),
        );
        const closingReviews = d.reviews.filter(
          (a) => a.room === room && a.status === 'published' && a.day >= next(input.date, -31),
        );
        v.summary.push(
          'Nhận xét 31 ngày trước khi kết thúc · ' +
            team.filter((e) => closingReviews.some((a) => a.student === e.student)).length +
            '/' +
            team.length +
            ' học sinh',
          ...team
            .filter((e) => !closingReviews.some((a) => a.student === e.student))
            .map((e) => name(e.student) + ' · chưa có nhận xét cuối kỳ'),
        );
        v.summary.push(
          'Đã học ' +
            live.filter((x) => x.status === 'completed').length +
            ' buổi · ' +
            live.filter((x) => x.missing).length +
            ' buổi thiếu điểm danh',
          'Còn nợ ' + debts.reduce((n, a) => n + a.balance, 0).toLocaleString('vi-VN') + ' đ',
          d.reviews.filter((a) => a.room === room && a.status === 'published').length +
            ' nhận xét đã công bố',
          'Dừng quyền OJ theo lớp. Giữ bài nộp, công nợ và lịch sử.',
        );
        if (holds.length) stop.push('Xử lý các hồ sơ đang tạm dừng trước khi kết thúc.');
        if (live.some((x) => x.missing)) stop.push('Hoàn tất điểm danh các buổi đã qua.');
        if (
          d.jobs.some(
            (j) =>
              (j.payload.target === room && (!automatic || j.day < input.date)) ||
              (j.payload.source === 'all' && team.some((e) => e.student === j.student)) ||
              team.some((e) => e.id === j.payload.source),
          )
        )
          stop.push('Xử lý lịch thay đổi ghi danh trước.');
        if (!automatic && c.stop) stop.push('Hủy lịch kết thúc cũ trước.');
        v.items = live.filter((x) => x.day >= input.date && x.status === 'scheduled');
        if (v.items.some((x) => !open(x) || (x.day === d.day && x.start <= d.time)))
          stop.push('Có buổi đang diễn ra hoặc không thể hủy.');
        warn.push('Các buổi trong danh sách sẽ bị hủy từ đầu ngày hiệu lực.');
      } else if (kind === 'cancel') check(c.stop, 'Không có lịch kết thúc.');
      if (['transfer', 'extend'].includes(kind)) {
        for (const [i, a] of v.items.entries()) {
          if (a.rate == null)
            a.rate = await value(tx, 'select csat_internal.csat_on($1,$2)::float', [room, a.day]);
          if (a.rate == null) stop.push('Thiếu đơn giá CSAT ngày ' + a.day);
          const clash = conflict(d, { ...a, room });
          if (clash || v.items.slice(0, i).some((b) => overlap(a, b)))
            stop.push(
              'Trùng lịch ' +
                a.day +
                ' ' +
                a.start +
                ' · ' +
                (d.classes.find((c) => c.id === clash?.room)?.name || c.name),
            );
        }
      }
    }
    // Do not expose class fees or previous staff details in a tutor response.
    if (teacher) {
      v.members=[];
      v.blocked=v.blocked.map(msg=>msg.startsWith('Trùng lịch')?msg.split(' · ')[0]:msg);
      v.items = v.items.map(({ day, start, finish }) => ({ day, start, finish }));
      delete v.old;
      delete v.oldTutorId;
      delete v.org;
    }
    const token = hash([
      input,
      v,
      c,
      t,
      s,
      team,
      d.attendance.filter((a) => a.session === session),
      d.events[0]?.stamp,
    ]);
    v.token = token;
    return v;
  }

  async function apply(tx, x, v, teacher = null, automatic = false) {
    const { kind, room, session, reason, date } = x;
    let tutor = teacher || x.tutor || null;
    check(!v.blocked.length, v.blocked.join(' '));
    const rpc = async (action, args) => {
      await as(tx, teacher?'tutor':'admin');
      const r = await value(tx, 'select manage_class($1,$2,$3,$4)', [
        action,
        room,
        JSON.stringify({ ...args, reason }),
        randomUUID(),
      ]);
      await tx.exec('reset role');
      return r;
    };
    const ids = v.items.map((s) => s.id).filter(Boolean);
    if (kind === 'card') {
      if (!tutor) {
        tutor = randomUUID();
        const uid = randomUUID();
        await tx.query('insert into auth.users(id,email,raw_app_meta_data) values($1,$2,$3)', [
          uid,
          x.card.email || null,
          JSON.stringify({ role: 'tutor' }),
        ]);
        await tx.query(
          "insert into tutors(tutor_id,auth_uid,name,email,status) values($1,$2,$3,$4,'active')",
          [tutor, uid, x.card.name, x.card.email || null],
        );
      } else {
        if (v.login) {
          const updated = await tx.query(`update auth.users set email=$2
            where id=(select auth_uid from tutors where tutor_id=$1) returning id`, [tutor, x.card.email]);
          check(updated.rows.length === 1, 'Không thể đồng bộ email đăng nhập.');
        }
        await tx.query('update tutors set name=$2,email=$3 where tutor_id=$1', [
          tutor,
          x.card.name,
          x.card.email || null,
        ]);
      }
      const {phone,skills,programs,slots,accepting,revision=0} = x.card;
      await tx.query(`insert into csat_internal.tutor_work(tutor,phone) values($1,$2)
        on conflict(tutor) do update set phone=excluded.phone`,[tutor,phone]);
      if (!x.tutor || x.workChanged !== false) {
        const work=JSON.stringify({skills,programs,slots,accepting});
        await tx.query('select csat_internal.validate_tutor_work($1)',[work]);
        const changed=await tx.query(`update csat_internal.tutor_work set body=$2,revision=revision+1,
          updated_by=$3,updated_at=now() where tutor=$1 and revision=$4 returning tutor`,[tutor,work,actor,revision]);
        check(changed.rows.length,'Thông tin phân công đã thay đổi. Tải lại hồ sơ.');
      }
      if (!x.tutor && x.publication) {
        const fields = {...x.publication, avatar_action: 'keep'};
        if (v.avatarBytes) {
          const path = tutor + '/' + randomUUID() + '.webp';
          await tx.query("insert into tutor_avatar_assets(path,tutor_id,state) values($1,$2,'ready')",[path,tutor]);
          await tx.query('insert into csat_internal.local_avatars(path,content) values($1,$2)',[path,v.avatarBytes]);
          fields.avatar_action = 'replace';
          fields.avatar_path = path;
        }
        await as(tx,'admin');
        await value(tx,'select save_tutor_profile($1,0,$2)',[tutor,JSON.stringify(fields)]);
        await tx.exec('reset role');
      }
    } else if (kind === 'transfer') {
      await rpc('change_tutor', { new_tutor_id: tutor, effective_date: date, effective_from: date });
    } else if (kind === 'extend') {
      const sessions = v.items.map((s) => ({ date: s.day, start_time: s.start, end_time: s.finish }));
      await rpc('extend', {start_date:date,end_date:x.until||sessions.at(-1).date,
        ...(teacher?{schedule_configs:x.slots.map(w=>({dayOfWeek:w.weekday,start_time:w.start,end_time:w.finish}))}:{sessions})});
      for (const a of sessions) {
        const sid = await value(
          tx,
          "select session_id from sessions where class_id=$1 and date=$2 and start_time=$3 and status='scheduled'",
          [room, a.date, a.start_time],
        );
        check(sid, 'Chưa xác minh được lịch mới.');
        ids.push(sid);
      }
    } else if (kind === 'mark') {
      await attendance(tx,session,teacher?{marks:x.marks,content:x.content,focus:x.focus??[]}:x.marks,teacher?'tutor':'admin');
      await tx.exec('reset role');
    } else if (kind === 'cancel') {
      await tx.query('delete from csat_internal.end_plans where room=$1', [room]);
    } else if (kind === 'close') {
      if (!automatic && date > (await value(tx, 'select ' + clock + '::date::text'))) {
        await tx.query('insert into csat_internal.end_plans values($1,$2,$3,null)', [room, date, reason]);
        await record(tx, room, null, 'Đặt lịch kết thúc', { date, reason });
        return {};
      }
      const prior = await rows(
        tx,
        'select enrollment_id id,student_id student,csat_internal.tuition_on(class_id,student_id,$2)::float fee from class_enrollments where class_id=$1 and left_on is null',
        [room, date],
      );
      await rpc('set_status', { status: 'archived' });
      // Older checkpoints may have accepted enrollment after a scheduled closure.
      if (automatic) {
        await tx.query(
          `update csat_internal.student_jobs set error='Lớp đã kết thúc trước khi ghi danh.'
           where payload->>'target'=$1 and due >= $2 and error is null`, [room, date],
        );
      }
      for (const e of prior) {
        await tx.query(
          "insert into csat_internal.student_departures(enrollment,student,room,day,kind,reason,old_fee) values($1,$2,$3,$4,'finish',$5,$6)",
          [e.id, e.student, room, date, reason, e.fee],
        );
      }
      await tx.query('update classes set end_date=greatest(start_date,$2::date) where class_id=$1', [
        room,
        date,
      ]);
      await tx.query('delete from csat_internal.end_plans where room=$1', [room]);
      await tx.query(
        `update students s set revision=revision+1,status=case when exists(select from csat_internal.student_departures a where a.student=s.student_id and a.kind='pause' and a.resolved is null) then 'Tạm dừng' else 'Hoàn thành' end
       where student_id=any($1::uuid[]) and not exists(select from class_enrollments e where e.student_id=s.student_id and e.left_on is null)`,
        [prior.map((e) => e.student)],
      );
    }
    await record(
      tx,
      room || null,
      tutor,
      titles[kind],
      { ids, session, date, until: x.until, reason, old: v.old, oldTutorId: v.oldTutorId, emailChange: v.emailChange, card: x.card, marks: x.marks },
      teacher || actor,
    );
    return { tutor, ids };
  }
  async function due() {
    await db.exec('reset role');
    let ended = false;
    const pending = await rows(
      db,
      `select room,due::text as date,reason from csat_internal.end_plans where due<=${clock}::date and error is null`,
    );
    for (const x of pending) {
      x.kind = 'close';
      try {
        await db.transaction(async (tx) => apply(tx, x, await plan(tx, x, true), null, true));
        ended = true;
      } catch (e) {
        await db.query('update csat_internal.end_plans set error=$2 where room=$1', [
          x.room,
          e.public ? e.message : 'Cần kiểm tra lịch và điểm danh.',
        ]);
      }
    }
    if (pending.length) {
      await save(db);
      await access.tick(true, actor);
    }
    return ended;
  }
  async function focusRoster(teacher, {room, sid}) {
    const d = await inspect(db, true);
    const s = d.sessions.find(x => x.room === room && x.id === sid && x.status !== 'cancelled');
    check(s && d.classes.some(c => c.id === room && c.status === 'active' && c.lead === teacher),
      'Không phụ trách buổi này.');
    if (!s.over) return {over:false};

    const decisions = await rows(db, `select distinct on (student) student,distracted
      from csat_internal.study_decisions where sid=$1 order by student,seq desc`, [sid]);
    const attention = new Map(decisions.map(x => [x.student, x.distracted]));
    return {
      over:true,canEdit:s.tutor===teacher,
      attended: d.attendance.filter(a => a.session === sid && a.status === 'attended' && s.roster.includes(a.student))
        .map(a => ({
          id:a.student,
          name:d.list.find(p => p.id === a.student)?.name,
          distracted:!!attention.get(a.student),
        })),
    };
  }
  async function handle(data, isTutor = false) {
    let teacher = null;
    if (isTutor) {
      await as(db, 'tutor');
      teacher = await value(db, 'select current_tutor_id()');
      await db.exec('reset role');
      check(teacher, 'Không có quyền gia sư.');
    }
    if (!isTutor && data.op === 'session') {
      // The previous RPC on this local connection may have been a tutor read.
      await db.exec('reset role');
      const [s] = await rows(db, `select s.start_time::text as start, s.end_time::text as finish,
        c.status='active' as active, s.charge_unexcused as charge, s.billing_period is not null as locked,
        s.date+s.end_time <= now() at time zone 'Asia/Ho_Chi_Minh' as over,
        s.planned_content as content
        from sessions s join classes c using(class_id)
        where s.session_id=$1 and s.class_id=$2 and s.status<>'cancelled'`, [data.sid,data.room]);
      check(s && !excluded.has(data.room), 'Không tìm thấy buổi học.');
      return s;
    }
    if (data.op === 'read') return teacher ? focusRoster(teacher, data) : inspect(db, true);
    if(teacher&&data.op==='focus'){
      const d=await inspect(db,true);
      const s=d.sessions.find(x=>x.id===data.sid&&x.room===data.room&&x.status!=='cancelled');
      check(s&&d.classes.some(c=>c.id===s.room&&c.status==='active'&&c.lead===teacher),'Chỉ gia sư chính được điều chỉnh.');
      check(s.over&&s.tutor===teacher&&s.status==='completed'&&s.roster.includes(data.student)&&
          d.attendance.some(x=>x.session===s.id&&x.student===data.student&&x.status==='attended')&&
          typeof data.distracted==='boolean'&&typeof data.reason==='string'&&data.reason.trim().length>=5&&data.reason.length<=500,'Kiểm tra học sinh, điểm danh và lý do xác nhận.');
      await db.query('insert into csat_internal.study_decisions(sid,student,author,distracted,reason) values($1,$2,$3,$4,$5)',[s.id,data.student,teacher,data.distracted,data.reason.trim()]);
      await save(db);
      return {ok:true};
    }
    check(['preview', 'confirm'].includes(data.op), 'Thao tác không hợp lệ.');
    const x = data.input;
    const out = await db.transaction(async (tx) => {
      const v = await plan(tx, x, false, teacher);
      if (data.op === 'preview') return v;
      check(v.token === data.token, 'Dữ liệu đã thay đổi. Hãy xem lại.');
      return apply(tx, x, v, teacher);
    });
    if (data.op === 'confirm') {
      await save(db);
      await access.tick(true, actor);
    }
    return out;
  }
  async function attendance(tx,sid,payload,role){
    await as(tx,role);
    return value(tx,'select take_attendance_safe($1,$2)',[sid,JSON.stringify(payload)]);
  }
  return { handle, due, inspect, attendance, validateAdded };
}
module.exports = { teaching };
