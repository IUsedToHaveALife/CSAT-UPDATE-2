'use client';
import {useConfirm} from '@/components/ui/use-dialog';

import Link from 'next/link';
import {useState,useEffect} from 'react';
import {classCourse} from '@/lib/class-course';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {ReviewContent} from '@/components/reviews/ReviewContent';
import {reviewPeriodLabel} from '@/lib/student-reviews';
import {marks,verdicts,subjects,difficulties,type Assessment,type Exam,type ExamEntry,type Mark,type Part,type Topic} from '@/lib/learning-progress';
import {topicName} from './ParentProgress';
import {ExamCatalog} from './ExamCatalog';
import type {Editor,Family} from './PublicationWorkspace';
import type {Workspace,Change} from './usePublication';

const field='mt-1 block min-h-11 w-full min-w-0 rounded-lg border bg-background p-2 text-sm';
const textButton='inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4';
const fmt=(n:number)=>n.toLocaleString('vi-VN',{maximumFractionDigits:2});
type Props={classId:string;studentId:string;editor:Editor;data:Workspace;family?:Family};
function TopicLine({topic,editor,data,family}:Props & {topic:Topic}){
 const ref=topic.ref;
 const saved=data.entries.find((e):e is Assessment=>e.kind==='assessment'&&e.ref===ref);
 const pending=editor.changes.find(c=>c.kind==='assessment'&&c.ref===ref);
 const current=pending?.kind==='assessment'?pending:saved;
 const stale=current&&current.body.topic_revision!==topic.revision;
 const body=stale||!current?{topic_revision:topic.revision,level:null,mark:null,reason:''}:current.body;
 const automatic=family?.topics?.[topic.class_id+':'+ref]?.level;
 const update=(patch:Partial<Assessment['body']>,published=true)=>editor.edit({kind:'assessment',ref,revision:pending?.revision??saved?.revision??0,published,body:{...body,...patch}});
 const label=current?.published&&!stale&&body.level?body.level:automatic??'unknown';
 return <details className="py-2">
  <summary className="cursor-pointer py-2"><span className="font-semibold">{topicName(ref)}</span>
   <span className="ml-2 text-muted-foreground">{verdicts[label]}</span>
   {pending&&<span className="ml-2 text-amber-700">{pending.published?'Nháp':'Sẽ thu hồi'}</span>}
   <span className="ml-3 text-primary underline">Sửa</span>
  </summary>
  <div className="space-y-3 py-2">
   {stale&&<p>Chủ đề đã đổi. Hãy đánh giá lại theo mức mới.</p>}
   <div className="grid gap-3 sm:grid-cols-2">
    <label>Mức gia sư xác nhận<select className={field} value={body.level??''} onChange={e=>update({level:(e.target.value||null) as Assessment['body']['level']})}>
     <option value="">Dùng mức tự động</option>{Object.entries(verdicts).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    <label>Điểm quan sát<select className={field} value={body.mark??''} onChange={e=>update({mark:e.target.value===''?null:Number(e.target.value) as Mark})}>
     <option value="">Chưa chấm</option>{Object.entries(marks).map(([key,label])=><option key={key} value={key}>{key} · {label}</option>)}
    </select></label>
   </div>
   <label className="block">Nhận xét cho phụ huynh<textarea className={field} rows={2} maxLength={600} value={body.reason} onChange={e=>update({reason:e.target.value})}/></label>
   <p className="text-xs text-muted-foreground">Chọn mức hoặc điểm và ghi nhận xét. Mức mục tiêu của lớp là {topic.body.target}.</p>
   {saved?.published&&!stale&&<button className={textButton} onClick={()=>update(saved.body,false)}>Thu hồi đánh giá</button>}
   {pending&&<button className={textButton+' ml-3'} onClick={()=>editor.discard('assessment',ref)}>Bỏ thay đổi</button>}
   {!!saved?.history?.length&&<details><summary className="cursor-pointer">Lịch sử đánh giá</summary>
    {saved.history.map(h=><p key={h.at} className="py-1">{new Date(h.at).toLocaleDateString('vi-VN')} · {h.published?'Đã công bố':'Nội bộ'} · {h.reason}</p>)}
   </details>}
  </div>
 </details>;
}

function Paper({body,update}:{body:Exam;update:(patch:Partial<Exam>)=>void}){
 const changePart=(i:number,patch:Partial<Part>)=>update({parts:body.parts.map((p,j)=>j===i?{...p,...patch}:p)});
 return <>
  <ExamCatalog onUse={x=>update({...x,format:x.exam.toLowerCase().includes('chuyên')?'specialized':'competition'})} onParts={parts=>update({parts})}/>
  <div className="grid min-w-0 gap-3 sm:grid-cols-2">
   <label>Kỳ thi<input className={field} maxLength={120} value={body.exam} onChange={e=>update({exam:e.target.value})}/></label>
   <label>Trường hoặc đơn vị tổ chức<input className={field} maxLength={120} value={body.school} onChange={e=>update({school:e.target.value})}/></label>
   <label>Năm thi<input className={field} type="number" min={2000} max={2099} value={body.year||''} onChange={e=>update({year:Number(e.target.value)})}/></label>
   <label>Phiên bản đề<input className={field} maxLength={50} value={body.version} onChange={e=>update({version:e.target.value})}/></label>
   <label>Nguồn đề<input className={field} maxLength={400} value={body.source} onChange={e=>update({source:e.target.value})}/></label>
   <label>Hình thức<select className={field} value={body.format} onChange={e=>update({format:e.target.value as Exam['format'],weight:undefined,other:undefined})}>
     <option value="specialized">Thi chuyên Tin</option><option value="competition">HSG tỉnh</option>
   </select></label>
   {body.format==='specialized'&&<label>Hệ số môn Tin<input type="number" className={field} step=".01" min=".01" value={body.weight??1} onChange={e=>update({weight:Number(e.target.value)})}/></label>}
   <label>Mốc điểm tham khảo<input className={field} type="number" step=".01" value={body.cutoff??''} onChange={e=>update({cutoff:e.target.value?Number(e.target.value):undefined})}/></label>
   {body.cutoff!=null&&<>
    <label>Nguồn mốc điểm<input className={field} value={body.benchmark??''} onChange={e=>update({benchmark:e.target.value})}/></label>
    <label>Điều kiện áp dụng<input className={field} value={body.rules??''} onChange={e=>update({rules:e.target.value})}/></label>
   </>}
  </div>
  {body.parts.map((p,i)=><div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
    <label>Tên phần {i+1}<input className={field} value={p.name??''} onChange={e=>changePart(i,{name:e.target.value})}/></label>
    <label>Chủ đề chính<select className={field} value={p.code} onChange={e=>changePart(i,{code:e.target.value,requires:[]})}>
     <option value="">Chưa phân loại</option>{Object.keys(subjects).map(k=><option key={k} value={k}>{k} · {topicName(k)}</option>)}
    </select></label>
    <label>Mức mục tiêu<select className={field} value={p.target} onChange={e=>changePart(i,{target:Number(e.target.value)})}>{difficulties.map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Điểm phần {i+1}<input type="number" className={field} step=".01" min=".01" value={p.points||''} onChange={e=>changePart(i,{points:Number(e.target.value)})}/></label>
    {p.code&&<details><summary className="cursor-pointer">Kiến thức bắt buộc khác</summary><div className="max-h-52 overflow-y-auto">
     {Object.keys(subjects).filter(k=>k!==p.code).map(k=><label key={k} className="block py-1"><input type="checkbox" checked={p.requires?.includes(k)??false} onChange={e=>changePart(i,{requires:e.target.checked?[...p.requires??[],k]:p.requires?.filter(x=>x!==k)})}/> {topicName(k)}</label>)}
    </div></details>}
    {body.parts.length>1&&<button className={textButton} onClick={()=>update({parts:body.parts.filter((_,j)=>j!==i)})}>Bỏ phần {i+1}</button>}
  </div>)}
  <Button variant="outline" disabled={body.parts.length>=30} onClick={()=>update({parts:[...body.parts,{code:'',points:1,target:800}]})}>Thêm phần điểm</Button>
 </>;
}

function Goal({saved,pending,editor,family,data,studentId,classId}:Props & {saved?:ExamEntry;pending?:Extract<Change,{kind:'exam'}>}){
 const item=pending??saved!;
 const {ref}=item;
 const forecast=family?.goals?.find(g=>g.ref===ref);
 const body=!pending&&forecast?{...item.body,note:forecast.note||item.body.note,due:forecast.due,other:forecast.other??undefined}:item.body;
 const [to,setTo]=useState<string[]>([]);
 const [hint,setHint]=useState('');
 const [working,setWorking]=useState(false);
 const others=data.roster.filter(s=>s.id!==studentId);
 function update(patch:Partial<Exam>,published=true){
  const next:Exam={...body,...patch};
  editor.edit({kind:'exam',ref,revision:item.revision,published,body:next});
 }
 async function suggest(){
  setHint('');setWorking(true);
  try{
   const result=await fetch('/api/learning/progress?'+new URLSearchParams({student_id:studentId,class_id:classId,exam:ref}));
   const evidence=await result.json();
   if(!result.ok)throw Error(evidence.error);
   const response=await fetch('/api/learning/exams',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    action:'comment',total:evidence.total,credited:evidence.credited,unknown:evidence.unknown,
    focus:Array.from(new Set(evidence.checks?.flatMap((x:{weak:string[]})=>x.weak)??[])).slice(0,12)
   })});
   const draft=await response.json();
   if(!response.ok||!draft.note)throw Error(draft.error);
   setHint(draft.note);
  }catch(e){setHint('Lỗi · '+(e instanceof Error&&e.message||'Chưa có gợi ý.'))}
  finally{setWorking(false)}
 }
 return <details className="py-3" open={!saved||undefined}>
  <summary className="cursor-pointer py-1">
    <strong>{body.exam||'Mục tiêu mới'}{body.school&&' · '+body.school}</strong>
    {pending&&<span className="ml-2 text-amber-700">{pending.published?'Nháp':'Sẽ thu hồi'}</span>}
    {!pending&&!item.published&&' · Nội bộ'}
    <span className="ml-3 text-primary underline">Sửa</span>
    {forecast&&<span className="mt-1 block text-muted-foreground">Dự báo hiện tại {forecast.score==null?'—':fmt(forecast.score)+'/'+forecast.max}{forecast.target!=null&&' · Mục tiêu '+fmt(forecast.target)}</span>}
  </summary>
  <div className="space-y-3 py-3">
   {!saved?<Paper body={body} update={update}/>:<p>{body.version} · {body.year} · {body.parts.length} phần · {body.source}</p>}
   <div className="grid gap-3 sm:grid-cols-2">
    <label>Ngày thi dự kiến<input className={field} type="date" value={body.due??''} onChange={e=>update({due:e.target.value||undefined})}/></label>
    {body.format==='specialized'&&<label>Tổng điểm các môn khác sau quy đổi<input type="number" className={field} step=".01" min="0" value={body.other??''} onChange={e=>update({other:e.target.value?Number(e.target.value):undefined})}/></label>}
   </div>
   <label className="block">Nhận xét và hướng luyện tiếp<textarea className={field} rows={2} maxLength={1000} value={body.note} onChange={e=>update({note:e.target.value})}/></label>
   <div className="flex flex-wrap gap-x-4">
    {saved&&<button className={textButton} disabled={working} onClick={suggest}>{working?'Đang đối chiếu…':'Gợi ý nhận xét'}</button>}
    {saved?.published&&<button className={textButton} onClick={()=>update(saved.body,false)}>Thu hồi mục tiêu</button>}
    {pending&&<button className={textButton} onClick={()=>editor.discard('exam',ref)}>Bỏ thay đổi</button>}
   </div>
   {hint&&<div>{hint} {!hint.startsWith('Lỗi')&&<Button variant="outline" onClick={()=>{update({note:hint});setHint('')}}>Dùng gợi ý</Button>}</div>}
   {!!saved?.history?.length&&<details><summary className="cursor-pointer py-2">Lịch sử nhận xét</summary>{saved.history.map(h=><p key={h.month}>{h.month} · {h.note}</p>)}</details>}
   {saved?.published&&others.length>0&&<details>
     <summary className="cursor-pointer py-2 font-medium">Sao chép mục tiêu</summary>
     <p>Chỉ sao chép cấu hình đã công bố. Không chuyển điểm cá nhân, nhận xét hoặc bài thi thử.</p>
     {others.map(s=><label key={s.id} className="block py-2"><input type="checkbox" checked={to.includes(s.id)} onChange={e=>setTo(e.target.checked?[...to,s.id]:to.filter(id=>id!==s.id))}/> {s.name}</label>)}
     <Button variant="outline" disabled={!to.length} onClick={()=>editor.run('copy',{ref,revision:saved.revision,to})}>Tạo nháp cho {to.length} học sinh</Button>
   </details>}
  </div>
 </details>;
}

function PeerSettings({data,editor}:Props){
 const {confirm,ConfirmDialog}=useConfirm();
 const profile=data.peerProfile!;
 const grade=profile.grade;
 const [started,setStarted]=useState(profile.started??'');
 const [year,month]=started.split('-');
 const monthMax=Number(profile.month.slice(5));
 const invalid=!grade||!year||!month||started>profile.month;
 return <CardContent className="pt-3 text-sm">
  <ConfirmDialog/>
  <details>
   <summary className="cursor-pointer font-semibold text-primary">
    {profile.grade?'Khối '+profile.grade+(profile.started?' · Học lập trình từ '+profile.started.split('-').reverse().join('/'):' · Bổ sung thời gian học lập trình'):'Chưa xác định khối lớp từ ngày sinh'}
   </summary>
   <p className="mt-3">Tính từ khi con bắt đầu học lập trình, kể cả trước khi vào CSAT. Để trống nếu chưa xác nhận được.</p>
   <div className="mt-2 flex flex-wrap items-end gap-3">
    <p>Khối lớp ({profile.year}–{profile.year+1}) · {grade ? 'Khối '+grade+' theo ngày sinh' : 'Chưa xác định được từ ngày sinh'}</p>
    <label>Tháng bắt đầu
     <select className={field} value={month??''} onChange={e=>setStarted((year||'')+'-'+e.target.value)}>
      <option value="">Chọn tháng</option>
      {Array.from({length:12},(_,i)=><option disabled={year===profile.month.slice(0,4)&&i+1>monthMax} key={i} value={String(i+1).padStart(2,'0')}>Tháng {i+1}</option>)}
     </select>
    </label>
    <label>Năm bắt đầu
     <select className={field} value={year??''} onChange={e=>setStarted(e.target.value+'-'+(e.target.value===profile.month.slice(0,4)&&Number(month)>monthMax?'':month??''))}>
      <option value="">Chọn năm</option>
      {Array.from({length:Number(profile.month.slice(0,4))-1999},(_,i)=>Number(profile.month.slice(0,4))-i).map(y=><option key={y}>{y}</option>)}
     </select>
    </label>
    <Button disabled={invalid||started===profile.started}
     onClick={()=>editor.saveProfile({action:'save',grade:Number(grade),started})}>Lưu thông tin</Button>
    {profile.started&&<button className="min-h-11 underline" onClick={async()=>{if(await confirm({title:'Xóa',description:'Xóa thời gian bắt đầu học lập trình ở tất cả các lớp?',confirmText:'Xóa',variant:'destructive'}))void editor.saveProfile({action:'clear'})}}>Xóa thời gian bắt đầu</button>}
   </div>
   <p className="mt-2 text-muted-foreground">Dùng chung cho các lớp của học sinh. Lưu riêng và có hiệu lực ngay. Nhóm đối chiếu cập nhật cuối tuần. Khi nhóm còn ít bạn, hệ thống tham khảo lộ trình và tiến bộ cá nhân.</p>
  </details>
 </CardContent>;
}

type Baseline={options:string[];selected:string[];revision:number};
function EntryCheck({classId,studentId}:Pick<Props,'classId'|'studentId'>){
 const [row,setRow]=useState<Baseline>(),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true;
  classCourse<Baseline>(classId,'baseline',{student:studentId}).then(r=>{if(active)setRow(r)})
   .catch(e=>{if(active)setMessage(e.message)});
  return ()=>{active=false};
 },[classId,studentId]);
 if(!row?.options.length)return message?<p role="alert">{message}</p>:null;
 async function save(){
  if(!row||busy)return;
  setBusy(true);
  try{
   setRow(await classCourse<Baseline>(classId,'save_baseline',{student:studentId,revision:row.revision,topics:row.selected}));
   setMessage('Đã lưu kết quả đầu vào.');
  }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
 }
 return <details className="rounded-xl border bg-card p-4">
  <summary className="cursor-pointer font-semibold">Kiến thức nền · Đã nắm {row.selected.length}/{row.options.length}</summary>
  <p className="my-2 text-sm">Chỉ chọn nội dung đã kiểm tra đầu vào. Phụ huynh xem được kết quả ngay sau khi lưu.</p>
  <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">{row.options.map(ref=>
   <label key={ref}><input type="checkbox" checked={row.selected.includes(ref)} onChange={e=>{
    setMessage('');setRow({...row,selected:e.target.checked?[...row.selected,ref]:row.selected.filter(x=>x!==ref)});
   }}/> {ref} · {topicName(ref)}</label>)}</fieldset>
  <Button type="button" disabled={busy} className="mt-3" onClick={save}>Lưu kết quả đầu vào</Button>
  <p role="status">{message}</p>
 </details>;
}

export function PersonalLearning(props:Props){
 const {classId,studentId,data,editor,family}=props;
 const base='/tutor/classes/'+classId;
 const topics=data.entries.filter((t):t is Topic=>t.kind==='topic'&&t.published&&t.body.taught);
 const exams=data.entries.filter(e=>e.kind==='exam');
 const drafts=editor.changes.filter(e=>e.kind==='exam');
 function add(){
  editor.edit({kind:'exam',ref:crypto.randomUUID(),revision:0,published:true,body:{
    school:'',exam:'',format:'specialized',year:new Date().getFullYear()+1,version:'Mẫu 01',source:'',note:'',
    parts:[{code:topics[0]?.ref??'',target:topics[0]?.body.target??800,points:10}]
  }});
 }
 return <>
  <EntryCheck key={classId+studentId} classId={classId} studentId={studentId}/>
  <Card><CardHeader><CardTitle>Đánh giá nhanh</CardTitle></CardHeader>
   <CardContent className="flex flex-wrap gap-2">{family?.items?.length?family.items.map(i=><div key={i.code} className="flex-1 basis-60 rounded-xl border p-3"><strong>{i.title}</strong><p className="mt-1 text-sm text-muted-foreground">{i.detail}</p></div>):family?'Chưa có đánh giá tự động.':'Đang đối chiếu với phụ huynh…'}</CardContent>
   {data.peerProfile&&<PeerSettings key={data.peerProfile.version} {...props}/>}
  </Card>
  <Card><CardHeader className="flex flex-wrap items-center justify-between"><CardTitle>Kiến thức</CardTitle><Link className={textButton} href={base+'/knowledge'}>Kiến thức của lớp</Link></CardHeader>
   <CardContent className="divide-y">{topics.length?topics.map(topic=><TopicLine key={topic.ref} topic={topic} {...props}/>):'Chưa có chủ đề đã học được công bố.'}</CardContent>
  </Card>
  <Card><CardHeader className="flex flex-wrap items-center justify-between"><CardTitle>Mục tiêu thi</CardTitle>
   <Button variant="outline" onClick={add}>+ Thêm mục tiêu</Button></CardHeader>
   <CardContent className="divide-y">
    {exams.map(saved=><Goal key={saved.ref} saved={saved} pending={drafts.find(d=>d.ref===saved.ref)} {...props}/>)}
    {drafts.filter(d=>!exams.some(e=>e.ref===d.ref)).map(d=><Goal key={d.ref} pending={d} {...props}/>)}
    {!exams.length&&!drafts.length&&<p>Chưa thiết lập mục tiêu thi.</p>}
   </CardContent>
  </Card>
  <Card><CardHeader className="flex flex-wrap items-center justify-between"><CardTitle>Nhận xét của gia sư</CardTitle>
    <Link className={textButton} href={base+'/students/'+studentId+'/review?from=profile'}>Viết nhận xét</Link>
   </CardHeader>
   <CardContent><p className="mb-2 text-xs text-muted-foreground">Nhận xét theo kỳ được lưu và gửi riêng trong trang viết nhận xét.</p>{family?.reviews.map(r=><details key={r.review_id}><summary className="cursor-pointer py-3">{reviewPeriodLabel(r)}</summary><ReviewContent review={r}/></details>)}
    {family&&!family.reviews.length&&'Chưa có nhận xét đã gửi.'}</CardContent>
  </Card>
 </>;
}
