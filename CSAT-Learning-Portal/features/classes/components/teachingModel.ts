import { verifiedOJProfile } from '../../../lib/verified-oj-profile.ts';
import type { Data, Room, Student } from '@/features/students/components/studentModel';
export const tutorChoices = [
  { key: 'skills', label: 'Ngôn ngữ', options: ['C++', 'Python', 'Scratch'] },
  {
    key: 'programs',
    label: 'Có thể dạy',
    options: ['Tỉnh', 'Dự tuyển', 'Quốc gia'],
  },
] as const;

export type Slot = { weekday: number; start: string; finish: string };
export type Tutor = {
  busy: Slot[];
  id: string;
  name: string;
  email: string;
  status: string;
  connected: boolean;
  username: string;
  university: string;
  card: {
    phone?: string;
    skills?: string;
    programs?: string;
    revision?: number;
    accepting?: boolean | null;
    slots?: Slot[];
  };
  salary: {
    period: string;
    sessions: number;
    net: number;
    tuition: number;
    csat: number;
  }[];
};
export type Class = Room & {
  classType?: string;
  pace?: import('@/lib/course-progress').Pace & {
    phase: string;
    pending: number;
    missing: number;
    waived: number;
  };
  lead: string;
  stop?: { day: string; reason: string; error: string };
};
export type Session = Data['sessions'][number] & {
  tutor: string;
  charge: boolean;
  content: string;
  cancellation: string;
  published?: { title?: string; content?: string; next_step?: string };
  over: boolean;
  missing: boolean;
  rate: number;
  period: string;
};
type Event = {
  kind: string;
  tutor: string;
  room: string;
  stamp: string;
  detail: {
    oldTutorId?: string;
    session: string;
    ids?: string[];
    reason: string;
    date?: string;
    until?: string;
    card?: Tutor['card'];
    emailChange?: { from: string; to: string };
  };
};
export type State = Omit<Data, 'sessions' | 'classes' | 'reviews' | 'history'> & {
  time: string;
  classes: Class[];
  sessions: Session[];
  tutors: Tutor[];
  events: Event[];
  terms: { room: string; tutor: string; day: string; reason: string }[];
  rates: { room: string; day: string; fee: number; reason: string }[];
  reviews: (Data['reviews'][number] & { session: string; student: string; month?: string })[];
  history: {
    id: string;
    session: string;
    operation: string;
    stamp: string;
    entity: string;
  }[];
  payouts: { day: string; tutor: string; period: string; amount: number }[];
};
export const titles = {
  transfer: 'Đổi gia sư phụ trách',
  card: 'Hồ sơ gia sư',
  extend: 'Gia hạn',
  close: 'Kết thúc lớp',
  cancel: 'Hủy lịch kết thúc',
};
export type Kind = keyof typeof titles;
export type Action = {
  batch?: Slot[];
  kind: Kind;
  tutor?: string;
  room?: string;
  date?: string;
};
export type Open = (a: Action) => void;
export type Impact = {
  title: string;
  name: string;
  teacher: string;
  org: string;
  reason: string;
  items: {
    day: string;
    start: string;
    finish: string;
    tutor?: string;
    rate: number;
  }[];
  summary: string[];
  members: string[];
  warnings: string[];
  blocked: string[];
  token: string;
};
export const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const plus = (day: string, n: number) =>
  new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
export const dayNo = (day: string) => new Date(day).getUTCDay();
export const minute = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
export const text = (s?: string) =>
  s
    ?.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd') || '';
export const student = (d: State, id: string) => d.list.find((p) => p.id === id)?.name || '—';
export const teacher = (d: State, id?: string) => d.tutors.find((t) => t.id === id)?.name || 'Chưa phân công';
export const members = (d: State, c: string) =>
  d.list.filter((p) => d.enrollments.some((e) => e.room === c && e.student === p.id && !e.finish));
export const roomName = (d: State, c: string) => d.classes.find((a) => a.id === c)?.name || '—';
export const enroll = (d: State, c: string, p: Student) =>
  d.enrollments.find((e) => e.room === c && e.student === p.id && !e.finish);
export const weekStart = (day: string) => plus(day, -((dayNo(day) + 6) % 7));
export function roster(d: State, s: Session) {
  return s.roster.map((id) => {
    const a = d.attendance.find((a) => a.session === s.id && a.student === id);
    return {
      id,
      name: student(d, id),
      status: a?.status,
      absence: a?.absence,
      notes: a?.notes,
    };
  });
}
export function lessonPay(d: State, s: Session) {
  const records = d.attendance.filter((a) => a.session === s.id && a.billable);
  const tuition = records.reduce((n, a) => n + a.fee, 0);
  return { tuition, net: tuition > 0 ? tuition - s.rate : 0 };
}
export function result(d: State, s: Session, id: string, category: string) {
  const judge = d.judge;
  const user = verifiedOJProfile(d.list.find((p) => p.id === id), judge);
  const groups = s.groups.filter((g) => g.category === category);
  if (
    !groups.length ||
    !user ||
    !judge ||
    groups.some((g) => !judge.problems[g.contest_id]?.length)
  )
    return '—';
  const all = groups.flatMap((g) =>
    (g.required?.[id] ?? judge.problems[g.contest_id]).map((problem) => ({
      problem,
      contest: g.contest_id,
    })),
  );
  const solved = all.filter((a) =>
    judge.attempts.some(
      (b) => b.user === user && b.contest === a.contest && b.problem === a.problem && b.result === 'AC',
    ),
  );
  return all.length ? solved.length + '/' + all.length : '—';
}
export function stats(d: State, c: Class) {
  const lessons = d.sessions.filter((s) => s.room === c.id),
    live = lessons.filter((s) => s.status !== 'cancelled');
  const done = live.filter((s) => s.status === 'completed');
  const plans = live.filter((s) => s.status === 'scheduled' && !s.over);
  const missing = live.filter((s) => s.missing);
  const people = members(d, c.id);
  const holds = d.enrollments.filter((e) => e.room === c.id && e.kind === 'pause' && !e.resolved);
  const active = c.status === 'active';
  const soon = active && (plans.length <= 2 || (!!c.finish && c.finish <= plus(d.day, 14)));
  const flags = [
    active ? 'Đang hoạt động' : 'Đã kết thúc',
    active && !plans.length ? 'Chưa có lịch tiếp theo' : '',
    soon ? 'Sắp kết thúc' : '',
    !c.lead ? 'Thiếu gia sư' : '',
    !c.org ? 'Chưa liên kết OJ' : '',
    !c.program ? 'Thiếu chương trình' : '',
    missing.length ? 'Thiếu điểm danh' : '',
    holds.length ? 'Có tạm dừng' : '',
  ].filter(Boolean);
  return {
    c,
    lessons,
    live,
    done,
    plans,
    missing,
    people,
    holds,
    active,
    soon,
    flags,
  };
}
export const active = (t: Tutor) => t.status === 'active' && t.connected;
export const activity = (t: Tutor) =>
  active(t) ? 'Đang hoạt động' : t.status === 'inactive' ? 'Ngừng hoạt động' : 'Chưa hoạt động';
export const acceptance = (t: Tutor) =>
  t.card.accepting == null ? 'Chưa khai báo' : t.card.accepting ? 'Nhận thêm lớp' : 'Tạm ngừng nhận';
export const tutorSections = {
  overview: 'Tổng quan',
  classes: 'Giảng dạy',
  profile: 'Hồ sơ',
  pay: 'Thù lao',
  history: 'Lịch sử',
};
export const teachingSections = {
  classes: 'Lớp phụ trách',
  students: 'Học sinh',
  schedule: 'Lịch dạy',
  quality: 'Chất lượng',
};
export function tutorTab(key: string) {
  if (key === 'account' || key === 'expertise') return 'profile';
  return Object.hasOwn(tutorSections, key) || Object.hasOwn(teachingSections, key) ? key : 'overview';
}

export function tutorEvents(d: State, id: string) {
  return d.events.filter((e) => {
    if (e.tutor === id) return true;
    if (e.detail.oldTutorId) return e.detail.oldTutorId === id;
    // Legacy transfers have only a display name. Recover the predecessor from the ordered terms.
    const day = e.detail.date;
    if (e.kind !== titles.transfer || !day) return false;
    const terms = d.terms.filter((a) => a.room === e.room && a.day <= day);
    return (
      terms[0]?.day === day &&
      terms[0].tutor === e.tutor &&
      terms[1]?.day !== day &&
      terms[1]?.tutor === id
    );
  });
}

export function pupilInClasses(d: State, rooms: Class[], pupil: Student) {
  const classes = rooms.filter((c) => enroll(d, c.id, pupil));
  const joined = new Set(classes.map((c) => c.id));
  const since = plus(d.day, -30);
  const absences = d.attendance.filter(
    (a) =>
      a.student === pupil.id &&
      joined.has(a.room) &&
      a.status === 'absent' &&
      a.day >= since &&
      a.day <= d.day,
  ).length;
  const review = d.reviews.find(
    (a) => a.student === pupil.id && joined.has(a.room) && a.status === 'published',
  );
  return { classes, absences, review };
}

export function tutorWeek(all: Session[], day: string) {
  const start = weekStart(day);
  const end = plus(start, 6);
  const week = all.filter((s) => s.day >= start && s.day <= end);
  const minutes = week.reduce((n, s) => n + minute(s.finish) - minute(s.start), 0);
  return { start, end, week, hours: Number((minutes / 60).toFixed(2)) };
}

export function loadTutor(d: State, t: Tutor, day: string) {
  const rooms = d.classes.filter((c) => c.lead === t.id && c.status === 'active');
  const all = d.sessions.filter((s) => s.tutor === t.id && s.status !== 'cancelled');
  const pupils = d.list.filter((p) => rooms.some((c) => !!enroll(d, c.id, p)));
  const since = plus(d.day, -30);
  const recent = all.filter((s) => s.over && s.day >= since);
  const missing = recent.filter((s) => s.missing);
  const tasks = recent.filter((s) => !s.groups.some((g) => g.category === 'homework'));
  const reviews = pupils.filter(
    (p) =>
      !d.reviews.some(
        (a) =>
          a.student === p.id &&
          rooms.some((c) => c.id === a.room) &&
          a.day >= since &&
          a.status === 'published',
      ),
  );
  return {
    t,
    rooms,
    pupils,
    all,
    ...tutorWeek(all, day),
    recent,
    missing,
    tasks,
    reviews,
    pending: missing.length + tasks.length + reviews.length,
  };
}
export const classPage = (id: string) => '/admin/classes/' + id;
export const tutorPage = (id: string) => '/admin/tutors/' + id;
export const lessonPage = (s: Pick<Session,'room'|'id'>) => classPage(s.room) + '?tab=schedule&session=' + s.id;
export const assignPage = (c: string, s?: string) => '/admin/oj/assign?room=' + c + '&session=' + (s || '');
