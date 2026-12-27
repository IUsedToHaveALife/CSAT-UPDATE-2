import type { Alert, Desk, Follow } from './deskModel';
import { normalizeKnowledgeSearch } from '../../../lib/knowledge-map-search.ts';

export const measures: Record<string, string> = {
  attendance: 'Điểm danh',
  review: 'Nhận xét',
  homework: 'BTVN',
  progress: 'Tiến độ',
  schedule: 'Lịch học',
};
export const reasons: Record<string, string> = {
  ...measures,
  absence: 'Nghỉ liên tiếp',
  low: 'Chuyên cần thấp',
  noWork: 'Chưa nộp BTVN',
  decline: 'Kết quả giảm',
  support: 'Đề nghị hỗ trợ',
  hold: 'Đến hạn học lại',
  ending: 'Sắp kết thúc chương trình',
};
export const modes = { teacher: 'Công việc gia sư', student: 'Học sinh cần lưu ý', watch: 'Theo dõi xử lý' };
export type Mode = keyof typeof modes;
export const defaults = {
  room: '',
  tutor: '',
  term: '',
  type: '',
  state: 'watch',
  owner: '',
  matrix: false,
  more: false,
};
export type Filters = typeof defaults & { month: string; mode: Mode };
export const assigned = (d: Desk, a: Alert): Follow | undefined =>
  d.cases[a.key]?.alert.fingerprint === a.fingerprint ? d.cases[a.key] : undefined;
export const detailText = (a: Alert) => a.detail.replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1');
export const responsible = (d: Desk, id: string) =>
  id === 'admin' ? 'Quản trị viên' : d.tutors.find((t) => t.id === id)?.name || 'Gia sư cũ';
export function dueText(item: Follow | undefined, today: string) {
  if (!item) return 'Chưa hẹn';
  if (item.status === 'done') return 'Đã xử lý';
  if (item.due === today) return 'Hôm nay';
  if (item.due < today)
    return 'Quá hạn ' + Math.round((Date.parse(today) - Date.parse(item.due)) / 86400000) + ' ngày';
  return 'Hẹn ' + item.due.split('-').reverse().join('/');
}
function rank(a: Alert, item: Follow | undefined, today: string) {
  if (!item) return a.level === 'Cao' ? 2 : 3;
  if (item.status === 'done') return 5;
  return item.due < today ? 0 : item.due === today ? 1 : 4;
}
export function qualityList(d: Desk, f: Filters) {
  const names = new Map([...d.tutors, ...d.classes, ...d.list].map((x) => [x.id, x.name]));
  const q = normalizeKnowledgeSearch(f.term);
  const matches = (room: string, tutor: string, student?: string) =>
    (!f.room || f.room === room) &&
    (!f.tutor || tutor === f.tutor) &&
    (!q ||
      normalizeKnowledgeSearch(
        [names.get(room), names.get(tutor), student && names.get(student)].join(' '),
      ).includes(q));
  const groups: { [k in Mode]: Alert[] } = { teacher: [], student: [], watch: [] };
  const matrix = new Map<string, { room: string; tutor: string; counts: Record<string, number> }>();
  function pair(room: string, tutor: string) {
    const key = room + '/' + tutor;
    const row = matrix.get(key) ?? { room, tutor, counts: {} as Record<string, number> };
    matrix.set(key, row);
    return row;
  }
  for (const s of d.sessions)
    if (s.day.startsWith(f.month) && s.status !== 'cancelled' && matches(s.room, s.tutor))
      pair(s.room, s.tutor);
  for (const a of d.alerts) {
    if (!matches(a.room, a.tutor, a.student) || assigned(d, a)?.status === 'done') continue;
    groups[a.group].push(a);
    if (a.group === 'teacher') {
      const row = pair(a.room, a.tutor);
      row.counts[a.type] = (row.counts[a.type] || 0) + 1;
    }
  }
  for (const x of Object.values(d.cases)) {
    const a = x.alert;
    if (matches(a.room, a.tutor, a.student)) groups.watch.push(a);
  }
  const tracked = groups.watch.filter((a) => d.cases[a.key].status === 'watch');
  const counts = { teacher: groups.teacher.length, student: groups.student.length, watch: tracked.length };
  const scoped = groups[f.mode].filter((a) => {
    if (f.mode !== 'watch') return true;
    const x = d.cases[a.key];
    return (
      (!f.owner || x.owner === f.owner) &&
      (!f.state || (f.state === 'due' ? x.status === 'watch' && x.due <= d.day : x.status === f.state))
    );
  });
  const rows = scoped
    .filter((a) => !f.type || a.type === f.type)
    .sort((a, b) => {
      const x = assigned(d, a),
        y = assigned(d, b);
      const order = rank(a, x, d.day) - rank(b, y, d.day);
      if (order) return order;
      if (x?.status === 'done' && y?.status === 'done') return y.stamp.localeCompare(x.stamp);
      return (
        (x?.due || '').localeCompare(y?.due || '') ||
        Number(b.level === 'Cao') - Number(a.level === 'Cao') ||
        a.day.localeCompare(b.day) ||
        a.key.localeCompare(b.key)
      );
    });
  return { rows, matrix, counts, scoped, groups };
}
