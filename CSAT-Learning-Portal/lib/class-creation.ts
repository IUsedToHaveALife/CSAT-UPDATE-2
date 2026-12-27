import type { Slot } from './class-week';

export type DraftSlot = Slot & { manual?: boolean };
export function changeStart(slot: DraftSlot, start_time: string): DraftSlot {
  if (slot.manual || !start_time) return { ...slot, start_time };
  const [hours, minutes] = start_time.split(':').map(Number);
  const end = hours * 60 + minutes + 90;
  const pad = (value: number) => String(value).padStart(2, '0');
  return {
    ...slot,
    start_time,
    end_time: end >= 1440 ? '' : pad(Math.floor(end / 60)) + ':' + pad(end % 60),
  };
}

export function planWeek(start: string, finish: string, rows: DraftSlot[]) {
  const sessions: { date: string; start_time: string; end_time: string }[] = [];
  const week = rows
    .map(({ dayOfWeek, start_time, end_time }) => ({ dayOfWeek, start_time, end_time }))
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start_time.localeCompare(b.start_time));
  const from = Date.parse(start),
    until = Date.parse(finish);
  const fail = (error: string) => ({ sessions, week, error });
  if (!Number.isFinite(until - from) || until < from || until - from > 93 * 86400000)
    return fail('Chọn ngày kết thúc từ ngày bắt đầu đến tối đa 93 ngày sau.');
  if (!week.length) return fail('Thêm ít nhất một khung giờ học.');
  for (const [i, s] of week.entries()) {
    if (!s.start_time || !s.end_time || s.start_time >= s.end_time)
      return fail('Giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.');
    const prev = week[i - 1];
    if (prev?.dayOfWeek === s.dayOfWeek && prev.end_time > s.start_time)
      return fail('Các khung giờ cùng ngày đang trùng nhau.');
  }
  for (let day = from; day <= until; day += 86400000) {
    const d = new Date(day);
    for (const s of week)
      if (s.dayOfWeek === d.getUTCDay())
        sessions.push({ date: d.toISOString().slice(0, 10), start_time: s.start_time, end_time: s.end_time });
  }
  return {
    sessions,
    week,
    error: sessions.length ? '' : 'Không có buổi học nào. Hãy đổi thứ hoặc khoảng ngày.',
  };
}
