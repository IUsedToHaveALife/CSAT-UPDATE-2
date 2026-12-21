'use client';

import {useEffect,useState} from 'react';
import {ReviewContent} from '@/components/reviews/ReviewContent';
import {reviewPeriodLabel,type StudentReview} from '@/lib/student-reviews';
import {verdicts,type ProgressEntry,type LearningAssessment} from '@/lib/learning-progress';
import {topicName} from './ParentProgress';

type Snapshot={
 entries:ProgressEntry[];reviews:StudentReview[];
 items?:LearningAssessment['items'];topics?:LearningAssessment['topics'];
 goals?:{ref:string;note:string;score:number|null;max:number;target:number|null}[];
};
const score=(x:number)=>x.toLocaleString('vi-VN',{maximumFractionDigits:2});
export function TutorFamilyView({query,choose}:{query:string;choose:(kind:'topic'|'exam',ref:string)=>void}){
 const [data,setData]=useState<Snapshot>();
 const [error,setError]=useState(false);
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
   const controller=new AbortController();
   const {signal}=controller;
   fetch('/api/learning/progress?'+query+'&family=1',{signal,cache:'no-store'})
    .then(async response=>{
     if(!response.ok)throw Error();
     const value=await response.json();
     if(!signal.aborted)setData(value);
    }).catch(()=>{if(!signal.aborted)setError(true)});
   return ()=>controller.abort();
 },[query,refresh]);
 const topics=data?.entries.filter(e=>e.kind==='topic')??[];
 const exams=data?.entries.filter(e=>e.kind==='exam')??[];
 const action='min-h-11 text-left font-medium text-primary underline underline-offset-4';
 return <section aria-label="Đối chiếu với phụ huynh" className="mb-4 min-w-0 space-y-3 rounded-xl border bg-secondary/30 p-3 sm:p-4">
  <div className="flex flex-wrap items-center justify-between gap-x-3">
   <h3 className="font-bold">Đã công bố cho phụ huynh · Lớp này</h3>
   <button type="button" className={action} onClick={()=>{setData(undefined);setError(false);setRefresh(n=>n+1)}}>Cập nhật lại</button>
  </div>
  {!data?<p role="status">{error?'Không đọc được hồ sơ. Hãy cập nhật lại.':'Đang đối chiếu…'}</p>:<>
   {!!data.items?.length&&<ul className="flex flex-wrap gap-2">{data.items.map(i=><li key={i.code} className="rounded-lg border bg-card px-3 py-2">{i.title}</li>)}</ul>}
   {!data.topics&&<p className="text-muted-foreground">Chưa có đánh giá tự động từ CSATOJ. Các nhận xét đã công bố vẫn hiển thị.</p>}
   <div className="grid min-w-0 gap-4 @2xl:grid-cols-2">
    <div className="min-w-0"><h4 className="font-bold">Kiến thức · {topics.length}</h4>
    {topics.map(t=>{
     const review=data.entries.find(e=>e.kind==='assessment'&&e.ref===t.ref&&e.body.topic_revision===t.revision);
     const assessment=review?.kind==='assessment'?review.body:undefined;
     const stats=data.topics?.[t.class_id+':'+t.ref];
     const level=assessment?.level??stats?.level??'unknown';
     return <div key={t.ref} className="border-b py-1">
       <div className="flex flex-wrap items-center justify-between gap-x-3">
        <button className={action} type="button" onClick={()=>choose('topic',t.ref)}>{topicName(t.ref)}</button>
        <span>{t.body.taught?verdicts[level]:'Chưa học'}</span>
       </div>
       {t.body.taught&&assessment&&<p className="pb-2 whitespace-pre-wrap">{assessment.mark!=null&&assessment.mark+'/100 · '}{assessment.reason}</p>}
     </div>;
    })}</div>
    <div className="min-w-0"><h4 className="font-bold">Mục tiêu thi · {exams.length}</h4>
    {exams.map(e=>{
     const f=data.goals?.find(g=>g.ref===e.ref);
     return <div key={e.ref} className="border-b pb-2">
      <button type="button" className={action} onClick={()=>choose('exam',e.ref)}>{e.body.exam} · {e.body.school} · {e.body.version}</button>
      {f?.score!=null&&<p>Dự báo {score(f.score)}/{score(f.max)}{f.target!=null&&' · Mục tiêu '+score(f.target)}</p>}
      <p className="whitespace-pre-wrap">{f?f.note:e.body.note}</p>
     </div>;
    })}</div>
   </div>
   <div><h4 className="font-bold">Nhận xét đã gửi gần đây</h4>
    {!data.reviews.length&&<p>Chưa có nhận xét đã gửi.</p>}
    {data.reviews.map(r=><details key={r.review_id}><summary className="cursor-pointer py-3">{reviewPeriodLabel(r)}</summary><ReviewContent review={r}/></details>)}
   </div>
   <p className="text-xs text-muted-foreground">Chọn tên chủ đề hoặc mục tiêu để chỉnh sửa ở biểu mẫu bên dưới.</p>
  </>}
 </section>;
}
