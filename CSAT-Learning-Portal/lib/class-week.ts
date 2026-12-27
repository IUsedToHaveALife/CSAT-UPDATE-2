export type Slot = { dayOfWeek: number; start_time: string; end_time: string };
export type Week = Slot[] | null;
export function slotLabel(s: Slot) {
  return (s.dayOfWeek ? 'Thứ ' + (s.dayOfWeek + 1) : 'Chủ nhật') + ' · ' + s.start_time + '–' + s.end_time;
}
export function weekLabel(week?: Week) {
  return !week ? 'Chưa thiết lập' : week.length ? week.map(slotLabel).join('  •  ') : 'Lớp không có lịch cố định';
}
