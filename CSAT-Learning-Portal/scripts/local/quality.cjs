// Quality indicators use Vietnam calendar dates and explicit evidence, never missing judge results.
const { verifiedOJProfile } = require('../../lib/verified-oj-profile.ts');
const { createHash } = require('node:crypto');
const defaults = {
  absence: 3,
  attendance: 70,
  minimum: 4,
  homework: 2,
  decline: 3,
  hold: 7,
  ending: 14,
  due: 0,
  target: 0,
  requireHomework: true,
  requireReview: true,
};
const shift = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
function validRules(r) {
  return (
    r &&
    Object.keys(defaults).every((k) =>
      typeof defaults[k] === 'boolean'
        ? typeof r[k] === 'boolean'
        : Number.isInteger(r[k]) &&
          r[k] >= ({ due: 0, target: 0, decline: 2 }[k] ?? 1) &&
          r[k] <= ({ target: 500, attendance: 100, due: 28, hold: 90, ending: 90 }[k] ?? 60),
    )
  );
}
const tail = (a, f) => {
  let i = a.length;
  while (i > 0 && f(a[i - 1])) i--;
  return a.slice(i);
};
function asksForSupport(text) {
  const line = (text || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  for (const hit of line.matchAll(/(?<![\p{L}\p{N}])cần (?:được |sự )?(?:hỗ trợ|kèm thêm|phụ đạo)(?!\p{L})/gu)) {
    const before = line.slice(0, hit.index);
    if (/(?:^|[^\p{L}])(?:không|chẳng|chưa|chả|hết)(?: còn| hề| phải| thực sự| nhất thiết| quá| thấy)* $/u.test(before)) continue;
    return true;
  }
  return false;
}
function targetByDay(target, cut, end) {
  return target ? Math.floor((target * Number(cut.slice(-2))) / Number(end.slice(-2))) : null;
}
function quality(d, month, rules, overrides) {
  const start = month + '-01',
    end = shift(new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 1)).toISOString().slice(0, 10), -1);
  const today = d.day,
    cut = end < today ? end : today;
  const alerts = [];
  const people = new Map(d.list.map((p) => [p.id, p]));
  const marks = new Map(d.attendance.map((a) => [a.session + a.student, a]));
  const judge = d.judge;
  function results(p, s, hw) {
    if (verifiedOJProfile(p, judge) === null) return null;
    const groups = s.groups.filter((g) =>
      hw ? g.category === 'homework' : ['classwork', 'homework'].includes(g.category),
    );
    if (!groups.length || groups.some((g) => !judge.problems[g.contest_id]?.length)) return null;
    const tasks = new Set();
    for (const g of groups) {
      for (const problem of g.required?.[p.id] ?? judge.problems[g.contest_id])
        tasks.add(g.contest_id + ':' + problem);
    }
    const total = tasks.size;
    if (!total) return null;
    const attempts = judge.attempts.filter(
      (a) => a.user === p.profile && a.day <= cut && tasks.has(a.contest + ':' + a.problem),
    );
    const solved = new Set(attempts.filter((a) => a.result === 'AC').map((a) => a.contest + ':' + a.problem))
      .size;
    return { attempts: attempts.length, rate: Math.round((100 * solved) / total) };
  }
  for (const c of d.classes) {
    const r = rules[c.id] || rules['type:' + c.classType] || rules.all || defaults;
    const matches = (x) => x.room === c.id;
    const live = d.sessions.filter((x) => matches(x) && x.status !== 'cancelled');
    const period = live.filter((x) => x.day >= start && x.day <= cut && x.over);
    const done = period.filter((s) => s.status === 'completed');
    const closing = c.stop && !c.stop.error ? c.stop.day : null;
    const finish = closing && (!c.finish || closing < c.finish) ? closing : c.finish;
    const current = month === today.slice(0, 7) && c.status === 'active';
    function add(type, title, detail, s = null, student = null, high = false, subject = false, tutor = null, evidence = undefined, requests = []) {
      const group = subject ? 'student' : 'teacher';
      const key = [group, type, c.id, s?.id || month, student || ''].join(':');
      const parts = [key, detail, s?.tutor || tutor || c.lead];
      const digest = () => createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24);
      let fingerprint = digest();
      if (requests.length) {
        const prior = d.cases?.[key];
        // Keep a pre-upgrade decision only if all matching publications predate it.
        const legacy = prior?.alert.fingerprint === fingerprint &&
          requests.every(r => Date.parse(r.revision) <= Date.parse(prior.stamp));
        if (!legacy) {
          parts.push(requests.map(r => JSON.stringify([r.id, r.revision ?? r])).sort());
          fingerprint = digest();
        }
      }
      alerts.push({
        key,
        fingerprint,
        group,
        type,
        title,
        detail,
        room: c.id,
        session: s?.id,
        evidence,
        reviewIds: requests.length ? requests.map(r => r.id) : undefined,
        student,
        tutor: s?.tutor || tutor || c.lead,
        day: s?.day || cut,
        level: high ? 'Cao' : 'Vừa',
      });
    }
    for (const s of period) {
      const label = s.day + ' · ' + s.start + '–' + s.finish;
      if (s.missing) add('attendance', 'Chưa đủ điểm danh', label, s, null, true);
      if (s.status !== 'completed') continue;
      if ((overrides[s.id] ?? r.requireHomework) && !s.groups.some((g) => g.category === 'homework'))
        add('homework', 'Chưa giao BTVN', label, s);
    }
    const responsible =
      d.terms.find((a) => matches(a) && a.day <= cut)?.tutor || period.at(-1)?.tutor || c.lead;
    if (current && !live.some((x) => x.status === 'scheduled' && !x.over))
      add('schedule', 'Thiếu lịch học', 'Lớp đang hoạt động, chưa có buổi tiếp theo.');
    if (r.target && cut >= start && (current || period.length)) {
      const plan = targetByDay(r.target, cut, end);
      if (done.length < plan)
        add(
          'progress',
          'Chậm tiến độ',
          done.length + '/' + plan + ' buổi đến ' + cut + ' · Mục tiêu tháng ' + r.target,
          null,
          null,
          false,
          false,
          responsible,
          done.map(s => s.id),
        );
    }
    const ids = new Set([
      ...done.flatMap((s) => s.roster),
      ...d.attendance.filter((a) => matches(a) && a.day >= start && a.day <= cut).map((a) => a.student),
    ]);
    if (current)
      for (const e of d.enrollments.filter(matches)) {
        if (e.kind === 'pause' && !e.resolved && e.expected && e.expected <= shift(today, r.hold))
          add('hold', 'Đến hạn học lại', 'Dự kiến ' + e.expected, null, e.student, e.expected <= today, true);
        if (!e.finish && finish && finish >= today && finish <= shift(today, r.ending))
          add(
            'ending',
            'Sắp kết thúc chương trình',
            'Lớp kết thúc ' + finish,
            null,
            e.student,
            false,
            true,
          );
      }
    for (const id of ids) {
      const p = people.get(id);
      if (!p) continue;
      const relevant = done.filter((s) => s.roster.includes(id) || marks.has(s.id + id));
      const records = relevant.map((s) => marks.get(s.id + id));
      const known = records.filter((a) => a && ['absent', 'attended'].includes(a.status));
      const attended = known.filter((a) => a.status === 'attended').length;
      const reviews = d.reviews.filter(
        (a) =>
          matches(a) &&
          a.student === id &&
          a.status === 'published' &&
          (a.month || a.day?.slice(0, 7)) === month,
      );
      const due = r.due ? month + '-' + String(r.due).padStart(2, '0') : end;
      if (r.requireReview && attended && today >= due && !reviews.some((a) => a.period === 'month'))
        add(
          'review',
          'Thiếu nhận xét tháng',
          'Hạn ' + due + ' · ' + attended + ' buổi có mặt',
          null,
          id,
          false,
          false,
          responsible,
        );
      const requests = reviews.filter(a => [a.summary, a.blocker, a.next, JSON.stringify(a.tags)].some(asksForSupport));
      if (requests.length)
        add(
          'support',
          'Gia sư đề nghị hỗ trợ',
          'Có đề nghị hỗ trợ trong nhận xét công bố tháng ' + month,
          null,
          id,
          true,
          true,
          null,
          undefined,
          requests,
        );
      const streak = tail(records, (a) => a?.status === 'absent');
      if (streak.length >= r.absence)
        add(
          'absence',
          'Nghỉ ' + streak.length + ' buổi liên tiếp',
          streak.map((a) => a.day).join(', '),
          null,
          id,
          true,
          true,
          null,
          streak.map(a => a.session),
        );
      if (known.length >= r.minimum && attended * 100 < r.attendance * known.length)
        add(
          'low',
          'Chuyên cần thấp',
          attended + '/' + known.length + ' buổi · ' + Math.round((attended * 100) / known.length) + '%',
          null,
          id,
          false,
          true,
          null,
          known.map(a => a.session),
        );
      const work = relevant.filter(
        (s) =>
          marks.get(s.id + id)?.status === 'attended' &&
          s.groups.some((g) => g.category === 'homework' && g.required?.[id]?.length !== 0) &&
          (overrides[s.id] ?? r.requireHomework),
      );
      const missed = tail(work, (s) => results(p, s, true)?.attempts === 0);
      if (missed.length >= r.homework)
        add(
          'noWork',
          'Chưa nộp BTVN ' + missed.length + ' buổi có giao bài',
          missed.map((s) => s.day).join(', '),
          null,
          id,
          true,
          true,
          null,
          missed.map(s=>s.id),
        );
      const scored = relevant
        .filter((s) => marks.get(s.id + id)?.status === 'attended' && s.groups.some(g => g.required?.[id]?.length !== 0))
        .slice(-r.decline);
      const scores = scored.map((s) => results(p, s, false));
      if (
        scores.length === r.decline &&
        scores.every((a, i) => a?.attempts && (!i || a.rate < scores[i - 1].rate))
      )
        add(
          'decline',
          'Tỷ lệ giải đúng giảm liên tiếp',
          scores.map((a) => a.rate + '%').join(' → '),
          null,
          id,
          false,
          true,
          null,
          scored.map(s=>s.id),
        );
    }
  }
  return alerts;
}
module.exports = { quality, validRules, defaults, targetByDay };
