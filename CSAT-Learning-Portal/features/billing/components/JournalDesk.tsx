'use client';
import Link from 'next/link';
import { useEffect, useState, useRef } from 'react';
import { useViewState } from '@/components/layout/ViewState';
import { FinancialHistory } from './FinancialHistory';
import { journalViews, type JournalView } from '../navigation';
import { Download, RefreshCw } from 'lucide-react';
import { date, money, post } from '@/features/students/components/studentModel';
import { AbsenceSelect } from '@/features/attendance/AbsenceSelect';
import type { AbsenceReason } from '@/features/attendance/form';
import { excel, simplify, total } from '../funds';
import { Confirm } from './FundsControls';
import { Modal } from './FundsDesk';
import css from './Operations.module.css';
import s from './Funds.module.css';
import ui from './Journal.module.css';

type Account = {
  id: string;
  owner: string | null;
  amount: number;
  name: string;
  period: string;
  room: string;
  balance: number;
  salary: boolean;
};
type Mark = { status: 'absent' | 'attended'; fee: number; absence: AbsenceReason | null };
type Item = Mark & {
  sid: string;
  roomid: string;
  id: string;
  name: string;
  teacher: string;
  room: string;
  day: string;
  time: string;
  period: string;
  bill: string | null;
  salary: string;
  amount: number;
  charge: boolean;
  last: string | null;
  original: Mark;
};
const names = {
  close: 'Chốt học phí',
  receipt: 'Thu học phí',
  refund: 'Hoàn học phí',
  pay: 'Chi lương',
  adjust: 'Điều chỉnh',
  undoAdjustment: 'Đảo điều chỉnh',
  reversal: 'Đảo thu / hoàn',
  undoPay: 'Đảo chi',
  offset: 'Bù trừ',
  undoOffset: 'Đảo bù trừ',
};
export type EventRow = {
  id: string;
  name: string;
  type: keyof typeof names;
  account: string;
  room: string;
  teacher?: string;
  stamp: string;
  date: string;
  day: string | null;
  actor?: string;
  admin: string;
  receipt?: string;
  total?: number;
  code?: string;
  period: string;
  ref?: string;
  reason: string;
  note?: string;
  item?: string;
  original?: string;
  reversed?: boolean;
  cash?: boolean;
  canUndo: boolean;
  salary?: boolean;
  otherPeriod?: string;
  delta: number;
  csat?: number;
  net?: number;
  before?: Mark;
  after?: Mark;
  pre?: number;
  balance?: number;
  salaryBefore?: number;
  salaryAfter?: number;
};
type Book = { accounts: Account[]; items: Item[]; log: EventRow[]; day: string };
type Selection = { item?: Item; reverse?: string; event?: EventRow; source?: Account };
type Preview = {
  lines: (Account & { before: number; after: number })[];
  change?: {
    before: Mark;
    salaryAfter: number;
    status: Mark['status'];
    fee: number;
    absence_reason: Mark['absence'];
    tuition_delta: number;
    csat_delta: number;
    net_delta: number;
  };
  token: string;
};
const call = <T,>(data: object) => post<T>({ ...data, op: 'journal' }, 'operations');
const stamp = (x: string) => new Date(x).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const signed = (n: number) => (n > 0 ? '+' : '') + money(n);
function mark(m: Mark) {
  return (
    (m.status === 'attended'
      ? 'Có mặt'
      : m.absence === 'excused'
        ? 'Vắng có phép'
        : m.absence === 'unexcused'
          ? 'Vắng không phép'
          : 'Vắng chưa rõ lý do') +
    ' · Đơn giá ' +
    money(m.fee)
  );
}
function debt(salary: boolean, n: number) {
  if (!n) return 'Đã cân đối';
  return (
    (salary ? (n < 0 ? 'Số dư lương cần đối soát ' : 'Còn phải chi ') : n < 0 ? 'Cần hoàn ' : 'Còn phải thu ') +
    money(Math.abs(n))
  );
}
function Edit({
  choice,
  book,
  close,
  done,
}: {
  choice: Selection;
  book: Book;
  close: () => void;
  done: (unknown?: boolean) => void;
}) {
  const { item: i, reverse, event: e, source: a } = choice;
  const [status, attendance] = useState(i?.status || 'attended'),
    [absence, absent] = useState<AbsenceReason>(i?.absence || 'unknown');
  const [fee, price] = useState(String(i?.fee ?? 0)),
    [reason, explain] = useState(''),
    [target, choose] = useState(''),
    [amount, setAmount] = useState('');
  const [preview, set] = useState<Preview>(),
    [error, warn] = useState(''),
    [busy, loading] = useState(false);
  const lock = useRef(false);
  const [uncertain, block] = useState(false);
  const options = a
    ? book.accounts.filter(
        (b) => a.owner && b.owner === a.owner && b.salary === a.salary && b.period !== a.period && b.balance > 0,
      )
    : [];
  const payload = i
    ? { kind: 'adjust', id: i.id, reverse, status, absence, fee: Number(fee), reason }
    : a
      ? { kind: 'offset', id: a.id, target, amount: Number(amount), reason }
      : { kind: 'undo', id: e!.id, reason };
  const title = i
    ? reverse
      ? 'Đảo điều chỉnh'
      : 'Điều chỉnh sau chốt'
    : a
      ? 'Bù trừ giữa hai kỳ'
      : 'Đảo giao dịch ghi sai';
  async function submit() {
    if (lock.current || uncertain) return;
    lock.current = true;
    loading(true);
    warn('');
    try {
      if (preview) {
        const saved = await call<{ok: boolean}>({ ...payload, action: 'apply', token: preview.token, confirm: true });
        if (!saved?.ok) throw Error();
        done();
      } else set(await call<Preview>({ ...payload, action: 'preview' }));
    } catch (ex) {
      const status = (ex as { status?: number }).status;
      if (preview && (!status || status >= 500)) {
        block(true);
        warn('Chưa rõ kết quả. Đóng để tải lại nhật ký và kiểm tra trước khi thử lại.');
      } else {
        set(undefined);
        warn((ex as Error).message);
      }
    } finally {
      lock.current = false;
      loading(false);
    }
  }
  return (
    <Modal title={title} close={uncertain ? () => done(true) : close} error={error} busy={busy} blocked={uncertain}>
      {i && (
        <>
          <strong>
            {i.name} · {i.room} · {date(i.day)} · {i.time}
          </strong>
          <small>
            {i.teacher} · {i.period} · Hiện tại {mark(i)}
          </small>
        </>
      )}
      {e && (
        <>
          <strong>
            {names[e.type]} · {e.name} · {e.period} · {money(e.delta)}
            <small>{e.ref || e.id} · {e.day ? date(e.day) : 'Chưa rõ ngày thực hiện'}</small>
          </strong>
          <p>
            {e.otherPeriod
              ? 'Đảo cả hai dòng bù trừ với kỳ ' + e.otherPeriod + '.'
              : 'Chỉ đảo dòng đã chọn. Các dòng khác cùng mã giao dịch được giữ nguyên.'}{' '}
            Thao tác này không chuyển tiền.
          </p>
        </>
      )}
      {a && (
        <>
          <strong>
            {a.name} · {a.period} · {debt(a.salary, a.balance)}
          </strong>
          {!options.length && (
            <p className={css.notice}>
              Chưa có kỳ khác còn nợ để bù trừ. Số dư được giữ trên kỳ này đến khi có chứng từ phù hợp.
            </p>
          )}
        </>
      )}
      {!preview ? (
        <>
          {i && !reverse && (
            <div className={s.fields}>
              <label>
                Điểm danh đúng
                <select value={status} onChange={(e) => attendance(e.target.value as Mark['status'])}>
                  <option value="attended">Có mặt</option>
                  <option value="absent">Vắng</option>
                </select>
              </label>
              <label>
                Đơn giá đúng (đ)
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fee}
                  onChange={(e) => price(e.target.value)}
                />
              </label>
              {status === 'absent' && (
                <AbsenceSelect name={i.name} charge={i.charge} value={absence} onChange={absent} />
              )}
            </div>
          )}
          {a && !!options.length && (
            <div className={s.fields}>
              <label>
                Kỳ nhận bù trừ
                <select
                  value={target}
                  onChange={(e) => {
                    choose(e.target.value);
                    setAmount(
                      String(
                        Math.min(-a.balance, options.find((o) => o.id === e.target.value)?.balance || 0),
                      ),
                    );
                  }}
                >
                  <option value="">Chọn chứng từ</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.period} · {o.room} · {money(o.balance)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Số tiền (đ)
                <input
                  type="number"
                  value={amount}
                  min="0.01"
                  step="0.01"
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
            </div>
          )}
          {(!a || !!options.length) && (
            <>
              <label>
                Lý do bắt buộc
                <textarea maxLength={160} rows={2} value={reason} onChange={(e) => explain(e.target.value)} />
              </label>
              <button
                className={css.primary}
                disabled={!reason.trim() || !fee || (!!a && (!target || !amount))}
                onClick={submit}
              >
                Xem trước thay đổi
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <p>Lý do · {reason}</p>
          {preview.change && (
            <div className={css.detail}>
              <strong>
                {mark(preview.change.before)} →{' '}
                {mark({ ...preview.change, absence: preview.change.absence_reason })}
              </strong>
              {preview.change.salaryAfter < 0 && (
                <p className={css.danger}>Lương kỳ này sau điều chỉnh là {money(preview.change.salaryAfter)}.
                  Kiểm tra học phí và phần trung tâm trước khi ghi sổ.</p>
              )}
              {[
                ['Học phí', preview.change.tuition_delta],
                ['Phần CSAT', preview.change.csat_delta],
                ['Lương gia sư', preview.change.net_delta],
              ].map(([key, n]) => (
                <div key={key} className={css.row}>
                  {key}
                  <strong>{signed(Number(n))}</strong>
                </div>
              ))}
            </div>
          )}
          {preview.lines.map((l, k) => (
            <div className={css.line} key={k}>
              <span>
                {l.name} · {l.period}
                <small>{debt(l.salary, l.before)}</small>
              </span>
              <strong>{debt(l.salary, l.after)}</strong>
            </div>
          ))}
          <button className={css.link} onClick={() => set(undefined)}>
            Sửa thông tin
          </button>
          <Confirm
            message="Tôi đã đối chiếu chứng từ và các số dư sau thay đổi."
            label="Xác nhận ghi sổ"
            disabled={busy}
            submit={submit}
          />
        </>
      )}
    </Modal>
  );
}
export function JournalDesk({
  view,
  period,
  focus,
  room,
  session,
  event,
  report,
  compare,
}: {
  event?: string;
  report?: string;
  compare?: string;
  view: JournalView;
  period: string;
  focus: string;
  room?: string;
  session?: string;
}) {
  const [expanded, expand] = useState(false);
  const [scoped, setScoped] = useState(!!(room || session));
  const inScope = (i: Item) => (!room || room === i.roomid) && (!session || session === i.sid);
  const [book, set] = useState<Book>(),
    tab = journalViews.indexOf(view),
    [choice, edit] = useState<Selection>(),
    [error, warn] = useState(''),
    [notice, say] = useState('');
  const key = JSON.stringify(['journal', view, period, focus, room, session, event]);
  const [query, search] = useViewState(key + '.q', ''),
    [type, filter] = useViewState(key + '.type', ''),
    [admin, byAdmin] = useViewState(key + '.actor', ''),
    [from, start] = useViewState(key + '.from', ''),
    [to, end] = useViewState(key + '.to', ''),
    [term, byTerm] = useViewState(key + '.period', period),
    [creditType, byCreditType] = useViewState(key + '.credit', ''),
    [account, byAccount] = useState(focus),
    [limit, more] = useViewState(key + '.limit', 40);
  const [revision, reload] = useState(0);
  useEffect(() => {
    let live = true;
    call<Book>({ action: 'read' })
      .then((d) => {
        if (live) set(d);
      })
      .catch((e) => {
        if (live) warn(e.message);
      });
    return () => {
      live = false;
    };
  }, [revision]);
  const refresh = () => {
    set(undefined);
    warn('');
    reload((n) => n + 1);
  };
  const reportQuery = new URLSearchParams({tab:'finance'});
  if (report) reportQuery.set('month', report);
  if (compare) reportQuery.set('compare', compare);
  function eventUrl(e: EventRow) {
    const query = new URLSearchParams({ view: 'journal', event: e.id });
    if (e.account) query.set('focus', e.account);
    if (report) query.set('report', report);
    if (compare) query.set('compare', compare);
    return '/admin/billing?' + query;
  }
  const dateOk = (d: string) => (!from || d >= from) && (!to || d <= to);
  const match = (p: string, fields: unknown[]) =>
    (!term || term === p) && simplify(fields.join(' ')).includes(simplify(query));
  const items =
    book?.items.filter(
      (i) =>
        (!scoped || inScope(i)) &&
        (!account || i.bill === account || i.salary === account) &&
        dateOk(i.day) &&
        match(i.period, [i.name, i.room, i.teacher]),
    ) || [];
  const rows = event
    ? book?.log.filter(e => e.id === event && (!focus || e.account === focus)) || []
    : book?.log.filter(
      (e) =>
        (!account ||
          e.account === account ||
          book.items.some((i) => i.id === e.item && i.salary === account)) &&
        dateOk(e.date) &&
        (!type || type === e.type) &&
        (!admin || (e.actor || 'unknown') === admin) &&
        match(e.period, [e.name, e.teacher, e.room, e.ref, e.reason, e.note, e.id, e.account, e.code, e.admin, e.period]),
    ) || [];
  const credits =
    book?.accounts.filter(
      (a) => (!account || a.id === account) && a.balance < 0 &&
        (!creditType || (a.salary ? 'salary' : 'fees') === creditType) && match(a.period, [a.name, a.room]),
    ) || [];
  const extra = [type, admin, from, to].filter(Boolean).length;
  const authors = new Map(book?.log.map(e => [e.actor || 'unknown', e.admin]));
  const byId = new Map(book?.log.map(e => [e.id, e]));
  const reversals = new Map(book?.log.filter(e => e.original).map(e => [e.original, e]));
  const parts = new Map<string, EventRow[]>();
  for (const entry of book?.log || []) {
    if (!entry.receipt) continue;
    const group = parts.get(entry.receipt) || [];
    group.push(entry);
    parts.set(entry.receipt, group);
  }
  const size = [rows.length, items.length, credits.length][tab];
  const selected = book?.accounts.find((a) => a.id === account);
  const context = scoped ? book?.items.find(inScope) : null;
  function reset() {
    setScoped(false);
    if (scoped || focus || event || period) window.history.replaceState(null, '', '?view=' + view);
    byCreditType('');
    search('');
    filter('');
    byAdmin('');
    start('');
    end('');
    byTerm('');
    byAccount('');
    more(40);
  }
  async function download() {
    try {
      await excel(
        'nhat_ky_tai_chinh',
        [
          'Ghi sổ',
          'Ngày học hoặc ngày thực hiện',
          'Thao tác',
          'Đối tượng',
          'Lớp',
          'Kỳ',
          'Mã',
          'Giá trị',
          'Số dư trước',
          'Số dư sau',
          'Chênh lệch CSAT',
          'Chênh lệch lương',
          'Người ghi',
          'Lý do',
          'Dòng gốc',
          'Mã dòng',
          'Mã hóa đơn',
          'Tổng phiếu',
          'Đã đảo',
        ],
        rows.map((e) => [
          stamp(e.stamp),
          e.day ? date(e.day) : 'Chưa xác định',
          names[e.type],
          e.name,
          e.room,
          e.period,
          e.ref || e.id,
          e.delta,
          e.pre ?? '',
          e.balance ?? '',
          e.csat ?? '',
          e.net ?? '',
          e.admin,
          e.reason,
          e.original || '',
          e.id,
          e.code || '',
          e.total ?? '',
          e.reversed ? 'Có' : 'Không',
        ]),
      );
    } catch {
      warn('Không xuất được tệp nhật ký.');
    }
  }
  return (
    <div className={ui.journal}>
      <FinancialHistory view={view} period={term} focus={account} />
      <div className={css.root + " " + ui.desk}>
        <header className={css.row}>
          {event ? (
            <Link className={css.link} href={'/admin/billing?view=journal' + (focus ? '&focus=' + encodeURIComponent(focus) : '')}>
              {focus ? 'Xem cả chứng từ' : 'Xem nhật ký'}
            </Link>
          ) : <button className={css.link} onClick={reset}>Xóa bộ lọc</button>}
          {report && <Link className={css.link} href={'/admin/reports?' + reportQuery + '#cash'}>← Về báo cáo</Link>}
          <div className={css.actions}>
            {tab === 0 && (
              <button className={css.btn} disabled={!size} onClick={download}>
                <Download size={16} />
                Xuất Excel
              </button>
            )}
            <button className={css.btn} onClick={refresh}>
              <RefreshCw size={15} />
              Tải lại
            </button>
          </div>
        </header>
        {error && (
          <p role="alert" className={css.danger}>
            {error}
          </p>
        )}
        {notice && (
          <p className={css.notice} role="status">
            {notice}
          </p>
        )}
        {!book && !error && <p>Đang tải nhật ký…</p>}
        {book && (
          <>
            {!event && <section className={css.panel}>
              {scoped && (
                <div className={css.notice}>
                  {context
                    ? context.room + (session ? ' · ' + date(context.day) + ' · ' + context.time : '')
                    : 'Chưa có chứng từ chi tiết cho ' + (session ? 'buổi học' : 'lớp') + ' này.'}
                  {room && (
                    <Link
                      className={css.link}
                      href={
                        '/admin/classes/' +
                        encodeURIComponent(room) +
                        (session ? '?tab=schedule&session=' + encodeURIComponent(session) : '?tab=finance')
                      }
                    >
                      ← Về lớp
                    </Link>
                  )}
                </div>
              )}
              {account && !selected && <p className={css.caution}>Không tìm thấy chứng từ. Hãy xóa bộ lọc để xem các dòng khác.</p>}
              {selected && (
                <div className={css.notice}>
                  {selected.name} · {selected.period} · {debt(selected.salary, selected.balance)}{' '}
                  <button className={css.link} onClick={reset}>
                    {' '}
                    · Xem tất cả
                  </button>
                </div>
              )}
              <div className={ui.filters} data-open={expanded}>
                <label>
                  Tìm kiếm
                  <input
                    className={css.input}
                    type="search"
                    placeholder="Học sinh, lớp, gia sư, mã…"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <label>
                  Kỳ kế toán
                  <select className={css.input} value={term} onChange={(e) => byTerm(e.target.value)}>
                    <option value="">Tất cả kỳ</option>
                    {Array.from(new Set([...book.accounts, ...book.items].map((a) => a.period))).map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                {tab === 2 && (
                  <label>Loại khoản dư
                    <select className={css.input} value={creditType} onChange={e => byCreditType(e.target.value)}>
                      <option value="">Tất cả khoản dư</option>
                      <option value="fees">Dư học phí</option>
                      <option value="salary">Chênh lệch lương</option>
                    </select>
                  </label>
                )}
                {tab !== 2 && <button className={css.btn + ' ' + ui.toggle} aria-expanded={expanded}
                  onClick={() => expand(!expanded)}>{expanded ? 'Thu gọn' : 'Bộ lọc'}{extra ? ' (' + extra + ')' : ''}</button>}
                {tab === 0 && (
                  <>
                    <label>
                      Loại giao dịch
                      <select className={css.input} value={type} onChange={(e) => filter(e.target.value)}>
                        <option value="">Tất cả loại</option>
                        {Object.entries(names).map(([key, v]) => (
                          <option key={key} value={key}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Người ghi
                      <select value={admin} className={css.input} onChange={(e) => byAdmin(e.target.value)}>
                        <option value="">Tất cả người ghi</option>
                        {Array.from(authors, ([id, label]) => (
                          <option key={id} value={id}>
                            {label}{Array.from(authors.values()).filter(v => v === label).length > 1 ? ' · ' + id.slice(-6) : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                {tab !== 2 && (
                  <>
                    <label>
                      Từ ngày {tab ? 'học' : 'ghi sổ'}
                      <input
                        className={css.input}
                        type="date"
                        value={from}
                        onChange={(e) => start(e.target.value)}
                      />
                    </label>
                    <label>
                      Đến ngày
                      <input
                        className={css.input}
                        type="date"
                        min={from}
                        value={to}
                        onChange={(e) => end(e.target.value)}
                      />
                    </label>
                  </>
                )}
              </div>
            </section>}
            <section className={css.panel}>
              <h2>
                {event ? "Chi tiết giao dịch" : size + " " + ['dòng nhật ký', 'chi tiết điểm danh', 'khoản cần xử lý'][tab]}
              </h2>
              {!event && <small>
                {
                  [
                    'Mở một dòng để xem chứng từ và số dư. Mỗi khoản phân bổ có một dòng riêng.',
                    'Lập điều chỉnh cho từng học sinh. Kỳ cũ thiếu chi tiết buổi cần đối soát riêng.',
                    'Có thể giữ số dư chờ kỳ tiếp theo, bù trừ vào kỳ khác hoặc ghi nhận hoàn học phí.',
                  ][tab]
                }
              </small>}
              {tab === 0 &&
                rows.slice(0, limit).map((e) => {
                  const i = book.items.find((i) => i.id === e.item);
                  const original = e.original && byId.get(e.original);
                  const reversal = reversals.get(e.id);
                  const splits = (e.receipt && parts.get(e.receipt)) || [];
                  return (
                    <details key={e.id} open={event ? true : undefined} className={ui.record}>
                      <summary>
                        <span>
                          <strong>
                            {names[e.type]} · {e.name}
                          </strong>
                          <small>
                            {e.period} · {e.room || 'Gia sư'} · {e.code || e.ref}
                          </small>
                          <small>Ghi sổ {stamp(e.stamp)} · {e.admin}
                          </small>
                        </span>
                        <strong>
                          {signed(e.delta)} {e.reversed ? ' · Đã đảo' : ''}
                        </strong>
                      </summary>
                      <div className={css.detail}>
                        <p>
                          {e.reason} {e.note && e.note !== e.reason ? ' · ' + e.note : ''}
                        </p>
                        <small>
                          {i ? 'Buổi học' : 'Ngày thực hiện'} {e.day ? date(e.day) : 'chưa xác định'} {e.teacher && ' · ' + e.teacher}{' '}
                          {e.ref && ' · ' + e.ref} {e.otherPeriod && ' · Kỳ đối ứng ' + e.otherPeriod}
                        </small>
                        {e.after && (
                          <p>
                            {e.before && mark(e.before) + ' → '}
                            {mark(e.after)}
                          </p>
                        )}
                        {e.pre != null && e.balance != null && (
                          <p>
                            Số dư {money(e.pre)} → {money(e.balance)}
                          </p>
                        )}
                        {e.net != null && (
                          <p>
                            CSAT {signed(e.csat!)} · Lương {signed(e.net)} · Còn phải chi{' '}
                            {money(e.salaryBefore!)} → {money(e.salaryAfter!)}
                          </p>
                        )}
                        <small>Mã dòng {e.id}</small>
                        {e.total != null && (splits.length > 1 || e.total !== e.delta) && (
                          <div>
                            <strong>Tổng phiếu {money(e.total)} · {splits.length} khoản phân bổ</strong>
                            {splits.map(part => (
                              <Link key={part.id} className={css.line} href={eventUrl(part)} prefetch={false}>
                                <span>{part.name} · {part.room} · {part.period}{part.reversed ? ' · Đã đảo' : ''}</span>
                                <strong>{money(part.delta)}</strong>
                              </Link>
                            ))}
                            {total(splits, part => part.delta) !== e.total &&
                              <small>Không còn đủ chi tiết để đối chiếu toàn bộ phiếu.</small>}
                          </div>
                        )}
                        {e.cash && !report && (
                          <Link className={css.link} href={'/admin/reports?tab=finance&month=' + (e.day || e.date).slice(0,7) + '#cash'}>
                            Xem thu chi trong tháng
                          </Link>
                        )}
                        {reversal && <p>Lý do đảo · {reversal.reason} <Link className={css.link} href={eventUrl(reversal)}>Xem dòng đảo</Link></p>}
                        {original ? (
                          <Link className={css.link} href={eventUrl(original)}>Xem dòng gốc · {original.ref || original.id}</Link>
                        ) : e.original && <p>Không còn dòng gốc để đối chiếu.</p>}
                        <div className={css.actions}>
                          {i && (
                            <button className={css.btn} onClick={() => edit({ item: i })}>
                              Điều chỉnh buổi
                            </button>
                          )}
                          {i?.last === e.id && (
                            <button className={css.btn} onClick={() => edit({ item: i, reverse: e.id })}>
                              Đảo điều chỉnh
                            </button>
                          )}
                          {e.canUndo && (
                            <button className={css.btn} onClick={() => edit({ event: e })}>
                              Đảo giao dịch
                            </button>
                          )}
                          {e.account && (
                            <Link
                              className={css.link}
                              href={
                                '/admin/billing?view=' +
                                (e.salary ? 'salary' : 'fees') +
                                '&focus=' +
                                e.account
                              }
                            >
                              Mở chứng từ ↗
                            </Link>
                          )}
                        </div>
                      </div>
                    </details>
                  );
                })}
              {tab === 1 &&
                items.slice(0, limit).map((i) => (
                  <div className={css.issue} key={i.id}>
                    <span>
                      <strong>
                        {i.name} · {i.room}
                      </strong>
                      <small>
                        {date(i.day)} · {i.time} · {i.teacher} · {i.period}
                      </small>
                      <small>
                        {mark(i)} · Tính phí {money(i.amount)}
                      </small>
                    </span>
                    <div className={css.actions}>
                      {i.last && (
                        <button className={css.btn} onClick={() => edit({ item: i, reverse: i.last! })}>
                          Đảo điều chỉnh
                        </button>
                      )}
                      <button className={css.btn} onClick={() => edit({ item: i })}>
                        Điều chỉnh
                      </button>
                    </div>
                  </div>
                ))}
              {tab === 2 &&
                credits.slice(0, limit).map((a) => (
                  <div className={css.issue} key={a.id}>
                    <span>
                      <strong>
                        {a.salary ? 'Chênh lệch lương' : 'Dư học phí'} · {a.name} · {a.period} {a.room}
                      </strong>
                      <small>{debt(a.salary, a.balance)}</small>
                    </span>
                    <div className={css.actions}>
                      {!a.salary && (
                        <Link className={css.btn} href={'/admin/billing?view=fees&focus=' + a.id}>
                          Hoàn tiền
                        </Link>
                      )}
                      {a.owner && (
                        <button className={css.btn} onClick={() => edit({ source: a })}>
                          Bù trừ
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              {!size && <p className={css.empty}>{event ? 'Không tìm thấy giao dịch khớp chứng từ. Hãy kiểm tra lại liên kết.' : 'Không có dữ liệu phù hợp.'}</p>}
              {size > limit && (
                <button className={css.btn} onClick={() => more(limit + 40)}>
                  Xem thêm
                </button>
              )}
            </section>
            {choice && (
              <Edit
                choice={choice}
                book={book}
                close={() => edit(undefined)}
                done={(unknown) => {
                  edit(undefined);
                  say(unknown ? 'Chưa rõ kết quả. Kiểm tra nhật ký trước khi thử lại.' : 'Đã ghi sổ và giữ nguyên chứng từ gốc.');
                  refresh();
                }}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
