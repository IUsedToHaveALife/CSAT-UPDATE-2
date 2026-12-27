'use client';
import { LoadingSpinner, LoadingStatus } from '@/components/ui/LoadingStatus';
import { createContext, useContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PracticeReport } from '@/lib/oj-practice';
import { ojLabels, type OJSummary, type OJParticipation, type OJClassResults, type OJActivity } from '@/lib/oj-grants';
import { SubmissionHeatmap, ActivityPeriodSelect } from './SubmissionHeatmap';
import styles from './parent-oj.module.css';
type Envelope<T> = { connected: boolean; details?: boolean; as_of?: string; data?: T; no_contests?: boolean };
type Page = { items: OJParticipation[]; next_cursor: string | null };
type Organizations = { items: { organization_id: number; name: string }[]; next_cursor: string | null };
const value = (n: number | null | undefined) => n == null ? 'Chưa có dữ liệu' : new Intl.NumberFormat('vi-VN').format(n);
const rank = (n: number | null, total: number | null) => n === null ? 'Chưa có hạng' : total === null ? `Hạng ${value(n)}` : `${value(n)} / ${value(total)}`;
const labels: Record<string, string> = { available: 'Đã công bố', frozen: 'Bảng điểm tạm thời, đang đóng băng', withheld: 'Kết quả chưa được công bố', limited: 'Dữ liệu chưa đầy đủ', not_participated: 'Chưa tham gia', disqualified: 'Bị loại', pending: 'Chờ điểm', not_submitted: 'Chưa nộp', completed: 'Đã kết thúc', registered: 'Đã đăng ký', not_started: 'Chưa bắt đầu', in_progress: 'Đang tham gia', live: 'Thi chính thức', virtual: 'Thi thử (ảo)', spectate: 'Theo dõi' };
export function ContestRows({ items }: { items: OJParticipation[] }) {
  return <div className="space-y-3">{items.map((item, i) => <article key={item.contest.contest_id + ':' + (item.participation?.participation_id ?? i)} className={styles.result}>
    <h4>{item.contest.name}</h4><p className={styles.hint}>{[labels[item.status] || 'Chưa rõ trạng thái', item.participation && labels[item.participation.mode], item.participation && labels[item.participation.state]].filter(Boolean).join(' · ')}</p>
    {item.metrics && <><dl><div><dt>Điểm bài thi</dt><dd>{value(item.metrics.score)}</dd></div><div><dt>Bài giải đúng / bài đã làm thử</dt><dd>{item.metrics.solved_count === null && item.metrics.attempted_count === null ? item.status === 'frozen' ? 'Chưa công bố' : 'Chưa có dữ liệu' : `${value(item.metrics.solved_count)} / ${value(item.metrics.attempted_count)}`}</dd></div>
      <div><dt>Xếp hạng trong lớp</dt><dd>{item.metrics.rank_scope === 'unranked_virtual' ? 'Không xếp hạng thi chính thức' : rank(item.metrics.class_rank, item.metrics.class_participants)}</dd></div>
      <div><dt>Xếp hạng toàn cuộc thi</dt><dd>{item.metrics.rank_scope === 'unranked_virtual' ? 'Không xếp hạng thi chính thức' : rank(item.metrics.contest_rank, item.metrics.contest_participants)}</dd></div></dl>
    </>}
    {!!item.problems?.length && <ul className="divide-y text-sm">{item.problems.map(p =>
      <li key={p.problem_id} className="flex flex-wrap justify-between gap-2 py-2">
        <span className="break-words font-medium">{p.name}</span>
        <span>{p.status === 'available' ? value(p.score) + ' / ' + value(p.max_score) + ' điểm' : labels[p.status]}
          {p.submission_count !== null && ' · ' + value(p.submission_count) + ' lượt nộp'}</span>
        <time className="w-full text-xs" dateTime={p.updated_at}>Cập nhật {new Date(p.updated_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</time>
      </li>)}</ul>}
  </article>)}{!items.length && <p>Chưa có lượt tham gia trong danh sách này.</p>}</div>;
}
function GroupedContests({ contests, contest_groups: groups = [] }: OJClassResults) {
  return <>{(['classwork','homework','unclassified'] as const).map(category => {
    const items = contests.filter(({ contest }) => {
      const links = groups.filter(g => g.contest_id === contest.contest_id);
      return category === 'unclassified' ? !links.length : links.some(g => g.category === category);
    });
    if (!items.length && category === 'unclassified') return null;
    return <div className="space-y-2" key={category}>
      <h4 className="font-semibold">{ojLabels[category]}</h4>
      {items.length ? <ContestRows items={items}/> : <p className={styles.hint}>Chưa có kết quả trong nhóm này.</p>}
    </div>;
  })}</>;
}

type PanelProps = { studentId: string; month?: string; sessions?: { session_id: string; date: string; class_name?: string }[]; staff?: boolean };
type Kind = 'summary' | 'activity' | 'contests' | 'session' | 'organizations' | 'practice';
type RequestArgs = [kind?: Kind, cursor?: string, sessionId?: string, year?: string, range?: { until: string; from?: string; period: string }];
type Failure = { message: string; args: RequestArgs };

function useOJData({ studentId, staff = false }: PanelProps) {
  const root = useRef<HTMLElement>(null), resultsRoot = useRef<HTMLElement>(null);
  const controllers = useRef(new Map<Kind, AbortController>()), cooldown = useRef(0);
  const [pending, setPending] = useState<Partial<Record<Kind, boolean>>>({});
  const [failures, setFailures] = useState<Partial<Record<Kind, Failure>>>({});
  const [summary, setSummary] = useState<Envelope<OJSummary> | null>(null), [contests, setContests] = useState<Page | null>(null), [results, setResults] = useState<OJClassResults | null>(null), [organizations, setOrganizations] = useState<Organizations | null>(null);
  const [activity, setActivity] = useState<OJActivity | null>(null), [activityYear, setActivityYear] = useState('');
  const [practice, setPractice] = useState<PracticeReport | undefined>(undefined);
  const [session, setSession] = useState(''), [notice, setNotice] = useState('');
  const cancelAll = useCallback(() => {
    for (const request of controllers.current.values()) request.abort();
    controllers.current.clear();
  }, []);
  function selectSession(id: string) {
    controllers.current.get('session')?.abort();
    controllers.current.delete('session');
    setPending(prev => ({ ...prev, session: false }));
    setFailures(prev => ({ ...prev, session: undefined }));
    setSession(id); setResults(null); setNotice('');
  }
  const load = useCallback(async (...args: RequestArgs) => {
    const [kind = 'summary', cursor, sessionId, year, range] = args;
    const fail = (message: string) => setFailures(prev => ({ ...prev, [kind]: { message, args } }));
    if (kind === 'practice') setPractice(undefined);
    if (kind === 'session') setResults(null);
    if (kind === 'summary') {
      for (const k of ['practice', 'session'] as const) {
        controllers.current.get(k)?.abort();
        controllers.current.delete(k);
      }
      setPending(prev => ({ ...prev, practice: false, session: false }));
      setFailures(prev => ({ ...prev, practice: undefined, session: undefined }));
      setPractice(undefined); setResults(null);
    }
    if (Date.now() < cooldown.current) { fail('CSATOJ đang giới hạn tần suất. Vui lòng thử lại sau.'); return; }
    controllers.current.get(kind)?.abort();
    const controller = new AbortController();
    controllers.current.set(kind, controller);
    setPending(prev => ({ ...prev, [kind]: true }));
    setFailures(prev => ({ ...prev, [kind]: undefined }));
    if (kind === 'session') setNotice('');
    function clearAccount() {
      cancelAll(); setPending({}); setFailures({});
      setSummary(null); setPractice(undefined); setActivity(null); setActivityYear(''); setResults(null);
      setContests(null); setOrganizations(null); setNotice('');
    }
    try {
      const query = new URLSearchParams({ student: studentId, kind, ...range, ...(cursor ? { cursor } : {}), ...(sessionId ? { session: sessionId } : {}), ...(year ? { year } : {}) });
      const res = await fetch((staff ? '/api/oj/accounts?' : '/api/parents/oj?') + query, { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]) });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) {
        if (res.status === 429) cooldown.current = Date.now() + Number(res.headers.get('Retry-After') || 60) * 1000;
        if ([401, 403, 409].includes(res.status) || ['account_unavailable', 'grant_revoked', 'grant_revision_mismatch'].includes(data.code)) {
          clearAccount();
          setFailures({ summary: { message: data.error || 'Quyền truy cập đã thay đổi.', args: ['summary'] } });
          return;
        }
        throw new Error(data.error || 'Chưa tải được dữ liệu CSATOJ.');
      }
      if (!data.connected) { clearAccount(); setSummary(data); return; }
      if (kind === 'summary') { setSummary(data); setActivity(data.data?.activity ?? null); setActivityYear(''); }
      else if (kind === 'practice') setPractice(data.data.report);
      else if (kind === 'activity') { setActivity(data.data?.activity ?? null); setActivityYear(year || ''); }
      else if (kind === 'contests') setContests(prev => cursor && prev ? { ...data.data, items: [...prev.items, ...data.data.items] } : data.data);
      else if (kind === 'organizations') setOrganizations(prev => cursor && prev ? { ...data.data, items: [...prev.items, ...data.data.items] } : data.data);
      else { setResults(data.data || null); if (data.no_contests) setNotice('Buổi học chưa được gắn cuộc thi trên CSATOJ.'); }
    } catch (error) {
      if (!controller.signal.aborted) fail(error instanceof Error && error.name !== 'TimeoutError' ? error.message : 'CSATOJ phản hồi chậm. Vui lòng thử lại.');
    } finally {
      if (controllers.current.get(kind) === controller) {
        controllers.current.delete(kind); setPending(prev => ({ ...prev, [kind]: false }));
      }
    }
  }, [studentId, staff, cancelAll]);
  useEffect(() => {
    // One fresh shared summary on each parent portal mount; no interval or focus polling.
    if (!staff) {
      // React can run an immediate mount/cleanup cycle before the real mount.
      let active = true;
      queueMicrotask(() => { if (active) void load(); });
      return () => { active = false; cancelAll(); };
    }
    const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting) && document.visibilityState === 'visible') { observer.disconnect(); void load(); } });
    if (root.current) observer.observe(root.current);
    if (resultsRoot.current) observer.observe(resultsRoot.current);
    return () => { observer.disconnect(); cancelAll(); };
  }, [load, staff, cancelAll]);
  return { root, resultsRoot, summary, practice, contests, results, organizations, activity, activityYear, failures, pending, session, selectSession, notice, load };
}
const OJContext = createContext<ReturnType<typeof useOJData> | null>(null);
export function ParentOJProvider({ children, ...props }: PanelProps & { children: ReactNode }) {
  return <ScopedOJProvider key={props.studentId + String(props.staff)} {...props}>{children}</ScopedOJProvider>;
}
function ScopedOJProvider({ children, ...props }: PanelProps & { children: ReactNode }) {
  const value = useOJData(props);
  return <OJContext.Provider value={value}>{children}</OJContext.Provider>;
}
export function useOJ() {
  const value = useContext(OJContext);
  if (!value) throw new Error('OJ provider missing');
  return value;
}
export function ParentOJActiveDays({accountWide=false}:{accountWide?:boolean}={}) {
  const { summary, pending } = useOJ();
  // This headline always describes the default trailing year, independent of the calendar filter.
  const activity = summary?.data?.activity;
  const days = activity?.status === 'unavailable' ? null : activity?.active_days;
  if(summary?.connected===false)return <dl className="parent-profile-goal parent-active-days"><dt>CSATOJ</dt><dd className="font-semibold">Chưa liên kết tài khoản</dd></dl>;
  if(days==null)return <dl className="parent-profile-goal parent-active-days"><dt>CSATOJ</dt><dd className="font-semibold">{pending.summary?'Đang tải…':'Chưa có dữ liệu'}</dd></dl>;
  return <dl className="parent-profile-goal parent-active-days"><dt>{accountWide?'Tài khoản OJ · ':''}Nộp bài trong 12 tháng qua</dt><dd className="parent-active-number">{value(days)}</dd><dd className="parent-active-unit">ngày</dd></dl>;
}
function LoadFailure({ failure, load }: { failure?: Failure; load: (...args: RequestArgs) => Promise<void> }) {
  if (!failure) return null;
  return <div><p role="alert" className="text-destructive">{failure.message}</p><button type="button" className={styles.action} onClick={() => load(...failure.args)}>Thử lại</button></div>;
}
export function ParentOJActivity() {
  const { root, summary, activity, activityYear, pending, failures, load } = useOJ();
  const busy = !!(pending.summary || pending.activity);
  return <section ref={root} id="practice" className="parent-card parent-practice">
    <div className={styles.header}><h2 className="parent-section-title parent-section-title--lime">Nhịp luyện tập của con</h2>{activity && <div className={styles.yearControl}><ActivityPeriodSelect activity={activity} year={activityYear} busy={busy} onYearChange={year => void load('activity', undefined, undefined, year)}/><span role="status" className={styles.yearIndicator}>{pending.activity && <><LoadingSpinner compact /><span className="sr-only">Đang tải lịch hoạt động…</span></>}</span></div>}</div>
    {pending.summary && !summary && <LoadingStatus>Đang tải hoạt động…</LoadingStatus>}
    <LoadFailure failure={failures.activity || failures.summary} load={load}/>
    {summary?.connected === false ? <p>Học sinh chưa có liên kết CSATOJ đang hoạt động. Vui lòng liên hệ CSAT.</p> : summary && <SubmissionHeatmap key={activity?.start_date + ':' + activity?.end_date} activity={activity} year={activityYear} busy={busy} onYearChange={year => void load('activity', undefined, undefined, year)} standalone={false} showActiveDays={false} showControls={false} learningTotals={summary.data?.learning.learning_total}/>}
  </section>;
}
export function ParentOJPanel(props: PanelProps) {
  const context = useContext(OJContext);
  return context ? <OJResults {...props} split/> : <ParentOJProvider {...props}><OJResults {...props}/></ParentOJProvider>;
}
function OJResults({ sessions = [], staff = false, split = false }: PanelProps & { split?: boolean }) {
  const { root, resultsRoot, summary, contests, results, organizations, activity, activityYear, failures, pending, session, selectSession, notice, load } = useOJ();
  const data = summary?.data;
  return <section ref={split ? resultsRoot : root} id={staff ? undefined : 'oj'} className="parent-card space-y-6"><div className={styles.header}><div><h2 className="parent-section-title parent-section-title--blue text-2xl font-bold">Kết quả CSATOJ</h2></div>{staff && <button type="button" className={styles.action} disabled={pending.summary || pending.activity} onClick={() => load()}>Làm mới</button>}</div>
    {pending.summary && <LoadingStatus>Đang tải dữ liệu CSATOJ…</LoadingStatus>}<LoadFailure failure={failures.summary} load={load}/>
    {summary?.connected === false && <p>Học sinh chưa có liên kết CSATOJ đang hoạt động. Vui lòng liên hệ CSAT.</p>}
    {data && <><div><h3 className="text-lg font-bold">Tài khoản · {data.account.username}</h3></div>
      <dl className={styles.metrics}>{[
        ['Bài đã làm thử', data.learning.learning_total.attempted_count],
        ['Bài giải đúng', data.learning.learning_total.solved_count],
        ['Lượt nộp', data.learning.learning_total.submission_count],
      ].map(([label, n]) => <div key={String(label)} className={styles.metric}><dt>{label}</dt><dd>{value(n as number | null)}</dd></div>)}</dl>
      {data.learning.learning_total.status === 'limited' && <p role="status">Số liệu chưa đầy đủ: một phần kết quả cuộc thi đang ẩn hoặc chưa được công bố.</p>}
      {!split && <SubmissionHeatmap key={activity?.start_date + ':' + activity?.end_date} activity={activity} year={activityYear} busy={!!(pending.activity || pending.summary)} onYearChange={year => void load('activity', undefined, undefined, year)}/>}
      {!split && <LoadFailure failure={failures.activity} load={load}/>}
      {summary.details && summary.as_of && <PracticeSection asOf={summary.as_of}/>}
      <LoadFailure failure={failures.organizations} load={load}/>
      <CompetitionDetails data={data} staff={staff} busy={!!pending.organizations} load={load} organizations={organizations}/>
      {sessions.length > 0 && <section className="space-y-3"><h3 className={styles.subheading}>Kết quả và xếp hạng theo buổi</h3><label className="block text-sm">Buổi học<select aria-label="Buổi học" className="mt-2 block min-h-11 w-full rounded-lg border bg-background p-2" value={session} onChange={e => selectSession(e.target.value)}><option value="">Chọn buổi</option>{sessions.map(s => <option key={s.session_id} value={s.session_id}>{s.date} · {s.class_name || 'Buổi học'}</option>)}</select></label><button className={styles.action} aria-busy={!!pending.session} disabled={pending.session || !session} onClick={() => load('session', undefined, session)}>{pending.session ? <><LoadingSpinner compact /> Đang tải kết quả buổi…</> : 'Xem kết quả buổi'}</button>
        <LoadFailure failure={failures.session} load={load}/>{notice && <p role="status">{notice}</p>}
        {results && <><p>{labels[results.totals.status || 'available'] || 'Dữ liệu chưa đầy đủ'} · {value(results.totals.solved_count)} bài giải đúng / {value(results.totals.attempted_count)} bài đã làm thử</p>{!results.roster_complete && <p>Chưa đủ liên kết học sinh của buổi này để tính hạng trong lớp. Hạng toàn cuộc thi vẫn hiển thị nếu được công bố.</p>}<GroupedContests {...results}/></>}
      </section>}
      <div className={styles.actions}><button className={`${styles.action} ${styles.contestAction}`} aria-busy={!!pending.contests} disabled={pending.contests} onClick={() => load('contests')}>{pending.contests ? <>Đang tải lịch sử thi… <LoadingSpinner compact /></> : <>Lịch sử cuộc thi <span aria-hidden="true">↗</span></>}</button></div>
      <LoadFailure failure={failures.contests} load={load}/>
      {contests && <section className="space-y-3"><h3 className={styles.subheading}>Các lượt tham gia cuộc thi</h3><ContestRows items={contests.items}/>{contests.next_cursor && <button className={styles.action} disabled={pending.contests} aria-busy={!!pending.contests} onClick={() => load('contests', contests.next_cursor!)}>{pending.contests ? 'Đang tải…' : 'Xem thêm lượt tham gia'}</button>}</section>}
    </>}
  </section>;
}
function CompetitionDetails({ data, staff, busy, load, organizations }: { data: OJSummary; staff: boolean; busy: boolean } & Pick<ReturnType<typeof useOJData>, 'load' | 'organizations'>) {
  return <details className={styles.competition} open={!staff}><summary>Chi tiết thi đấu</summary><dl>
    <div><dt>Điểm thi đấu (rating)</dt><dd>{data.site.rating === null ? 'Chưa có điểm thi đấu' : value(data.site.rating)}</dd></div>
    <div><dt>Hạng theo điểm thi đấu</dt><dd>{data.site.rank_status === 'unlisted' ? 'Không tham gia bảng xếp hạng' : data.site.rating_rank === null ? 'Chưa được xếp hạng' : `Hạng ${value(data.site.rating_rank)}`}</dd></div>
  </dl><p>{value(data.counts.live_contests)} cuộc thi chính thức · {value(data.counts.virtual_participations)} lượt thi thử</p>
    {staff && <><button className={styles.action} disabled={busy} onClick={() => load('organizations')}>Xem tổ chức đang tham gia</button>{organizations && <section className="my-3 space-y-3"><h3 className="font-bold">Tổ chức trên CSATOJ</h3><ul className="list-disc pl-5">{organizations.items.map(o => <li key={o.organization_id}>{o.name}</li>)}</ul>{organizations.next_cursor && <button className={styles.action} disabled={busy} onClick={() => load('organizations', organizations.next_cursor!)}>Xem thêm tổ chức</button>}</section>}</>}
  </details>;
}


function PracticeSection({ asOf }: { asOf: string }) {
  const { practice, pending, failures, load } = useOJ();
  const [mode, setMode] = useState('week'), [includeClass, setIncludeClass] = useState(false), [includeHomework, setIncludeHomework] = useState(true);
  const day = new Date(Date.parse(asOf) + 7 * 3600000);
  const today = day.toISOString().slice(0, 10);
  const monday = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
  const [start, setStart] = useState(monday), [end, setEnd] = useState(today);
  const from = mode === 'week' ? monday : mode === 'month' ? today.slice(0, 8) + '01' : mode === 'custom' ? start : undefined;
  const until = mode === 'custom' ? end : today;
  const filter = includeHomework ? (includeClass ? 'includingClass' : 'regular') : (includeClass ? 'withoutHomework' : 'independent');
  const total = practice?.[filter];
  const series = practice?.series?.[filter];
  const busy = pending.practice || pending.summary;
  const field = 'block min-h-11 max-w-full rounded-lg border bg-background px-2';
  return <section className="space-y-3">
    <h3 className={styles.subheading}>Tự luyện và bài tập về nhà</h3>
    <form className="flex flex-wrap items-end gap-3 text-sm" onSubmit={e => { e.preventDefault(); void load('practice', undefined, undefined, undefined, { ...(from ? { from } : {}), until, period: mode }); }}>
      <label>Kỳ báo cáo<select className={field} value={mode} disabled={busy} onChange={e => setMode(e.target.value)}>
        <option value="week">Tuần này</option><option value="month">Tháng này</option>
        <option value="all">Toàn bộ</option><option value="custom">Khoảng ngày</option>
      </select></label>
      {mode === 'custom' && <>
        <label>Từ ngày<input className={field} type="date" min="2000-01-01" value={start} max={end || today} disabled={busy} required onChange={e => setStart(e.target.value)}/></label>
        <label>Đến ngày<input className={field} type="date" value={end} min={start} max={today} disabled={busy} required onChange={e => setEnd(e.target.value)}/></label>
      </>}
      <button className={styles.action} disabled={busy}>{pending.practice ? 'Đang tải…' : 'Xem báo cáo'}</button>
    </form>
    <LoadFailure failure={failures.practice} load={load}/>
    {practice === null && <p role="status">Chưa đủ dữ liệu hoặc quyền xem để tính kết quả trong kỳ.</p>}
    {practice && total && <>
      <p className={styles.hint}>{practice.from ? 'Từ ' + practice.from.split('-').reverse().join('/') : 'Toàn bộ lịch sử'} đến {practice.until.split('-').reverse().join('/')} · giờ Việt Nam</p>
      <div className="flex flex-wrap gap-x-5">
      <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={includeHomework} onChange={e => setIncludeHomework(e.target.checked)}/>Tính bài tập về nhà</label>
      <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={includeClass} onChange={e => setIncludeClass(e.target.checked)}/>Tính cả bài trên lớp</label>
      </div>
      <dl className={styles.metrics}>
        <div className={styles.metric}><dt>Đã nộp</dt><dd>{value(total.submissions)} lượt</dd></div>
        <div className={styles.metric}><dt>Giải đúng / đã thử</dt><dd>{value(total.solved)} / {value(total.attempted)} bài</dd></div>
        {!includeHomework && series ? <div className={styles.metric}><dt>Ngày luyện bài</dt><dd>{value(series.days)} ngày</dd></div>
          : <div className={styles.metric}><dt>Bài tập về nhà đã hoàn thành</dt><dd>{practice.homework.assigned ? value(practice.homework.done) + '/' + value(practice.homework.assigned) + ' bài' : 'Chưa giao bài'}</dd></div>}
      </dl>
      {series && <PracticeChart series={series}/>}
      <p className={styles.hint}>Mỗi bài chỉ tính một lần trong từng cột và một lần trong tổng kỳ. Bài tập về nhà được tính hoàn thành khi đạt đủ điểm chính thức từ ngày giao đầu tiên trong kỳ.</p>
      {(['other', 'unclassified'] as const).map(k => practice[k].submissions > 0 && <p key={k}>{ojLabels[k]} · {value(practice[k].submissions)} lượt nộp · đúng {value(practice[k].solved)} / {value(practice[k].attempted)} bài</p>)}
    </>}
  </section>;
}


function PracticeChart({ series }: { series: NonNullable<PracticeReport>['series']['regular'] }) {
  if (!series.days) return <p role="status">Chưa ghi nhận bài luyện theo bộ lọc này.</p>;
  const peak = Math.max(1, ...series.bars.map(b => b.attempted));
  const display = (stamp: string) => stamp.slice(5).split('-').reverse().join('/');
  return <figure className="min-w-0 space-y-2">
    <figcaption className="text-sm font-semibold">{series.days} ngày luyện bài · Bài giải đúng / bài đã thử</figcaption>
    <ol tabIndex={0} aria-label="Số bài theo thời gian" className="flex gap-2 overflow-x-auto pb-2">
      {series.bars.map(b => {
        const label = series.unit === 'month' ? b.from.slice(5,7) + '/' + b.from.slice(0,4)
          : b.from === b.until ? display(b.from) : display(b.from) + '–' + display(b.until);
        return <li key={b.from} className="flex min-w-16 flex-1 flex-col items-center justify-end gap-1 whitespace-nowrap text-xs">
          <span>{b.future ? 'Chưa tới' : b.solved + '/' + b.attempted}</span>
          <div aria-hidden="true" className="flex w-8 items-end bg-blue-200" style={{ height: 104 * b.attempted / peak }}>
            <div className="w-full bg-blue-700" style={{ height: 104 * b.solved / peak }}/>
          </div>
          <span className="border-t pt-1">{label}</span>
        </li>;
      })}
    </ol>
  </figure>;
}
