'use client';

import { useEffect,useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { TutorFamilyView } from './TutorFamilyView';
import { ModelLab } from './ModelLab';
import { ExamLibrary,type SharedExam } from './ExamLibrary';
import { ExamCatalog } from './ExamCatalog';
import { levels,verdicts,marks,difficulties,subjects,type ExamEvidence,type Exam,type ExamEntry,type Topic,type Part,type Assessment,type Progress,type Suggestion } from '@/lib/learning-progress';
import { ExamSummary } from './ParentProgress';

const control='mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-background p-2 text-sm';
const endpoint='/api/learning/progress';
type Save=(kind:'topic'|'assessment'|'exam',ref:string,revision:number,published:boolean,body:object)=>Promise<boolean>;
function Subjects(){
 return Object.entries(subjects).sort(([a],[b])=>a.localeCompare(b)).map(([code,title])=><option key={code} value={code}>{code} · {title}</option>);
}
function Difficulty(){
 return difficulties.map(n=><option key={n} value={n}>{n}</option>);
}
async function read<T>(response:Response):Promise<T>{
 const result=await response.json();
 if(!response.ok)throw new Error(result.error||'Không thể đọc dữ liệu. Hãy thử lại.');
 return result;
}

function TopicEditor({topic,review,code,save,query,enabled}:{topic?:Topic;review?:Assessment;code:string;save:Save;query:string;enabled:boolean}){
 const [suggestion,setSuggestion]=useState<Suggestion>();
 const [waiting,setWaiting]=useState(false);
 const [warning,setWarning]=useState('');
 const current=review?.body.topic_revision===topic?.revision?review:undefined;
 async function suggest(){
  setWaiting(true);setWarning('');setSuggestion(undefined);
  try{setSuggestion(await read<Suggestion>(await fetch(endpoint+'?'+query+'&topic='+code,{cache:'no-store'})));}
  catch(e){setWarning(e instanceof Error?e.message:'Chưa đọc được dữ liệu luyện tập.');}
  finally{setWaiting(false);}
 }
 return <div className="space-y-4">
  <form className="space-y-3" onSubmit={e=>{
   e.preventDefault();const form=new FormData(e.currentTarget);
   void save('topic',code,topic?.revision??0,form.has('publish'),{target:Number(form.get('target')),taught:form.has('taught'),position:Number(form.get('position'))});
  }}>
   <label className="block">Thứ tự hiển thị<Input type="number" name="position" required min={1} max={99} defaultValue={topic?.body.position??Object.keys(subjects).sort().indexOf(code)+1}/></label>
   <label className="block">Mục tiêu chung của lớp (điểm OJ)<select className={control} name="target" defaultValue={topic?.body.target??1200}><Difficulty/></select></label>
   <div className="flex flex-wrap gap-4">
    <label><input type="checkbox" name="taught" defaultChecked={topic?.body.taught}/> Đã dạy</label>
    <label><input type="checkbox" name="publish" defaultChecked={topic?.published}/> Công bố cho cả lớp</label>
   </div>
   <p className="text-xs text-muted-foreground">Thay đổi mục tiêu hoặc trạng thái chủ đề sẽ ẩn đánh giá cũ cho đến khi gia sư xác nhận lại.</p>
   <Button type="submit" variant="outline">Lưu chủ đề của lớp</Button>
  </form>
  {topic?.published&&topic.body.taught&&<form className="space-y-3 border-t pt-4" onSubmit={e=>{
   e.preventDefault();const form=new FormData(e.currentTarget);
   void save('assessment',code,review?.revision??0,form.has('publish'),{topic_revision:topic.revision,level:form.get('level')||null,mark:form.get('mark')!==''?Number(form.get('mark')):null,reason:form.get('reason')});
  }}>
   <h4 className="font-semibold">Đánh giá riêng · {topic.body.target} điểm OJ</h4>
   {enabled&&<Button type="button" disabled={waiting} variant="outline" onClick={suggest}>{waiting?'Đang đối chiếu…':'Đối chiếu 56 ngày trên CSATOJ'}</Button>}
   {warning&&<p role="alert">{warning}</p>}
   {suggestion&&<div role="status" className="rounded-lg bg-accent p-3">
    <p>{suggestion.solved}/{suggestion.count} bài đúng · {suggestion.independent} bài tự giải đúng · {suggestion.timed} bài có thời gian hợp lệ.</p>
    <p>28 ngày gần nhất có {suggestion.recent} bài, 28 ngày trước có {suggestion.previous} bài.</p>
    <strong>{suggestion.level?'Gợi ý theo OJ và điểm quan sát đã công bố · '+levels[suggestion.level]+' ('+suggestion.score+'/100)':'Cần ít nhất 5 bài khác nhau để gợi ý.'}</strong>
   </div>}
   <label className="block">Điểm quan sát của gia sư<select className={control} name="mark" defaultValue={current?.body.mark??''}>
    <option value="">Chưa chấm</option>{Object.entries(marks).map(([key,label])=><option key={key} value={key}>{key} · {label}</option>)}
   </select></label>
   <p className="text-xs text-muted-foreground">Chọn điểm quan sát hoặc mức xác nhận. Điểm quan sát đã công bố có trọng số 20 trong thang đánh giá tự động. Mức xác nhận được ưu tiên nếu có.</p>
   <label className="block">Mức gia sư xác nhận<select className={control} name="level" defaultValue={current?.body.level??''}><option value="">Dùng mức tự động</option>
    {Object.entries(verdicts).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <label className="block">Minh chứng hoặc lý do điều chỉnh<Textarea name="reason" required maxLength={600} defaultValue={current?.body.reason}/></label>
   <label className="block"><input type="checkbox" name="publish" defaultChecked={current?.published}/> Công bố cho phụ huynh</label>
   <Button type="submit">Lưu đánh giá</Button>
   {!!review?.history?.length&&<details><summary className="cursor-pointer py-2">Lịch sử đánh giá ({review.history.length})</summary>
    {review.history.map(h=><p className="py-1" key={h.at}>{new Date(h.at).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})} · {h.mark!=null&&h.mark+' điểm · '}{h.level?verdicts[h.level]:'Tự động'} · {h.published?'Đã công bố':'Nội bộ'} · {h.reason}</p>)}</details>}
  </form>}
 </div>;
}

function GoalEditor({exam,save,query,enabled}:{exam?:ExamEntry;save:Save;query:string;enabled:boolean}){
 const [selected,select]=useState<SharedExam>();
 const [catalog,setCatalog]=useState<{school:string;exam:string;year:number;source:string}>();
 const [format,setFormat]=useState(exam?.body.format??'competition');
 const [preview,setPreview]=useState<ExamEvidence>();
 const [note,setNote]=useState(exam?.body.note??'');
 const [draft,setDraft]=useState('');
 const [drafting,setDrafting]=useState(false);
 async function draftComment(){
  if(!preview||drafting||checking)return;
  setDrafting(true);setWarning('');setDraft('');
  try{
   const focus=Array.from(new Set(preview.checks?.flatMap(check=>check.weak)??[])).slice(0,12);
   const result=await read<{note:string}>(await fetch('/api/learning/exams',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'comment',total:preview.total,credited:preview.credited,unknown:preview.unknown,focus})}));
   if(!result.note?.trim()||result.note.length>1000)throw new Error('Bản nháp chưa phù hợp. Gia sư có thể viết trực tiếp.');
   setDraft(result.note.trim());
  }catch(e){setWarning(e instanceof Error?e.message:'Chưa tạo được bản nháp. Gia sư có thể viết trực tiếp.');}
  finally{setDrafting(false);}
 }
 const [checking,setChecking]=useState(false);
 const [warning,setWarning]=useState('');
 async function estimate(){
  if(!exam)return;
  setPreview(undefined);setDraft('');setWarning('');setChecking(true);
  try{setPreview(await read<ExamEvidence>(await fetch(endpoint+'?'+query+'&exam='+exam.ref,{cache:'no-store'})));}
  catch(e){setWarning(e instanceof Error?e.message:'Chưa đọc được kết quả trên OJ.');}
  finally{setChecking(false);}
 }
 const [parts,setParts]=useState<Part[]>(exam?.body.parts??[{code:'A01',target:1200,points:1}]);
 function update(i:number,change:Partial<Part>){setParts(parts.map((p,j)=>i===j?{...p,...change}:p));}
 return <><ExamLibrary query={query} exam={exam} choose={item=>{
  select(item);setFormat(item?.body.format??exam?.body.format??'competition');
 }}/>
 {!exam&&!selected&&<ExamCatalog onUse={item=>{setCatalog(item);setFormat(item.exam.includes('Chuyên')?'specialized':'competition');setParts([{code:'',target:1200,points:1}]);}} onParts={setParts}/>}
 <form className="space-y-3" onSubmit={async e=>{
  e.preventDefault();const form=new FormData(e.currentTarget);
  const spec=exam?.body??selected?.body;
  const {school,exam:examName,year,version,source}=spec??Object.fromEntries(form);
  const body:Exam={school:String(school),exam:String(examName),year:Number(year),version:String(version),source:String(source),parts,note:String(form.get('note'))};
  const numeric=(field:string)=>form.get(field)?Number(form.get(field)):undefined;
  body.library_id=exam?.body.library_id??selected?.id;
  body.parts=spec?.parts??parts;
  body.format=spec?spec.format:format;
  body.weight=spec?spec.weight:format==='specialized'?numeric('weight'):undefined;
  body.cutoff=spec?spec.cutoff:numeric('cutoff');
  if(body.cutoff!=null){
   body.benchmark=spec?.benchmark??String(form.get('benchmark')??'');
   body.rules=spec?.rules??String(form.get('rules')??'');
  }
  body.due=String(form.get('due')||'')||undefined;
  if(format==='specialized')body.other=numeric('other');
  await save('exam',exam?.ref??crypto.randomUUID(),exam?.revision??0,form.has('publish'),body);
 }}>
  {exam?<><ExamSummary entry={exam}/>
   {enabled&&<Button disabled={checking||drafting} type="button" variant="outline" onClick={estimate}>{checking?'Đang đối chiếu…':'Tính thử từ 56 ngày trên OJ'}</Button>}
   {warning&&<p role="alert">{warning}</p>}
   {preview&&<div className="space-y-2"><p>Đối chiếu OJ để gia sư xem xét. Điểm công bố vẫn dựa vào các mức gia sư đã xác nhận.</p>
    <ExamSummary entry={{...exam,history:null,body:{...exam.body,...preview,note:''}}}/></div>}
  </>:selected?<div className="rounded-lg bg-muted p-3">
   <strong>{selected.body.school} · {selected.body.exam} {selected.body.year} · {selected.body.version}</strong>
   <p>{selected.body.source}</p>
   {selected.body.parts.map((p,i)=><p key={i}>{p.name||'Phần '+(i+1)} · {p.points} điểm · {[p.code,...p.requires??[]].join(', ')} · Mức {p.target}</p>)}
   <Button type="button" variant="outline" onClick={()=>{select(undefined);setFormat('competition');}}>Bỏ chọn mẫu</Button>
  </div>:<>
   <div className="grid gap-3 @lg:grid-cols-2" key={JSON.stringify(catalog)}>
    <label>Trường hoặc đơn vị tổ chức<Input required name="school" defaultValue={catalog?.school} maxLength={120}/></label>
    <label>Kỳ thi<Input required name="exam" defaultValue={catalog?.exam} maxLength={120}/></label>
    <label>Năm thi<Input required name="year" defaultValue={catalog?.year} type="number" min={2000} max={2099}/></label>
    <label>Phiên bản đề<Input required name="version" maxLength={50}/></label>
    <label className="@lg:col-span-2">Nguồn đề đã đối chiếu<Input required name="source" defaultValue={catalog?.source} maxLength={400}/></label>
   </div>
   <label className="block">Cách tính điểm<select className={control} value={format} onChange={e=>setFormat(e.target.value as typeof format)}>
    <option value="competition">Học sinh giỏi · Điểm Tin trực tiếp</option><option value="specialized">Chuyên 10 · Điểm Tin nhân hệ số</option>
   </select></label>
   {format==='specialized'&&<label className="block">Hệ số môn Tin<Input required name="weight" type="number" defaultValue="1" min=".01" max="99.99" step=".01"/></label>}
   <label className="block">Mốc điểm tham khảo (nếu có)<Input name="cutoff" type="number" min="0" max="9999.99" step=".01"/></label>
   <label className="block">Nguồn và năm của mốc điểm<Input name="benchmark" maxLength={400}/></label>
   <label className="block">Điều kiện áp dụng mốc điểm<Input name="rules" maxLength={400}/></label>
   <p>Chỉ nhập các phần điểm độc lập. Với mỗi phần, chọn đủ các kiến thức bắt buộc. Nếu chưa phân loại, để trống chủ đề.</p>
   {parts.map((p,i)=><div className="grid min-w-0 grid-cols-2 items-end gap-2 rounded-xl border p-3" key={i}>
    <label className="col-span-2">Tên phần {i+1}<Input maxLength={120} value={p.name??''} onChange={e=>update(i,{name:e.target.value})}/></label>
    <label className="col-span-2 min-w-0">Chủ đề chính<select className={control} value={p.code} onChange={e=>update(i,{code:e.target.value,requires:[]})}><option value="">Chưa phân loại</option><Subjects/></select></label>
    {p.code&&<details className="col-span-2 min-w-0"><summary className="cursor-pointer">Kiến thức bắt buộc khác ({p.requires?.length??0})</summary>
     <div className="max-h-48 space-y-2 overflow-y-auto py-2">{Object.entries(subjects).filter(([c])=>c!==p.code).map(([c,title])=>
      <label key={c} className="block"><input type="checkbox" checked={p.requires?.includes(c)??false}
       onChange={e=>update(i,{requires:e.target.checked?[...(p.requires??[]),c]:p.requires?.filter(t=>t!==c)})}/> {c} · {title}</label>)}</div>
    </details>}
    <label>Mức OJ<select className={control} value={p.target} onChange={e=>update(i,{target:Number(e.target.value)})}><Difficulty/></select></label>
    <label>Điểm đề<Input required type="number" step="0.01" min="0.01" max="999.99" value={p.points||''} onChange={e=>update(i,{points:Number(e.target.value)})}/></label>
    {parts.length>1&&<Button variant="outline" type="button" onClick={()=>setParts(parts.filter((_,j)=>j!==i))}>Bỏ phần {i+1}</Button>}
   </div>)}
   <Button type="button" variant="outline" disabled={parts.length>=30} onClick={()=>setParts([...parts,{code:Object.keys(subjects).find(c=>!parts.some(p=>p.code===c))!,points:1,target:1200}])}>Thêm phần điểm</Button>
  </>}
  <label className="block">Ngày thi dự kiến<Input type="date" name="due" defaultValue={exam?.body.due}/></label>
  {format==='specialized'&&<label className="block">Tổng điểm các môn khác sau quy đổi<Input type="number" step=".01" min="0" max="9999.99" name="other" defaultValue={exam?.body.other}/></label>}
  {preview&&<div className="space-y-2">
   <Button type="button" variant="outline" disabled={drafting||checking} onClick={draftComment}>
    {drafting?'Đang tạo bản nháp…':'Gợi ý nhận xét với Gemini'}
   </Button>
   <p className="text-xs text-muted-foreground">Chỉ gửi điểm tổng hợp và các mã kiến thức cần luyện của lần đối chiếu OJ này.</p>
   {draft&&<div className="space-y-2 rounded-lg border p-3">
    <strong>Bản nháp để gia sư kiểm tra</strong>
    <p className="whitespace-pre-wrap">{draft}</p>
    <div className="flex flex-wrap gap-2">
     <Button type="button" onClick={()=>{setNote(draft);setDraft('');}}>Xác nhận thay nhận xét</Button>
     <Button type="button" variant="outline" onClick={()=>setDraft('')}>Bỏ bản nháp</Button>
    </div>
   </div>}
  </div>}
  <label className="block">Nhận xét tháng này và hướng luyện tiếp<Textarea required maxLength={1000} name="note" value={note} onChange={e=>setNote(e.target.value)}/></label>
  <p className="text-xs text-muted-foreground">Hệ thống tính lại phần điểm có minh chứng theo đánh giá đã công bố, đúng mức OJ của đề. Mỗi tháng hiển thị lần duyệt gần nhất.</p>
  <label className="block"><input type="checkbox" name="publish" defaultChecked={exam?.published}/> Đã duyệt và công bố cho phụ huynh</label>
  <Button type="submit" disabled={drafting||checking}>{exam?'Cập nhật mục tiêu':'Lưu phiên bản đề'}</Button>
 </form></>;
}

export function ProgressEditor({classId,studentId,name}:{classId:string;studentId:string;name:string}){
 const [data,setData]=useState<Progress & {enabled:boolean}>();
 const [refreshing,setRefreshing]=useState(false);
 const [code,setCode]=useState('A01'),[goal,setGoal]=useState('');
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [reload,setReload]=useState(0),[saving,setSaving]=useState(false);
 const [opened,setOpened]=useState(false);
 const query=new URLSearchParams({class_id:classId,student_id:studentId}).toString();
 useEffect(()=>{
  if(!opened)return;
  const controller=new AbortController();
  fetch(endpoint+'?'+query,{signal:controller.signal,cache:'no-store'}).then(r=>read<Progress & {enabled:boolean}>(r))
    .then(d=>{if(!controller.signal.aborted){setData(d);setRefreshing(false);}}).catch(e=>{if(!controller.signal.aborted){setError(e.message);setData(undefined);setRefreshing(false);}});
  return ()=>controller.abort();
 },[query,reload,opened]);
 const save:Save=async(kind,ref,revision,published,body)=>{
  if(saving)return false;
  setSaving(true);setError('');setNotice('');
  try{
   await read(await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({class_id:classId,student_id:studentId,kind,ref,revision,published,body})}));
   if(kind==='exam')setGoal(ref);
   setNotice(published?'Đã công bố.':'Đã lưu nội bộ. Phụ huynh không thấy nội dung này.');
   setRefreshing(true);setReload(n=>n+1);return true;
  }catch(e){setError(e instanceof Error?e.message:'Không lưu được dữ liệu.');return false;}
  finally{setSaving(false);}
 };
 const topics=data?.entries.filter(e=>e.kind==='topic')??[];
 const topic=topics.find(t=>t.ref===code);
 const review=data?.entries.find((e):e is Assessment=>e.kind==='assessment'&&e.ref===code);
 const exams=data?.entries.filter(e=>e.kind==='exam')??[];
 const exam=exams.find(e=>e.ref===goal);
 return <details onToggle={event=>{if(event.currentTarget.open)setOpened(true);}} className="@container min-w-0 rounded-lg border bg-card px-3 text-sm [overflow-wrap:anywhere]">
  <summary className="cursor-pointer py-2.5 font-semibold">Kiến thức và mục tiêu thi · {name}</summary>
  {opened&&data&&!refreshing&&process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'&&<TutorFamilyView key={query+':'+reload} query={query} choose={(kind,ref)=>{
   if(kind==='topic')setCode(ref);else setGoal(ref);
   requestAnimationFrame(()=>document.getElementById(kind+'-'+classId+'-'+studentId)?.focus());
  }}/>}
  <ModelLab key={query} query={query} enabled={!!data?.enabled}/>
  {error&&<p role="alert" className="mb-3 text-destructive">{error} <button type="button" className="underline" onClick={()=>{setError('');setData(undefined);setReload(n=>n+1);}}>Tải lại</button></p>}
  {notice&&<p role="status" className="mb-3 font-medium">{notice}</p>}
  {data?<fieldset disabled={saving||refreshing} className="grid min-w-0 gap-6 pb-5 @3xl:grid-cols-2">
   <div className="min-w-0 space-y-3">
    <label className="block font-bold">Chủ đề của lớp<select id={'topic-'+classId+'-'+studentId} className={control} value={code} onChange={e=>setCode(e.target.value)}><Subjects/></select></label>
    {topics.length>0&&<div className="flex flex-wrap gap-2">{topics.map(t=><Button type="button" key={t.ref} variant={code===t.ref?'default':'outline'} onClick={()=>setCode(t.ref)}>{t.ref}{t.published?'':' · Ẩn'}</Button>)}</div>}
    <TopicEditor key={code+':'+topic?.revision+':'+review?.revision} topic={topic} review={review} code={code} save={save} query={query} enabled={data.enabled}/>
   </div>
   <div className="min-w-0 space-y-3">
    <label className="block font-bold">Mục tiêu thi<select id={'exam-'+classId+'-'+studentId} className={control} value={goal} onChange={e=>setGoal(e.target.value)}>
     <option value="">Thêm phiên bản đề</option>{exams.map(x=><option key={x.ref} value={x.ref}>{x.body.school} · {x.body.exam} {x.body.year} · {x.body.version}{x.published?'':' · Ẩn'}</option>)}
    </select></label>
    <GoalEditor key={goal+':'+exam?.revision} exam={exam} save={save} enabled={data.enabled} query={query}/>
   </div>
  </fieldset>:!error&&<p role="status" className="pb-3">Đang tải đánh giá…</p>}
 </details>;
}
