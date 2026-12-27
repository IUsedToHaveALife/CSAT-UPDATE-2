'use client';
import { FamilyPanel } from '@/app/admin/parents/FamilyPanel';
import { findAccount, type Account } from '@/app/admin/parents/family';
import directory from '@/app/admin/parents/directory.module.css';
import { ContactLink } from '@/components/ContactLink';
import { statusColor } from '../status';
import { useState, useEffect, useRef, type ReactNode, Fragment } from 'react';
import Link from 'next/link';
import { reviewParagraph } from '@/lib/review-paragraph';
import { ProfileAccess } from '@/components/oj/Access';
import { MonthReviewButton } from '@/components/learning/MonthReviewDialog';
import { PeriodReviewEditor } from './PeriodReviewEditor';
import { StudentSessionDialog } from './StudentSessionDialog';
import { useSearchParams } from 'next/navigation';
import { date, room, held, money, percent, feeStatus, summarize, titles, type Data, type Student } from './studentModel';
import { Actions, DirectoryFilter, filterOptions } from './DirectoryControls';
import type { Open } from './StudentAdmin';
import css from './StudentAdmin.module.css';
import { ArrowLeft, ArrowUpRight, CalendarDays, Plus, History, NotebookPen } from 'lucide-react';
import { reviewPeriodLabel } from '@/lib/student-reviews';
import ui from './StudentProfile.module.css';
const tabs: Record<string, string> = {
  overview: 'Tổng quan',
  classes: 'Lớp học',
  attendance: 'Điểm danh',
  reviews: 'Nhận xét',
  fees: 'Học phí',
};
const historyLabels: Record<string, string> = {
  status: 'Trạng thái',
  reason: 'Lý do',
  date: 'Ngày hiệu lực',
  name: 'Họ tên',
  grade: 'Khối',
  level: 'Trình độ',
  school: 'Trường',
  goal: 'Mục tiêu',
  province: 'Tỉnh',
  body: 'Nội dung',
  category: 'Nhóm',
  fee: 'Học phí',
  expected: 'Dự kiến',
  reminder: 'Nhắc',
  message: 'Chi tiết',
  parent_name: 'Phụ huynh',
  student_contact: 'Liên hệ',
  parent_number: 'Điện thoại',
  notes: 'Ghi chú',
  date_of_birth: 'Ngày sinh',
  parent_link: 'Liên kết',
  target: 'Lớp đến',
  from: 'Lớp cũ',
  handoff: 'Bàn giao',
  oldFees: 'Phí cũ',
  keep: 'Giữ quyền OJ',
  pinned: 'Ghim',
};
function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return !rows.length ? (
    <p>Chưa có dữ liệu trong phạm vi này.</p>
  ) : (
    <div className={css.scroll}>
      <table>
        <thead>
          <tr>
            {head.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j} data-label={head[j]}>
                  {v ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function StudentProfile({
  d,
  p,
  open,
  refresh,
}: {
  refresh: () => void;
  d: Data;
  p: Student;
  open: Open;
}) {
  const [oj,showOJ]=useState(false);
  const [session, setSession] = useState<Data['attendance'][number]>();
  const params = useSearchParams();
  const requested = params.get('tab') || 'overview';
  const tab = Object.hasOwn(tabs, requested) ? requested : 'overview';
  const [limit, show] = useState(5);
  const activeTab = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = activeTab.current;
    const nav = button?.parentElement;
    if (button && nav && nav.scrollWidth > nav.clientWidth) {
      nav.scrollLeft = button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2;
    }
  }, [tab]);
  const scoped = ['attendance', 'fees', 'reviews'].includes(tab);
  const month = params.get('month') || '';
  const filter = {
    room: params.get('room') || '',
    from: params.get('from') || '',
    to: params.get('to') || '',
  };
  function set(values: Record<string, string>) {
    const query = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values)) {
      if (v) query.set(k, v);
      else query.delete(k);
    }
    window.history.replaceState(null, '', '?' + query);
  }
  function select(key: string) {
    const hash = key === 'parents' ? '#parents' : '';
    window.history.pushState(
      null,
      '',
      window.location.pathname + (key === 'overview' || hash ? '' : '?tab=' + key) + hash,
    );
    if (hash)
      requestAnimationFrame(() => document.getElementById('parents')?.scrollIntoView({ block: 'nearest' }));
  }
  useEffect(() => {
    const anchor =
      requested === 'parents' || requested === 'history' ? requested : window.location.hash.slice(1);
    if (tab === 'overview' && (anchor === 'parents' || anchor === 'history')) {
      const target = document.getElementById(anchor);
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ block: 'nearest' });
    }
  }, [requested, tab]);
  const r = summarize(d, p, scoped ? filter : undefined);
  const { attendance, payments } = r;
  function feesLink(payment?: string) {
    const query = new URLSearchParams({ view: 'fees', student: p.id });
    if (filter.room) query.set('room', filter.room);
    if (payment) query.set('focus', payment);
    return '/admin/billing?' + query;
  }
  const related = new Set(
    [...r.enrollments, ...d.attendance, ...d.reviews, ...d.payments].map((a) => a.room),
  );
  const choices = filterOptions(d.classes.filter((c) => related.has(c.id))).rooms;
  function course(id: string) {
    const name = room(d, id);
    return id && name !== '—' ? <Link href={'/admin/classes/' + id}>{name}</Link> : name;
  }
  const reviews = d.reviews.filter(r.matches);
  const tuition = attendance.filter((a) => a.billable && !a.locked);
  const siblings = p.parent_id ? d.list.filter((s) => s.id !== p.id && s.parent_id === p.parent_id) : [];
  const time = (s: string) => new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const notes = d.notes.map((n) => (
    <article key={n.id}>
      <div className={css.row}>
        <b>
          {n.pinned ? 'Đã ghim · ' : ''}
          {n.category}
        </b>
        <small>
          {n.handoff ? <>Gia sư · {course(n.handoff)}</> : 'Chỉ admin'} · {time(n.updated)} · v{n.revision}
        </small>
        <button onClick={() => open('note', p, n)}>Sửa</button>
      </div>
      <p>{n.body}</p>
      {n.day && <span className={n.day <= d.day ? css.warn : ''}>Nhắc ngày {date(n.day)}</span>}
    </article>
  ));
  return (
    <>
      {oj && <ProfileAccess owner={p.id} name={p.name} close={()=>showOJ(false)} refresh={refresh}/>}
      <header className={ui.header}>
        <Link href="/admin/students" className={ui.back}>
          <ArrowLeft size={15} /> Học viên
        </Link>
        <h1>{p.name}</h1>
        <b style={{ color: statusColor[r.status] }}>{r.status}</b>
        <Actions r={r} open={open} showTab={select} showOJ={()=>showOJ(true)} />
      </header>
      {!!r.live.length && (
        <div className={ui.rooms}>
          {r.live.map((e) => (
            <span key={e.id}>
              {course(e.room)}
              <ArrowUpRight size={14} />
              {held(e) ? (
                <>
                  Tạm dừng{e.expected ? ' · Học lại dự kiến ' + date(e.expected) : ''}
                  <button onClick={() => open('resume', p, undefined, undefined, e.id)}>Học lại</button>
                </>
              ) : e.start > d.day ? (
                'Từ ' + date(e.start)
              ) : null}
            </span>
          ))}
        </div>
      )}
      {r.flags.some((x) => !x.startsWith('OJ') && x !== 'Còn nợ') && (
        <small className={css.warn}>
          {r.flags.filter((x) => !x.startsWith('OJ') && x !== 'Còn nợ').join(' · ')}
        </small>
      )}
      {r.jobs.map((j) => (
        <div className={css.row} key={j.id}>
          <b>
            {date(j.day)} · {titles[j.payload.kind]}
          </b>
          {j.payload.source === 'all'
            ? 'Tất cả lớp'
            : j.payload.source
              ? course(r.enrollments.find((e) => e.id === j.payload.source)?.room || '')
              : ''}{' '}
          {j.payload.target ? <> → {course(j.payload.target)}</> : ''}{' '}
          {j.payload.target ? money(j.payload.fee) + '/buổi · ' : ''}
          {j.payload.reason}
          <span className={css.warn}>{j.error}</span>
          <button onClick={() => open('cancel', p, undefined, j.id)}>Hủy lịch</button>
        </div>
      ))}
      <nav aria-label="Hồ sơ học viên" className={ui.tabs}>
        {Object.entries(tabs).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={key === tab}
            ref={key === tab ? activeTab : undefined}
            onClick={() => select(key)}
          >
            {label}
          </button>
        ))}
      </nav>
      <section className={ui.panel} key={tab}>
        {scoped && (
          <div className={ui.filters}>
            <div>
              Lớp
              <DirectoryFilter
                label="Lớp"
                emptyLabel="Tất cả lớp"
                options={choices}
                value={filter.room}
                onChange={(room) => set({ room })}
              />
            </div>
            <label>
              Tháng
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  const m = e.target.value;
                  set({
                    month: m,
                    from: m ? m + '-01' : '',
                    to: m
                      ? new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).toISOString().slice(0, 10)
                      : '',
                  });
                }}
              />
            </label>
            {(['from', 'to'] as const).map((k) => (
              <label key={k}>
                {k === 'from' ? 'Từ ngày' : 'Đến ngày'}
                <input
                  type="date"
                  value={filter[k]}
                  onChange={(e) => {
                    set({ month: '', [k]: e.target.value });
                  }}
                />
              </label>
            ))}
            <button
              onClick={() => {
                set({ month: '', room: '', from: '', to: '' });
              }}
            >
              Đặt lại
            </button>
          </div>
        )}
        {tab === 'overview' && (
          <>
            <div className={ui.metrics}>
              <button onClick={() => select('attendance')}>
                Có mặt <strong>{percent(r.attended, attendance.length)}</strong>
              </button>
              <button onClick={() => select('attendance')}>
                Vắng <strong>{r.absent} buổi</strong>
              </button>
              <button onClick={() => select('fees')}>
                Còn nợ{' '}
                <strong className={r.balance ? css.warn : ''}>
                  {payments.length ? money(r.balance) : '—'}
                </strong>
              </button>
            </div>
            <div className={ui.columns}>
              <div>
                <h2>Thông tin học viên</h2>
                <dl>
                  {(p.extra.grade || p.extra.school || p.province) && (
                    <>
                      <dt>Trường lớp</dt>
                      <dd>{[p.extra.grade, p.extra.school, p.province].filter(Boolean).join(' · ')}</dd>
                    </>
                  )}
                  {p.dob && (
                    <>
                      <dt>Ngày sinh</dt>
                      <dd>{date(p.dob)}</dd>
                    </>
                  )}
                  {p.contact && (
                    <>
                      <dt>Liên hệ</dt>
                      <dd><ContactLink value={p.contact} /></dd>
                    </>
                  )}
                  <dt>CSATOJ</dt>
                  <dd>
                    <button type="button" className="font-semibold text-primary hover:underline" onClick={()=>showOJ(true)}>{p.username || 'Liên kết tài khoản'}</button>
                    {p.username && <small>{r.oj}</small>}
                    {!!p.missing?.length && (
                      <small className={css.warn}>
                        Kiểm tra quyền tại{' '}
                        {p.missing.map((id, i) => (
                          <Fragment key={id}>
                            {i ? ', ' : ''}
                            {course(id)}
                          </Fragment>
                        ))}
                      </small>
                    )}
                  </dd>
                  <dt id="parents">Phụ huynh</dt>
                  <dd>
                    {[p.parent, p.phone].filter(Boolean).join(' · ')}
                    {p.parent_link && <div><ContactLink value={p.parent_link} /></div>}
                    <small>
                      {r.parent} ·{' '}
                      {p.parent_id ? (
                        <LinkedParent key={p.id + p.parent_id} parentId={p.parent_id} studentId={p.id} refresh={refresh} />
                      ) : (
                        <UnlinkedParent key={p.id} student={p} refresh={refresh} />
                      )}
                    </small>
                    {p.parent_id && <small>Quyền xem · {r.access} — Google · {r.google}</small>}
                    {!!siblings.length && (
                      <small>
                        Chung tài khoản{' '}
                        {siblings.map((child, i) => (
                          <Fragment key={child.id}>
                            {i ? ', ' : ''}
                            <Link href={'/admin/students/' + child.id}>{child.name}</Link>
                          </Fragment>
                        ))}
                      </small>
                    )}
                  </dd>
                </dl>
              </div>
              <div>
                <div className={css.row}>
                  <h2>Kế hoạch học</h2>
                </div>
                <dl>
                  {(['level', 'goal'] as const).map((key) => {
                    const label = key === 'level' ? 'Trình độ' : 'Mục tiêu';
                    return (
                      <Fragment key={key}>
                        <dt>{label}</dt>
                        <dd>
                            {p.extra[key]?.trim() || (key === 'level' ? 'Chưa có chương trình đang học' : 'Chưa có mục tiêu thi công khai')}
                        </dd>
                      </Fragment>
                    );
                  })}
                </dl>
              </div>
            </div>
            <div className={ui.notes}>
              <div className={css.row}>
                <h2>
                  <NotebookPen size={17} />
                  Ghi chú nội bộ
                </h2>
                <button className={ui.plain} onClick={() => open('note', p)}>
                  <Plus size={15} />
                  Ghi chú
                </button>
              </div>
              {p.notes && <p>Ghi chú chung · {p.notes}</p>}
              {notes}
            </div>
            <details id="history" className={ui.history}>
              <summary>
                <History size={17} /> Lịch sử thao tác ({d.history.length})
              </summary>
              {!d.history.length && <p>Chưa ghi nhận thao tác.</p>}
              {d.history.slice(0, limit).map(({ action, detail, stamp, author }, i) => (
                <article key={i}>
                  <b>{action === 'student' ? 'Đồng bộ hồ sơ OJ' : action}</b>
                  <small>
                    {time(stamp)} · {author}
                  </small>
                  {Object.entries(detail || {})
                    .filter(
                      ([k, v]) =>
                        historyLabels[k] && v != null && v !== '' && (!Array.isArray(v) || v.length),
                    )
                    .map(([k, v]) => (
                      <div key={k}>
                        {historyLabels[k]} ·{' '}
                        {k === 'from' && Array.isArray(v)
                          ? v.map((id, j) => (
                              <Fragment key={j}>
                                {j ? ', ' : ''}
                                {course(id)}
                              </Fragment>
                            ))
                          : ['target', 'handoff'].includes(k)
                            ? course(String(v))
                            : typeof v === 'boolean'
                              ? v
                                ? 'Có'
                                : 'Không'
                              : String(v)}
                      </div>
                    ))}
                </article>
              ))}
              {limit < d.history.length && <button onClick={() => show(limit + 5)}>Xem thêm</button>}
            </details>
          </>
        )}
        {tab === 'classes' && (
          <>
            <h2>Ghi danh theo lớp</h2>
            <Table
              head={['Lớp', 'Trạng thái', 'Ngày vào lớp', 'Phí/buổi']}
              rows={[
                ...r.jobs
                  .filter((j) => j.payload.target && !j.error)
                  .map((j) => [
                    course(j.payload.target),
                    <div key={j.id}>
                      Đã lên lịch
                      {j.payload.reason && (
                        <details>
                          <summary>Xem chi tiết</summary>
                          {j.payload.reason}
                        </details>
                      )}
                    </div>,
                    'Dự kiến ' + date(j.day),
                    money(j.payload.fee),
                  ]),
                ...r.enrollments.map((e) => {
                  const status = held(e)
                    ? 'Tạm dừng'
                    : e.resolved
                      ? 'Đã kết thúc tạm dừng'
                      : e.kind
                        ? titles[e.kind]
                        : e.finish
                          ? 'Đã kết thúc'
                          : e.start > d.day
                            ? 'Đã lên lịch'
                            : 'Đang học';
                  const event =
                    e.kind === 'finish'
                      ? 'Hoàn thành ngày'
                      : e.kind === 'transfer'
                        ? 'Chuyển từ'
                        : e.kind === 'pause'
                          ? 'Tạm dừng từ'
                          : 'Nghỉ từ';
                  const details = [
                    e.reason,
                    e.expected && 'Dự kiến học lại ' + date(e.expected),
                    e.resolved &&
                      'Kết thúc tạm dừng ' +
                        date(e.resolved) +
                        (e.resolution ? ' · ' + titles[e.resolution] : ''),
                    held(e) && (e.keep ? 'Giữ quyền OJ' : 'Đã dừng quyền theo lớp'),
                  ].filter(Boolean);
                  return [
                    course(e.room),
                    <div key={e.id}>
                      {status}
                      {e.day ? (
                        <small>
                          {event} {date(e.day)}
                        </small>
                      ) : e.finish ? (
                        <small>Ngày cuối ghi danh {date(e.finish)}</small>
                      ) : null}
                      {!!details.length && (
                        <details>
                          <summary>Xem chi tiết</summary>
                          {details.join(' · ')}
                        </details>
                      )}
                    </div>,
                    e.start ? (e.start > d.day ? 'Dự kiến ' : '') + date(e.start) : 'Chưa ghi nhận',
                    money(e.fee),
                  ];
                }),
              ]}
            />
          </>
        )}
        {tab === 'attendance' && (
          <>
            {session && <StudentSessionDialog entry={session} name={room(d,session.room)}
              onClose={() => { setSession(undefined); refresh(); }} />}
            <h2>
              {r.attended} có mặt · {r.absent} vắng
            </h2>
            <Table
              head={['Ngày', 'Lớp', 'Điểm danh', 'Phí', 'Ghi chú', 'Thao tác']}
              rows={attendance.map((a) => [
                date(a.day),
                course(a.room),
                a.status === 'attended'
                  ? 'Có mặt'
                  : a.absence === 'excused'
                    ? 'Vắng có phép'
                    : a.absence === 'unexcused'
                      ? 'Vắng không phép'
                      : 'Vắng',
                a.billable ? money(a.fee) : 'Không tính',
                a.notes,
                <button key={a.session + '-edit'} type="button" className={ui.plain} onClick={() => setSession(a)}>Chỉnh sửa</button>,
              ])}
            />
          </>
        )}
        {tab === 'reviews' && (
          <div className={ui.reviews}>
            <h2>Nhận xét của gia sư</h2>
            {!reviews.length && <p>Chưa có nhận xét trong phạm vi này.</p>}
            {reviews.map((a, i) => {
              const paragraph=reviewParagraph(a.summary,a.done,a.blocker,a.next,a.attitude,a.logic);
              return (
                <article key={a.id || i}>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <b className="mr-auto">
                      {reviewPeriodLabel({
                        month_year: a.month_year,
                        review_period: a.period,
                        period_start: a.day,
                      })}
                    </b>
                    <div className="flex flex-wrap items-baseline gap-x-3">{course(a.room)}
                    <small style={{margin:0}}>{a.status === 'published' ? 'Đã công bố' : 'Bản nháp'}</small></div>
                  </div>
                  <p>{paragraph || 'Chưa có nội dung.'}</p>
                  {a.id && (a.period==='month' && a.month_year
                    ? <MonthReviewButton label="Xem nhận xét" refresh={refresh} target={{room:a.room,className:room(d,a.room),student:p.id,name:p.name,id:a.id,month:a.month_year}}/>
                    : <PeriodReviewEditor key={a.version} student={p.id} review={a} refresh={refresh}/>)}
                </article>
              );
            })}
          </div>
        )}
        {tab === 'fees' && (
          <>
            <div className={css.row}>
              <h2>Còn nợ · {payments.length ? money(r.balance) : '—'}</h2>
              <Link href={feesLink()}>Quản lý học phí</Link>
            </div>
            <Table
              head={['Kỳ', 'Lớp', 'Tổng', 'Còn lại', 'Trạng thái']}
              rows={payments.map((a) => [
                <Link key={a.id} className="font-semibold text-primary underline" href={feesLink(a.id)}>
                  {a.period === 'Legacy' ? date(a.day) : a.period}
                </Link>,
                course(a.room),
                money(a.amount),
                money(a.balance),
                feeStatus([a]),
              ])}
            />
            <p>
              {tuition.length} buổi tính phí chưa chốt ·{' '}
              {money(tuition.reduce((n, a) => n + (a.fee || 0), 0))}
            </p>
          </>
        )}
      </section>
    </>
  );
}

function LinkedParent({ parentId, studentId, refresh }: {
  parentId: string;
  studentId: string;
  refresh: () => void;
}) {
  const [account, setAccount] = useState<Account>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const changed = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);

  async function openFamily() {
    setLoading(true);
    setError('');
    try {
      const found = await findAccount('account', parentId);
      if (!found?.parent_student_links.some(link => link.student_id === studentId)) {
        setError('Liên kết đã thay đổi. Hãy tải lại hồ sơ học sinh.');
        return;
      }
      setAccount(found);
    } catch {
      setError('Chưa mở được hồ sơ phụ huynh. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button ref={trigger} type="button" className={ui.plain} disabled={loading}
        aria-label="Quản lý liên kết phụ huynh" aria-haspopup="dialog" onClick={openFamily}>
        {loading ? 'Đang mở…' : 'Quản lý liên kết'}
      </button>
      {error && <span role="alert" className="block text-destructive">{error}</span>}
      {account && (
        <span className={directory.directory}>
          <FamilyPanel account={account} phone={account.phone}
            refresh={() => { changed.current = true; }}
            close={() => {
              setAccount(undefined);
              if (changed.current) refresh();
              changed.current = false;
              trigger.current?.focus({ preventScroll: true });
            }}
          />
        </span>
      )}
    </>
  );
}

function UnlinkedParent({student,refresh}:{student:Student;refresh:()=>void}) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const changed=useRef(false);
  const skip=student.parent_opt_out;
  async function toggle(){
    setBusy(true);
    setError('');
    try {
      const res=await fetch('/api/admin/parents',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'preference',student:student.id,revision:student.revision,skip:!skip})});
      if(!res.ok || !(await res.json()).ok) throw Error();
      refresh();
    } catch {setError('Không thể cập nhật. Hãy tải lại hồ sơ.');}
    finally {setBusy(false);}
  }
  return <>
    {!skip && <button type="button" className={ui.plain} disabled={busy} aria-haspopup="dialog"
      onClick={()=>setOpen(true)}>Liên kết phụ huynh</button>}
    {!skip && ' · '}
    <button type="button" className={ui.plain} disabled={busy} onClick={toggle}>
      {busy?'Đang lưu…':skip?'Cho phép liên kết lại':'Không có nhu cầu'}
    </button>
    {error && <span role="alert">{error}</span>}
    {open && <span className={directory.directory}>
      <FamilyPanel phone={student.phone || ''} student={{student_id:student.id,name:student.name,date_of_birth:student.dob,parent_name:student.parent,parent_link:student.parent_link}}
        refresh={()=>{changed.current=true;}} close={()=>{
          setOpen(false);
          if(changed.current) refresh();
          changed.current=false;
        }}/>
    </span>}
  </>;
}
