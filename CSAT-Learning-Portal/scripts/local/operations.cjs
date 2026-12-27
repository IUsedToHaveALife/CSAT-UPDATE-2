// Only mounted by the local admin adapter. All database work shares its serial queue.
const { createHash, randomUUID } = require('node:crypto');
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const valid = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { public: true });
}
const rows = async (tx, q, args = []) => (await tx.query(q, args)).rows;
const clock = "(now() at time zone 'Asia/Ho_Chi_Minh')";
const today = async (tx) => (await rows(tx, 'select ' + clock + '::date::text d'))[0].d;

function operations({ db, as, value, save, desk, access, studio, actor }) {
  async function report(tx, start, end, period = null) {
    await as(tx, 'admin');
    const r = await value(tx, 'select billing_report($1,$2,$3)', [start, end, period]);
    await tx.exec('reset role');
    return r;
  }
  async function overview(month) {
    check(valid(month + '-01'), 'Tháng không hợp lệ.');
    const d = await desk.handle({ op: 'read', month });
    await db.exec('reset role');
    const tasks = new Map();
    const [consultations] = await rows(db, "select count(*)::int total from consultation_requests where status='new'");
    if (consultations.total) tasks.set('student:consult', {
      type: 'consult', group: 'student', count: consultations.total, urgent: false, title: 'Đăng ký mới cần tư vấn',
    });
    for (const a of d.alerts) {
      const c = d.cases[a.key];
      if (c?.status === 'done' && c.alert.fingerprint === a.fingerprint) continue;
      const key = a.group + ':' + a.type;
      const t = tasks.get(key) || { group: a.group, type: a.type, title: a.title, count: 0, urgent: false };
      t.count++;
      t.urgent ||= a.level === 'Cao' || (c?.status === 'watch' && c.alert.fingerprint === a.fingerprint && c.due <= d.day);
      tasks.set(key, t);
    }
    const sessions = d.sessions
      .filter((s) => s.day === d.day && s.status !== 'cancelled')
      .map((s) => ({
        id: s.id,
        room: s.room,
        name: d.classes.find((c) => c.id === s.room)?.name,
        teacher: d.tutors.find((t) => t.id === s.tutor)?.name || 'Chưa phân công',
        start: s.start,
        finish: s.finish,
        state: s.missing
          ? 'Thiếu điểm danh'
          : s.status === 'completed'
            ? 'Đã học'
            : s.start <= d.time
              ? 'Đang học'
              : 'Sắp học',
      }));
    const periods = await rows(
      db,
      `select b.label, d.due_on::text due,to_char(b.end_date,'YYYY-MM') as month
     from billing_periods b left join csat_internal.tuition_deadlines d using(period_id)
     where b.source='ledger' and (to_char(b.end_date,'YYYY-MM')=$1 or d.due_on<$2::date) order by b.end_date desc,b.label`,
      [month, d.day],
    );
    const finance = { due: 0, paid: 0, unpaid: 0, salary: 0, refund: 0, periods: [], late: [] };
    for (const p of periods) {
      const r = await report(db, null, null, p.label);
      const selected = p.month === month;
      if (selected) {
        finance.periods.push(p.label);
        const net = new Map();
        for (const s of r.sessions) net.set(s.tutor_id, (net.get(s.tutor_id) || 0) + Math.round(s.net * 100));
        for (const x of r.payouts || [])
          net.set(x.tutor_id, (net.get(x.tutor_id) || 0) - Math.round(x.amount * 100));
        for (const n of net.values()) finance.salary += Math.max(0, n) / 100;
      }
      for (const x of r.payments) {
        if (selected) {
          const due = x.amount + x.adjustment_amount;
          finance.due += due;
          finance.paid += due - x.balance;
          finance.unpaid += Math.max(0, x.balance);
          finance.refund += Math.max(0, -x.balance);
        }
        if (p.due && p.due < d.day && x.balance > 0)
          finance.late.push({
            id: x.payment_id,
            name: x.students.name,
            room: x.classes.name,
            period: p.label,
            due: p.due,
            balance: x.balance,
          });
      }
    }
    return {
      day: d.day,
      time: d.time,
      students: d.list.filter((p) => p.status === 'Đang học').length,
      held: d.list.filter((p) => p.status === 'Tạm dừng').length,
      tutors: d.tutors.filter((t) => t.status === 'active').length,
      rooms: d.classes.filter((c) => c.status === 'active').length,
      sessions,
      tasks: [...tasks.values()].sort((a, b) => Number(b.urgent) - Number(a.urgent)),
      finance,
    };
  }
  async function audit(tx, input) {
    const { start, end, label, due } = input;
    await tx.exec('reset role');
    const day = await today(tx);
    check(valid(start) && valid(end) && start <= end, 'Kiểm tra lại ngày đầu và cuối kỳ.');
    check(
      typeof label === 'string' && label === label.trim() && label.length && label.length <= 255,
      'Nhập tên kỳ hợp lệ.',
    );
    check(
      due === '' || (valid(due) && due >= day && due >= end),
      'Hạn đóng phải từ hôm nay và không trước ngày cuối kỳ.',
    );
    check(
      !(await value(tx, 'select exists(select from billing_periods where label=$1)', [label])),
      'Tên kỳ đã tồn tại. Hãy chọn tên khác.',
    );
    const lessons = await rows(
      tx,
      `select s.session_id id,s.class_id room,c.name,s.date::text as day,left(s.start_time::text,5) as start,
    s.billing_period period,s.status,s.charge_unexcused charge,s.date+s.end_time<=${clock} as ended,s.end_time<=s.start_time bad_time,
    s.tutor_id_snapshot tutor,s.csat_fee_snapshot::float rate,
    exists(select from class_fee_history h where h.class_id=s.class_id and h.source='baseline' and s.date<h.effective_from)
      and not exists(select from session_roster_verifications v where v.session_id=s.session_id) unverified,
    exists(select from sessions x where x.session_id<>s.session_id and x.date=s.date and x.status<>'cancelled'
      and (x.class_id=s.class_id or x.tutor_id_snapshot=s.tutor_id_snapshot) and x.start_time<s.end_time and x.end_time>s.start_time) clash,
    array(select r.student_id from csat_internal.session_roster(s.session_id) r order by r.student_id) roster
    from sessions s join classes c using(class_id)
    where s.date between $1 and $2 and s.status<>'cancelled' order by s.date,s.start_time,s.session_id`,
      [start, end],
    );
    const issues = [],
      zero = [],
      prices = new Map();
    const pending = lessons.filter((s) => !s.period && (s.ended !== false || s.status === 'completed'));
    const items = await rows(
      tx,
      `select a.session_id sid,a.attendance_id id,a.student_id student,st.name,a.status,a.tuition_fee_snapshot::float fee,
    csat_internal.billable(a.status,a.absence_reason,s.charge_unexcused) billable,
    ${await require('./legacy-lessons.cjs').duplicateSql(tx,value)} duplicate
    from session_attendance a join sessions s using(session_id) join students st using(student_id)
    where s.session_id=any($1::uuid[]) order by a.attendance_id`,
      [pending.map((s) => s.id)],
    );
    const bySession = Map.groupBy(items, (x) => x.sid);
    for (const s of pending) {
      const list = bySession.get(s.id) || [];
      function flag(text, block = true) {
        issues.push({
          id: s.id,
          room: s.room,
          name: s.name,
          day: s.day,
          start: s.start,
          charge: s.charge,
          text,
          block,
        });
      }
      if (
        s.status !== 'completed' ||
        !list.length ||
        s.roster.some(
          (id) => !list.some((x) => x.student === id && ['attended', 'absent'].includes(x.status)),
        )
      )
        flag('Chưa đủ điểm danh');
      if (s.unverified) flag('Cần xác minh danh sách tại ngày học');
      if (s.clash || s.bad_time || s.ended !== true)
        flag('Kiểm tra giờ học, trùng lịch hoặc buổi chưa kết thúc');
      if (s.status !== 'completed') continue;
      if (!s.tutor) flag('Thiếu gia sư thực dạy');
      if (s.rate == null || s.rate < 0) flag('Thiếu định mức CSAT hợp lệ');
      for (const a of list) {
        if (a.fee == null || a.fee < 0) flag(a.name + ' · thiếu đơn giá hợp lệ');
        if (a.status === 'absent') flag(a.name + ' · vắng, ' + (a.billable ? 'tính phí' : 'miễn phí'), false);
        if (!a.billable) continue;
        if (a.fee === 0) {
          zero.push(a.id);
          flag(a.name + ' · xác nhận đơn giá 0 đ', false);
        }
        if (a.duplicate && a.fee > 0) flag(a.name + ' · cần đối soát học phí trùng giữa hai buổi');
        const key = s.room + ':' + a.student;
        if (prices.has(key) && prices.get(key) !== a.fee)
          flag(a.name + ' · thay đổi đơn giá trong kỳ', false);
        prices.set(key, a.fee);
      }
    }
    const blocked = issues.some((i) => i.block);
    const preview = blocked || !pending.length ? null : await report(tx, start, end);
    const previous = preview
      ? await value(
          tx,
          "select max(label) from (select label from billing_periods where source='ledger' and end_date<$1 order by end_date desc,closed_at desc limit 1) b",
          [start],
        )
      : null;
    const prior = previous ? await report(tx, null, null, previous) : null;
    const count = lessons.filter((s) => s.period).length;
    const token = digest([
      start,
      end,
      label,
      due,
      lessons,
      items,
      issues,
      preview?.previewToken,
      prior?.previewToken,
    ]);
    return {
      issues,
      zero,
      preview,
      prior: prior && {
        label: previous,
        tuition: prior.totalStudentTuition,
        net: prior.totalTutorSalary,
        csat: prior.totalCsatRevenue,
      },
      count,
      upcoming: lessons.length - count - pending.length,
      pending: pending.length,
      token,
    };
  }
  return async function handle(input) {
    if (input.op === 'overview') return overview(input.month);
    if (input.op === 'oj') {
      check(valid(input.month + '-01'), 'Tháng không hợp lệ.');
      await db.exec('reset role');
      const slots = await rows(
        db,
        `select s.session_id id,c.class_id room,c.name label,s.date::text as day,left(s.start_time::text,5) as time,
       (s.status='cancelled' or c.status<>'active') cancelled,m.contest_ids ids
       from sessions s join classes c using(class_id) join oj_session_contests m using(session_id)
       where to_char(s.date,'YYYY-MM')=$1 and cardinality(m.contest_ids)>0`,
        [input.month],
      );
      const missing = slots.length ? await rows(db, `
        select distinct on (st.student_id) st.student_id id, st.name, c.name as label, s.date::text as day
        from sessions s join classes c using(class_id)
        cross join lateral csat_internal.session_roster(s.session_id) r
        join students st on st.student_id=r.student_id
        where s.session_id=any($1::uuid[]) and s.status='scheduled' and c.status='active'
          and not exists(select from student_oj_accounts a where a.student_id=st.student_id and a.state='active')
        order by st.student_id, s.date, s.start_time`, [slots.map(s => s.id)]) : [];
      const bySession = new Map(slots.map(s => [s.id, s]));
      const [audit, plans] = await Promise.allSettled([
        access.admin({ op: 'inspect' }, actor),
        slots.length ? studio.forecast(slots.map(({room, label, ...slot}) => slot)) : [],
      ]);
      const a = audit.value;
      return {
        missing,
        changes: a ? a.changes.length + Object.keys(a.issues).length : null,
        contests:
          plans.value?.filter((x) => !['Giữ nguyên', 'Đã tham gia, giữ lịch cũ'].includes(x.action))
            .map(x => {
              const slot = bySession.get(x.session);
              return { ...x, room: slot?.room, label: slot?.label, day: slot?.day };
            }) ?? null,
      };
    }
    check(['audit', 'close'].includes(input.op), 'Thao tác không hợp lệ.');
    const result = await db.transaction(async (tx) => {
      const data = await audit(tx, input);
      if (input.op === 'audit') return data;
      check(data.token === input.token, 'Dữ liệu đã thay đổi. Vui lòng kiểm tra và xem trước lại.');
      check(data.preview?.sessions.length, 'Chưa đủ điều kiện chốt kỳ.');
      check(
        input.confirm === true && (!data.issues.length || input.accept === true),
        'Cần xác nhận các khoản bất thường và thao tác chốt kỳ.',
      );
      const args = [input.start, input.end, input.label, data.preview.previewToken, randomUUID(), data.zero];
      await as(tx, 'admin');
      const r = input.due
        ? await value(tx, 'select close_billing_with_deadline($1,$2,$3,$4,$5,$6,$7)', [...args, input.due])
        : await value(tx, 'select close_billing_period($1,$2,$3,$4,$5,$6)', args);
      check(r.period_id, 'Không còn buổi để chốt.');
      return r;
    });
    if (input.op === 'close') await save(db);
    return result;
  };
}
module.exports = { operations };
