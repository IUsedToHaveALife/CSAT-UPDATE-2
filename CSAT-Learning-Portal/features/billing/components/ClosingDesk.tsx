'use client';
import { useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { groups, simplify } from '../funds';
import s from './Period.module.css';
import { BillingNav } from './BillingNav';
import { useViewState } from '@/components/layout/ViewState';
import { useSearchParams } from 'next/navigation';
import { Check, CheckCircle2, ChevronRight, LockKeyhole, RefreshCw } from 'lucide-react';
import { currentDay } from '@/features/classes/components/deskModel';
import { SessionReconciliation } from '@/features/attendance/SessionReconciliation';
import { date, money, post } from '@/features/students/components/studentModel';
import { billingPresentation, type BillingReport, type BillingSession } from '../report';
import css from './Operations.module.css';

type Issue = {
  id: string;
  room: string;
  name: string;
  day: string;
  start: string;
  charge: boolean;
  block: boolean;
  text: string;
};
type Audit = {
  issues: Issue[];
  pending: number;
  count: number;
  upcoming: number;
  token: string;
  preview: BillingReport | null;
  prior: { label: string; tuition: number; net: number; csat: number } | null;
};
type Receipt = { session_count: number; invoice_count: number; period_id: string };
const steps = ['Chọn kỳ', 'Đối soát', 'Xem trước và chốt'];
const history = '/admin/billing?view=history';
function period(month: string) {
  const [year, m] = month.split('-').map(Number);
  return {
    start: month + '-01',
    end: new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10),
    label: 'Tháng ' + month.slice(5) + '/' + year,
    due: '',
  };
}
function changes(before: BillingReport, after: BillingReport) {
  const old = new Map(before.sessions.map((s) => [s.session_id, s]));
  const current = new Map(after.sessions.map((s) => [s.session_id, s]));
  const names: string[] = [];
  for (const id of new Set([...old.keys(), ...current.keys()])) {
    const a = old.get(id),
      b = current.get(id);
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    const s = b || a!;
    const reason = !a
      ? 'Thêm vào kỳ'
      : !b
        ? 'Ra khỏi kỳ'
        : a.tutor_id !== b.tutor_id
          ? a.tutor_name + ' → ' + b.tutor_name
          : a.tuition !== b.tuition
            ? money(a.tuition) + ' → ' + money(b.tuition)
            : 'Đã đổi thông tin buổi học hoặc điểm danh';
    names.push(s.class_name + ' · ' + date(s.date) + ' ' + s.start_time.slice(0, 5) + ' · ' + reason);
  }
  return names;
}
function Breakdown({ report }: { report: BillingReport }) {
  const [by, group] = useState(0);
  const [query, search] = useState('');
  const entries = new Map<
    string,
    { name: string; amount: number; lessons: BillingSession[]; student?: string }
  >();
  function add(id: string, name: string, amount: number, s: BillingSession, student?: string) {
    const item = entries.get(id) || { name, amount: 0, lessons: [] as BillingSession[], student };
    item.amount += Math.round(amount * 100);
    item.lessons.push(s);
    entries.set(id, item);
  }
  for (const s of report.sessions) {
    if (by === 0)
      for (const a of s.attendance)
        add(a.student_id + s.class_id, a.student_name + ' · ' + s.class_name, a.amount ?? 0, s, a.student_id);
    if (by === 1) add(s.tutor_id, s.tutor_name, s.net, s);
    if (by === 2) add(s.class_id, s.class_name, s.tuition, s);
  }
  const groups = Array.from(entries).filter(([, a]) =>
    simplify(a.name).includes(simplify(query)),
  );
  return (
    <section className={css.panel}>
      <div className={css.row}>
        <div className={css.actions}>
          {['Học sinh', 'Gia sư', 'Lớp học'].map((name, i) => (
            <button
              className={css.btn}
              aria-pressed={by === i}
              key={name}
              onClick={() => {
                group(i);
                search('');
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <input
          className={css.input}
          type="search"
          placeholder="Tìm theo tên…"
          aria-label="Tìm chi tiết"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <small>
        {by === 1 ? 'Lương theo gia sư thực dạy' : 'Học phí theo ' + (by === 0 ? 'học sinh và lớp' : 'lớp')} ·
        Mở từng dòng để xem buổi học
      </small>
      {!groups.length && <p className={css.empty}>Không có dữ liệu phù hợp.</p>}
      {groups.map(([key, g]) => (
        <details key={by + key}>
          <summary className={css.line}>
            <ChevronRight size={17} />
            <span>
              {g.name}
              <small>{g.lessons.length} buổi</small>
            </span>
            <strong>{money(g.amount / 100)}</strong>
          </summary>
          {g.lessons.map((s) => (
            <div className={css.detail} key={s.session_id}>
              <strong>
                {date(s.date)} · {s.start_time.slice(0, 5)} · {s.class_name} · {s.tutor_name}
              </strong>
              {s.attendance
                .filter((a) => !g.student || g.student === a.student_id)
                .map((a) => (
                  <div className={css.row} key={a.attendance_id}>
                    <span>
                      {a.student_name} ·{' '}
                      {a.status === 'attended' ? 'Có mặt' : a.billable ? 'Vắng có tính phí' : 'Vắng miễn phí'}
                    </span>
                    <span>{money(a.amount ?? 0)}</span>
                  </div>
                ))}
              {by !== 0 && (
                <small>
                  Học phí {money(s.tuition)} · CSAT {money(s.csat)} · Lương {money(s.net)}
                </small>
              )}
            </div>
          ))}
        </details>
      ))}
    </section>
  );
}

const subscribe = () => () => {};
export function ClosingDesk() {
  // Prevent native form submission while the interactive form is still hydrating.
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const params = useSearchParams();
  const today = currentDay();
  const current = today.slice(0, 7);
  const last = new Date(Date.parse(current + '-01') - 86400000).toISOString().slice(0, 7);
  const month = params.get('month') || '';
  const initial = period(/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : current);
  const [input, edit] = useViewState('billing.close.' + initial.start, initial);
  const [step, go] = useState(0);
  const [reviewed, review] = useState(false);
  const [uncertain, checkHistory] = useState(false);
  const [diff, showDiff] = useState<string[]>([]);
  const [data, set] = useState<Audit>(),
    [receipt, finish] = useState<Receipt & { label: string }>();
  const [ok, accept] = useState(false),
    [confirmed, confirm] = useState(false),
    [busy, loading] = useState(false),
    [error, warn] = useState('');
  const lock = useRef(false);
  const report = data?.preview?.sessions.length ? data.preview : null;
  const summary = step === 2 && report ? billingPresentation(report) : null;
  const blocks = data?.issues.filter((x) => x.block) || [],
    alerts = data?.issues.filter((x) => !x.block) || [];
  const change = (n: number) => {
    confirm(false);
    review(false);
    go(n);
    window.scrollTo(0, 0);
  };
  async function submit(close = false, corrected?: Issue) {
    if (lock.current || (close && (!confirmed || !reviewed || !report || !data?.token))) return;
    lock.current = true;
    loading(true);
    warn('');
    checkHistory(false);
    try {
      const payload = { ...input, label: input.label.trim() };
      edit(payload);
      if (close) {
        const result = await post<Receipt>(
          { ...payload, op: 'close', token: data?.token, accept: ok, confirm: confirmed },
          'operations',
        );
        if (!result?.period_id) throw Error('Chưa nhận được mã kỳ.');
        finish({ ...result, label: payload.label });
        edit(initial);
        window.scrollTo(0, 0);
      } else {
        const result = await post<Audit>({ ...payload, op: 'audit' }, 'operations');
        const updated = step > 0 && report && result.preview ? changes(report, result.preview) : [];
        if (corrected) updated.unshift('Đã lưu đối soát · ' + corrected.name + ' · ' + date(corrected.day) + ' ' + corrected.start);
        showDiff(updated);
        set(result);
        accept(false);
        change(1);
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Không thể tải dữ liệu.');
      const status = (e as {status?: number}).status;
      if (close && (!status || status >= 500)) {
        checkHistory(true);
        warn('Chưa rõ kết quả chốt. Hãy kiểm tra kỳ trong lịch sử trước khi thử lại.');
      } else if (close && report) {
        // Refresh only the audit. A failed close must never trigger another write.
        const fresh = await post<Audit>({ ...input, op: 'audit' }, 'operations').catch(() => null);
        if (fresh) {
          showDiff(fresh.preview ? changes(report, fresh.preview) : []);
          set(fresh);
          accept(false);
          change(1);
          return;
        }
      }
      set(undefined);
      change(0);
    } finally {
      lock.current = false;
      loading(false);
    }
  }
  function issues(items: Issue[], heading: string) {
    if (!items.length) return null;
    const rooms = groups(items, i => i.room);
    return (
      <section className={css.panel}>
        <h2>
          {heading} · {new Set(items.map(i => i.id)).size} buổi
        </h2>
        {rooms.map(room => (
          <div key={room[0].room}>
            <h3 className={s.room}>{room[0].name}</h3>
            {groups(room, i => i.id).map(list => {
              const lesson = list[0];
              return (
                <div className={css.issue} key={lesson.id}>
                  <div>
                    <strong>
                      {date(lesson.day)} · {lesson.start}
                    </strong>
                    {list.map((x, i) => (
                      <p className={x.block ? css.problem : css.caution} key={i}>
                        {x.text}
                      </p>
                    ))}
                  </div>
                  <div className={css.actions}>
                    <a
                      className={css.link}
                      target="_blank"
                      rel="noopener"
                      href={'/admin/classes/' + lesson.room + '?tab=schedule&session=' + lesson.id}
                    >
                      Mở buổi ↗
                    </a>
                    {step === 1 && (
                      <SessionReconciliation
                        classId={lesson.room}
                        sessionId={lesson.id}
                        chargeUnexcused={lesson.charge}
                        onSaved={() => void submit(false, lesson)}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </section>
    );
  }
  return (
    <div className={css.root + " " + s.closing}>
      <BillingNav view="" />
      {!receipt && <ol className={css.steps + " " + s.steps}>
        {steps.map((text, i) => (
          <li key={text} aria-current={step === i ? 'step' : undefined}>
            <b>{i < step ? <Check size={16} /> : i + 1}</b>
            <span>Bước {i+1}/3 · </span>{text}
          </li>
        ))}
      </ol>}
      {error && (
        <p className={css.danger} role="alert">
          {error}
          {uncertain && <Link className="underline" href={history + "&period=" + encodeURIComponent(input.label)}> Xem kỳ trong lịch sử</Link>}
        </p>
      )}
      {step === 0 && (
        <form
          className={css.panel + " " + s.period}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <fieldset disabled={busy || !ready} className={css.form}>
            <div className={css.row}>
              <h2>Thời gian chốt</h2>
              <div className={css.actions}>
                {[current, last].map((m, i) => (
                  <button
                    className={css.btn}
                    type="button"
                    key={m}
                    aria-pressed={input.start === period(m).start && input.end === period(m).end}
                    onClick={() => edit(period(m))}
                  >
                    {i ? 'Tháng trước' : 'Tháng này'}
                  </button>
                ))}
              </div>
            </div>
            <div className={css.fields + " " + s.fields}>
              <label>
                Tên kỳ
                <input
                  className={css.input}
                  required
                  maxLength={255}
                  value={input.label}
                  onChange={(e) => edit({ ...input, label: e.target.value })}
                />
              </label>
              <label>
                Từ ngày
                <input
                  className={css.input}
                  type="date"
                  required
                  value={input.start}
                  onChange={(e) => edit({ ...input, start: e.target.value })}
                />
              </label>
              <label>
                Đến ngày
                <input
                  className={css.input}
                  type="date"
                  min={input.start}
                  required
                  value={input.end}
                  onChange={(e) => edit({ ...input, end: e.target.value })}
                />
              </label>
              <label>
                Hạn đóng học phí (tùy chọn)
                <input
                  className={css.input}
                  type="date"
                  min={input.end > today ? input.end : today}
                  value={input.due}
                  onChange={(e) => edit({ ...input, due: e.target.value })}
                />
              </label>
            </div>
            <div className={css.row}>
              <small>Chỉ tính buổi đã hoàn thành và chưa chốt. Bỏ qua buổi đã hủy.</small>
              <button className={css.primary}>
                {busy ? 'Đang kiểm tra…' : 'Kiểm tra dữ liệu'}
                <ChevronRight size={17} />
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {step > 0 && data && !receipt && (
        <>
          <div className={css.row}>
            <div>
              <h2>{input.label}</h2>
              <small>
                {date(input.start)} – {date(input.end)} ·{' '}
                {input.due ? 'Hạn đóng ' + date(input.due) : 'Chưa đặt hạn'}
              </small>
            </div>
            <div className={css.actions}>
              <button className={css.btn} disabled={busy} onClick={() => change(0)}>
                Đổi kỳ
              </button>
              <button className={css.btn} disabled={busy} onClick={() => submit()}>
                <RefreshCw size={15} />
                Kiểm tra lại
              </button>
            </div>
          </div>
          {step === 1 && (
            <>
              <section className={css.panel}>
                <div className={s.metrics}>
                  <div>Cần đối soát<strong>{data.pending} buổi</strong></div>
                  <div>Đã chốt<strong>{data.count} buổi</strong></div>
                  <div>Chưa kết thúc<strong>{data.upcoming} buổi</strong></div>
                </div>
                {blocks.length ? (
                  <p className={css.danger}>
                    Còn {blocks.length} vấn đề. Nếu sửa ở trang lớp, hãy chọn Kiểm tra lại.
                  </p>
                ) : (
                  <p className={css.notice}>
                    {report
                      ? 'Đã đủ dữ liệu tính học phí và lương.'
                      : data.count || data.upcoming
                        ? 'Không còn buổi đủ điều kiện. Các buổi đã chốt hoặc chưa kết thúc được loại khỏi kỳ.'
                        : 'Không tìm thấy buổi học trong khoảng này sau khi loại buổi đã hủy.'}
                  </p>
                )}
              </section>
              {issues(blocks, 'Cần xử lý trước khi chốt')}
              {diff.length > 0 && (
                <section className={css.panel}>
                  <h2>Thay đổi từ lần xem trước</h2>
                  {diff.map((text, i) => (
                    <p key={i}>{text}</p>
                  ))}
                </section>
              )}
              {issues(alerts, 'Cần xác nhận')}
              {alerts.length > 0 && !!report && (
                <label className={css.check}>
                  <input type="checkbox" checked={ok} onChange={(e) => accept(e.target.checked)} />
                  Tôi đã kiểm tra các ngoại lệ trên, bao gồm các khoản miễn phí nếu có.
                </label>
              )}
              <div className={css.foot}>
                <button
                  className={css.primary}
                  disabled={busy || !report || (!!alerts.length && !ok)}
                  onClick={() => change(2)}
                >
                  Xem trước <ChevronRight size={16} />
                </button>
              </div>
            </>
          )}
          {summary && report && (
            <>
              <section className={css.panel}>
                <h2>
                  {summary.studentInvoicePreview.filter(p => p.total_amount > 0).length} hóa đơn · {report.sessions.length} buổi ·{' '}
                  {new Set(report.sessions.map((s) => s.class_id)).size} lớp
                </h2>
                {summary.zeroFeeAttendanceIds.length > 0 && (
                  <p className={css.caution}>{summary.zeroFeeAttendanceIds.length} lượt có đơn giá 0 đ. Chỉ tạo hóa đơn khi tổng học phí của học viên trong lớp lớn hơn 0 đ.</p>
                )}
                {summary.tutorSalaryDetail.filter(t => t.salary < 0).map(t => (
                  <p key={t.tutor_id} className={css.danger}>
                    Lương âm · {t.name} · {money(t.salary)}. Kiểm tra học phí và phần trung tâm trước khi chốt.
                  </p>
                ))}
                {!reviewed && (
                  <small>
                    {data.prior
                      ? 'Chênh lệch so với kỳ đã chốt trước đó · ' + data.prior.label
                      : 'Chưa có kỳ đã chốt trước đó để so sánh.'}
                  </small>
                )}
                {[
                  { label: 'Học phí dự kiến', n: report.totalStudentTuition, p: data.prior?.tuition },
                  { label: 'Lương gia sư', n: report.totalTutorSalary, p: data.prior?.net },
                  { label: 'Phần trung tâm', n: report.totalCsatRevenue, p: data.prior?.csat },
                ].map(({ label, n, p }) => (
                  <div key={label} className={css.line}>
                    <span>
                      {label}
                      {!reviewed && p != null && (
                        <small>
                          {n > p ? '+' : ''}
                          {money(n - p)}
                        </small>
                      )}
                    </span>
                    <strong>{money(n)}</strong>
                  </div>
                ))}
              </section>
              <div hidden={reviewed}>
                <Breakdown report={report} />
                {issues(alerts, 'Ngoại lệ đã xác nhận')}
              </div>
              {reviewed && (
                <label className={css.check}>
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => confirm(e.target.checked)}
                    disabled={busy}
                  />
                  Tôi xác nhận tạo hóa đơn và khóa kỳ này. Mọi thay đổi sau chốt phải được ghi nhận bằng khoản
                  điều chỉnh.
                </label>
              )}
              <div className={css.foot + " " + s.sticky}>
                <button className={css.btn} disabled={busy} onClick={() => {
                  if (!reviewed) return change(1);
                  confirm(false);
                  review(false);
                }}>
                  Quay lại
                </button>
                {!reviewed ? (
                  <button disabled={busy} className={css.primary} onClick={() => { review(true); window.scrollTo(0, 0); }}>
                    Tiếp tục chốt sổ <ChevronRight size={16} />
                  </button>
                ) : (
                  <button className={css.primary} disabled={!confirmed || busy} onClick={() => submit(true)}>
                    <LockKeyhole size={16} />
                    {busy ? 'Đang chốt…' : 'Xác nhận chốt sổ'}
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
      {receipt && (
        <section className={css.panel} role="status">
          <CheckCircle2 size={30} />
          <h2>Đã chốt {receipt.label}</h2>
          <p>
            {receipt.session_count} buổi · {receipt.invoice_count} hóa đơn
          </p>
          <div className={css.actions}>
            {[
              ['fees','Học phí và công nợ'],
              ['salary','Lương gia sư'],
              ['history','Kỳ hóa đơn & Excel'],
            ].map(([view, label]) => (
              <Link key={view} className={view === 'history' ? css.primary : css.btn}
                href={'/admin/billing?' + new URLSearchParams({ view, period: receipt.label })}>{label}</Link>
            ))}
            <Link className={css.link} href="/admin/dashboard">Về Trang chủ</Link>
          </div>
        </section>
      )}
    </div>
  );
}
