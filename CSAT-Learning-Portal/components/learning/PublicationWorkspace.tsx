'use client';
import {useConfirm} from '@/components/ui/use-dialog';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Button} from '@/components/ui/button';
import {type Progress,type LearningAssessment} from '@/lib/learning-progress';
import {reviewPeriodLabel,type StudentReview} from '@/lib/student-reviews';
import {ReviewContent} from '@/components/reviews/ReviewContent';
import {ParentInsights,ParentProgress,PeerInsight} from './ParentProgress';
import {ExamGoals} from './ExamGoals';
import {usePublication,type Workspace} from './usePublication';
import {ClassTopics} from './ClassTopics';
import {PersonalLearning} from './PersonalLearning';
import './parent-assessment.css';
import './parent-portal.css';

export type Editor=ReturnType<typeof usePublication>;
import {StudySummary} from './StudySummary';
export type Family={study?:import('@/lib/study-report').StudyReport[];reviews:StudentReview[];items?:LearningAssessment['items'];topics?:LearningAssessment['topics'];goals?:{ref:string;due:string;other:number|null;score:number|null;target:number|null;max:number;note:string}[]};
function Preview({report,family,name}:{report:Progress;family?:Family;name:string}){
 const assessment=report.assessment;
 return <div className="space-y-5" data-preview>
  <h2 className="text-lg font-bold">Xem trước · {name}</h2>
  <p className="text-sm">Nội dung học tập của lớp này sau khi công bố. Điểm tự động có thể thay đổi khi có bài nộp mới.</p>
  {family?.study?<StudySummary fallback={family.study}/>:<ParentInsights assessment={assessment}/>}
  <section className="parent-card"><h2 className="font-bold">Kiến thức của con</h2>
   <ParentProgress entries={report.entries} assessment={assessment} forecastView={!!assessment?.exams}/>
   {family?.study&&assessment?.peer?.notes.length?<PeerInsight peer={assessment.peer}/>:null}
   {!!assessment?.exams?.length&&<ExamGoals items={assessment.exams}/>}
  </section>
  <section className="parent-card space-y-4"><h2 className="font-bold">Nhận xét của gia sư</h2>
   {!family?<p>Chưa tải được nhận xét đã gửi.</p>:family.reviews.length?family.reviews.map(r=><article key={r.review_id}><strong>{reviewPeriodLabel(r)}</strong><ReviewContent review={r}/></article>):<p>Chưa có nhận xét.</p>}
  </section>
 </div>;
}

export function PublicationWorkspace({classId,studentId,embedded=false,onBusy}:{embedded?:boolean;onBusy?:(v:boolean)=>void;classId:string;studentId:string|null}){
 const {confirm,ConfirmDialog}=useConfirm();
 const editor=usePublication(classId,studentId);
 const {data,changes,busy,preview,notice,error,epoch}=editor;
 useEffect(()=>{onBusy?.(busy)},[busy,onBusy]);
 const [family,setFamily]=useState<Family>();
 const [failed,setFailed]=useState(false);
 const [retry,setRetry]=useState(0);
 const base='/tutor/classes/'+classId;
 useEffect(()=>{
  if(!studentId)return;
  const c=new AbortController();
  fetch('/api/learning/progress?class_id='+classId+'&student_id='+studentId+'&family=1',{cache:'no-store',signal:c.signal})
    .then(async r=>{if(!r.ok)throw Error();const result=await r.json();if(!c.signal.aborted){setFamily(result);setFailed(false)}})
    .catch(()=>{if(!c.signal.aborted)setFailed(true)});
  return ()=>c.abort();
 },[studentId,classId,epoch,retry]);
 const name=data?.roster.find(x=>x.id===studentId)?.name;
 const pending=changes.length>0;
 const published=data?.entries.some(e=>e.published&&(studentId?e.kind!=='topic':e.kind==='topic'));
 const status=pending?'Có thay đổi chưa công bố':published?'Đã công bố':'Chưa thiết lập';
 const publish=async()=>{
   if(!data)return;
   const message=studentId?'Công bố '+changes.length+' thay đổi cho phụ huynh của '+name+'?':
     'Cập nhật '+changes.length+' chủ đề cho cả lớp '+data.course+' ('+data.roster.length+' học sinh)? Thay đổi mức hoặc trạng thái chỉ ảnh hưởng đánh giá của chủ đề đã sửa.';
   if(!await confirm({title:'Công bố',description:message,confirmText:'Công bố'}))return;
   await editor.run('publish');
 };
 return <div className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
  <ConfirmDialog/>
  {!embedded&&<Link href={base} className="inline-flex min-h-11 items-center text-sm underline">← Về lớp học</Link>}
  {data&&<>
   <header className="flex flex-wrap items-center justify-between gap-3">
    <div><h1 className={embedded?"sr-only":"text-2xl font-bold"}>{name??'Kiến thức của lớp'}</h1>
     <p className="mt-1 text-sm">{data.course} · {studentId?'Hồ sơ học tập':data.roster.length+' học sinh'}</p></div>
    <span className={'rounded-lg border bg-card p-2 text-sm font-semibold '+(pending?'text-amber-700':published?'text-emerald-700':'')}>{status}</span>
   </header>
   <div className={(embedded?"sticky top-0 ":"sticky top-20 max-md:static ")+"z-10 flex flex-wrap items-center gap-2 rounded-xl bg-background/95 py-2 backdrop-blur"}>
    {studentId&&(preview?<Button variant="outline" onClick={editor.closePreview}>Quay lại chỉnh sửa</Button>:
     <Button variant="outline" disabled={busy||!family} onClick={()=>editor.run('preview')}>Xem trước cho phụ huynh</Button>)}
    {!preview&&<Button variant="outline" disabled={busy||!pending} onClick={()=>editor.run('draft')}>Lưu nháp</Button>}
    <Button disabled={busy||!pending} onClick={publish}>{studentId?'Công bố cho phụ huynh':'Công bố cho cả lớp'}</Button>
    {pending&&!preview&&<button className="min-h-11 px-2 text-sm underline" disabled={busy} onClick={async()=>{if(await confirm({title:'Bỏ thay đổi',description:'Bỏ tất cả thay đổi chưa công bố trên trang này?',confirmText:'Bỏ thay đổi',variant:'destructive'}))editor.discard()}}>Bỏ bản nháp</button>}
   </div>
  </>}
  {error&&<p className="text-destructive" role="alert">{error} <button className="underline" onClick={()=>location.reload()}>Tải lại</button></p>}
  {(busy||notice||(!data&&!error))&&<p className="text-sm" role="status">{busy?'Đang xử lý…':notice||'Đang tải…'}</p>}
  {failed&&<p role="alert">Không tải được bản đã công bố. <button className="underline" onClick={()=>setRetry(n=>n+1)}>Thử lại</button></p>}
  {data&&(preview?<Preview report={preview} family={family} name={name??''}/>:<fieldset disabled={busy} className="min-w-0 space-y-5">
   {studentId?<PersonalLearning key={epoch} classId={classId} studentId={studentId} family={family} data={data} editor={editor}/>:<ClassTopics key={classId} classId={classId} data={data} editor={editor}/>}
  </fieldset>)}
 </div>;
}
