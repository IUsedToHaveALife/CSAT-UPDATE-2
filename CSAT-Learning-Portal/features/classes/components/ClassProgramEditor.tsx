'use client';
import {useEffect,useState} from 'react';
import {classKind,classProgramLabel,classProgramOptions,CLASS_TYPES} from '@/lib/class-programs';
import {classCourse,type Course} from '@/lib/class-course';
import {ClassProgramFields} from './ClassProgramTags';

type Preview={topics:string[];count:number;taught:string[]};
export function ClassProgramEditor({classId,code,onSaved,tutor=false}:{
 tutor?:boolean;classId:string;code?:string|null;revision?:number;onSaved:()=>void
}){
 const [row,setRow]=useState<Course>();
 const [mode,setMode]=useState(''),[kind,setKind]=useState(''),[next,setNext]=useState('');
 const [reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [preview,setPreview]=useState<Preview>();
 useEffect(()=>{
  let active=true;
  classCourse(classId).then(r=>{if(active)setRow(r)}).catch(e=>{if(active)setError(e.message)});
  return ()=>{active=false};
 },[classId]);
 useEffect(()=>{
  let active=true;
  setPreview(undefined);
  if(next&&mode&&mode!=='type')classCourse<Preview>(classId,'preview',{code:next})
   .then(p=>{if(active)setPreview(p)}).catch(e=>{if(active)setError(e.message)});
  return ()=>{active=false};
 },[next,mode,classId]);
 function start(action:string){
  setKind(classKind(row?.type,row?.code));setMode(action);setReason('');setError('');
  setNext(action!=='next'&&classProgramOptions.some(p=>p.value===row?.code)?row?.code||'':'');
 }
 async function save(e:React.FormEvent){
  e.preventDefault();
  if(busy||!row)return;
  setBusy(true);setError('');
  try{
   setRow(await classCourse(classId,mode,{type:kind,code:next,revision:row.revision,reason}));
   setMode('');onSaved();
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 const current=classKind(row?.type,row?.code);
 const existing=row?.topics??preview?.taught??[];
 const added=preview?.topics.filter(x=>!existing.includes(x));
 const outside=existing.filter(x=>!preview?.topics.includes(x));
 return <section className="csat-card space-y-3 p-4">
  <div className="flex flex-wrap items-center gap-3">
   <div className="mr-auto">
    <p className="text-sm text-muted-foreground">{current||'Chưa xác nhận loại lớp'}</p>
    <h2 className="font-bold">{classProgramLabel(row?.code??code,'Chưa chọn chương trình')}</h2>
    {row&&(row.id?<p className="text-sm">{row.count} buổi mẫu · {row.topics?.length} chủ đề trong khóa</p>:
     <p className="text-sm">{row.history.length?'Khóa đã kết thúc. Xác nhận chương trình để bắt đầu khóa mới.':'Lớp cũ · Xác nhận chương trình để chọn trước kiến thức.'}</p>)}
   </div>
   {row&&!mode&&<>
    <button className="csat-btn" onClick={()=>start('type')}>Đổi loại lớp</button>
    <button className="csat-btn" onClick={()=>start('configure')}>{row.id?'Sửa chương trình':'Xác nhận chương trình'}</button>
    {!tutor&&row.id&&<button className="csat-btn" onClick={()=>start('next')}>Mở khóa tiếp theo</button>}
   </>}
  </div>
  {mode&&<form className="max-w-2xl space-y-3" onSubmit={save}>
   {mode==='type'?<label>Loại lớp<select className="ml-3 rounded-lg border bg-background p-2" required value={kind} onChange={e=>setKind(e.target.value)}>
    <option value="">Chọn loại lớp</option>{CLASS_TYPES.map(k=><option key={k}>{k}</option>)}</select></label>:
    <ClassProgramFields kind={kind} code={next} onKind={setKind} onCode={setNext}/>}
   {preview&&<div className="rounded-xl bg-muted p-3 text-sm">
    <b>{preview.count} buổi mẫu · {preview.topics.length} chủ đề chuẩn</b>
    <p>{preview.topics.join(', ')}</p>
    {mode==='next'?<p>Khóa hiện tại sẽ được lưu vào lịch sử. Khóa mới bắt đầu hôm nay với danh sách đã học trống.</p>:<>
     <p>So với {row?.id?'phạm vi hiện tại':'các chủ đề đã dạy'} có {added?.length} mã mới.</p>
     {!!outside.length&&<p>Ngoài chuẩn mới · {outside.join(', ')}</p>}
     <p>Giữ các điều chỉnh thủ công, kiến thức đã dạy và đánh giá đã công bố.</p>
    </>}
   </div>}
   <label className="block">Lý do thay đổi<input className="block min-h-11 w-full rounded-lg border bg-background p-2" required minLength={5} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label className="flex gap-2"><input type="checkbox" required key={mode+next+kind}/>Tôi đã kiểm tra và xác nhận thay đổi này.</label>
   <button className="csat-btn" disabled={busy||(mode!=='type'&&!preview)}>{mode==='next'?'Lưu khóa cũ và mở khóa mới':'Lưu thay đổi'}</button>
   <button type="button" className="ml-4 underline" disabled={busy} onClick={()=>start('')}>Hủy</button>
  </form>}
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  {!!row?.history.length&&<details><summary className="cursor-pointer font-semibold">Lịch sử khóa học ({row.history.length})</summary>
   {row.history.map(h=><div className="mt-2 border-t py-2 text-sm" key={h.closed}>
    <b>{classProgramLabel(h.code)}</b> · {h.started} – {new Date(h.closed).toLocaleDateString('vi-VN')}
    <p>{h.stats?.percent!=null&&'Tiến độ '+h.stats.percent.toLocaleString('vi-VN')+'% · '}{h.sessions} buổi đã dạy · {h.reviews} nhận xét</p>
    <p>Phạm vi · {h.topics.join(', ')||'Trống'}</p><p>Đã học · {h.taught.join(', ')||'Chưa ghi nhận'}</p>
   </div>)}
  </details>}
 </section>;
}
