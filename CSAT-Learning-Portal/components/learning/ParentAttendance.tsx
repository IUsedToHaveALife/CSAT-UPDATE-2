'use client';
import { ContestRows, useLessonContests } from './ContestHistory';
import { FeedbackLabels } from './FeedbackLabels';
import { attendanceLabels } from '@/lib/attendance-labels';
import { ChevronDown } from 'lucide-react';
import { Fragment, useState } from 'react';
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
export function ParentAttendance({sessions,upcoming,periods,makeups}:{sessions:Session[];periods?:ParentLearningData['growthPeriods'];makeups?:string[];upcoming?:import('@/lib/learning-progress').NextLesson|null}){
 const [selected,setSelected]=useState<Session|null>(null);
 const contests=useLessonContests();
 const [expanded,setExpanded]=useState<string|null>(null);

 const attended=sessions.filter(s=>s.session_status!=='cancelled'&&s.status==='attended').length;
 const absent=sessions.filter(s=>s.session_status!=='cancelled'&&s.status==='absent').length;
 const missed=sessions.filter(s=>s.session_status!=='cancelled'&&s.status==='absent'&&s.lesson?.title?.trim());
 return <>
 <FeedbackLabels name="Nhận xét điểm danh" labels={attendanceLabels(sessions,periods,makeups)}/>
 {upcoming&&<p className="mb-4 rounded-xl bg-accent px-4 py-3 text-sm"><strong>Buổi học tiếp theo</strong> · {upcoming.start_time.slice(0,5)} ngày {upcoming.date.split('-').reverse().join('/')} · {upcoming.class_name}{upcoming.title&&' · '+upcoming.title}</p>}
 {missed.length>0&&<details className="mb-4 text-sm"><summary className="cursor-pointer py-2 font-semibold">Nội dung con cần xem lại sau buổi vắng ({missed.length})</summary>
 <ul className="list-disc space-y-1 pl-5">{missed.map(s=><li key={s.session_id}>{s.date.split('-').reverse().join('/')} · {s.class_name} · {s.lesson?.title}</li>)}</ul></details>}
 <div className="parent-attendance-stats"><span><strong>{sessions.filter(s=>s.session_status!=='cancelled').length}</strong> buổi theo lịch</span><span><strong>{attended}</strong> có mặt</span><span><strong>{absent}</strong> vắng</span></div>{sessions.length?<div className="overflow-x-auto"><table className="parent-attendance-table"><thead><tr><th>Ngày / Giờ</th><th>Lớp & nội dung</th><th>Điểm danh</th><th><span className="sr-only">Chi tiết buổi học</span></th></tr></thead><tbody>{sessions.map(s=>{
  const items=contests.filter(c=>c.sessionId===s.session_id);
  const open=expanded===s.session_id&&items.length>0;
  return <Fragment key={s.session_id}><tr><td><strong>{s.date.split('-').reverse().join('/')}</strong><span>{s.start_time.slice(0,5)}–{s.end_time.slice(0,5)}</span></td><td><strong>{s.class_name}</strong>{s.lesson?.title&&<span>{s.lesson.title}</span>}<div className="hidden print:block"><p>{s.lesson?.content}</p><SessionFee session={s}/>{s.lesson?.continuation&&<p>Học tiếp: {s.lesson.continuation}</p>}</div></td><td><span className="parent-status">{status(s)}</span></td><td className="print:hidden"><div className="ch-controls">
   {!!items.length&&<button type="button" className="ch-toggle" aria-expanded={open} aria-label={'Kết quả '+items.length+' cuộc thi ngày '+s.date+' lúc '+s.start_time.slice(0,5)} onClick={()=>setExpanded(open?null:s.session_id)}>
    {items.length} cuộc thi <ChevronDown size={16} aria-hidden/>
   </button>}
   <button type="button" className="min-h-11 text-sm font-semibold underline" onClick={()=>setSelected(s)} aria-label={'Xem buổi '+s.date+' · '+s.class_name}>Chi tiết</button>
  </div></td></tr>
  {open&&<tr className="ch-expanded"><td colSpan={4}><div className="ch-history"><ContestRows items={items}/></div></td></tr>}
  </Fragment>;
 })}</tbody></table></div>:<p className="text-sm text-muted-foreground">Tháng này chưa có buổi học.</p>}
 <Dialog open={!!selected} onOpenChange={open=>{if(!open)setSelected(null);}}><DialogContent showCloseButton={false} className="parent-session-dialog max-h-[85vh] overflow-y-auto p-6 sm:max-w-xl"><DialogTitle className="pr-10">{selected?.lesson?.title||'Thông tin buổi học'}</DialogTitle><DialogClose aria-label="Đóng chi tiết buổi học" className="absolute right-2 top-2 grid min-h-11 min-w-11 place-items-center rounded-lg text-2xl">×</DialogClose><DialogDescription>{selected?.class_name} · {selected?.date.split('-').reverse().join('/')} · {selected?status(selected):''}</DialogDescription><div className="space-y-4 whitespace-pre-wrap text-sm leading-7">{selected&&<p><strong>Giờ học · </strong>{selected.start_time.slice(0,5)}–{selected.end_time.slice(0,5)}</p>}<p>{selected?.lesson?.content||'Gia sư chưa công bố nội dung buổi học.'}</p>{selected?.lesson?.continuation&&<p><strong>Học tiếp: </strong>{selected.lesson.continuation}</p>}{selected&&<SessionFee session={selected}/>}</div></DialogContent></Dialog>
 </>;
}
