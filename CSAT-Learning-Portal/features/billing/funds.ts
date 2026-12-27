import { date, money, post } from '@/features/students/components/studentModel';
import { amountOk, fundsLimit } from './money';
export { amountOk, fundsLimit };
export type Entry = {
  id: string;
  day: string | null;
  ref: string | null;
  amount: number;
  note: string;
  at: string;
  method?: string;
  destination?: string;
  kind?: string;
  total?: number;
};
type Base = {
  id: string;
  name: string;
  period: string;
  amount: number;
  paid: number;
  balance: number;
  events: Entry[];
  version: string;
};
export type Bill = Base & {
  student: string;
  roomId: string;
  family: string;
  parent: string | null;
  phone: string | null;
  code: string;
  room: string;
  due: string | null;
  reminders: { day: string; follow: string | null }[];
};
export type Bank = {
  bank: string;
  holder: string;
  account: string;
  revision: string;
  changed: boolean;
  stamp: string;
};
export type Salary = Base & {
  pid: string;
  tutor: string | null;
  bank: Bank | null;
  lessons: {
    id: string;
    day: string;
    start: string;
    room: string;
    roomId: string;
    tuition: number;
    csat: number;
    net: number;
  }[];
};
export type State = { day: string; invoices: Bill[]; salaries: Salary[]; refs: string[] };
export type Transfer = {
  day: string;
  ref: string;
  amount: number;
  note: string;
  method: 'cash' | 'bank' | 'refund';
};
export type Assignment = { id: string; version: string; amount: number };
export type Receipt = Transfer & { allocations: Assignment[]; allowCredit?: boolean };
export type Commit = (payload: object, message: string) => Promise<void>;
export const readFunds = () => post<State>({ op: 'funds', action: 'read' }, 'operations');
export const sendFunds = (payload: object) =>
  post<{ ok: true }>({ ...payload, op: 'funds', confirm: true }, 'operations');
export const normalize = (v: string) => v.normalize('NFKC').replace(/\s/g, '').toUpperCase();
export const simplify = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export const total = <T>(rows: T[], fn: (r: T) => number) =>
  rows.reduce((v, r) => v + Math.round(fn(r) * 100), 0) / 100;
export function groups<T>(rows: T[], key: (x: T) => string) {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(r);
  }
  return Array.from(out.values());
}
export function salaryText(s: Salary) {
  return [
    'Bảng lương ' + s.period + ' · ' + s.name,
    ...groups(s.lessons, (x) => x.roomId || x.room).map(
      (a) => a[0].room + ' · ' + a.length + ' buổi · ' + money(total(a, (x) => x.net)),
    ),
    'Thù lao đã chốt ' + money(s.amount),
    'Đã chi ' + money(s.paid),
    s.amount < 0 ? 'Số dư cần đối soát ' + money(s.balance)
      : s.balance < 0 ? 'Đã chi vượt ' + money(-s.balance) : 'Còn lại ' + money(s.balance),
  ].join('\n');
}
export function reminderText(rows: Pick<Bill, 'name' | 'room' | 'period' | 'amount' | 'paid' | 'balance' | 'due' | 'code'>[]) {
  return [
    'Dạ em chào anh/chị, trung tâm xin gửi thông tin học phí ạ.',
    ...rows.map(
      (r) =>
        r.name +
        ' · ' +
        r.room +
        ' · ' +
        r.period +
        '\nHọc phí ' +
        money(r.amount) +
        ', đã đóng ' +
        money(r.paid) +
        ', còn ' +
        money(r.balance) +
        (r.due ? ' · Hạn ' + date(r.due) : ''),
    ),
    'Tổng còn phải đóng ' + money(total(rows, (r) => r.balance)) + '.',
    'Khi chuyển khoản, anh/chị ghi giúp em mã ' +
      rows.map((x) => x.code).join(' ') +
      ' nhé. Em cảm ơn anh/chị ạ.',
  ].join('\n\n');
}
export const entry = (p: Base, n: number): Assignment => ({ id: p.id, version: p.version, amount: n });
export const transfer = (day: string, amount: number): Transfer => ({
  day,
  ref: '',
  amount,
  note: '',
  method: 'bank',
});
export async function excel(name: string, headers: string[], rows: (string | number)[][]) {
  const x = await import('xlsx');
  const wb = x.utils.book_new(),
    sheet = x.utils.aoa_to_sheet([headers, ...rows]);
  sheet['!cols'] = headers.map((h, i) => ({
    wch: Math.min(45, Math.max(h.length + 4, ...rows.slice(0, 200).map((r) => String(r[i]).length + 3))),
  }));
  x.utils.book_append_sheet(wb, sheet, 'CSAT');
  x.writeFile(wb, name + '.xlsx');
}
export const headers = ['Ngày giao dịch', 'Mã giao dịch', 'Số tiền', 'Nội dung'];
function parseDate(v: string) {
  const m = v.match(/^(\d{1,4})[./-](\d\d?)[./-](\d{1,4})(?:[T ].*)?$/);
  if (!m) return '';
  const d = (m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]])
    .map((x) => x.padStart(2, '0'))
    .join('-');
  return /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d
    ? d
    : '';
}
function parseAmount(v: string) {
  const raw = v.replace(/\s|VND|₫|đ/gi, '');
  const parts = raw.match(/^\+?(\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)(?:([.,])(\d{1,2}))?$/);
  if (!parts || (parts[2] && parts[1].includes(parts[2]))) return 0;
  return Number(parts[1].replace(/[.,]/g, '') + '.' + (parts[3] || '0'));
}
export type Statement = Receipt & {
  reason: string;
  invalid: string;
  match: boolean;
  chosen: boolean;
  anchor?: string;
  description: string;
};
export function reconcile(rows: string[][], d: State): Statement[] {
  const aliases = [
    ['ngay giao dich', 'ngay', 'date', 'transaction date', 'ngay hach toan'],
    ['ma giao dich', 'ma gd', 'so tham chieu', 'reference', 'ref', 'ma tham chieu'],
    ['so tien', 'so tien ghi co', 'ghi co', 'credit', 'amount', 'so tien vao'],
    ['noi dung', 'noi dung giao dich', 'dien giai', 'description', 'memo'],
  ];
  const fields = (r: string[]) => aliases.map((a) => r.findIndex((v) => a.includes(simplify(String(v)))));
  const index = rows.findIndex((r) => fields(r).every((n) => n >= 0));
  if (index < 0) throw Error('Thiếu cột. Vui lòng dùng mẫu sao kê bên dưới.');
  const keys = fields(rows[index]);
  const raw = rows
    .slice(index + 1)
    .filter((r) => r.some((v) => String(v).trim()))
    .map((r) => keys.map((k) => String(r[k] ?? '').trim()));
  if (!raw.length || raw.length > fundsLimit) throw Error('Mỗi lần đối soát từ 1 đến 200 giao dịch.');
  return raw.map(([when, ref, value, description]) => {
    const day = parseDate(when),
      amount = parseAmount(value),
      memo = ' ' + simplify(description) + ' ';
    const invalid =
      !day || day > d.day
        ? 'Ngày không hợp lệ'
        : !ref || ref.length > 200
          ? 'Thiếu hoặc sai mã'
          : !amountOk(amount)
            ? 'Không phải khoản thu hợp lệ'
            : d.refs.includes(normalize(ref)) ||
                raw.filter((x) => normalize(x[1]) === normalize(ref)).length > 1
              ? 'Trùng giao dịch'
              : '';
    // Resolve identity before considering the balance. A paid namesake can still be the sender.
    const codes: string[] = memo.match(/\bhp[a-z0-9]*\b/g) || [];
    const candidates = d.invoices.filter((p) => codes.length
      ? codes.includes(p.code.toLowerCase())
      : [p.name, p.parent, p.phone].some(
          (v) => v && simplify(v).length >= 3 && memo.includes(' ' + simplify(v) + ' '),
        ));
    const hits = candidates.filter((p) => p.balance > 0);
    const ambiguous = codes.length
      ? codes.length !== hits.length || codes.some(code =>
          !/^hp[a-f0-9]{12}$/.test(code) || candidates.filter(p => p.code.toLowerCase() === code).length !== 1)
      : new Set(candidates.map(p => p.student)).size > 1;
    const one = !ambiguous && hits.length > 0 && hits.length <= fundsLimit && hits.every(p => p.family === hits[0].family);
    const match =
      !invalid && one && (hits.length === 1 || codes.length > 0) && total(hits, (p) => p.balance) === amount;
    const allocations = match
      ? hits.map((p) => entry(p, p.balance))
      : one && hits.length === 1
        ? [entry(hits[0], amount)]
        : [];
    const reason = match
      ? 'Khớp'
      : ambiguous
        ? codes.length ? 'Kiểm tra mã hóa đơn' : 'Trùng thông tin học sinh'
        : !hits.length
        ? 'Chưa xác định'
        : hits.length > 1
          ? 'Nhiều hóa đơn'
          : 'Khác số tiền';
    return {
      ...transfer(day, amount),
      ref,
      note: description.slice(0, 160),
      description,
      allocations,
      reason,
      invalid,
      match,
      chosen: false,
    };
  });
}
export async function loadStatement(file: File, d: State) {
  if (!/\.(xlsx|csv)$/i.test(file.name) || file.size > 5 * 1024 * 1024)
    throw Error('Chọn tệp XLSX hoặc CSV tối đa 5 MB.');
  const x = await import('xlsx');
  const csv = /\.csv$/i.test(file.name);
  const wb = x.read(csv ? await file.text() : await file.arrayBuffer(), {
    type: csv ? 'string' : 'array',
    raw: true,
    sheets: 0,
    sheetRows: 230,
    cellFormula: false,
    cellHTML: false,
    dateNF: 'yyyy-mm-dd',
  });
  const sh = wb.Sheets[wb.SheetNames[0]];
  if (
    !sh ||
    !sh['!ref'] ||
    (sh['!fullref'] && sh['!fullref'] !== sh['!ref']) ||
    x.utils.decode_range(sh['!ref']).e.c > 100
  )
    throw Error('Bảng trống hoặc quá lớn. Hãy dùng mẫu sao kê.');
  const rows = x.utils.sheet_to_json<string[]>(sh, {
    header: 1,
    defval: '',
    raw: false,
    blankrows: false,
    dateNF: 'yyyy-mm-dd',
  });
  return reconcile(rows, d);
}
