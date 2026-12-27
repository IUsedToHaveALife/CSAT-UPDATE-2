import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight, ChevronDown, ArrowDown, ArrowUp, ListFilter, X } from 'lucide-react';
import { currentDay } from '@/features/classes/components/deskModel';
import { date } from '@/features/students/components/studentModel';
import {
  amounts,
  codes,
  delta,
  display,
  labels,
  filtersByKind,
  tagsFor,
  opsLabels,
  mon,
  states,
  titles,
  type Report,
  type Table,
  type View,
  type Person,
} from './reportModel';
import { Ranking, WorkQueue, WorkDetails } from './ReportBreakdown';
import ui from './Journal.module.css';
import css from './Operations.module.css';
import s from './Reports.module.css';

type Props = {
  d: Report;
  tab: number;
  month: string;
  compare: string;
  view: View;
  change: (patch: Partial<View>) => void;
  select: (key: string, owner?: string) => void;
};
const series = ['students', 'sessions', 'flow', 'tuition', 'salary', 'center'] as const;
const studentKeys = ['students', 'attendance', 'homework', 'attention'];
const overviewKeys = ['students', 'sessions', 'attendance', 'flow'];
const endOfMonth = (m: string) =>
  new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10);

function brief(k: string, v: number | null) {
  if (v !== null && amounts.includes(k) && Math.abs(v) >= 1000000) {
    const unit = Math.abs(v) >= 1e9 ? 1e9 : 1e6;
    return (
      (v / unit).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + (unit === 1e9 ? ' tỷ đ' : ' triệu đ')
    );
  }
  return display(k, v);
}

function GroupedChart({ d, mode }: { d: Report; mode: string }) {
  const [active, pick] = useState(5);
  const columns =
    mode === 'cash'
      ? (['cashIn', 'cashOut'] as const)
      : mode === 'money'
        ? (['tuition', 'salary', 'center'] as const)
        : (['students', 'sessions'] as const);
  const values = d.trend.flatMap((m) => columns.map((k) => m[k]));
  const min = Math.min(0, ...values);
  const range = Math.max(0, ...values) - min || 1;
  return (
    <>
      <div className={ui.chart + ' ' + s.columns}>
        {d.trend.map((m, i) => (
          <div key={m.month} data-active={i === active}>
            <button
              aria-label={
                mon(m.month) + ' · ' + columns.map((k) => titles[k] + ' ' + display(k, m[k])).join(' · ')
              }
              aria-pressed={i === active}
              onClick={() => pick(i)}
              onFocus={() => pick(i)}
            />
            <div>
              {min < 0 && <span className={ui.zero} style={{ bottom: (-min / range) * 100 + '%' }} />}
              {columns.map((k) => (
                <i
                  title={titles[k] + ' · ' + display(k, m[k])}
                  key={k}
                  style={{
                    height: (Math.abs(m[k]) / range) * 100 + '%',
                    bottom: ((Math.min(0, m[k]) - min) / range) * 100 + '%',
                  }}
                />
              ))}
            </div>
            <small>
              {mon(m.month).slice(0, 2)}/{m.month.slice(2, 4)}
            </small>
          </div>
        ))}
      </div>
      <div className={ui.legend}>
        {columns.map((k) => (
          <small key={k}>
            {titles[k]} · {display(k, d.trend[active][k])}
          </small>
        ))}
      </div>
    </>
  );
}
function Timeline({ d, view, change, tab }: Props) {
  const key = series.find((k) => k === view.chart) || 'students';
  const [active, setActive] = useState<number>();
  const values = d.trend.map((m) => m[key]);
  const max = Math.max(0, ...values),
    min = Math.min(0, ...values);
  const y = (v: number) => 87 - (73 * (v - min)) / (max - min || 1);
  const points = values.map((v, i) => [50 + 100 * i, y(v)]);
  const line = points.map((p) => p.join(',')).join(' ');
  const selected = active ?? values.length - 1;
  return (
    <>
      <div className={css.row}>
        <h2>Xu hướng 6 tháng</h2>
        <select
          aria-label="Chỉ số biểu đồ"
          className={css.input}
          value={view.chart}
          onChange={(e) => {
            setActive(undefined);
            change({ chart: e.target.value });
          }}
        >
          {tab === 1 && <option value="cash">Thu và chi thực tế</option>}
          {series.map((k) => (
            <option key={k} value={k}>
              {titles[k]}
            </option>
          ))}
          <option value="money">Tài chính · So sánh</option>
          <option value="training">Đào tạo · So sánh</option>
        </select>
      </div>
      {['money', 'training', 'cash'].includes(view.chart) ? (
        <GroupedChart d={d} key={view.chart} mode={view.chart} />
      ) : (
        <>
          <div className={s.plot}>
            <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="reportFill" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".17" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
                </linearGradient>
              </defs>
              {[14, 50, 87].map((n) => (
                <path key={n} d={'M0 ' + n + 'H600'} stroke="var(--border)" strokeDasharray="4 4" />
              ))}
              <polygon points={'50,' + y(0) + ' ' + line + ' 550,' + y(0)} fill="url(#reportFill)" />
              <path d={'M0 ' + y(0) + 'H600'} stroke="var(--muted-foreground)" opacity=".6" />
              <polyline
                points={line}
                fill="none"
                vectorEffect="non-scaling-stroke"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
            {d.trend.map((m, i) => (
              <button
                key={m.month}
                aria-pressed={selected === i}
                aria-label={mon(m.month) + ' · ' + display(key, m[key])}
                onClick={() => setActive(i)}
                onFocus={() => setActive(i)}
              >
                <i style={{ top: y(m[key]) + '%' }} />
                {(key === 'students' || key === 'sessions') && (
                  <b style={{ top: y(m[key]) + '%' }}>{m[key]}</b>
                )}
                <span>
                  {mon(m.month).slice(0, 2)}/{m.month.slice(2, 4)}
                </span>
              </button>
            ))}
          </div>
          <div aria-live="polite" className={s.caption}>
            {mon(d.trend[selected].month)} · {titles[key]} <b>{display(key, values[selected])}</b>
          </div>
        </>
      )}
    </>
  );
}

function StateBars({ d, select, view }: Props) {
  return (
    <>
      <div className={css.row}>
        <h2>Trạng thái học viên</h2>
        <small>{d.pupils.length} học viên</small>
      </div>
      {Object.entries(states).map(([key, label]) => {
        const n = d.metrics[key] ?? 0;
        return (
          <button className={s.bar} key={key} aria-pressed={view.mode === key} onClick={() => select(key)}>
            {label}
            <span>
              <i style={{ width: (100 * n) / (d.pupils.length || 1) + '%' }} />
            </span>
            <b>{n}</b>
          </button>
        );
      })}
    </>
  );
}

function focusGroups(d: Report, students: boolean) {
  const groups = new Map<string, { count: number; overdue: boolean }>();
  for (const p of d.pupils) {
    for (const type of new Set(p.alerts.map((a) => a.type))) {
      const group = groups.get(type) ?? { count: 0, overdue: false };
      group.count++;
      group.overdue ||= p.alerts.some((a) => a.type === type && a.overdue);
      groups.set(type, group);
    }
  }
  const order = ['support', 'absence', 'low', 'noWork', 'decline', 'hold', 'ending'];
  const ranked = [...groups]
    .sort(([a, x], [b, y]) => Number(y.overdue) - Number(x.overdue) || order.indexOf(a) - order.indexOf(b))
    .map(([key, { count }]) => ({ key, count, label: labels[key] }));
  if (!students) {
    if (d.progressCount) ranked.push({ key: 'behind', count: d.progressCount, label: 'Lớp chậm tiến độ' });
    if (d.open.length) ranked.push({ key: 'open', count: d.open.length, label: 'Buổi chưa chốt' });
  }
  if (d.metrics.inactive) ranked.push({ key: 'inactive', count: d.metrics.inactive, label: labels.inactive });
  const unknown = d.pupils.filter((p) => !p.verified).length;
  if (unknown && d.oj) ranked.push({ key: 'unknown', count: unknown, label: labels.unknown });
  return ranked.slice(0, 3);
}

export function Highlights(props: Props) {
  const { d, tab, view, change, select, month, compare } = props;
  const students = tab === 2,
    learning = students || tab === 0;
  const primary = [
    overviewKeys,
    ['cashIn', 'cashOut', 'flow', 'debt'],
    studentKeys,
    ['tutors', 'sessions', 'busy', 'salary'],
    ['classes', 'sessions', 'attendance', 'behind'],
  ][tab];
  const extra = codes[tab].filter((k) => !primary.includes(k));
  const groups = learning ? focusGroups(d, students) : [];
  const partial =
    d.cut < endOfMonth(month) || (compare === currentDay().slice(0, 7) && currentDay() < endOfMonth(compare));
  function diff(k: string) {
    if (month === compare) return 'Cùng kỳ đã chọn';
    if (['linked', 'coverage', 'ending', 'unsynced'].includes(k)) return 'Hiện tại';
    if (k === 'debt' || k === 'paid' || k === 'rate') return 'Số dư hiện tại';
    if (
      partial &&
      [
        'sessions',
        'flow',
        'tuition',
        'submissions',
        'solved',
        'classes',
        'tutors',
        'salary',
        'cashIn',
        'cashOut',
        'refund',
        'center',
        'invoices',
      ].includes(k)
    )
      return 'Kỳ đối chiếu · ' + brief(k, d.prior[k]);
    return delta(k, d.metrics[k], d.prior[k]);
  }
  const before = d.prior.attendance,
    now = d.metrics.attendance;
  function summary() {
    if (!d.oj) return 'Chưa tải được dữ liệu CSATOJ. Hãy kiểm tra kết nối và tải lại.';
    if (students && !d.metrics.coverage) return 'Chưa có tài khoản OJ đủ dữ liệu để tính hoạt động.';
    if (before != null && now != null && compare !== month) {
      if (now === before) return 'Chuyên cần giữ ở mức ' + display('attendance', now) + '.';
      return (
        'Chuyên cần ' +
        (now > before ? 'tăng' : 'giảm') +
        ' từ ' +
        display('attendance', before) +
        (now < before ? ' xuống ' : ' lên ') +
        display('attendance', now) +
        '.'
      );
    }
    if (students)
      return (d.metrics.coverage ?? 0) + '/' + d.pupils.length + ' học viên có dữ liệu OJ đã xác minh.';
    return d.metrics.classes + ' lớp đã học với ' + d.metrics.tutors + ' gia sư thực dạy.';
  }
  return (
    <>
      <div className={css.row}>
        <small>
          Toàn trung tâm · Đến {date(d.cut)} · So với {mon(compare)} · Giờ Việt Nam
        </small>
        <button className={css.link} aria-expanded={view.more} onClick={() => change({ more: !view.more })}>
          {view.more ? 'Thu gọn' : 'Xem thêm chỉ số'} <ChevronDown size={15} />
        </button>
      </div>
      <div className={s.stats}>
        {primary.map((k) => (
          <div key={k}>
            <span>
              {k === 'salary'
                ? 'Thù lao phát sinh'
                : k === 'sessions' && tab === 3
                  ? 'Buổi đã dạy'
                  : k === 'debt'
                    ? 'Còn phải thu theo kỳ'
                    : titles[k]}
            </span>
            <strong title={display(k, d.metrics[k])}>{brief(k, d.metrics[k])}</strong>
            <small>{diff(k)}</small>
          </div>
        ))}
      </div>
      {view.more && (
        <section className={s.extra}>
          {extra.map((k) => (
            <div key={k}>
              <span>{titles[k]}</span>
              <b>{display(k, d.metrics[k])}</b>
              <small>{diff(k)}</small>
            </div>
          ))}
        </section>
      )}
      <div className={s.summary}>
        <section className={css.panel}>
          {students ? (
            <StateBars {...props} />
          ) : tab === 3 || tab === 4 ? (
            <Ranking d={d} tutors={tab === 3} select={select} />
          ) : (
            <Timeline {...props} />
          )}
        </section>
        <section className={css.panel}>
          {learning ? (
            <>
              <div className={css.row}>
                <h2>Cần xem</h2>
                {students && (
                  <Link className={css.link} href={'/admin/quality?group=student&month=' + month}>
                    Xem cảnh báo →
                  </Link>
                )}
              </div>
              <p className={d.oj ? s.note : css.danger}>{summary()}</p>
              {!groups.length && <small>Không có nhóm cần lưu ý trong dữ liệu hiện có.</small>}
              {groups.map(({ key, count, label }) => {
                const inner = (
                  <>
                    <b>{count}</b>
                    <span>{label}</span>
                    <ChevronRight size={16} />
                  </>
                );
                return (
                  <button className={s.group} key={key} onClick={() => select(key)}>
                    {inner}
                  </button>
                );
              })}
            </>
          ) : (
            <WorkQueue {...props} />
          )}
        </section>
      </div>
      <details className={s.explain}>
        <summary>Cách tính và phạm vi dữ liệu</summary>
        <p>
          Dấu — biểu thị chưa đủ dữ liệu. Tháng chưa kết thúc chỉ tính đến ngày báo cáo. Các số toàn trung tâm
          không thay đổi theo bộ lọc bên dưới.
        </p>
        {tab === 3 ? (
          <p>
            Điểm danh đúng giờ tính đến giờ kết thúc buổi. Bỏ qua buổi đã đủ điểm danh nhưng thiếu mốc ghi sổ.
            Nhận xét tháng tính theo cặp học viên và lớp có mặt, đã công bố trong tháng và đúng người viết.
            Việc còn mở có thể bao gồm cảnh báo học viên.
          </p>
        ) : tab === 4 ? (
          <p>
            Đã xếp gồm cả buổi hủy. Tiến độ tính theo mục tiêu tháng. Mốc cần đạt tính theo số ngày đã qua
            trong tháng. Phần CSAT bình quân theo buổi đã chốt.
          </p>
        ) : students ? (
          <>
            <p>
              Đếm mỗi học viên một lần tại ngày báo cáo. Đang học được ưu tiên khi tạm dừng ở lớp khác. Công
              nợ theo kỳ tính đến hiện tại.
            </p>
            <p>
              Chỉ tính hoạt động OJ đã xác minh. Mỗi bài AC tính một lần cho từng học viên. BTVN theo phần bài
              phải làm đến ngày báo cáo. Hoạt động 7 và 30 ngày tính lùi từ ngày này. Liên kết tài khoản phản
              ánh hiện tại.
            </p>
          </>
        ) : (
          <p>
            Học phí, lương và phần trung tâm tính theo ngày học của buổi đã chốt, gồm điều chỉnh. Dòng tiền
            tính theo ngày thực hiện, dùng ngày ghi sổ nếu thiếu ngày thực hiện, loại bù trừ và giao dịch bị
            đảo.{' '}
            {tab === 1 ? (
              'Tỷ lệ thu tính theo hóa đơn có ngày cuối kỳ trong tháng, theo số dư hiện tại và không tính phần thu vượt. Phần trung tâm chưa trừ chi phí vận hành.'
            ) : (
              <Link className={css.link} href={'/admin/billing?month=' + month}>
                Mở kỳ tài chính →
              </Link>
            )}
          </p>
        )}
      </details>
    </>
  );
}

function Evidence({ p }: { p: Person }) {
  return (
    <>
      {p.alerts.map((a, i) => (
        <div className={s.reason} key={i}>
          <b>
            {a.name} · {a.title}
            {a.overdue ? ' · Quá hạn' : ''}
          </b>
          <span>{a.detail.replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1')}</span>
          {a.threshold && (
            <span>
              Ngưỡng chuyên cần {a.threshold.attendance}% · Tối thiểu {a.threshold.minimum} buổi
            </span>
          )}
          <div className={css.actions}>
            {a.sessions.map((x) => (
              <Link
                key={x.id}
                className={css.link}
                prefetch={false}
                href={'/admin/classes/' + a.room + '?tab=schedule&session=' + x.id}
              >
                {date(x.day)} ↗
              </Link>
            ))}
          </div>
        </div>
      ))}
      {!p.verified && (
        <small>{p.linked ? 'Chưa xác minh được dữ liệu OJ.' : 'Chưa liên kết tài khoản OJ.'}</small>
      )}
    </>
  );
}
const text = (value: Table['rows'][number]['cells'][number]) =>
  typeof value === 'number' ? value.toLocaleString('vi-VN') : (value ?? '—');
export function Details({ result, ...props }: Props & { result: Table[] }) {
  const { tab, view, change, d, month } = props;
  const students = tab === 2;
  const { mode, query, table, sort, desc } = view;
  const t = result[table];
  const size = 10,
    pages = Math.max(1, Math.ceil(t.rows.length / size)),
    page = Math.min(view.page, pages);
  const names = result.map((x) =>
    x.kind === 'students' ? 'Hồ sơ' : x.kind === 'pending' ? 'Buổi chưa chốt' : x.title,
  );
  const unit = {
    students: 'học viên',
    oj: 'học viên',
    cash: 'giao dịch',
    pending: 'buổi',
    teachers: 'gia sư',
    rooms: 'lớp',
    sync: 'lớp',
    trend: 'tháng',
  }[t.kind];
  const visible = {
    students: [0, 1, 2, 3, 4],
    oj: [0, 1, 2, 3, 4],
    pending: [0, 1],
    trend: [0, 1, 2, 3, 8],
    teachers: tab === 1 ? [0, 3, 6, 7, 8] : [0, 3, 4, 5, 9],
    rooms: tab === 1 ? [0, 4, 8, 9, 10] : [0, 1, 4, 6, 7],
    sync: [0, 1],
    cash: [0, 1, 2, 4, 5],
  }[t.kind];
  const options = students
    ? Object.keys(labels).filter(
        (k) => !['attendance', 'review', 'homework', 'progress', 'schedule'].includes(k),
      )
    : filtersByKind[t.kind];
  const namesByType = students ? labels : opsLabels;
  const headers = t.headers.map((h) => (h === 'Học sinh' ? 'Học viên' : h));
  const hidden = t.headers.map((_, i) => i).filter((i) => !visible.includes(i));
  const chooseSort = (i: number) => change({ sort: i, desc: i === sort && !desc, page: 1 });
  const chooseTable = (i: number) =>
    change({ table: i, sort: -1, page: 1, desc: false, owner: '', mode: students ? mode : '' });
  const jump = (n: number) => {
    change({ page: n });
    document.getElementById('report-details')?.scrollIntoView({ block: 'start' });
  };
  return (
    <section id="report-details" tabIndex={-1} className={css.panel + ' ' + s.details}>
      <div className={css.row}>
        {names.length > 2 && (
          <select
            className={css.input + ' ' + s.mobileSort}
            aria-label="Bảng chi tiết"
            value={table}
            onChange={(e) => chooseTable(Number(e.target.value))}
          >
            {names.map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        )}
        <div className={s.tabs} data-many={names.length > 2}>
          {names.length === 1 ? (
            <h2>{names[0]}</h2>
          ) : (
            names.map((name, i) => (
              <button key={name} aria-pressed={table === i} onClick={() => chooseTable(i)}>
                {name}
              </button>
            ))
          )}
        </div>
        <small aria-live="polite">
          {mode || query || view.owner ? 'Kết quả lọc' : 'Tất cả'} · {t.rows.length} {unit}
        </small>
      </div>
      <div className={s.tools}>
        <input
          className={css.input}
          type="search"
          aria-label="Tìm trong bảng"
          placeholder={students ? 'Tìm học viên, lớp…' : 'Tìm trong bảng…'}
          value={query}
          onChange={(e) => change({ query: e.target.value, page: 1 })}
        />
        {!!options.length && (
          <label>
            <ListFilter size={16} />
            <select
              aria-label="Lọc theo nhãn"
              className={css.input}
              value={mode}
              onChange={(e) =>
                change({
                  owner: '',
                  mode: e.target.value,
                  page: 1,
                  ...(e.target.value === 'inactive' || e.target.value === 'unknown'
                    ? { table: 1, sort: -1 }
                    : {}),
                })
              }
            >
              <option value="">Tất cả nhãn</option>
              {options.map((k) => (
                <option value={k} key={k}>
                  {namesByType[k]}
                </option>
              ))}
            </select>
          </label>
        )}
        {view.owner && (
          <span>
            {(tab === 3 ? d.teachers : d.rooms).find((x) => x.id === view.owner)?.name || 'Đối tượng đã chọn'}
          </span>
        )}
        {(mode || query || view.owner) && (
          <button className={css.link} onClick={() => change({ query: '', mode: '', owner: '', page: 1 })}>
            <X size={15} />
            Xóa lọc
          </button>
        )}
        <select
          className={css.input + ' ' + s.mobileSort}
          aria-label="Sắp xếp"
          value={sort < 0 ? '' : sort + ':' + Number(desc)}
          onChange={(e) => {
            const [col, order] = e.target.value.split(':');
            change({ sort: col ? Number(col) : -1, desc: order === '1', page: 1 });
          }}
        >
          <option value="">Sắp xếp</option>
          {visible.flatMap((i) =>
            [0, 1].map((n) => (
              <option key={i + ':' + n} value={i + ':' + n}>
                {headers[i]} {n ? '↓' : '↑'}
              </option>
            )),
          )}
        </select>
      </div>
      {t.rows.length ? (
        <table
          aria-label={names[table]}
          data-cash={t.kind === 'cash'}
          id={t.kind === 'cash' ? 'cash' : undefined}
        >
          <thead>
            <tr>
              {visible.map((i) => (
                <th key={i} aria-sort={sort === i ? (desc ? 'descending' : 'ascending') : 'none'}>
                  <button onClick={() => chooseSort(i)}>
                    {headers[i]}
                    {sort === i && (desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.slice((page - 1) * size, page * size).map((r, i) => {
              const tags = t.kind === 'cash' ? [] : tagsFor(r).filter((k) => options.includes(k));
              return (
                <tr key={r.href || i}>
                  {visible.map((j) => (
                    <td key={j} data-column={headers[j]}>
                      {j !== 0 ? (
                        text(r.cells[j])
                      ) : (
                        <>
                          <Link
                            prefetch={false}
                            className={css.link}
                            href={r.href!}
                            data-report-return={!!r.event && view.event === r.event.id}
                            onClick={r.event ? () => change({ event: r.event!.id }) : undefined}
                            aria-label={
                              r.event
                                ? 'Mở giao dịch ' + r.cells[2] + ' · ' + (r.cells[4] || r.cells[7])
                                : undefined
                            }
                          >
                            {text(r.cells[0])} ↗
                          </Link>
                          {!!tags.length && (
                            <div className={s.tags}>
                              {tags.slice(0, 2).map((k) => (
                                <button
                                  key={k}
                                  onClick={() => change({ mode: k, page: 1, query: '', owner: '' })}
                                >
                                  {namesByType[k]}
                                </button>
                              ))}
                              {tags.length > 2 && ' +' + (tags.length - 2)}
                            </div>
                          )}
                          {!!hidden.length && (
                            <details>
                              <summary>Chi tiết</summary>
                              {hidden.map((k) => (
                                <div key={k}>
                                  {t.headers[k]} · {text(r.cells[k]) || '—'}
                                </div>
                              ))}
                              {r.pupil && <Evidence p={r.pupil} />}
                              {(r.teacher || r.room) && <WorkDetails row={r} month={month} />}
                            </details>
                          )}
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p role="status">
          {mode === 'inactive' && (!d.oj || !d.metrics.coverage)
            ? 'Chưa đủ dữ liệu OJ để lọc.'
            : mode || query
              ? 'Không có dòng phù hợp.'
              : students
                ? 'Chưa có học viên trong kỳ.'
                : t.kind === 'pending'
                  ? 'Không có buổi chưa chốt.'
                  : 'Không có dữ liệu trong kỳ.'}
        </p>
      )}
      {pages > 1 && (
        <div className={css.row}>
          <button className={css.btn} disabled={page === 1} onClick={() => jump(page - 1)}>
            Trang trước
          </button>
          <span>
            {page} / {pages}
          </span>
          <button className={css.btn} disabled={page === pages} onClick={() => jump(page + 1)}>
            Trang sau
          </button>
        </div>
      )}
    </section>
  );
}
