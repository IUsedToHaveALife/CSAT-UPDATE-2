export const CLASS_PROGRAMS = {
  A: { label: 'A · Nhập môn', program: 'basic', classType: 'Lớp A' },
  B: { label: 'B · Thi đấu cơ bản', program: 'basic', classType: 'Lớp B' },
  AB: { label: 'AB · Cơ bản (A + B)', program: 'basic', classType: 'Lớp Cơ bản' },
  C: { label: 'C · Nâng cao', program: 'advanced', classType: 'Lớp Nâng cao' },
  AC: { label: 'AC · Lộ trình gộp (A + C)', program: 'custom', classType: 'Lớp A+C' },
  BC: { label: 'BC · Lộ trình gộp (B + C)', program: 'custom', classType: 'Lớp B+C' },
  ABC: { label: 'ABC · Lộ trình gộp (A + B + C)', program: 'custom', classType: 'Lớp A+B+C' },
  E: { label: 'E · Chủ lực', program: 'custom', classType: 'Lớp E' },
  PREVOI: { label: 'PreVOI', program: 'voi', classType: 'Lớp PreVOI' },
  K: { label: 'K · Kèm riêng / tùy chỉnh', program: 'custom', classType: 'Lớp K' },
} as const;
export type ClassProgramCode = keyof typeof CLASS_PROGRAMS;
export const CLASS_TAGS = ['A', 'B', 'C', 'E', 'K'] as const;
export type ClassTag = typeof CLASS_TAGS[number];
export function classProgramTags(code?: string | null): ClassTag[] {
  if (!code || !Object.hasOwn(CLASS_PROGRAMS, code) || code === 'PREVOI') return [];
  return CLASS_TAGS.filter(tag => code.includes(tag));
}
export function canSelectClassTag(selected: ClassTag[], tag: ClassTag): boolean {
  return selected.includes(tag) || !selected.length || (['A', 'B', 'C'].includes(tag) && selected.every(t => ['A', 'B', 'C'].includes(t)));
}
export function classCodeFromTags(tags: ClassTag[]): string {
  if (!tags.length || new Set(tags).size !== tags.length || tags.some(t => !canSelectClassTag(tags.filter(x => x !== t), t))) return '';
  const code = CLASS_TAGS.filter(tag => tags.includes(tag)).join('');
  return Object.hasOwn(CLASS_PROGRAMS, code) ? code : '';
}
export function classCodesMatchingTags(tags: ClassTag[]): ClassProgramCode[] {
  return (Object.keys(CLASS_PROGRAMS) as ClassProgramCode[]).filter(code => classProgramTags(code).some(t => tags.includes(t)));
}
export const classProgramOptions = Object.entries(CLASS_PROGRAMS).filter(([code])=>code!=='PREVOI').map(([value, item]) => ({ value, label: item.label }));
export function classProgramLabel(code: string | null | undefined, legacy = '') { return code && Object.hasOwn(CLASS_PROGRAMS, code) ? CLASS_PROGRAMS[code as ClassProgramCode].label : legacy; }
