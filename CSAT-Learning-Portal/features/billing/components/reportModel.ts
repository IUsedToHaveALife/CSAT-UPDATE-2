import { date, money } from '@/features/students/components/studentModel';
import type { EventRow } from './JournalDesk';
import { reasons } from '@/features/classes/components/qualityModel';
import { simplify } from '../funds';

export const reportKeys = ['overview', 'finance', 'students', 'tutors', 'classes'];
export const sections = ['Tổng quan', 'Tài chính', 'Học viên', 'Gia sư', 'Lớp học'];
export const titles: Record<string, string> = {
  students: 'Học viên đang học',
  held: 'Tạm dừng',
  left: 'Đã nghỉ',
  completed: 'Hoàn thành',
  tutors: 'Gia sư thực dạy',
  classes: 'Lớp đã học',
  sessions: 'Buổi đã học',
  unclosed: 'Buổi chưa chốt',
  attendance: 'Chuyên cần',
  tuition: 'Học phí phát sinh',
  salary: 'Lương phát sinh',
  center: 'Phần trung tâm',
  cashIn: 'Thực thu sau hoàn',
  cashOut: 'Thực chi lương',
  flow: 'Dòng tiền thuần',
  invoices: 'Học phí theo kỳ',
  paid: 'Đã thu theo kỳ',
  rate: 'Tỷ lệ thu theo kỳ',
  debt: 'Còn phải thu',
  refund: 'Đã hoàn học phí',
  support: 'Cần hỗ trợ',
  ending: 'Sắp kết thúc khóa',
  attention: 'Học viên cần lưu ý',
  homework: 'Hoàn thành BTVN',
  linked: 'Đã liên kết OJ',
  coverage: 'Có dữ liệu OJ',
  week: 'Hoạt động 7 ngày',
  month: 'Hoạt động 30 ngày',
  inactive: 'Chưa nộp trong 30 ngày',
  contests: 'Contest đã giao',
  submissions: 'Lượt nộp',
  solved: 'Lượt bài giải được',
  unsynced: 'Lớp cần kiểm tra đồng bộ',
  behind: 'Lớp chậm tiến độ',
  busy: 'Gia sư còn việc',
};
export const codes = [
  ['students', 'tutors', 'classes', 'sessions', 'attendance', 'homework', 'tuition', 'flow'],
  [
    'tuition',
    'salary',
    'center',
    'flow',
    'cashIn',
    'cashOut',
    'refund',
    'rate',
    'invoices',
    'paid',
    'debt',
    'unclosed',
  ],
  [
    'students',
    'held',
    'left',
    'completed',
    'attention',
    'support',
    'ending',
    'attendance',
    'homework',
    'linked',
    'coverage',
    'week',
    'month',
    'inactive',
    'submissions',
    'solved',
  ],
  ['tutors', 'classes', 'sessions', 'salary', 'busy'],
  ['classes', 'students', 'sessions', 'attendance', 'contests', 'unsynced', 'behind'],
];
export const rates = ['attendance', 'homework', 'rate'];
export const amounts = [
  'tuition',
  'salary',
  'center',
  'flow',
  'cashIn',
  'cashOut',
  'invoices',
  'paid',
  'debt',
  'refund',
];
type Metrics = Record<string, number | null>;
type Attendance = { attended: number; marks: number };
type Samples = Attendance & { solved: number; required: number };
type CashRow = EventRow & { ownerId?: string };
export type Person = Attendance & {
  roomIds: string[];
  hw: { n: number; ac: number } | null;
  id: string;
  name: string;
  classes: string;
  state: string;
  attendance: number | null;
  homework: number | null;
  tasks: string;
  alerts: {
    type: string;
    title: string;
    detail: string;
    room: string;
    name: string;
    overdue: boolean;
    threshold?: { attendance: number; minimum: number };
    sessions: { id: string; day: string; attended: boolean }[];
  }[];
  debt: number;
  linked: boolean;
  verified: boolean;
  attempts: number | null;
  solved: number | null;
  last: string | null;
  month: boolean | null;
  week: boolean | null;
};
type Room = Attendance & {
  closedSessions: number;
  id: string;
  name: string;
  students: number;
  change: number;
  planned: number;
  sessions: number;
  cancelled: number;
  attendance: number | null;
  progress: number | null;
  due: number | null;
  target: number | null;
  behind: boolean;
  tuition: number;
  salary: number;
  center: number;
  avg: number | null;
  sync: string | null;
  alerts: string[];
};
type Teacher = {
  id: string;
  name: string;
  classes: number;
  students: number;
  sessions: number;
  attendance: number | null;
  expected: number;
  timed: number;
  onTime: number;
  reviewed: number;
  reviewPairs: number;
  review: number | null;
  salary: number;
  tuition: number;
  center: number;
  alerts: {
    type: string;
    roomId: string;
    studentId?: string;
    session?: string;
    title: string;
    room: string;
    student?: string;
    detail: string;
  }[];
};
export type Report = {
  loadedAt: string;
  priorCut: string;
  samples: Samples;
  priorSamples: Samples;
  metrics: Metrics;
  progressCount: number;
  prior: Metrics;
  trend: {
    month: string;
    tuition: number;
    center: number;
    salary: number;
    cashIn: number;
    cashOut: number;
    flow: number;
    students: number;
    sessions: number;
  }[];
  pupils: Person[];
  rooms: Room[];
  teachers: Teacher[];
  cash: CashRow[];
  receivables: { period: string; balance: number }[];
  oj: boolean;
  cut: string;
  open: { id: string; room: string; day: string; name: string }[];
};
export type Cell = string | number | null;
export type Table = {
  kind: 'students' | 'oj' | 'teachers' | 'rooms' | 'cash' | 'sync' | 'pending' | 'trend';
  title: string;
  headers: string[];
  rows: {
    cells: Cell[];
    pupil?: Person;
    href?: string;
    details?: string[];
    teacher?: Teacher;
    room?: Room;
    event?: CashRow;
    pending?: Report['open'][number];
    trend?: Report['trend'][number];
  }[];
};
const pct = (v: number | null) => (v == null ? null : v + '%');
export const mon = (m: string) => m.slice(5) + '/' + m.slice(0, 4);
export const prev = (m: string) => new Date(Date.parse(m + '-01') - 86400000).toISOString().slice(0, 7);
export const display = (k: string, n: number | null) =>
  n == null
    ? '—'
    : amounts.includes(k)
      ? money(n)
      : rates.includes(k)
        ? n.toLocaleString('vi-VN') + '%'
        : n.toLocaleString('vi-VN');
const yes = (v: boolean | null) => (v == null ? null : v ? 'Có' : 'Không');
export function delta(k: string, n: number | null, p: number | null) {
  if (n == null || p == null) return 'Chưa đủ dữ liệu';
  if (n === p) return 'Không đổi';
  const gap = Math.round((n - p) * 100) / 100;
  return (
    (gap > 0 ? '+' : '') +
    (rates.includes(k) ? gap + ' điểm %' : display(k, gap)) +
    (amounts.includes(k) && p > 0
      ? ' (' + (gap > 0 ? '+' : '') + Math.round((1000 * gap) / p) / 10 + '%)'
      : '')
  );
}
export function tables(d: Report, tab: number, month: string, compare: string): Table[] {
  const students = (): Table => ({
    kind: 'students',
    title: 'Hồ sơ học sinh',
    headers: ['Học sinh', 'Trạng thái', 'Lớp', 'Chuyên cần', 'BTVN', 'Nợ theo kỳ (đ)', 'Cần lưu ý'],
    rows: d.pupils.map((p) => ({
      cells: [p.name, p.state, p.classes, pct(p.attendance), pct(p.homework), p.debt, p.tasks || ''],
      href: '/admin/students/' + p.id,
      pupil: p,
    })),
  });
  const teachers = (): Table => ({
    kind: 'teachers',
    title: 'Theo gia sư',
    headers: [
      'Gia sư',
      'Lớp',
      'Học sinh',
      'Đã dạy',
      'Điểm danh đúng giờ',
      'Nhận xét tháng',
      'Học phí (đ)',
      'Lương (đ)',
      'CSAT (đ)',
      'Việc còn lại',
    ],
    rows: d.teachers.map((t) => ({
      cells: [
        t.name,
        t.classes,
        t.students,
        t.sessions,
        pct(t.attendance),
        pct(t.review),
        t.tuition,
        t.salary,
        t.center,
        t.alerts.length,
      ],
      href: '/admin/tutors/' + t.id,
      teacher: t,
      details: [
        'Có dữ liệu thời gian cho ' + t.timed + '/' + t.expected + ' buổi đến hạn.',
        ...t.alerts.map((a) => [a.room, a.student, a.title, a.detail].filter(Boolean).join(' · ')),
      ],
    })),
  });
  const rooms = (): Table => ({
    kind: 'rooms',
    title: 'Theo lớp',
    headers: [
      'Lớp',
      'Sĩ số',
      'Tăng giảm',
      'Đã xếp',
      'Đã học',
      'Đã hủy',
      'Chuyên cần',
      'Tiến độ',
      'Học phí (đ)',
      'Lương (đ)',
      'CSAT (đ)',
      'CSAT/buổi (đ)',
    ],
    rows: d.rooms.map((r) => ({
      cells: [
        r.name,
        r.students,
        r.change,
        r.planned,
        r.sessions,
        r.cancelled,
        pct(r.attendance),
        pct(r.progress),
        r.tuition,
        r.salary,
        r.center,
        r.avg,
      ],
      href: '/admin/classes/' + r.id,
      room: r,
      details: r.alerts,
    })),
  });
  const oj = (): Table => ({
    kind: 'oj',
    title: 'Hoạt động CSATOJ',
    headers: [
      'Học sinh',
      'Liên kết',
      '7 ngày',
      '30 ngày',
      'Lượt nộp',
      'Bài giải được',
      'BTVN',
      'Nộp gần nhất',
    ],
    rows: d.pupils.map((p) => ({
      cells: [
        p.name,
        yes(p.linked),
        yes(p.week),
        yes(p.month),
        p.attempts,
        p.solved,
        pct(p.homework),
        p.last?.includes('-') ? date(p.last) : p.last,
      ],
      href: '/admin/students/' + p.id,
      pupil: p,
    })),
  });
  const sync = (): Table => ({
    kind: 'sync',
    title: 'Đồng bộ lớp hiện tại',
    headers: ['Lớp', 'Trạng thái'],
    rows: d.rooms.map((r) => ({
      cells: [r.name, r.sync === null ? null : r.sync || 'Không có cảnh báo'],
      room: r,
      href: '/admin/oj/access?owner=' + r.id,
    })),
  });
  const cash = (): Table => ({
    kind: 'cash',
    title: 'Thu chi thực tế',
    headers: ['Ngày', 'Chứng từ', 'Đối tượng', 'Kỳ', 'Mã', 'Dòng tiền (đ)', 'Người ghi', 'Mã dòng'],
    rows: d.cash.map((e) => ({
      event: e,
      cells: [
        e.day ? date(e.day) : date(e.date) + ' (ngày ghi sổ)',
        e.salary ? 'Chi lương' : e.delta < 0 ? 'Hoàn học phí' : 'Thu học phí',
        e.name,
        e.period,
        e.ref || e.code || '—',
        e.salary ? -e.delta : e.delta,
        e.admin,
        e.id,
      ],
      href:
        '/admin/billing?' +
        new URLSearchParams({
          view: 'journal',
          focus: e.account,
          event: e.id,
          report: month,
          compare,
        }),
    })),
  });
  const pending = (): Table => ({
    kind: 'pending',
    title: 'Buổi đã học chưa chốt',
    headers: ['Lớp', 'Ngày học'],
    rows: d.open.map((x) => ({
      pending: x,
      cells: [x.name, date(x.day)],
      href: '/admin/classes/' + x.room + '?tab=schedule&session=' + x.id,
    })),
  });
  const trend = (): Table => ({
    kind: 'trend',
    title: 'Diễn biến 6 tháng',
    headers: [
      'Tháng',
      'Học sinh',
      'Buổi học',
      'Học phí (đ)',
      'Lương (đ)',
      'CSAT (đ)',
      'Thực thu (đ)',
      'Thực chi (đ)',
      'Dòng tiền (đ)',
    ],
    rows: d.trend.map((r) => ({
      trend: r,
      cells: [
        mon(r.month),
        r.students,
        r.sessions,
        r.tuition,
        r.salary,
        r.center,
        r.cashIn,
        r.cashOut,
        r.flow,
      ],
      href: '/admin/billing?month=' + r.month,
    })),
  });
  return [
    [trend, pending],
    [cash, rooms, teachers, trend, pending],
    [students, oj],
    [teachers],
    [rooms, sync],
  ][tab].map((build) => build());
}

export const states = { students: 'Đang học', held: 'Tạm dừng', left: 'Đã nghỉ', completed: 'Hoàn thành' };
export const labels: Record<string, string> = {
  ...states,
  attention: 'Cần lưu ý',
  ...reasons,
  support: 'Cần hỗ trợ',
  ending: 'Sắp kết thúc khóa',
  inactive: titles.inactive,
  unknown: 'Chưa xác minh OJ',
};
export const filtersByKind = {
  teachers: ['busy', 'missing', 'review', 'work', 'late', 'schedule', 'timing'],
  rooms: ['behind', 'noGoal', 'cancelled', 'sync'],
  sync: ['sync', 'noSync'],
  cash: ['receipt', 'refund', 'payout'],
  students: [],
  oj: [],
  pending: [],
  trend: [],
};
export const opsLabels: Record<string, string> = {
  busy: 'Còn việc',
  missing: 'Thiếu điểm danh',
  review: 'Thiếu nhận xét tháng',
  work: 'Chưa giao BTVN',
  late: 'Lớp chậm tiến độ',
  schedule: 'Thiếu lịch học',
  timing: 'Thiếu mốc giờ',
  behind: 'Chậm tiến độ',
  noGoal: 'Chưa đặt mục tiêu',
  cancelled: 'Có buổi hủy',
  sync: 'Cần kiểm tra đồng bộ',
  noSync: 'Chưa có dữ liệu đồng bộ',
  receipt: 'Thu học phí',
  refund: 'Hoàn học phí',
  payout: 'Chi lương',
};
export type Row = Table['rows'][number];
const tasks: Record<string, string> = {
  attendance: 'missing',
  review: 'review',
  homework: 'work',
  progress: 'late',
  schedule: 'schedule',
};
export function tagsFor({
  teacher,
  room,
  event,
  pupil,
}: Pick<Row, 'teacher' | 'room' | 'event' | 'pupil'>): string[] {
  if (pupil) return [...new Set(pupil.alerts.map((a) => a.type))];
  if (teacher) {
    const keys = new Set(teacher.alerts.map((a) => tasks[a.type]).filter(Boolean));
    if (teacher.expected > teacher.timed) keys.add('timing');
    if (teacher.alerts.length) keys.add('busy');
    return [...keys];
  }
  if (room)
    return [
      room.behind ? 'behind' : '',
      room.target === null ? 'noGoal' : '',
      room.sync ? 'sync' : room.sync === null ? 'noSync' : '',
      room.cancelled ? 'cancelled' : '',
    ].filter(Boolean);
  if (event) return [event.salary ? 'payout' : event.delta < 0 ? 'refund' : 'receipt'];
  return [];
}
export const emptyView = {
  owner: '',
  event: '',
  query: '',
  mode: '',
  table: 0,
  page: 1,
  sort: -1,
  desc: false,
  chart: 'students',
  more: false,
};
export type View = typeof emptyView;
export function matches(p: Person, key: string) {
  if (!key) return true;
  if (key === 'attention') return !!p.tasks;
  if (key === 'inactive') return p.verified && p.month === false;
  if (key === 'unknown') return !p.verified;
  if (Object.hasOwn(states, key)) return p.state === labels[key];
  return p.alerts.some((a) => a.type === key);
}

export function filtered(input: Table[], view: View) {
  const q = simplify(view.query);
  // Both student sheets describe the same people, even when the query matches only one sheet.
  const matched = new Set<string>();
  if (q)
    for (const t of input)
      for (const r of t.rows) {
        if (r.pupil && simplify([...r.cells, ...r.pupil.alerts.map((a) => a.name)].join(' ')).includes(q))
          matched.add(r.pupil.id);
      }
  return input.map((t, i) => {
    const rows = t.rows.filter((r) =>
      r.pupil
        ? matches(r.pupil, view.mode) && (!q || matched.has(r.pupil.id))
        : (i !== view.table ||
            ((!view.owner || r.room?.id === view.owner || r.teacher?.id === view.owner) &&
              (!view.mode || tagsFor(r).includes(view.mode)))) &&
          (!q || simplify(r.cells.join(' ')).includes(q)),
    );
    if (i === view.table && view.sort >= 0) {
      const value = (row: Table['rows'][number]) => {
        if (view.sort === 0 && row.event) return row.event.day || row.event.date;
        const v = row.cells[view.sort];
        if (typeof v === 'string' && /^\d+(?:\.\d+)?%$/.test(v)) return Number(v.slice(0, -1));
        if (typeof v === 'string' && /^\d\d\/\d\d(?:\/\d{4})?$/.test(v))
          return v.split('/').reverse().join('');
        return v;
      };
      rows.sort((a, b) => {
        const x = value(a),
          y = value(b);
        if (x == null || y == null) return Number(x == null) - Number(y == null);
        const cmp =
          typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), 'vi', { numeric: true });
        return view.desc ? -cmp : cmp;
      });
    }
    return { ...t, rows };
  });
}
