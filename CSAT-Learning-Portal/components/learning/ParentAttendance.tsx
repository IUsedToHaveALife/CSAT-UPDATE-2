'use client';
import { ContestRows, useLessonContests } from './ContestHistory';
import { FeedbackLabels } from './FeedbackLabels';
import { attendanceLabels } from '@/lib/attendance-labels';
import { ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import type { HistoryCard } from '@/lib/contest-feedback';
import type { ParentLearningData } from '@/lib/parent-learning';
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogClose } from '@/components/ui/dialog';
type Session=ParentLearningData['attendance'][number];
const status=(s:Session)=>s.session_status==='cancelled'?'Buổi đã hủy':s.status==='attended'?'Có mặt':s.status==='absent'?(s.absence_reason==='excused'?'Vắng có phép':s.absence_reason==='unexcused'?'Vắng không phép':'Vắng'):s.session_status==='scheduled'?'Theo lịch':'Chưa điểm danh';
const money=(amount:number|null|undefined)=>amount==null?'Chưa đủ dữ liệu':new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(amount);
function SessionFee({session}:{session:Session}){
 if(session.session_status==='cancelled')return <p>Buổi đã hủy, không tính phí.</p>;
 if(session.session_status==='scheduled'&&session.tuition_amount==null)return null;
 return <div className="rounded-lg border p-4"><p><strong>Học phí · </strong>{money(session.tuition_amount)}</p><p className="mt-2 text-xs text-muted-foreground">{session.billing_period===undefined?'Trạng thái chốt chưa cập nhật.':session.billing_period?'Đã chốt · '+session.billing_period:'Tạm tính, chưa cần đóng.'}{session.fee_adjusted?' Đã điều chỉnh.':''}</p></div>;
}
const date = (day:string) => day.split('-').reverse().join('/');
const time = (s:Session) => s.start_time.slice(0,5)+'–'+s.end_time.slice(0,5);

// Only shorten structured curriculum names. The full title stays in the results.
function topic(name:string) {
 const title = name.trim();
 const match = title.match(/^(?:#+\s*)?[^|]+\|\s*Buổi\s+\d+\s*\|\s*(?:Trên lớp|Bài trên lớp|Classwork|BTVN|Bài tập về nhà)\s*\|\s*(.+)$/iu);
 return match?.[1].trim() || title;
}

function lessonTitle(s:Session, items:HistoryCard[]) {
 const titles = items.filter(item => item.category==='classwork').map(item=>topic(item.name)).filter(Boolean);
 return [...new Set(titles)].join(' · ') || s.lesson?.title?.trim() || '';
}

function AttendanceStatus({session:s}:{session:Session}) {
 const state = s.session_status==='cancelled' ? 'cancelled' : s.status || 'scheduled';
 return <span className="lesson-status" data-state={state}>{status(s)}</span>;
}

export function ParentAttendance({sessions,upcoming,periods}:{sessions:Session[];periods?:ParentLearningData['growthPeriods'];upcoming?:import('@/lib/learning-progress').NextLesson|null}){
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const {items,loading,failed,partial}=useLessonContests();
 const bySession=new Map<string,HistoryCard[]>();
 for(const item of items){
   if(!item.sessionId)continue;
   const group=bySession.get(item.sessionId)??[];
   group.push(item);
   bySession.set(item.sessionId,group);
 }
 const lessons=sessions.map(session=>{
   const contests=bySession.get(session.session_id)??[];
   return {session,contests,title:lessonTitle(session,contests)};
 });
 const selected=lessons.find(row=>row.session.session_id===selectedId);
 const active=lessons.filter(({session})=>session.session_status!=='cancelled');
 const attended=active.filter(({session})=>session.status==='attended').length;
 const absent=active.filter(({session})=>session.status==='absent');
 const missed=absent.filter(row=>row.title);
 const next=upcoming && active.find(({session:s})=>s.date===upcoming.date &&
   s.class_name===upcoming.class_name && s.start_time.slice(0,5)===upcoming.start_time.slice(0,5));
 const nextTitle=next?.title || upcoming?.title;
 const warning=failed?'Chưa tải được kết quả cuộc thi.':partial?'Một số kết quả cuộc thi chưa tải được.':'';

 return <>
  <FeedbackLabels name="Nhận xét điểm danh" labels={attendanceLabels(sessions,periods)}/>
  {upcoming&&<p className="mb-4 rounded-xl bg-accent px-4 py-3 text-sm [overflow-wrap:anywhere]">
    <strong>Buổi học tiếp theo</strong> · {upcoming.start_time.slice(0,5)} ngày {date(upcoming.date)} · {upcoming.class_name}{nextTitle&&' · '+nextTitle}
  </p>}
  {missed.length>0&&<details className="mb-4 text-sm">
    <summary className="cursor-pointer py-2 font-semibold">Nội dung con cần xem lại sau buổi vắng ({missed.length})</summary>
    <ul className="list-disc space-y-1 pl-5">{missed.map(({session:s,title})=>
      <li key={s.session_id}>{date(s.date)} · {s.class_name} · {title}</li>)}</ul>
  </details>}
  <div className="parent-attendance-stats">
    <span><strong>{active.length}</strong> buổi theo lịch</span>
    <span><strong>{attended}</strong> có mặt</span>
    <span><strong>{absent.length}</strong> vắng</span>
  </div>
  {warning&&<p role="status" className="mb-2 text-sm">{warning}</p>}
  {lessons.length?<table className="parent-attendance-table">
    <thead><tr><th>Ngày và giờ</th><th>Lớp và nội dung</th><th>Điểm danh</th><th className="print:hidden"><span className="sr-only">Chi tiết buổi học</span></th></tr></thead>
    <tbody>{lessons.map(({session:s,contests,title})=>
      <tr key={s.session_id}>
        <td><strong>{date(s.date)}</strong><span className="lesson-time">{time(s)}</span></td>
        <td>
          <strong>{s.class_name}</strong>
          {title&&<span className="lesson-topic">{title}</span>}
          {!title&&contests.some(c=>c.category==='homework')&&<span className="lesson-topic">BTVN · {contests.filter(c=>c.category==='homework').map(c=>topic(c.name)).join(' · ')}</span>}
          <div className="hidden print:block">
            <p>{s.lesson?.content}</p><SessionFee session={s}/>
            {s.lesson?.continuation&&<p>Học tiếp · {s.lesson.continuation}</p>}
          </div>
        </td>
        <td><AttendanceStatus session={s}/></td>
        <td className="print:hidden">
          <button type="button" className="lesson-open" aria-haspopup="dialog" data-contests={contests.length}
            aria-label={'Xem buổi '+s.date+' · '+s.class_name+' · '+time(s)+' · Chi tiết'}
            onClick={()=>setSelectedId(s.session_id)}>
            Chi tiết <ChevronRight size={16} aria-hidden/>
          </button>
        </td>
      </tr>)}</tbody>
  </table>:<p className="text-sm text-muted-foreground">Tháng này chưa có buổi học.</p>}
  <Dialog open={!!selected} onOpenChange={open=>{if(!open)setSelectedId(null);}}>
    <DialogContent showCloseButton={false} className="parent-session-dialog lesson-dialog">
      {selected&&<>
        <header>
          <DialogTitle className="pr-10 text-xl">{selected.session.class_name}</DialogTitle>
          <DialogDescription className="mt-2 flex flex-wrap items-center gap-2">
            <span>{date(selected.session.date)} · Giờ học {time(selected.session)}</span>
            <AttendanceStatus session={selected.session}/>
          </DialogDescription>
          <DialogClose aria-label="Đóng chi tiết buổi học" className="absolute right-2 top-2 grid size-11 place-items-center rounded-lg hover:bg-accent"><X size={20}/></DialogClose>
        </header>
        {!selected.contests.some(c=>c.category==='classwork') && selected.title&&<strong>{selected.title}</strong>}
        {selected.session.lesson?.content&&<p className="whitespace-pre-wrap">{selected.session.lesson.content}</p>}
        {selected.session.lesson?.continuation&&<p><strong>Học tiếp · </strong>{selected.session.lesson.continuation}</p>}
        {loading&&<p role="status">Đang tải kết quả cuộc thi…</p>}
        {warning&&<p role="status">{warning}</p>}
        {!!selected.contests.length&&<section className="ch-history" aria-label="Cuộc thi của buổi học">
          <ContestRows items={selected.contests}/>
        </section>}
        <SessionFee session={selected.session}/>
      </>}
    </DialogContent>
  </Dialog>
 </>;
}
