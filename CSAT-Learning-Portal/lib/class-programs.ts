export const CLASS_TYPES = ['Thông thường','Chủ lực','Kèm riêng'];
export const PROGRAM_CODES = ['A1','A2','B','C','A1B','A2B','BC'] as const;
export const CLASS_PROGRAMS = {
  A1: {label:'A1 · Nhập môn – Cấp tốc',program:'basic'},
  A2: {label:'A2 · Nhập môn – Tiêu chuẩn',program:'basic'},
  B: {label:'B · Lập trình thi đấu – Cơ bản',program:'basic'},
  C: {label:'C · Lập trình thi đấu – Nâng cao',program:'advanced'},
  A1B: {label:'A1 + B',program:'basic'},
  A2B: {label:'A2 + B',program:'basic'},
  BC: {label:'B + C',program:'custom'},
  // Read-only labels for historical classifications.
  A: { label: 'A · Nhập môn', program: 'basic' },
  AB: { label: 'AB · Cơ bản (A + B)', program: 'basic' },
  AC: { label: 'AC · Lộ trình gộp (A + C)', program: 'custom' },
  ABC: { label: 'ABC · Lộ trình gộp (A + B + C)', program: 'custom' },
  E: { label: 'E · Chủ lực', program: 'custom' },
  PREVOI: { label: 'PreVOI', program: 'voi' },
  K: { label: 'K · Kèm riêng / tùy chỉnh', program: 'custom' },
} as const;
export type ClassProgramCode = keyof typeof CLASS_PROGRAMS;
export const classProgramOptions = PROGRAM_CODES.map(value=>({value,label:CLASS_PROGRAMS[value].label}));
export const programFilters = classProgramOptions;
export function classKind(type?:string|null,code?:string|null){
  if(type&&CLASS_TYPES.includes(type))return type;
  return code==='K'?'Kèm riêng':code==='E'?'Chủ lực':'';
}
export function classProgramLabel(code: string | null | undefined, legacy = '') { return code && Object.hasOwn(CLASS_PROGRAMS, code) ? CLASS_PROGRAMS[code as ClassProgramCode].label : legacy; }
