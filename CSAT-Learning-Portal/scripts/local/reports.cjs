const { verifiedOJProfile } = require('../../lib/verified-oj-profile.ts');
const { quality, defaults, targetByDay } = require('./quality.cjs');
const uniq = (a) => new Set(a).size;
const sum = (rows, fn) => rows.reduce((total, r) => total + Math.round(fn(r) * 100), 0) / 100;
const ratio = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const shift = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const monthAt = (m, n) =>
  new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);

const valid = (m) => typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
function rollup(d, book, m, details = true) {
  const start = m + '-01',
    end = shift(monthAt(m, 1) + '-01', -1),
    cut = end < d.day ? end : d.day;
  const during = (day) => day >= start && day <= cut;
  const plan = d.sessions.filter((s) => s.day.startsWith(m));
  const due = plan.filter((s) => s.over && s.status !== 'cancelled');
  const done = due.filter((s) => s.status === 'completed');
  const marks = d.attendance.filter((a) => during(a.day));
  const bill = book.accounts.filter((a) => !a.salary);
  const closed = book.accounts.filter((a) => !a.salary && a.month === m);
  const actual = book.log.filter((e) => e.cash && during(e.day || e.date));
  const cashIn = sum(
    actual.filter((e) => !e.salary),
    (e) => e.delta,
  );
  const cashOut = sum(
    actual.filter((e) => e.salary),
    (e) => e.delta,
  );

  const lessons = book.lessons.filter((i) => during(i.day));
  const tuition = sum(lessons, (s) => s.tuition),
    salary = sum(lessons, (s) => s.net),
    center = sum(lessons, (s) => s.csat);
  const invoices = sum(closed, (a) => a.amount),
    paid = sum(closed, (a) => Math.min(a.amount, Math.max(0, a.amount - a.balance)));
  const live = (a, day) =>
    (!a.start || a.start <= day) && (!a.finish || a.finish >= day) && (!a.day || a.day > day);
  const active = d.enrollments.filter((a) => live(a, cut));
  const count = (a) => uniq(a.map((x) => x.student));
  const states = d.list.map((p) => {
    const own = d.enrollments.filter((a) => a.student === p.id);
    const current = active.filter((a) => a.student === p.id);
    const held = own.some((a) => a.kind === 'pause' && a.day <= cut && (!a.resolved || a.resolved > cut));
    const last = own.filter((a) => a.day ? a.day <= cut : a.finish && a.finish < cut)
      .sort((a, b) => (b.day || b.finish).localeCompare(a.day || a.finish))[0];
    let state = null;
    if (cut === d.day) state = p.status;
    else if (current.length) state = 'Đang học';
    else if (held) state = 'Tạm dừng';
    else if (last) state = last.kind === 'finish' ? 'Hoàn thành' : 'Đã nghỉ';
    else if (marks.some((a) => a.student === p.id)) state = 'Đang học';
    return { p, current, state };
  });
  const present = (rows) => rows.filter((a) => a.status === 'attended').length;
  const metrics = {
    students: states.filter((s) => s.state === 'Đang học').length,
    completed: states.filter((s) => s.state === 'Hoàn thành').length,
    held: states.filter((s) => s.state === 'Tạm dừng').length,
    left: states.filter((s) => s.state === 'Đã nghỉ').length,
    tutors: uniq(done.filter((s) => s.tutor).map((s) => s.tutor)),
    classes: uniq(done.map((s) => s.room)),
    sessions: done.length,
    unclosed: done.filter((s) => !s.locked).length,
    attendance: ratio(present(marks), marks.length),
    tuition,
    salary,
    center,
    cashIn,
    cashOut,
    flow: sum([cashIn, -cashOut], (n) => n),
    invoices,
    paid,
    rate: ratio(paid, invoices),
    debt: sum(closed, (a) => Math.max(a.balance, 0)),
    refund: sum(
      actual.filter((e) => !e.salary && e.delta < 0),
      (e) => -e.delta,
    ),
  };
  if (!details) return metrics;
  const alerts = quality(d, m, d.rules, d.overrides).filter(
    (a) => d.cases[a.key]?.status !== 'done' || d.cases[a.key]?.alert.fingerprint !== a.fingerprint,
  );
  const judge = d.judge;
  const submissions = judge?.attempts || [];
  const verified = (p) => verifiedOJProfile(p, judge) !== null;
  const attendance = (rows) => {
    const attended = present(rows);
    return { attendance: ratio(attended, rows.length), attended, marks: rows.length };
  };
  const homework = (p, sessions) => {
    if (!verified(p)) return null;
    const tasks = new Map();
    for (const s of sessions) {
      for (const group of s.groups) {
        if (group.category !== 'homework') continue;
        const id = group.contest_id;
        if (!judge.problems[id]?.length) return null;
        if (!tasks.has(id)) tasks.set(id, new Set());
        for (const problem of group.required?.[p.id] ?? judge.problems[id]) tasks.get(id).add(problem);
      }
    }
    let n = 0, ac = 0;
    for (const [id, problems] of tasks) {
      for (const problem of problems) {
        n++;
        if (
          submissions.some(
            (a) =>
              a.user === p.profile &&
              a.contest === id &&
              a.problem === problem &&
              a.day <= cut &&
              a.result === 'AC',
          )
        )
          ac++;
      }
    }
    return { n, ac };
  };
  const people = states.filter((x) => x.state);
  const classesById = new Map(d.classes.map((room) => [room.id, room]));
  const sessionsById = new Map(done.map((session) => [session.id, session]));
  const attendanceBySession = new Map(marks.map((a) => [a.session + '/' + a.student, a.status]));
  function evidence(a) {
    const room = classesById.get(a.room);
    const rules = d.rules[a.room] || d.rules['type:' + room?.classType] || d.rules.all || defaults;
    const follow = d.cases[a.key];
    return {
      type: a.type, title: a.title, detail: a.detail, room: a.room, name: room?.name,
      overdue: follow?.status === 'watch' && follow.alert.fingerprint === a.fingerprint && follow.due < d.day,
      threshold: a.type === 'low' ? { attendance: rules.attendance, minimum: rules.minimum } : undefined,
      sessions: (a.evidence || []).flatMap((id) => {
        const s = sessionsById.get(id);
        return s?.room === a.room ? [{ id, day: s.day, attended: attendanceBySession.get(id + '/' + a.student) === 'attended' }] : [];
      }),
    };
  }
  const pupils = people.map(({ p, current, state }) => {
    const own = marks.filter((a) => a.student === p.id);
    const classes = current.map((e) => d.classes.find((c) => c.id === e.room)?.name).filter(Boolean);
    const tasks = alerts.filter((a) => a.student === p.id && a.group === 'student');
    const hw = homework(
      p,
      done.filter((s) => s.roster.includes(p.id) || own.some((a) => a.session === s.id)),
    );
    const linked = verified(p);
    const attempts = submissions.filter((a) => a.user === p.profile && a.day <= cut);
    const now = attempts.filter((a) => during(a.day));
    const last = attempts
      .map((a) => a.day)
      .sort()
      .at(-1);
    return {
      id: p.id,
      name: p.name,
      classes: classes.join(', '),
      roomIds: [...new Set(current.map((e) => e.room).filter((id) => classesById.has(id)))],
      state,
      ...attendance(own),
      homework: hw ? ratio(hw.ac, hw.n) : null,
      tasks: tasks.map((a) => a.title).join(', '),
      alerts: tasks.map(evidence),
      support: tasks.some((a) => a.type === 'support'),
      ending: tasks.some((a) => a.type === 'ending'),
      debt: sum(
        closed.filter((a) => a.owner === p.id),
        (a) => Math.max(0, a.balance),
      ),
      linked: !!p.profile,
      verified: linked,
      attempts: linked ? now.length : null,
      solved: linked ? uniq(now.filter((a) => a.result === 'AC').map((a) => a.problem)) : null,
      last: linked ? last || 'Chưa nộp' : null,
      week: linked ? !!last && last >= shift(cut, -6) : null,
      month: linked ? !!last && last >= shift(cut, -29) : null,
      hw,
    };
  });
  const homeworkRows = pupils.flatMap((p) => (p.hw ? [p.hw] : []));
  const ojAvailable = judge && pupils.some((p) => p.verified);
  const ojCount = (fn) => (ojAvailable ? pupils.filter(fn).length : null);
  const linkedClasses = d.classes.filter(
    (c) =>
      c.status === 'active' &&
      (!c.org ||
        d.list.some(
          (p) =>
            p.missing?.includes(c.id) ||
            (!p.profile && active.some((e) => e.student === p.id && e.room === c.id)),
        )),
  );
  Object.assign(metrics, {
    support: pupils.filter((p) => p.support).length,
    ending: pupils.filter((p) => p.ending).length,
    attention: pupils.filter((p) => p.tasks).length,
    homework: ratio(
      sum(homeworkRows, (x) => x.ac),
      sum(homeworkRows, (x) => x.n),
    ),
    linked: pupils.filter((p) => p.linked).length,
    coverage: ojCount((p) => p.verified),
    week: ojCount((p) => p.week),
    month: ojCount((p) => p.month),
    inactive: ojCount((p) => p.month === false),
    contests: uniq(
      done
        .flatMap((s) => s.groups.map((g) => g.contest_id))
        .concat(d.other.filter((a) => during(a.day)).map((a) => a.contest_id)),
    ),
    submissions: ojAvailable ? sum(pupils, (p) => p.attempts || 0) : null,
    solved: ojAvailable ? sum(pupils, (p) => p.solved || 0) : null,
    unsynced: !judge || d.list.some((p) => p.pending) ? null : linkedClasses.length,
  });
  const finances = (rows) => ({
    tuition: sum(rows, (x) => x.tuition),
    salary: sum(rows, (x) => x.net),
    center: sum(rows, (x) => x.csat),
  });
  const rooms = d.classes.map((c) => {
    const inClass = (a) => a.room === c.id;
    const classDone = done.filter(inClass),
      scheduled = plan.filter(inClass);
    const earned = lessons.filter(inClass),
      f = finances(earned);
    const rules = d.rules[c.id] || d.rules['type:' + c.classType] || d.rules.all || defaults;
    const issues = alerts.filter(inClass);
    return {
      id: c.id,
      name: c.name,
      students: count(active.filter(inClass)),
      change:
        count(active.filter(inClass)) -
        count(d.enrollments.filter((e) => inClass(e) && live(e, shift(start, -1)))),
      planned: scheduled.length,
      sessions: classDone.length,
      cancelled: scheduled.filter((s) => s.status === 'cancelled').length,
      ...attendance(marks.filter(inClass)),
      closedSessions: earned.length,
      progress: ratio(classDone.length, rules.target),
      target: rules.target || null,
      due: targetByDay(rules.target, cut, end),
      behind: issues.some((a) => a.type === 'progress'),
      ...f,
      avg: earned.length ? Math.round(f.center / earned.length) : null,
      sync: metrics.unsynced == null ? null : linkedClasses.includes(c) ? 'Cần kiểm tra' : '',
      alerts: issues.map((a) => a.title),
    };
  });
  const teachers = d.tutors.map((t) => {
    const assigned = due.filter((s) => s.tutor === t.id);
    const taught = assigned.filter((s) => s.status === 'completed');
    const ids = new Set(taught.map((s) => s.id));
    const students = marks.filter((a) => ids.has(a.session));
    const timed = assigned
      .map((s) => {
        if (s.missing) return false;
        const first = d.history.filter(
          (h) => h.entity === 'session_attendance' && h.operation === 'INSERT' && h.session === s.id,
        );
        if (!first.length) return null;
        return first.every(
          (h) => new Date(h.stamp).getTime() <= Date.parse(s.day + 'T' + s.finish + ':00+07:00'),
        );
      })
      .filter((x) => x !== null);
    const pairs = new Set(
      students.filter((a) => a.status === 'attended').map((a) => a.room + ':' + a.student),
    );
    const reviews = new Set(
      d.reviews
        .filter((a) => a.tutor === t.id && a.period === 'month' && a.month === m && a.status === 'published')
        .map((a) => a.room + ':' + a.student),
    );
    const reviewed = [...pairs].filter((k) => reviews.has(k)).length;
    return {
      id: t.id,
      name: t.name,
      classes: uniq(assigned.map((s) => s.room)),
      students: count(students),
      sessions: taught.length,
      attendance: ratio(timed.filter(Boolean).length, timed.length),
      timed: timed.length,
      onTime: timed.filter(Boolean).length,
      expected: assigned.length,
      review: ratio(reviewed, pairs.size),
      reviewed,
      reviewPairs: pairs.size,
      ...finances(lessons.filter((a) => a.tutor === t.id)),
      alerts: alerts
        .filter((a) => a.tutor === t.id)
        .map((a) => ({
          type: a.type,
          roomId: a.room,
          studentId: a.student,
          session: a.session,
          room: classesById.get(a.room)?.name,
          student: d.list.find((p) => p.id === a.student)?.name,
          title: a.title,
          detail: a.detail,
        })),
    };
  });
  metrics.behind = rooms.filter((r) => r.behind).length;
  metrics.busy = teachers.filter((t) => t.alerts.length).length;
  const owners = new Map(book.accounts.map((a) => [a.id, a.owner]));
  const balances = new Map();
  for (const a of closed) {
    if (a.balance > 0)
      balances.set(a.period, (balances.get(a.period) || 0) + Math.round(a.balance * 100));
  }
  return {
    metrics,
    samples: { attended: present(marks), marks: marks.length, solved: sum(homeworkRows, (x) => x.ac), required: sum(homeworkRows, (x) => x.n) },
    progressCount: metrics.behind,
    receivables: Array.from(balances, ([period, cents]) => ({ period, balance: cents / 100 })),
    pupils,
    rooms,
    teachers,
    oj: !!judge,
    cut,
    open: done
      .filter((s) => !s.locked)
      .map((s) => ({
        id: s.id,
        room: s.room,
        day: s.day,
        name: d.classes.find((c) => c.id === s.room)?.name,
      })),
    cash: actual.map((e) => ({ ...e, ownerId: owners.get(e.account) })),
  };
}
async function reports(x, book, desk) {
  if (
    !valid(x.month) ||
    !valid(x.compare) ||
    x.month > book.day.slice(0, 7) ||
    x.compare > book.day.slice(0, 7)
  )
    throw Object.assign(Error('Chọn tháng hợp lệ, không sau tháng hiện tại.'), { public: true });
  const d = await desk.handle({ op: 'read', month: x.month });
  const current = rollup(d, book, x.month);
  const prior = x.compare === x.month ? current : rollup(d, book, x.compare);
  return {
    ...current,
    loadedAt: new Date().toISOString(),
    prior: prior.metrics,
    priorCut: prior.cut,
    priorSamples: prior.samples,
    trend: Array.from({ length: 6 }, (_, i) => {
      const month = monthAt(x.month, i - 5);
      return { month, ...rollup(d, book, month, false) };
    }),
  };
}
module.exports = { reports, rollup };
