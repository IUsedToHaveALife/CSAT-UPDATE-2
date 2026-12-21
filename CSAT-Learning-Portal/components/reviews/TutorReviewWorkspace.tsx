'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { defaultProgram, monthSchema, PROGRAMS, type LearningWorkspace } from '@/lib/learning';
import { ArrowLeft, BookOpen, Check, Loader2, Save, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/components/ui/use-dialog';
import { getVietnamDate, getVietnamMonthRange } from '@/lib/calendar';
import {
  saveReviewSchema, snapshotReviewTags, tagReadiness, suggestMonthlyTags,
  reviewPeriodLabel, SUMMARY_FIELDS, weekStart, type ReviewScope, type ReviewSummary,
  type ReviewTagInput, type ReviewWorkspaceData, type StudentReview,
} from '@/lib/student-reviews';
import { ReviewTagEditor } from './ReviewTagEditor';
import { ReviewContent } from './ReviewContent';

import { monthRows, pendingAfter, reviewUrl } from '@/lib/month-queue';
import { MonthEditor } from './MonthEditor';
import { DraftSuggestion } from './DraftSuggestion';

interface ReviewForm extends ReviewScope, ReviewSummary {
  month_year: string; review_context: string; general_assessment: string;
  learning_attitude: string; logical_thinking: string; tags: ReviewTagInput[];
}
const leaveOptions = { title: 'Còn nội dung chưa lưu', description: 'Lưu bản nháp nếu muốn tiếp tục sau. Rời nhận xét này sẽ bỏ các thay đổi chưa lưu.', confirmText: 'Bỏ thay đổi', cancelText: 'Tiếp tục viết', variant: 'destructive' as const };
const monthly: ReviewScope = { review_period: 'month', period_start: null, session_id: null };
const blankForm = (): ReviewForm => ({ ...monthly, summary_done: '', summary_blocker: '', summary_next: '', month_year: getVietnamMonthRange().startDate.slice(0, 7), review_context: '', general_assessment: '', learning_attitude: '', logical_thinking: '', tags: [] });
async function readResponse(response: Response) {
  try { return await response.json(); }
  catch { throw new Error('Chưa nhận được phản hồi hợp lệ. Vui lòng thử lại; nội dung đang nhập được giữ nguyên.'); }
}
function formFromReview(review: StudentReview): ReviewForm {
  return {
    review_period: review.review_period || 'month', period_start: review.period_start ?? null, session_id: review.session_id ?? null,
    summary_done: review.summary_done || '', summary_blocker: review.summary_blocker || '', summary_next: review.summary_next || '',
    month_year: review.month_year || getVietnamMonthRange().startDate.slice(0, 7),
    review_context: review.review_context || '', general_assessment: review.general_assessment || '',
    learning_attitude: review.learning_attitude || '', logical_thinking: review.logical_thinking || '',
    tags: (review.review_tags || []).map(tag => ({ tag_id: tag.tag_id, level: tag.level, evidence: tag.evidence, comparison: tag.comparison, next_step: tag.next_step, propose_focus: tag.propose_focus })),
  };
}

export function TutorReviewWorkspace({ classId, studentId, initialMonth, fromProfile }: { fromProfile?:boolean; classId: string; studentId: string; initialMonth?: string }) {
  const router = useRouter();
  const { confirm, ConfirmDialog } = useConfirm();
  const [selectedMonth, setSelectedMonth] = useState(initialMonth || getVietnamMonthRange().startDate.slice(0,7));
  const [scope, setScope] = useState<ReviewScope>(monthly);
  const [data, setData] = useState<ReviewWorkspaceData | null>(null);
  const [learning,setLearning] = useState<LearningWorkspace | null>(null);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [form, setForm] = useState<ReviewForm>(blankForm);
  const [baseline, setBaseline] = useState(() => JSON.stringify(blankForm()));
  const [reviewId, setReviewId] = useState(() => crypto.randomUUID());
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const [busy, setBusy] = useState<'draft' | 'published' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [validation, setValidation] = useState<string[]>([]);
  const errorRef = useRef<HTMLDivElement>(null);
  const saving = useRef(false);
  const foreignDraft = !!data?.tutorId && data.reviews.some(r=>r.review_id===reviewId && r.review_status==='draft' && r.tutor_id!==data.tutorId);
  const dirty = !published && !foreignDraft && JSON.stringify(form) !== baseline;
  const readyTags = form.review_context.trim() ? form.tags.filter(tag => !tagReadiness(tag).length) : [];
  const incomplete = form.tags.length - readyTags.length;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({class_id: classId, student_id: studentId, month: selectedMonth, review_period: scope.review_period});
    if (scope.period_start) params.set('period_start', scope.period_start);
    if (scope.session_id) params.set('session_id', scope.session_id);
    fetch('/api/tutor/reviews?' + params, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await readResponse(response);
        if (!response.ok) throw new Error(payload.error || 'Không tải được nhận xét.');
        if (!controller.signal.aborted) {
          setData(payload); setLoadError('');
          const existing = (payload.reviews as StudentReview[]).find(r => r.month_year === selectedMonth
            && (r.review_period ?? 'month') === scope.review_period && (r.period_start ?? null) === scope.period_start
            && (r.session_id ?? null) === scope.session_id);
          const next = existing ? formFromReview(existing) : { ...blankForm(), ...scope, month_year: selectedMonth, review_context: scope.review_period==='month'?'':reviewPeriodLabel({ ...scope, month_year: selectedMonth }) };
          setForm(next); setBaseline(JSON.stringify(next)); setReviewId(existing?.review_id || crypto.randomUUID());
          setExpectedUpdatedAt(existing?.updated_at || null);
          setPublished(existing?.review_status === 'published');
        }
      }).catch((reason: Error) => { if (!controller.signal.aborted) setLoadError(reason.message); });
    return () => controller.abort();
  }, [classId, studentId, retry, selectedMonth, scope]);

  useEffect(() => {
    const controller=new AbortController();
    fetch('/api/learning?class_id='+classId+'&month='+selectedMonth,{signal:controller.signal,cache:'no-store'}).then(async r=>{
      if(r.ok){const result=await r.json();if(!controller.signal.aborted)setLearning(result);}
    }).catch(()=>{});
    return ()=>controller.abort();
  },[classId,selectedMonth]);
  const sessions = (learning?.class.class_id === classId ? learning.sessions : [])
    .filter(s => s.date.startsWith(selectedMonth) && s.status !== 'cancelled' && s.ended);
  const monthLessons = learning?.records.filter(r=>r.kind==='session' && learning.sessions.some(s=>s.session_id===r.session_id && s.date.startsWith(form.month_year) && s.status!=='cancelled')) || [];
  const program = learning ? defaultProgram(learning.class.class_type || '', learning.class.program_code) : null;
  const suggestions = suggestMonthlyTags(
    [],
    monthLessons.map(r=>r.draft.title+' '+r.draft.content).join(' '),
    data?.reviews.filter(r=>(!r.review_period || r.review_period==='month') && r.month_year && r.month_year<form.month_year && r.review_status==='published').sort((a,b)=>(b.month_year||'').localeCompare(a.month_year||''))[0]?.review_tags || []
  );

  useEffect(() => {
    if (!dirty) return;
    const prevent = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [dirty]);

  // Next.js links do not trigger beforeunload; protect in-app navigation too.
  useEffect(() => {
    if (!dirty && !busy) return;
    let asking = false;
    const navigate = async (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (saving.current || asking) return;
      asking = true;
      try { if (!dirty || await confirm(leaveOptions)) router.push(url.pathname + url.search + url.hash); }
      finally { asking = false; }
    };
    document.addEventListener('click', navigate, true);
    return () => document.removeEventListener('click', navigate, true);
  }, [dirty, busy, confirm, router]);

  async function mayLeave() {
    return !dirty || await confirm(leaveOptions);
  }
  async function openPeriod(month: string, next: ReviewScope) {
    if (!monthSchema.safeParse(month).success || saving.current || !await mayLeave()) return;
    if (month === selectedMonth && next.review_period === scope.review_period
      && next.period_start === scope.period_start && next.session_id === scope.session_id) return;
    setData(null); if(month!==selectedMonth)setLearning(null); setScope(next); setSelectedMonth(month);
    setError(''); setNotice(''); setValidation([]); autoSaveAttempt.current = '';
  }
  function openDate(day: string, period: 'day' | 'week') {
    if (!day || Number.isNaN(Date.parse(day))) return;
    const start = period === 'week' ? weekStart(day) : day;
    void openPeriod(start.slice(0, 7), { review_period: period, period_start: start, session_id: null });
  }
  function resumeReview(review: StudentReview) {
    if (!review.month_year) return;
    void openPeriod(review.month_year, { review_period: review.review_period ?? 'month',
      period_start: review.period_start ?? null, session_id: review.session_id ?? null });
    document.getElementById('review-editor-heading')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function update(patch: Partial<ReviewForm>) { setForm(current => ({ ...current, ...patch })); setNotice(''); }

  async function save(status: 'draft' | 'published', advance=false) {
    if (saving.current || published || foreignDraft) return;
    const parsed = saveReviewSchema.safeParse({ ...form, review_id: reviewId, student_id: studentId, class_id: classId, expected_updated_at: expectedUpdatedAt, review_status: status });
    if (!parsed.success) {
      setError('Kiểm tra nội dung trước khi tiếp tục.'); setValidation([...new Set(parsed.error.issues.map(issue => issue.message))]);
      requestAnimationFrame(() => errorRef.current?.focus()); return;
    }
    saving.current = true; setBusy(status); setError(''); setValidation([]); setNotice('');
    try {
      const response = await fetch('/api/tutor/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
      const payload = await readResponse(response);
      if (!response.ok) throw new Error(payload.error || 'Chưa lưu được nhận xét.');
      const saved = payload.review as StudentReview;
      if (!saved?.review_id || !saved.updated_at) throw new Error('Chưa xác nhận được kết quả lưu. Vui lòng thử lại để kiểm tra.');
      const next = formFromReview(saved); setForm(current=>current===form?next:current); setBaseline(JSON.stringify(next));
      setExpectedUpdatedAt(saved.updated_at); setReviewId(saved.review_id); setPublished(saved.review_status === 'published');
      setData(current => current ? { ...current, reviews: [saved, ...current.reviews.filter(review => review.review_id !== saved.review_id)].slice(0, 30) } : current);
      setNotice(saved.review_status === 'published' ? 'Đã gửi nhận xét lên cổng phụ huynh.' : 'Đã lưu bản nháp. Phụ huynh chưa nhìn thấy nội dung này.');
      if(advance && saved.review_status==='published' && saved.review_period==='month'){
        const back='/tutor/classes/'+classId+'?tab=reviews&month='+selectedMonth;
        try {
          const refreshed=await monthRows(classId,selectedMonth);
          const following=pendingAfter(refreshed,studentId);
          router.replace(following?reviewUrl(following,selectedMonth):back);
        } catch {
          router.replace(back);
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa lưu được nhận xét. Nội dung đang nhập được giữ lại.');
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally { saving.current = false; setBusy(null); }
  }

  const autoSaveAttempt = useRef('');
  const autoSave = useEffectEvent(() => {
    if(!dirty || published || saving.current || !data)return;
    const parsed=saveReviewSchema.safeParse({...form,review_id:reviewId,student_id:studentId,class_id:classId,expected_updated_at:expectedUpdatedAt,review_status:'draft'});
    const signature=JSON.stringify(form);
    if(parsed.success && autoSaveAttempt.current!==signature){autoSaveAttempt.current=signature;void save('draft');}
  });
  useEffect(()=>{
    if(!dirty || published || busy || !data)return;
    const timer=setTimeout(()=>autoSave(),1800);
    return ()=>clearTimeout(timer);
  },[form,dirty,published,busy,data]);
  if (!data) return <div className="rounded-2xl border border-foreground/15 bg-card p-7">
    {loadError ? <><h1 className="text-xl font-bold">Chưa mở được trang nhận xét</h1><p role="alert" className="my-4 text-sm">{loadError}</p><div className="flex gap-3"><Button onClick={() => { setLoadError(''); setRetry(value => value + 1); }}>Thử lại</Button><Button variant="outline" onClick={() => router.push(fromProfile?`/tutor/classes/${classId}/students/${studentId}/learning`:`/tutor/classes/${classId}?tab=reviews&month=${selectedMonth}`)}>{fromProfile?'Về hồ sơ học tập':'Về lớp học'}</Button></div></> : <p role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" />Đang tải thông tin học sinh và nhận xét…</p>}
  </div>;

  const monthMode=scope.review_period==='month';
  const queue=monthMode ? (learning?.queue??[]).filter(row=>row.class_id===classId) : [];
  const inQueue=queue.some(row=>row.student_id===studentId);
  const sent=queue.filter(row=>row.student_id===studentId?published:row.status==='published').length;
  const following=pendingAfter(queue,studentId);
  const advanceLabel=inQueue && queue.length>1 ? following?'Gửi và chuyển tiếp →':'Gửi và về danh sách':undefined;
  const existing=data.reviews.find(review=>review.review_id===reviewId);
  const legacy=!!(form.tags.length || form.summary_done || form.summary_next || form.summary_blocker ||
    form.learning_attitude || form.logical_thinking || form.review_context);
  const simple=monthMode && (!legacy || published || foreignDraft);
  return <div className={monthMode?'mx-auto max-w-3xl space-y-4':'space-y-6'}>
    <ConfirmDialog />
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="ghost" className="min-h-11 px-0" disabled={!!busy} onClick={async () => { if (await mayLeave()) router.push(fromProfile?`/tutor/classes/${classId}/students/${studentId}/learning`:`/tutor/classes/${classId}?tab=reviews&month=${selectedMonth}`); }}><ArrowLeft className="size-4" /> {fromProfile?'Về hồ sơ học tập':'Về lớp học'}</Button>
      <span className="rounded-full border border-foreground/15 bg-card px-3 py-1 text-xs">{data.class.class_type}</span>
    </div>
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary px-5 py-4 text-primary-foreground">
      <div><p className="text-sm">{data.class.name}</p>
        <h1 id="review-editor-heading" className="mt-1 scroll-mt-28 font-heading text-2xl font-bold text-csat-lime">{data.student.name}</h1>
      </div>
      <label className="space-y-1 text-sm">Nhận xét tháng
        <Input type="month" className="block bg-background text-foreground" disabled={!!busy} value={selectedMonth} onChange={event => void openPeriod(event.target.value, monthly)} />
      </label>
    </header>
    <div ref={errorRef} tabIndex={-1} hidden={!error} role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm outline-none">
      <p className="font-semibold">{error}</p>{validation.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{validation.map(message => <li key={message}>{message}</li>)}</ul>}
    </div>
    {notice && (!simple || published) && <p role="status" className="flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-4 text-sm text-emerald-900"><Check className="mt-0.5 size-4 shrink-0" />{notice}</p>}
    {foreignDraft && <p role="status" className="rounded-xl border border-amber-500/30 p-4 text-sm">Gia sư trước đã tạo bản nháp cho kỳ này. Quản trị viên có thể chuyển bản nháp cho bạn trong trang quản lý lớp.</p>}
    {inQueue && queue.length>1 && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="font-semibold">{sent}/{queue.length} đã gửi trong lớp</span>
      {following && <span className="text-muted-foreground">Tiếp theo · {following.student_name}</span>}
    </div>}
    {simple && <>
      {sessions.length>0 && <details className="rounded-xl bg-secondary/50 px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium">{sessions.length} buổi học đã kết thúc trong tháng</summary>
        {sessions.map(session=><p key={session.session_id} className="mt-2">{session.date.split('-').reverse().join('/')} · {monthLessons.find(record=>record.session_id===session.session_id)?.draft.title||session.start_time?.slice(0,5)}</p>)}
      </details>}
      {(published || foreignDraft) ? existing && <section className="space-y-4 rounded-xl border bg-card p-5">
        <h2 className="font-bold">{published?'Đã gửi nhận xét':'Bản nháp của gia sư trước'}</h2>
        <ReviewContent review={existing}/>
      </section> : <MonthEditor key={reviewId} classId={classId} studentId={studentId} month={selectedMonth}
        value={form.general_assessment} change={text=>update({general_assessment:text})} send={advance=>save('published',advance)} advanceLabel={advanceLabel}
        busy={busy} dirty={dirty} saved={!!existing} failed={!!error} retry={()=>save('draft')}/>}
    </>}
    <details open={!monthMode} className="text-sm">
      <summary className="cursor-pointer py-2 font-medium">{monthMode?'Nhận xét theo tuần, ngày hoặc buổi học':'Đổi kỳ nhận xét'}</summary>
      <fieldset className="grid gap-4 py-3 text-sm font-semibold sm:grid-cols-2" disabled={!!busy}>
      <legend className="sr-only">Chọn kỳ nhận xét</legend>
      <label className="space-y-2">Kỳ nhận xét
        <select className="block min-h-10 w-full rounded-lg border bg-background px-3" value={scope.review_period} onChange={event => {
          const period = event.target.value;
          if (period === 'month') void openPeriod(selectedMonth, monthly);
          else if (period === 'session' && sessions.length) {
            const session = sessions[sessions.length - 1];
            void openPeriod(selectedMonth, {review_period: 'session', period_start: session.date, session_id: session.session_id});
          } else if (period === 'week' || period === 'day') {
            const today = getVietnamDate();
            openDate(scope.period_start || (today.startsWith(selectedMonth) ? today : selectedMonth + '-07'), period);
          }
        }}>
          <option value="month">Cả tháng</option><option value="week">Theo tuần</option>
          <option value="day">Theo ngày</option><option value="session" disabled={!sessions.length}>Sau buổi học{!sessions.length ? ' (chưa có buổi đã kết thúc)' : ''}</option>
        </select>
      </label>
      {scope.review_period === 'session' ? <label className="space-y-2">Buổi học
        <select className="block min-h-10 w-full rounded-lg border bg-background px-3" value={scope.session_id || ''} onChange={event => {
          const session = sessions.find(s => s.session_id === event.target.value);
          if (session) void openPeriod(selectedMonth, {review_period:'session', period_start:session.date, session_id:session.session_id});
        }}>
          {sessions.map(s => <option key={s.session_id} value={s.session_id}>{s.date.split('-').reverse().join('/')} · {s.start_time?.slice(0,5)}</option>)}
        </select>
      </label> : scope.period_start && <label className="space-y-2">{scope.review_period === 'week' ? 'Chọn ngày trong tuần' : 'Ngày nhận xét'}
        <Input type="date" value={scope.period_start} onChange={event => openDate(event.target.value, scope.review_period === 'week' ? 'week' : 'day')} />
      </label>}
    </fieldset></details>
    {!simple && <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,.9fr)]">
      <fieldset disabled={!!busy || published || foreignDraft} className="min-w-0 space-y-5">
        <legend className="sr-only">Soạn nhận xét cho {data.student.name}</legend>
        <section className="space-y-4 rounded-xl border border-foreground/15 bg-card p-4 sm:p-5">
          <h2 className="text-lg font-bold">{reviewPeriodLabel(form)}</h2>
          <div><label className="mb-2 block text-xs font-semibold" htmlFor="review-context">Nội dung trọng tâm</label><Input id="review-context" value={form.review_context} maxLength={120} onChange={event => update({ review_context: event.target.value })} placeholder="Ví dụ: Buổi 14–18 · Ôn tập dãy và mảng" className="min-h-11" /></div>
          <p className="text-xs text-muted-foreground">{scope.review_period === 'month' ? 'Mỗi tháng có một nhận xét tổng hợp cho từng lớp.' : 'Nhận xét này độc lập với nhận xét tháng và ghi chú điểm danh.'}</p>
          {monthLessons.length>0 && <details className="rounded-lg border p-3"><summary className="cursor-pointer text-xs font-semibold">Nội dung các buổi trong tháng · tham khảo khi viết</summary><ul className="mt-3 space-y-2 text-xs leading-6">{monthLessons.map(r=><li key={r.record_id}><strong>{learning?.sessions.find(s=>s.session_id===r.session_id)?.date}: {r.draft.title}</strong><p>{r.draft.content}</p>{r.draft.continuation && <p>Học tiếp: {r.draft.continuation}</p>}</li>)}</ul></details>}
        </section>
        <section className="space-y-4 rounded-xl border border-foreground/15 bg-card p-4 sm:p-5">
          <h2 className="text-lg font-extrabold">Tóm tắt cho phụ huynh</h2>
          <p className="text-xs leading-5 text-muted-foreground">Bạn có thể lưu nháp từng ý. Khi gửi, hãy điền đủ ba ý hoặc để trống cả ba.</p>
          {(Object.keys(SUMMARY_FIELDS) as (keyof ReviewSummary)[]).map(field => <div key={field}>
            <label className="mb-2 block text-sm font-semibold" htmlFor={field}>{SUMMARY_FIELDS[field]}</label>
            <Textarea id={field} rows={2} maxLength={240} value={form[field]} onChange={event => update({ [field]: event.target.value })}/>
          </div>)}
        </section>
        <ReviewTagEditor suggestions={suggestions} value={form.tags} onChange={tags => update({ tags })} classType={program ? PROGRAMS[program] : data.class.class_type} disabled={!!busy || published || foreignDraft} />
        <section className="space-y-4 rounded-xl border border-foreground/15 bg-card p-4 sm:p-5">
          <h2 className="text-lg font-extrabold">Nhận xét bằng lời</h2><p className="text-xs text-muted-foreground">Bổ sung những điều cần trao đổi ngoài các thẻ đã chọn. Có thể gửi nhận xét bằng lời khi chưa cần dùng thẻ.</p>
          {!published && !foreignDraft && <DraftSuggestion key={reviewId} tags={readyTags} general={form.general_assessment}
            scope={form} studentId={studentId} classId={classId} apply={update} />}
          {([
            ['general_assessment', 'Đánh giá chung', 'Điều con đã thực hiện được và mục tiêu gần…'],
            ['learning_attitude', 'Thái độ học tập', 'Hành vi học tập đã quan sát trong giai đoạn này…'],
            ['logical_thinking', 'Tư duy logic / Giải quyết vấn đề', 'Cách phân tích, lựa chọn và giải thích lời giải…'],
          ] as const).map(([key, label, placeholder]) => <div key={key}><label className="mb-2 block text-xs font-semibold" htmlFor={`review-${key}`}>{label}</label><Textarea id={`review-${key}`} value={form[key]} onChange={event => update({ [key]: event.target.value })} maxLength={3000} placeholder={placeholder} className="min-h-24" /></div>)}
        </section>
      </fieldset>
      <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 [@media(max-height:850px)]:static" aria-label="Xem trước và lưu nhận xét">
        <section className="overflow-hidden rounded-xl border border-foreground bg-card shadow-neo">
          <div className="border-b border-foreground/15 bg-accent p-5 text-accent-foreground"><p className="flex items-center gap-2 text-[11px] font-bold"><BookOpen className="size-4" />PHỤ HUYNH SẼ THẤY</p><h2 className="mt-3 break-words text-2xl font-black">Nhìn lại việc học<br />của {data.student.name}.</h2><p className="mt-2 text-xs">{reviewPeriodLabel(form)} · {published ? 'Đã gửi' : 'Đang soạn, chưa gửi'}</p></div>
          <div className="p-5 lg:max-h-[min(30dvh,240px)] lg:overflow-y-auto" tabIndex={0} role="region" aria-label="Nội dung nhận xét xem trước">
            <ReviewContent review={{ ...form, review_tags: snapshotReviewTags(readyTags) }} />
          </div>
        </section>
        <p className="text-xs leading-relaxed text-muted-foreground" aria-live="polite">{form.tags.length ? `${readyTags.length}/${form.tags.length} thẻ đủ thông tin để xem trước. ${incomplete ? 'Các thẻ còn thiếu thông tin sẽ cần hoàn thiện trước khi gửi.' : ''}` : 'Có thể chọn thẻ hoặc viết nhận xét bằng lời.'}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" className="min-h-11" disabled={!!busy || published || foreignDraft} onClick={() => save('draft')}>{busy === 'draft' ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <Save className="size-4" />}Lưu bản nháp</Button>
          <Button className="min-h-11" disabled={!!busy || published || foreignDraft} onClick={() => save('published')}>{busy === 'published' ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <Send className="size-4" />}{published ? 'Đã gửi nhận xét' : 'Gửi nhận xét'}</Button>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">Bản nháp chỉ dành cho gia sư và quản trị. Nhận xét đã gửi sẽ xuất hiện trên cổng phụ huynh.</p>
        {dirty && <p className="text-xs font-medium text-primary">Có thay đổi; bản nháp sẽ tự lưu sau khi bạn ngừng nhập.</p>}
      </aside>
    </div>}
    <details><summary className="cursor-pointer py-2 text-sm font-medium">Lịch sử nhận xét ({data.reviews.length})</summary>
    <section className="rounded-xl border border-foreground/15 bg-card p-4 sm:p-6" aria-labelledby="review-history-title">
      <h2 id="review-history-title" className="text-xl font-extrabold">Nhận xét gần đây trong lớp</h2><p className="mt-2 text-xs text-muted-foreground">Tối đa 30 nhận xét gần đây cho học sinh trong lớp này. Mở bản nháp để tiếp tục; nhận xét đã gửi được giữ nguyên.</p>
      <div className="mt-5 space-y-3">{data.reviews.map(review => <details key={review.review_id} className="rounded-xl border border-foreground/15">
        <summary className="cursor-pointer p-4 text-sm"><strong>{reviewPeriodLabel(review)}</strong><span className="ml-3 rounded-full bg-secondary px-2.5 py-1 text-[11px]">{review.review_status === 'draft' ? 'Bản nháp' : 'Đã gửi'}</span>{review.review_context && <span className="mt-2 block text-xs text-muted-foreground">{review.review_context}</span>}</summary>
        <div className="space-y-4 border-t border-foreground/10 p-4"><ReviewContent review={review} />{review.review_status === 'draft' && <Button variant="outline" className="min-h-11" disabled={!!busy || review.review_id === reviewId} onClick={() => resumeReview(review)}>{review.review_id === reviewId ? 'Bản nháp đang mở' : 'Tiếp tục bản nháp'}</Button>}</div>
      </details>)}{!data.reviews.length && <p className="text-sm text-muted-foreground">Chưa có nhận xét nào cho học sinh trong lớp này.</p>}</div>
    </section></details>
  </div>;
}
