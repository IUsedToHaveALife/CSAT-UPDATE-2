import { verifiedOJProfile } from '../../../lib/verified-oj-profile.ts';

export const titles = {
  enroll: 'Thêm vào lớp',
  transfer: 'Chuyển lớp',
  pause: 'Tạm dừng',
  resume: 'Học lại',
  leave: 'Nghỉ học',
  finish: 'Hoàn thành',
};
export type Kind = keyof typeof titles;
export type Student = {
  id: string;
  name: string;
  status: import('../status').StudentStatus;
  province: string;
  dob: string;
  contact: string;
  phone: string;
  parent: string;
  parent_link: string;
  notes: string;
  revision: number;
  parent_id: string;
  parent_opt_out: boolean;
  parent_active: boolean;
  parent_google: string | null;
  username: string;
  profile: number;
  extra: Record<string, string>;
  missing: string[];
  pending: boolean;
  issue?: string;
};
export type Room = {
  teachingFormat?: 'individual' | 'group' | null;
  fixedWeek?: import('@/lib/class-week').Week;
  id: string;
  name: string;
  status: string;
  program: string;
  start: string;
  finish: string;
  tutor: string;
  tutorId: string | null;
  org: string;
};
type Entry = { student: string; room: string; day: string };
export type Enrollment = Entry & {
  id: string;
  start: string;
  finish: string;
  fee: number;
  kind: Kind;
  expected: string;
  keep: boolean;
  reason: string;
  resolved: string;
  resolution: Kind;
};
type Session = {
  id: string;
  room: string;
  day: string;
  start: string;
  finish: string;
  status: string;
  locked: boolean;
  roster: string[];
  groups: { contest_id: number; category: string; required?: Record<string, number[]> }[];
};
type Attendance = Entry & {
  session: string;
  status: string;
  absence: string;
  fee: number;
  billable: boolean;
  notes: string;
  locked: boolean;
};
type Payment = Entry & { id: string; period: string; status: string; amount: number; balance: number };
export type Note = {
  id: string;
  body: string;
  category: string;
  pinned: boolean;
  day: string;
  handoff: string;
  revision: number;
  updated: string;
  actor: string;
};
type Input = {
  kind: Kind;
  student: string;
  source: string;
  target: string;
  date: string;
  reason: string;
  fee: number;
  expected: string;
  keep: boolean;
};
export type Preview = {
  clean: Input;
  exits: Enrollment[];
  rooms: Room[];
  affected: Session[];
  added: Session[];
  conflicts: { day: string; time: string; room: string; other: string }[];
  unpaid: Payment[];
  unbilled: Attendance[];
  token: string;
};
export type Data = {
  day: string;
  list: Student[];
  classes: Room[];
  enrollments: Enrollment[];
  sessions: Session[];
  attendance: Attendance[];
  payments: Payment[];
  jobs: { id: string; student: string; day: string; payload: Input; error: string }[];
  reminders: { student: string; day: string }[];
  other?: (Entry & { contest_id: number })[];
  judge: null | {
    users: number[];
    names: Record<number, string>;
    keys?: Record<number, string>;
    problems: Record<number, number[]>;
    attempts: {
      id: number;
      user: number;
      day: string;
      contest: number | null;
      problem: number;
      code: string;
      name: string;
      result: string;
      points: number;
      language: string;
    }[];
  };
  notes: Note[];
  history: { author: string; action: string; detail: Record<string, unknown>; stamp: string }[];
  reviews: {
    id: string;
    version: string;
    attitude: string;
    logic: string;
    history: {id:number;author:string;stamp:string;before:string[];after:string[]}[];
    room: string;
    day: string;
    status: string;
    period: 'session' | 'day' | 'month' | 'week';
    month_year: string | null;
    done: string;
    blocker: string;
    next: string;
    summary: string;
  }[];
};
export const held = (e: Enrollment) => e.kind === 'pause' && !e.resolved;
export const money = (n: number) => (n == null ? 'Chưa đặt' : n.toLocaleString('vi-VN') + ' đ');
export const date = (s: string) => (s ? s.split('-').reverse().join('/') : '—');
export const room = (d: Data, id: string) => d.classes.find((c) => c.id === id)?.name || '—';
export const debt = (a: Payment[]) =>
  a.reduce((n, p) => n + (p.status === 'paid' ? 0 : Math.max(0, p.balance)), 0);
export function feeStatus(payments: Payment[]) {
  if (!payments.length) return 'Chưa có dữ liệu';
  if (debt(payments) > 0) {
    return payments.some(p => p.amount > 0 && (p.status === 'paid' || p.amount > p.balance))
      ? 'Đã nộp một phần' : 'Chưa nộp';
  }
  return payments.some(p => p.balance < 0) ? 'Dư cần hoàn' : 'Đã nộp';
}
export const percent = (n: number, m: number) => (m ? Math.round((n * 100) / m) + '%' : '—');
export function summarize(d: Data, p: Student, filter = { room: '', from: '', to: '' }) {
  const own = (x: { student: string }) => x.student === p.id;
  const during = (day: string) => (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to);
  const matches = (x: { day: string; room: string }) =>
    (!filter.room || filter.room === x.room) && during(x.day);
  const enrollments = d.enrollments.filter(own);
  const active = enrollments.filter((e) => !e.finish && (!e.start || e.start <= d.day));
  const holds = enrollments.filter(held);
  const jobs = d.jobs.filter(own);
  const upcoming = enrollments.filter((e) => !e.finish && e.start > d.day);
  const live = [...active, ...holds, ...upcoming];
  const status = p.status;
  const attendance = d.attendance.filter((a) => own(a) && matches(a));
  const attended = attendance.filter((a) => a.status === 'attended').length;
  const absent = attendance.filter((a) => a.status === 'absent').length;
  const streak = [...new Set(attendance.map((a) => a.room))].some((id) => {
    const pair = attendance.filter((a) => a.room === id).slice(0, 2);
    return pair.length === 2 && pair.every((a) => a.status === 'absent');
  });
  const payments = d.payments.filter(
    (x) => own(x) && matches({ ...x, day: /^\d{4}-\d\d$/.test(x.period) ? x.period + '-01' : x.day }),
  );
  const balance = debt(payments);
  const fees = feeStatus(payments);
  const parent = !p.parent_id
    ? p.parent_opt_out ? 'Không có nhu cầu' : 'Chưa liên kết'
    : 'Đã liên kết';
  const access = !p.parent_id ? '' : p.parent_active ? 'Được xem' : 'Đã khóa';
  const google = !p.parent_id ? '' : p.parent_google === 'active' ? 'Đã liên kết' : p.parent_google ? 'Đã khóa' : 'Chưa liên kết';
  const oj = p.pending
    ? 'Chờ đối soát'
    : p.issue === 'inactive'
      ? 'Ngừng đồng bộ'
      : p.issue
        ? 'Cần kiểm tra'
        : !p.profile
          ? 'Chưa liên kết'
          : p.missing?.length
            ? 'Thiếu quyền'
            : 'Đã liên kết';
  const flags: string[] = [];
  if (!p.parent_id && !p.parent_opt_out && p.phone) flags.push('Chờ xác minh phụ huynh');
  if (p.parent_id && !p.parent_active) flags.push('Hồ sơ phụ huynh đã khóa');
  if (streak) flags.push('Vắng liên tiếp');
  if (holds.some((e) => e.expected <= d.day)) flags.push('Đến hạn học lại');
  else if (holds.some((e) => Date.parse(e.expected) - Date.parse(d.day) <= 7 * 86400000))
    flags.push('Sắp học lại');
  if (d.reminders.some((r) => own(r) && r.day <= d.day)) flags.push('Có lời nhắc');
  if (jobs.some((j) => j.error)) flags.push('Lỗi lịch');
  if (balance) flags.push('Còn nợ');
  if (oj !== 'Đã liên kết' && oj !== 'Ngừng đồng bộ') flags.push('OJ · ' + oj);
  return {
    p,
    active,
    holds,
    upcoming,
    live,
    enrollments,
    jobs,
    status,
    attendance,
    attended,
    absent,
    streak,
    payments,
    balance,
    fees,
    parent,
    access,
    google,
    oj,
    flags,
    matches,
  };
}
export function directoryRow(d: Data, p: Student) {
  const base = summarize(d, p);
  const own = (x: { student: string }) => x.student === p.id;
  const sessions = d.sessions.filter((s) => s.roster.includes(p.id));
  const available = verifiedOJProfile(p, d.judge) !== null;
  const contests = [
    ...sessions
      .filter((s) => s.status === 'completed')
      .flatMap((s) => s.groups.map((g) => ({ ...g, day: s.day, room: s.room }))),
    ...(d.other || []).filter((x) => own(x) && x.day <= d.day).map((x) => ({ ...x, category: 'other' })),
  ];
  const attempts = available && d.judge ? d.judge.attempts.filter((a) => a.user === p.profile) : [];
  const homework = new Map<number, Set<number>>();
  for (const c of contests) {
    if (c.category !== 'homework') continue;
    const id = c.contest_id;
    const tasks = homework.get(id) ?? new Set<number>();
    const assigned = 'required' in c ? c.required?.[p.id] : undefined;
    for (const problem of assigned ?? d.judge?.problems[id] ?? []) tasks.add(problem);
    homework.set(id, tasks);
  }
  const problems = [...homework].flatMap(([id, tasks]) => [...tasks].map(problem => ({ id, problem })));
  const solved = problems.filter((x) =>
    attempts.some((a) => a.contest === x.id && a.problem === x.problem && a.result === 'AC'),
  ).length;
  const ratio =
    available && [...homework.keys()].every((id) => d.judge?.problems[id]?.length) ? percent(solved, problems.length) : '—';
  return { ...base, available, attempts, ratio };
}
export type Row = ReturnType<typeof summarize>;
export async function post<T>(input: object, path = 'students'): Promise<T> {
  const res = await fetch('/api/local/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(Error(data.error || 'Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.'), { status: res.status });
  return data;
}
