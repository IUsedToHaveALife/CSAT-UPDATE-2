export interface CalendarRange { startDate: string; endDate: string; }

/** Current business date, independent of the browser or server timezone. */
export function getVietnamDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', calendar: 'gregory',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-');
}

/** Business calendar month in Vietnam, independent of the host's timezone. */
export function getVietnamMonthRange(now: Date = new Date()): CalendarRange {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', calendar: 'gregory',
  }).formatToParts(now);
  const year = parts.find(part => part.type === 'year')!.value;
  const month = parts.find(part => part.type === 'month')!.value;
  const lastDay = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
  return { startDate: `${year}-${month}-01`, endDate: `${year}-${month}-${lastDay}` };
}

export function calcAge(dob: string | null, today = getVietnamDate()): number | null {
  if (!dob || dob > today) return null;
  return Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - Number(today.slice(5) < dob.slice(5));
}
