type Slot = { weekday: number; start: string; finish: string };

const daily = (start: string, finish: string) =>
  [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({ weekday, start, finish }));

export const templates = [
  ...daily('14:30', '16:00'),
  ...daily('17:30', '19:00'),
  ...daily('20:00', '21:30'),
  { weekday: 0, start: '07:30', finish: '09:00' },
  { weekday: 0, start: '09:30', finish: '11:00' },
];

export function selected(slots: Slot[], target: Slot) {
  return slots.some((s) => s.weekday === target.weekday && s.start === target.start && s.finish === target.finish);
}

// A class ending at 20:00 also blocks the 20:00 template.
export function touches(a: Slot, b: Slot) {
  return a.weekday === b.weekday && a.start <= b.finish && b.start <= a.finish;
}

export function available(slots: Slot[] = templates, busy: Slot[] = []) {
  return templates.filter((s) => selected(slots, s) && !busy.some((b) => touches(b, s)));
}

export function matches(free: Slot[], request: Slot) {
  const relevant = templates.filter((s) => touches(s, request));
  return relevant.length > 0 && relevant.every((s) => selected(free, s));
}
