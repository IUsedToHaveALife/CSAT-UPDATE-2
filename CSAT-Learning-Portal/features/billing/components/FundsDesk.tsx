'use client';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, Download, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { useViewState } from '@/components/layout/ViewState';
import { BillingNav } from './BillingNav';
import { date, money, post } from '@/features/students/components/studentModel';
import {
  readFunds,
  fundsLimit,
  sendFunds,
  total,
  simplify,
  groups,
  excel,
  salaryText,
  type Bill,
  type Salary,
  type State,
  type Entry,
} from '../funds';
import { Collection, Reminders, ImportBank } from './Collections';
import { Pay, BankForm } from './Payouts';
import css from './Operations.module.css';
import s from './Funds.module.css';
import { Copy } from './FundsControls';

type Row = Bill | Salary;
function status(r: Row, day: string) {
  const bill = 'family' in r;
  if ('tutor' in r && !r.tutor) return 'Gia sư đã xóa';
  if (!bill && r.amount < 0) return 'Lương âm';
  if (r.balance < 0) return bill ? 'Dư cần hoàn' : 'Chi vượt';
  if (!r.balance) return bill ? 'Đã thu' : 'Đã chi';
  if (bill && r.due && r.due < day) return 'Quá hạn';
  if (r.paid > 0) return bill ? 'Thu một phần' : 'Chi một phần';
  return bill ? 'Chưa thu' : 'Chưa chi';
}
export function Modal({
  title,
  children,
  close,
  busy,
  blocked = false,
  error,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy: boolean;
  blocked?: boolean;
  error: string;
}) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = el.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className={s.dialog}
      ref={el}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-label={title}
    >
      <div className={s.top}>
        <h2>{title}</h2>
        <button className={css.btn} disabled={busy} aria-label="Đóng" onClick={close}>
          <X size={17} />
        </button>
        {error && <p role="alert" className={s.error}>{error}</p>}
      </div>
      <fieldset className={s.body} disabled={busy || blocked}>
        {children}
      </fieldset>
    </dialog>
  );
}
function Events({ events }: { events: Entry[] }) {
  return (
    <>
      {events.map((e) => (
        <div className={css.line} key={e.id}>
          <span>
            {e.ref || 'Giao dịch cũ'} · {e.day ? date(e.day) : 'Chưa rõ ngày thực hiện'}
            <small>
              {e.kind === 'reversal'
                ? 'Đảo giao dịch'
                : e.method === 'cash'
                  ? 'Tiền mặt'
                  : e.method === 'bank'
                    ? 'Chuyển khoản'
                    : e.method === 'refund'
                      ? 'Hoàn tiền'
                      : ''}{' '}
              {e.destination} {e.note}{' '}
              {e.total && e.total !== e.amount ? ' · Tổng phiếu ' + money(e.total) : ''}
            </small>
            <small>Ghi sổ {new Date(e.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small>
          </span>
          <strong>{money(e.amount)}</strong>
        </div>
      ))}
    </>
  );
}
type Charge = { id: string; day: string; time: string; amount: number; changes: { delta: number; reason: string }[] };

function BillLessons({ bill }: { bill: Bill }) {
  const [charges, set] = useState<Charge[]>();
  const [busy, load] = useState(false);
  const [error, warn] = useState('');
  async function read() {
    load(true);
    warn('');
    try {
      set(await post<Charge[]>({ op: 'funds', action: 'details', id: bill.id }, 'operations'));
    } catch (e) {
      warn((e as Error).message);
    } finally {
      load(false);
    }
  }
  return (
    <details onToggle={e => { if (e.currentTarget.open && !charges && !busy) void read(); }}>
      <summary className={css.link}>Buổi học và điều chỉnh · {bill.code}</summary>
      {busy && <small>Đang tải các buổi học…</small>}
      {error && <p role="alert">{error} <button className={css.link} onClick={read}>Thử lại</button></p>}
      {charges?.map(item => (
        <div key={item.id} className={css.line}>
          <div>
            {date(item.day)} · {item.time}
            {item.changes.length > 0 && <small>Ban đầu {money(item.amount)}</small>}
            {item.changes.map((c, i) => <small key={i}>{money(c.delta)} · {c.reason}</small>)}
          </div>
          <strong>{money(item.amount + total(item.changes, c => c.delta))}</strong>
        </div>
      ))}
      {charges && (!charges.length || total(charges, i => i.amount + total(i.changes, c => c.delta)) !== bill.amount) &&
        <p className={css.caution}>Chưa đủ chi tiết buổi để đối chiếu. Giữ nguyên số tiền trên hóa đơn.</p>}
    </details>
  );
}

function SalaryDetail({ r }: { r: Salary }) {
  return (
    <>
      <div className={css.row}>
        <div>
          <strong>
            {!r.tutor ? 'Chứng từ lịch sử · Không thể chi thêm' : r.bank ? r.bank.bank + ' · ' + r.bank.account + ' · ' + r.bank.holder : 'Thiếu tài khoản nhận'}
          </strong>
          {r.bank?.changed && (
            <small>Tài khoản đã đổi · {new Date(r.bank.stamp).toLocaleDateString('vi-VN')}</small>
          )}
        </div>
        <Copy text={salaryText(r)} label="Sao chép bảng lương" />
      </div>
      {groups(r.lessons, (l) => l.roomId || l.room).map((lessons, i) => (
        <details key={i}>
          <summary className={css.line}>
            <ChevronRight size={16} />
            <span>
              {lessons[0].room} · {lessons.length} buổi
            </span>
            <strong>{money(total(lessons, (l) => l.net))}</strong>
          </summary>
          {lessons.map((l) => (
            <div className={css.line} key={l.id}>
              <span>
                {date(l.day)} · {l.start}
                <small>
                  Học phí {money(l.tuition)} · CSAT {money(l.csat)}
                </small>
              </span>
              <strong>{money(l.net)}</strong>
            </div>
          ))}
        </details>
      ))}
    </>
  );
}

const titles = {
  collect: 'Thu học phí',
  family: 'Thu theo gia đình',
  refund: 'Hoàn học phí',
  remind: 'Nhắc học phí',
  bank: 'Tài khoản nhận lương',
  pay: 'Ghi nhận chi lương',
  import: 'Đối soát sao kê',
};
type Action = keyof typeof titles;
type Scope = { salary: boolean; focus: string; period: string; student: string; roomId: string };
export function FundsDesk({ salary, focus, period, student, roomId }: Scope) {
  const view = salary ? 'salary' : 'fees';
  const key = 'funds.' + view;
  const [data, set] = useState<State>();
  // Scope links must always open the requested record, even after a previous search.
  const scoped = !!(student || roomId || focus || period);
  const defaults = { q: '', label: '', room: '', filter: '' };
  const [saved, save] = useViewState(key, defaults);
  const [filters, update] = useState(scoped ? { ...defaults, label: period, room: roomId } : saved);
  const { q, label, room, filter } = filters;
  const [expanded, expand] = useViewState(key + '.expanded', '');
  const [focused, openFocus] = useState(focus);
  const opened = scoped ? focused : expanded;
  const [limit, more] = useViewState(key + '.limit', 30);
  const [filtersOpen, toggleFilters] = useState(false);
  const [summary, toggleSummary] = useState(false);
  const [position] = useViewState(key + '.scroll', { top: 0 });
  const loaded = !!data;
  useLayoutEffect(() => {
    if (scoped || !loaded) return;
    if (position.top) window.scrollTo({ top: position.top, behavior: 'instant' });
    // The signed-in layout keeps this bookmark across routes without rendering on every scroll.
    const track = () => { position.top = window.scrollY; };
    window.addEventListener('scroll', track);
    return () => window.removeEventListener('scroll', track);
  }, [scoped, position, loaded]);
  const [picked, pick] = useState<string[]>([]),
    [busy, loading] = useState(false),
    [error, warn] = useState(''),
    [notice, notify] = useState('');
  const [modal, open] = useState<{ action: Action; rows: Row[]; outside?: Bill[] }>();
  const lock = useRef(false);
  const [unknown, block] = useState(false);
  async function reload() {
    const d = await readFunds();
    set(d);
    pick([]);
  }
  useEffect(() => {
    let active = true;
    readFunds()
      .then((d) => {
        if (active) set(d);
      })
      .catch((e) => {
        if (active) warn(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function refresh() {
    loading(true);
    warn('');
    notify('');
    try {
      await reload();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      loading(false);
    }
  }
  async function commit(payload: object, message: string) {
    if (lock.current || unknown) return;
    lock.current = true;
    loading(true);
    warn('');
    try {
      const result = await sendFunds(payload);
      if (result?.ok !== true) throw Error();
      open(undefined);
      notify(message);
      set(undefined);
      pick([]);
      try {
        await reload();
      } catch {
        warn('Đã lưu nhưng chưa tải được số dư mới. Chọn Tải lại để kiểm tra, không ghi lại giao dịch.');
      }
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (!status || status >= 500 || (e as Error).message.startsWith('Chưa thể xác nhận')) {
        block(true);
        warn('Chưa rõ kết quả. Đóng cửa sổ, tải lại và kiểm tra lịch sử trước khi ghi tiếp.');
      } else {
        warn((e as Error).message);
      }
    } finally {
      loading(false);
      lock.current = false;
    }
  }
  const source: Row[] = data ? (salary ? data.salaries : data.invoices) : [];
  const all = source.filter(r => (!student || ('student' in r && r.student === student)) && (!focus || r.id === focus));
  const classes = (r: Row) => 'room' in r ? [r] : r.lessons;
  const rooms = new Map(all.flatMap(r => classes(r).map(c => [c.roomId, c.room] as const)));
  const periods = Array.from(new Set(all.map(r => r.period)));
  const rows = all
    .filter((r) => {
      const fields = 'family' in r ? [r.parent, r.phone, r.code, r.room] : [r.bank?.account, r.bank?.holder];
      const flag = status(r, data!.day);
      const matches =
        filter === 'Còn nợ' || filter === 'Còn phải chi'
          ? r.balance > 0
          : filter === 'Đến hẹn'
            ? 'family' in r && r.balance > 0 && r.reminders[0]?.follow && r.reminders[0].follow <= data!.day
            : filter === 'Thiếu tài khoản'
              ? 'bank' in r && !!r.tutor && !r.bank
              : filter === 'Thu một phần'
                ? r.balance > 0 && r.paid > 0
                : !filter || filter === flag;
      return (
        matches &&
        (!label || label === r.period) &&
        (!room || classes(r).some(c => c.roomId === room)) &&
        simplify([r.name, ...fields, ...classes(r).map(c => c.room)].join(' ')).includes(simplify(q))
      );
    })
    .sort((a, b) => Number(b.balance > 0) - Number(a.balance > 0));
  const selected = rows.filter((r) => picked.includes(r.id)),
    available = rows.filter((r) => r.balance > 0 && ('family' in r || r.tutor));
  const shown = rows.slice(0, limit);
  const due = total(rows, (r) => Math.max(0, r.balance));
  const late = total(rows, (r) => ('due' in r && r.due && r.due < data!.day ? Math.max(0, r.balance) : 0));
  const negative = rows.filter(r => 'tutor' in r && r.amount < 0);
  const credit = total(rows, (r) => Math.max(0, Math.min(r.paid, -r.balance)));
  const flags = salary
    ? ['Còn phải chi', 'Chưa chi', 'Chi một phần', 'Đã chi', 'Chi vượt', 'Lương âm', 'Thiếu tài khoản', 'Gia sư đã xóa']
    : ['Còn nợ', 'Chưa thu', 'Thu một phần', 'Quá hạn', 'Đã thu', 'Dư cần hoàn', 'Đến hẹn'];
  const active = { label, room: room && (rooms.get(room) || 'Lớp không có dữ liệu'), filter };
  const applied = Object.entries(active).filter(([, value]) => value);
  const count = applied.length;
  function change(patch: Partial<typeof filters>) {
    const next = { ...filters, ...patch };
    update(next);
    if (!scoped) save(next);
    pick([]);
    more(30);
  }
  function select(field: 'room' | 'label' | 'filter', title: string, options: Map<string, string>) {
    const value = filters[field];
    return (
      <select className={css.input} aria-label={title} value={value} onChange={e => change({ [field]: e.target.value })}>
        <option value="">{title}</option>
        {value && !options.has(value) && <option value={value}>{active[field]}</option>}
        {Array.from(options, ([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    );
  }
  function toggleRow(id: string) {
    (scoped ? openFocus : expand)(opened === id ? '' : id);
  }
  function show(action: Action, items = selected, outside?: Bill[]) {
    if (busy) return;
    open({ action, rows: items, outside });
    warn('');
    notify('');
  }
  const bills = (modal?.rows || []) as Bill[];
  const same = selected.every((r) => 'family' in r && r.family === (selected[0] as Bill).family);
  const batch = available.slice(0, fundsLimit);
  const allSelected = !!batch.length && batch.every((r) => picked.includes(r.id));
  async function download() {
    try {
      await excel(
        salary ? 'bang_luong' : 'cong_no',
        [
          salary ? 'Gia sư' : 'Học sinh',
          'Kỳ',
          salary ? 'Số buổi' : 'Lớp',
          salary ? 'Lương cả kỳ' : 'Học phí',
          salary ? 'Đã chi' : 'Đã thu',
          'Còn lại',
          'Trạng thái',
          ...(salary ? [] : ['Mã hóa đơn', 'Hạn đóng']),
        ],
        rows.map((r) => [
          r.name,
          r.period,
          'lessons' in r ? r.lessons.length : r.room,
          r.amount,
          r.paid,
          r.balance,
          status(r, data!.day),
          ...('family' in r ? [r.code, r.due || ''] : []),
        ]),
      );
    } catch {
      warn('Không thể xuất Excel. Vui lòng thử lại.');
    }
  }
  return (
    <div className={css.root + ' ' + s.desk}>
      <BillingNav view={view} period={period ? label : ''} />
      <div className={s.tools}>
        <div className={s.search}>
          <Search size={17} />
          <input className={css.input} type="search" aria-label="Tìm kiếm" value={q}
            onChange={e => change({ q: e.target.value })}
            placeholder={salary ? 'Tên, tài khoản…' : 'Tên, mã HP…'}
            title={salary ? 'Tên gia sư, lớp hoặc tài khoản' : 'Tên học viên, phụ huynh, lớp, số điện thoại hoặc mã HP'} />
        </div>
        <button className={css.btn + ' ' + s.toggle} aria-expanded={filtersOpen}
          onClick={() => toggleFilters(!filtersOpen)}>
          <SlidersHorizontal size={16} /> Bộ lọc{count > 0 && ' · ' + count}
        </button>
        <div className={s.filters} data-open={filtersOpen}>
          {select('label', 'Tất cả kỳ', new Map(periods.map(p => [p, p])))}
          {select('room', salary ? 'Gia sư có dạy lớp' : 'Tất cả lớp', rooms)}
          {select('filter', 'Tất cả trạng thái', new Map(flags.map(f => [f, f])))}
        </div>
      </div>
      {(data && (student || focus || q || count > 0)) && (
        <div className={s.applied}>
          {(student || focus) && <Link href={'/admin/billing?view=' + view} className={css.btn}>
            {all[0]?.name || 'Không tìm thấy chứng từ'} · {focus ? 'Xem tất cả' : 'Bỏ lọc học viên'} <X size={15} />
          </Link>}
          {applied.map(([field, value]) => (
            <button key={field} className={css.btn} onClick={() => change({ [field]: '' })}>
              {value} <X size={14} />
            </button>
          ))}
          {(q || count > 0) && <button className={css.link}
            onClick={() => change({ q: '', room: '', filter: '', label: '' })}>Đặt lại</button>}
        </div>
      )}
      <div className={s.actions}>
        <button className={css.btn} disabled={busy || (!data && !error)} onClick={refresh} aria-label="Tải lại" title="Tải lại">
          <RefreshCw size={16} />
        </button>
        <button className={css.btn} disabled={!rows.length} onClick={download}>
          <Download size={16} /> Xuất Excel
        </button>
        {!salary && <button className={css.primary} disabled={!data} onClick={() => show('import')}>Nhập sao kê</button>}
      </div>
      {notice && (
        <p role="status" className={css.notice}>
          {notice}
        </p>
      )}
      {error && !modal && (
        <p role="alert" className={css.danger}>
          {error}
        </p>
      )}
      {!data && !error && <p>Đang tải sổ…</p>}
      {data && (
        <>
          <div className={s.totals}>
            <div>
              <button aria-pressed={filter === flags[0]} onClick={() => change({ filter: filter === flags[0] ? '' : flags[0] })}>
                {salary ? 'Còn phải chi' : 'Còn phải thu'}
                <strong>{money(due)}</strong>
              </button>
              {salary ? (
                <div>Gia sư thực dạy<strong>{new Set(rows.map(r => (r as Salary).tutor).filter(Boolean)).size}</strong></div>
              ) : (
                <button aria-pressed={filter === 'Quá hạn'} onClick={() => change({ filter: filter === 'Quá hạn' ? '' : 'Quá hạn' })}>
                  Quá hạn<strong className={late ? s.late : ''}>{money(late)}</strong>
                </button>
              )}
              {summary && <>
                <div><span>{salary ? 'Lương đã chốt' : 'Học phí phải thu'}</span><strong>{money(total(rows, r => r.amount))}</strong></div>
                <div><span>{salary ? 'Đã chi' : 'Đã thu'}</span><strong>{money(total(rows, r => r.paid))}</strong></div>
              </>}
            </div>
            <button className={css.link} aria-expanded={summary} onClick={() => toggleSummary(!summary)}>
              {summary ? 'Thu gọn tổng hợp' : 'Xem tổng hợp'} <ChevronRight size={15} />
            </button>
          </div>
          {!!negative.length && (
            <p className={css.danger}>
              Lương âm · {money(total(negative, r => -r.amount))}. Kiểm tra học phí và phần trung tâm trước khi bù trừ.
            </p>
          )}
          {credit > 0 && (
            <p className={css.danger}>
              {salary ? 'Chi vượt sau điều chỉnh' : 'Thu dư cần hoàn'} · {money(credit)}
            </p>
          )}
          <section className={css.panel + ' ' + s.list} inert={busy}>
            {(summary || (salary && room)) && <small>
              {salary
                ? 'Lọc theo lớp vẫn hiển thị toàn bộ lương trong kỳ của gia sư có dạy lớp đó.'
                : 'Tổng theo hóa đơn trong bộ lọc. Chỉ tính quá hạn khi đã có hạn đóng.'}
            </small>}
            <div className={css.row}>
              <label className={s.choice}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  disabled={!available.length}
                  onChange={() => pick(allSelected ? [] : batch.map((r) => r.id))}
                />
                {available.length > fundsLimit
                  ? 'Chọn ' + fundsLimit + ' dòng đầu trong ' + available.length
                  : 'Chọn tất cả còn ' + (salary ? 'phải chi' : 'nợ') + ' (' + available.length + ')'}
              </label>
              <small>
                {rows.length} {salary ? 'bảng lương' : 'hóa đơn'}
              </small>
            </div>
            {available.length > fundsLimit && (
              <small>Mỗi lần chọn tối đa {fundsLimit} dòng. Lọc theo lớp hoặc kỳ để xử lý từng nhóm.</small>
            )}
            {!!selected.length && (
              <div className={s.bar}>
                <strong>
                  Đã chọn {selected.length} · {money(total(selected, (r) => r.balance))}
                </strong>
                <div className={css.actions}>
                  {!salary && (
                    <button className={css.btn} onClick={() => show('remind')}>
                      Nhắc học phí
                    </button>
                  )}
                  <button
                    className={css.primary}
                    disabled={!salary && !same}
                    onClick={() => show(salary ? 'pay' : 'collect')}
                  >
                    {salary ? 'Lập danh sách chi' : 'Thu học phí'}
                  </button>
                  <button className={css.btn} onClick={() => pick([])}>
                    Bỏ chọn
                  </button>
                </div>
                {!salary && !same && (
                  <small>
                    Chọn cùng một gia đình để thu chung. Có thể tạo lời nhắc riêng cho từng gia đình.
                  </small>
                )}
              </div>
            )}
            <div className={s.labels}>
              <span>{salary ? 'Gia sư và kỳ' : 'Học sinh và lớp'}</span>
              <span>{salary ? 'Lương' : 'Học phí'}</span>
              <span>{salary ? 'Đã chi' : 'Đã thu'}</span>
              <span>Còn lại</span>
              <span>Thao tác</span>
            </div>
            {shown.map((r) => {
              const bill = 'family' in r;
              const flag = status(r, data.day);
              const family = bill && r.balance > 0 ? data.invoices.filter(b => b.family === r.family && b.balance > 0) : [];
              const inside = family.filter(b => rows.includes(b));
              return (
                <article className={s.item} key={r.id}>
                  <div className={s.grid}>
                    <div className={s.person}>
                      <input
                        type="checkbox"
                        aria-label={'Chọn ' + r.name + ' ' + r.period}
                        disabled={r.balance <= 0 || (!bill && !r.tutor) || (picked.length >= fundsLimit && !picked.includes(r.id))}
                        checked={picked.includes(r.id)}
                        onChange={(e) =>
                          pick(e.target.checked ? [...picked, r.id] : picked.filter((id) => id !== r.id))
                        }
                      />
                      <button
                        aria-expanded={opened === r.id}
                        onClick={() => toggleRow(r.id)}
                      >
                        <strong>
                          {r.name} {opened === r.id ? '−' : '+'}
                        </strong>
                        <small>
                          {bill ? r.room + ' · ' : ''}
                          {r.period}
                        </small>
                        <small>
                          {bill
                            ? (r.parent || 'Chưa liên kết phụ huynh') + ' · ' + r.code
                            : r.lessons.length +
                              ' buổi · ' +
                              (!r.tutor ? 'Chỉ xem' : r.bank?.changed ? 'Tài khoản đã đổi' : r.bank?.bank || 'Thiếu tài khoản')}
                        </small>
                      </button>
                    </div>
                    {[r.amount, r.paid, r.balance].map((n, i) => (
                      <div key={i}>
                        <small className={s.mobile}>
                          {[salary ? 'Lương' : 'Học phí', salary ? 'Đã chi' : 'Đã thu', 'Còn lại'][i]}
                        </small>
                        <strong>{money(n)}</strong>
                        {i === 2 && (
                          <small
                            className={
                              r.balance === 0
                                ? s.done
                                : flag === 'Quá hạn' || r.balance < 0
                                  ? s.late
                                  : s.pending
                            }
                          >
                            {flag}
                          </small>
                        )}
                      </div>
                    ))}
                    <div className={s.controls}>
                      {r.balance > 0 && (bill || r.tutor) && (
                        <button className={css.primary} onClick={() => show(bill ? 'collect' : 'pay', [r])}>
                          {bill ? 'Thu tiền' : 'Ghi chi'}
                        </button>
                      )}
                      {bill && r.balance < 0 && (
                        <button className={css.btn} onClick={() => show('refund', [r])}>
                          Hoàn tiền
                        </button>
                      )}
                      <button className={css.link} onClick={() => toggleRow(r.id)}>
                        {r.id === opened ? 'Thu gọn' : 'Chi tiết'}
                      </button>
                    </div>
                  </div>
                  {bill && (
                    <div className={s.info}>
                      {r.due && <small>Hạn {date(r.due)}</small>}
                      {r.reminders[0] && (
                        <small>
                          Đã nhắc {date(r.reminders[0].day)}{' '}
                          {r.reminders[0].follow && ' · Hẹn ' + date(r.reminders[0].follow)}
                        </small>
                      )}
                      {r.balance > 0 && (
                        <button className={css.link} onClick={() => show('remind', [r])}>
                          Nhắc học phí
                        </button>
                      )}
                      {family.length > 1 && inside.length > 0 && inside.length <= fundsLimit && (
                        <button className={css.link} onClick={() =>
                          show('family', inside, family.filter(b => !rows.includes(b)))}>
                          Thu theo gia đình ({inside.length})
                        </button>
                      )}
                    </div>
                  )}
                  {opened === r.id && (
                    <div className={css.detail}>
                      {bill ? (
                        <>
                          <strong>
                            {r.parent || 'Phụ huynh'} · {r.phone || 'Chưa có số điện thoại'}
                          </strong>
                          <BillLessons key={r.version} bill={r} />
                          {r.reminders.map((m, i) => (
                            <small key={i}>
                              Nhắc ngày {date(m.day)} {m.follow && ' · Hẹn ' + date(m.follow)}
                            </small>
                          ))}
                        </>
                      ) : (
                        <>
                          <SalaryDetail r={r} />
                          {r.tutor && (
                            <button className={css.link} onClick={() => show('bank', [r])}>
                              {r.bank ? 'Cập nhật tài khoản' : 'Thêm tài khoản nhận'}
                            </button>
                          )}
                        </>
                      )}
                      <Events events={r.events} />
                        <div className={css.actions}>
                          <Link className={css.btn} href={'/admin/billing?view=items&focus='+r.id}>Điều chỉnh buổi học</Link>
                          <Link className={css.btn} href={'/admin/billing?view=journal&focus='+r.id}>Nhật ký và đảo giao dịch</Link>
                          {r.balance<0 && (bill || r.tutor) && <Link className={css.btn} href={'/admin/billing?view=credits&focus='+r.id}>Bù trừ giữa hai kỳ</Link>}
                        </div>
                      <Link
                        className={css.link}
                        href={'/admin/billing?view=history&period=' + encodeURIComponent(r.period)}
                      >
                        Xem kỳ đã chốt ↗
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
            {!shown.length && (
              <p className={css.empty}>Không có dòng phù hợp. Kiểm tra bộ lọc hoặc kỳ đã chốt.</p>
            )}
            {rows.length > limit && (
              <button className={css.btn} onClick={() => more(limit + 30)}>
                Xem thêm
              </button>
            )}
          </section>
          {modal && (
            <Modal
              title={titles[modal.action]}
              error={error}
              busy={busy}
              blocked={unknown}
              close={() => {
                open(undefined);
                if (unknown) {
                  set(undefined);
                  pick([]);
                  block(false);
                  warn('Chưa rõ kết quả. Chọn Tải lại và kiểm tra lịch sử trước khi ghi tiếp.');
                } else warn('');
              }}
            >
              {['collect', 'family', 'refund'].includes(modal.action) && (
                <Collection bills={bills} outside={modal.outside} data={data} commit={commit} />
              )}
              {modal.action === 'remind' && <Reminders bills={bills} data={data} commit={commit} />}
              {modal.action === 'import' && <ImportBank data={data} commit={commit} />}
              {modal.action === 'pay' && (
                <Pay salaries={modal.rows as Salary[]} data={data} commit={commit} />
              )}
              {modal.action === 'bank' && <BankForm row={modal.rows[0] as Salary} commit={commit} />}
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
