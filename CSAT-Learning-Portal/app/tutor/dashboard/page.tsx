'use client';
import { useViewState } from '@/components/layout/ViewState';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronRight, ChevronLeft, Video, Trophy, Calendar as CalendarIcon, Clock, Link as LinkIcon } from 'lucide-react';
import { format, addDays, startOfWeek, isSameDay } from 'date-fns';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatVND } from '@/lib/format';
import { getVietnamMonthRange } from '@/lib/calendar';
import { useAlert } from '@/components/ui/use-dialog';
import { lessonRequest, type Schedule } from '@/components/oj/LessonCatalog';
import type { Announcement } from '@/types/database';

const localLessons = process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS === '1';
const modes = { day: 'Theo ngày', scheduled: 'Sắp tới', completed: 'Đã học' };

function lessonIndicator(s: Schedule['lessons'][number], now: number) {
  if (s.status === 'completed') return { color: 'bg-emerald-500', label: 'Đã hoàn thành' };
  const start = Date.parse(s.day + 'T' + s.time + ':00+07:00');
  if (s.status !== 'scheduled' || !Number.isFinite(start) || !s.finish)
    return { color: 'bg-yellow-500', label: 'Thiếu thông tin' };
  return start > now
    ? { color: 'bg-blue-500', label: 'Sắp diễn ra' }
    : { color: 'bg-yellow-500', label: 'Chưa điểm danh' };
}

async function getSchedule(month: string, signal: AbortSignal): Promise<Schedule> {
  if (localLessons) return lessonRequest<Schedule>({ op: 'schedule' }, signal);
  const supabase = createClient();
  const { data: tutor, error } = await supabase.rpc('current_tutor_id');
  if (error || !tutor) throw Error('Không tải được thông tin gia sư.');
  const rooms = await supabase.from('class_current_state').select('class_id,name')
    .eq('tutor_id', tutor).eq('status', 'active').abortSignal(signal);
  if (rooms.error) throw Error('Không tải được danh sách lớp.');
  const classes = rooms.data.map(c => ({id:c.class_id, name:c.name}));
  if (!classes.length) return { classes, lessons: [] };
  const first = new Date(month + '-01T00:00:00');
  const last = new Date(first.getFullYear(), first.getMonth()+1, 0);
  const result = await supabase.from('sessions').select('session_id,class_id,date,start_time,end_time,status')
    .in('class_id', classes.map(c=>c.id)).neq('status','cancelled')
    .gte('date', format(addDays(first,-7),'yyyy-MM-dd')).lte('date', format(addDays(last,7),'yyyy-MM-dd'))
    .order('start_time').abortSignal(signal);
  if (result.error) throw Error('Không tải được lịch dạy.');
  return { classes, lessons: result.data.map(s=>({
    session_id:s.session_id, class_id:s.class_id, day:s.date, time:s.start_time.slice(0,5),
    finish:s.end_time.slice(0,5), status:s.status, total:0,
  })) };
}

export default function TutorDashboard() {
  const query = useSearchParams();
  const [selectedDate, setSelectedDate] = useViewState('schedule.date', new Date());
  const [mode, setMode] = useViewState<keyof typeof modes>('schedule.mode.'+(query.get('view')==='scheduled'?'scheduled':'default'), localLessons && query.get('view') === 'scheduled' ? 'scheduled' : 'day');
  const [filter, setFilter] = useViewState('schedule.class', '');
  const [schedule, setSchedule] = useState<Schedule>();
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [viewingAnnouncement, setViewingAnnouncement] = useState<Announcement | null>(null);
  const [currentMonthStats, setCurrentMonthStats] = useState({ sessionsCount: 0, earning: 0 });
  const supabase = createClient();
  const { alert: showAlert, AlertDialog } = useAlert();
  const start = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const month = localLessons ? '' : format(selectedDate, 'yyyy-MM');
  const selected = format(selectedDate, 'yyyy-MM-dd');

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setSchedule(undefined);
    getSchedule(month,controller.signal).then(data=>{
      if (!controller.signal.aborted) setSchedule(data);
    }).catch(e=>{
      if (!controller.signal.aborted) setError(e.message || 'Không tải được lịch dạy.');
    });
    return () => controller.abort();
  }, [month, attempt]);

  useEffect(()=>{
    const refresh=()=>retry(n=>n+1);
    window.addEventListener('tutor-session-saved',refresh);
    return ()=>window.removeEventListener('tutor-session-saved',refresh);
  },[]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const lessons = schedule?.lessons.filter(s=>!filter || s.class_id===filter) ?? [];
  const visible = lessons.filter(s=>mode==='day' ? s.day===selected : s.status===mode)
    .sort((a,b)=>(mode==='completed' ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)) || a.time.localeCompare(b.time));

  const fetchAnnouncements = async () => {
    const { data } = await supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5);
    
    if (data) setAnnouncements(data);
  };

  const fetchCurrentMonthStats = async () => {
    const { startDate, endDate } = getVietnamMonthRange();
    const { data, error } = await supabase.rpc('tutor_month_summary', { p_start_date: startDate, p_end_date: endDate });
    if (error) {
      await showAlert({ title: 'Không tải được thống kê', description: 'Vui lòng tải lại trang để lấy số liệu lương mới nhất.', variant: 'error' });
      return;
    }
    setCurrentMonthStats({ sessionsCount: Number(data.sessions), earning: Number(data.net) });
  };

  useEffect(() => {
    void fetchAnnouncements();
    void fetchCurrentMonthStats();
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <AlertDialog />
      <section className="min-w-0 lg:col-span-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Lịch dạy</h1>
          {localLessons && <select aria-label="Lớp" className="min-h-11 max-w-full rounded-lg border bg-card px-3 text-sm"
            value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">Tất cả lớp phụ trách</option>
            {schedule?.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>}
        </div>
        {localLessons && <div className="flex rounded-xl border bg-card p-1">
          {(Object.keys(modes) as (keyof typeof modes)[]).map(key=>
            <button key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}
              className="min-h-11 flex-1 rounded-lg text-sm font-semibold aria-pressed:bg-blue-600 aria-pressed:text-white">{modes[key]}</button>)}
        </div>}
        <div className="csat-card overflow-hidden">
          {mode==='day' && <>
            <div className="flex items-center justify-between gap-1 border-b p-3">
              <Button variant="outline" size="icon" aria-label="Tuần trước" onClick={()=>setSelectedDate(addDays(selectedDate,-7))}><ChevronLeft/></Button>
              <h2 className="flex items-center gap-2 font-bold"><CalendarIcon className="size-4"/>{format(selectedDate,'MM/yyyy')}</h2>
              <Button variant="outline" size="icon" aria-label="Tuần sau" onClick={()=>setSelectedDate(addDays(selectedDate,7))}><ChevronRight/></Button>
              <Button variant="outline" size="sm" className="cursor-pointer rounded-full border-primary/20 bg-primary/5 font-semibold text-primary hover:bg-primary/10 hover:text-primary" onClick={()=>setSelectedDate(new Date())}>Hôm nay</Button>
            </div>
            <div className="grid grid-cols-7 border-b">
              {weekDays.map((day,i)=>{
                const iso = format(day,'yyyy-MM-dd');
                const sessions = lessons.filter(s=>s.day===iso);
                const colors = new Set(sessions.map(s=>lessonIndicator(s,now).color));
                return <button key={iso} aria-current={isSameDay(day,now) ? 'date' : undefined} aria-label={format(day,'dd/MM/yyyy')+' · '+sessions.length+' buổi'} aria-pressed={isSameDay(day,selectedDate)}
                  className="relative flex flex-col items-center gap-1 py-3 aria-[current=date]:before:absolute aria-[current=date]:before:top-1 aria-[current=date]:before:h-0.5 aria-[current=date]:before:w-5 aria-[current=date]:before:rounded-full aria-[current=date]:before:bg-primary hover:bg-muted aria-pressed:bg-primary/10 aria-pressed:text-primary" onClick={()=>setSelectedDate(day)}>
                  <span className="text-xs">{i===6?'CN':'T'+(i+2)}</span>
                  <b>{format(day,'dd')}</b>
                  <span aria-hidden className="flex h-1.5 gap-1">
                    {[...colors].map(color=><span key={color} className={'size-1.5 rounded-full '+color}/>)}
                  </span>
                </button>;
              })}
            </div>
          </>}
          <div className="max-h-[550px] space-y-3 overflow-y-auto bg-secondary/50 p-3 sm:p-4 lg:p-6">
            {error ? <p className="p-5" role="alert">{error} <button className="underline" onClick={()=>retry(n=>n+1)}>Thử lại</button></p>
             : !schedule ? <p className="p-5" role="status">Đang tải lịch…</p>
             : !visible.length ? <div className="grid justify-items-center gap-3 p-8 text-center text-sm text-muted-foreground">
               <Clock/>{mode==='day'?'Không có buổi học trong ngày này.':'Không có buổi học phù hợp.'}
             </div> : visible.map(s=>{
               const indicator = lessonIndicator(s,now);
               const href='/tutor/classes/'+s.class_id+'/session/'+s.session_id;
               return <article key={s.session_id} className="group relative flex overflow-hidden rounded-xl border border-border/60 bg-card shadow-sm transition-all hover:border-indigo-200 hover:shadow-md">
                 <div className="flex w-16 shrink-0 flex-col items-center justify-center border-r border-border/60 bg-secondary/50 py-4 text-sm font-bold sm:w-24">
                   <span>{s.time}</span>
                   <span aria-hidden className="my-1 h-3 border-l-2 border-border"/>
                   <span>{s.finish}</span>
                 </div>
                 <div className="min-w-0 flex-1 px-3 py-3 sm:px-4">
                   {mode!=='day' && <p className="text-xs text-muted-foreground">{s.day.split('-').reverse().join('/')}</p>}
                   <h3 className="font-bold [overflow-wrap:anywhere]">
                     <Link href={href+'?section=attendance'} className="text-foreground after:absolute after:inset-0 group-hover:text-primary">
                       {schedule.classes.find(c=>c.id===s.class_id)?.name}<span className="sr-only"> · Điểm danh</span>
                     </Link>
                   </h3>
                   <div className="mt-2 flex flex-wrap items-start gap-x-4 gap-y-1.5 text-xs font-medium text-muted-foreground">
                     <div className="grid gap-1.5">
                       <span className="inline-flex items-center gap-1.5"><Video size={14} aria-hidden/>Trực tuyến</span>
                       {localLessons && <span className="inline-flex items-center gap-1.5">
                         <Trophy size={14} aria-hidden/>{s.total ? s.total+' cuộc thi' : 'Chưa giao bài'}
                       </span>}
                     </div>
                     <span className="inline-flex items-center gap-1.5"><span className={'size-1.5 rounded-full '+indicator.color}/>{indicator.label}</span>
                   </div>
                 </div>
                 <div aria-hidden className="pointer-events-none flex w-8 shrink-0 items-center justify-center border-l border-border/40 text-muted-foreground group-hover:bg-indigo-50 group-hover:text-primary sm:w-12">
                   <ChevronRight size={20}/>
                 </div>
               </article>;
             })}
          </div>
        </div>
        {filter && <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary" href={'/tutor/classes/'+filter+'?contest=other#class-contests'}>Giao cuộc thi riêng cho lớp →</Link>}
      </section>

      {/* Announcements */}
      <div className="col-span-1 space-y-6">
        {/* Thu nhập tháng này */}
        <div className="csat-card p-6">
            <h3 className="text-sm font-semibold uppercase text-muted-foreground tracking-wider mb-2">Thống Kê Tháng Hiện Tại ({format(new Date(), 'MM/yyyy')})</h3>
            <div className="space-y-4">
              <div>
                 <p className="text-sm text-muted-foreground mb-1">Thu Nhập Ước Tính</p>
                 <h2 className="text-3xl font-black text-foreground">{formatVND(currentMonthStats.earning)}</h2>
              </div>
              <div className="pt-4 border-t border-border/60 flex items-center justify-between">
                 <p className="text-sm text-muted-foreground">Số buổi hoàn thành</p>
                 <span className="font-bold text-foreground">{currentMonthStats.sessionsCount} buổi</span>
              </div>
            </div>
        </div>

        <div className="csat-card p-6">
           <div className="flex flex-row items-center justify-between pb-2">
             <h3 className="text-lg font-bold text-foreground">Thông báo từ TT</h3>
             {announcements.length > 0 && (
               <span className="text-xs text-muted-foreground/70">{announcements.length} thông báo</span>
             )}
           </div>
           <div className="pt-2">
             <div className="space-y-2">
               {announcements.length === 0 ? (
                 <p className="text-sm text-muted-foreground italic text-center py-4">Chưa có thông báo nào</p>
               ) : (
                 announcements.map((ann, idx) => (
                   <div
                     key={idx}
                     className="p-3 rounded-lg border border-border/60 hover:border-emerald-200 hover:bg-emerald-50 cursor-pointer transition-all group"
                     onClick={() => setViewingAnnouncement(ann)}
                   >
                     <div className="flex items-start justify-between gap-2">
                       <h4 className="font-bold text-foreground text-sm group-hover:text-emerald-800 leading-snug">{ann.title}</h4>
                       <ChevronRight className="w-3.5 h-3.5 text-border group-hover:text-emerald-500 shrink-0 mt-0.5" />
                     </div>
                     <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{ann.content}</p>
                     {ann.created_at && (
                       <p className="text-[10px] text-muted-foreground/70 mt-1.5">
                         {new Date(ann.created_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                       </p>
                     )}
                   </div>
                 ))
               )}
             </div>
           </div>
        </div>
      </div>

      {/* ── Pop-up chi tiết thông báo (Bug 4: overflow-safe) ── */}
      <Dialog open={!!viewingAnnouncement} onOpenChange={() => setViewingAnnouncement(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold leading-snug pr-4">
              {viewingAnnouncement?.title}
            </DialogTitle>
            {viewingAnnouncement?.created_at && (
              <p className="text-xs text-muted-foreground/70 pt-1">
                Đăng lúc: {new Date(viewingAnnouncement.created_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
          </DialogHeader>
          {/* Bug 4 prevention: max-h + overflow-y-auto + whitespace-pre-wrap */}
          <div className="max-h-[55vh] overflow-y-auto text-sm text-foreground whitespace-pre-wrap break-words leading-relaxed py-2">
            {viewingAnnouncement?.content || ''}
          </div>
          {viewingAnnouncement?.link && (
            <div className="pt-2 border-t border-border/60">
              <a
                href={viewingAnnouncement.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 hover:underline"
              >
                <LinkIcon className="w-4 h-4" /> Xem tài liệu đính kèm
              </a>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewingAnnouncement(null)}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
