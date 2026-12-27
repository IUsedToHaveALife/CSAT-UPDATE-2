'use client';
import {LessonContent,type LessonDraft,type Content} from '@/features/attendance/LessonContent';
import {useConfirm} from '@/components/ui/use-dialog';
import {useEffect,useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {hintName,percentage,paceLabel,type Pace} from '@/lib/course-progress';
import {classProgramLabel} from '@/lib/class-programs';

const states={new:'Chưa học',started:'Đang học',done:'Đã xong',pending:'Chờ duyệt',waived:'Đã bỏ qua'};
const choices={review:'Đang ôn tập',finish:'Kết thúc',next:'Lên chương trình khác'};
const modes={teach:'Học theo chương trình',review:'Ôn tập, củng cố',outside:'Ngoài chương trình'};
const labels:Record<string,string>={lesson:'Chốt nội dung',record:'Chốt buổi',map:'Ghép contest',skip:'Đề nghị bỏ qua',approve:'Duyệt bỏ qua',reject:'Không duyệt bỏ qua',reopen:'Học lại nội dung đã miễn',standard:'Đặt số phút chuẩn',proposal:'Đề xuất',resume:'Tiếp tục học',...choices};
type Item={key:string;goals:string[];review:string[];module:string;num:number;title:string;state:keyof typeof states;reason:string;assigned:string[];sessions:string[]};
type Slot={id:string;integrated:boolean;date:string;start:string;end:string;completed:boolean;links:{category:string;contest:string;key:string|null}[];
 mark:null|{mode:keyof typeof modes;items:Record<string,string>;reason:string}};
type Data={id:string;code:string;admin?:boolean;revision:number;updated:string;items:Item[];sessions:Slot[];
 stats:Pace&{n:number;d:number;waived:number;pending:number;missing:number;standard:number|null;configured:number|null;phase:string;proposal:keyof typeof choices};
 log?:{seq:number;action:string;stamp:string;actor:string;target:string;payload:{reason:string;choice?:keyof typeof choices;items?:Record<string,string>}}[]};
const field='min-h-10 min-w-0 max-w-full rounded-lg border bg-background px-3 py-2 text-sm';
const btn='rounded-lg border bg-background px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50';
const primary='rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50';
const date=(s:Slot)=>s.date.split('-').reverse().join('/')+' · '+s.start+'–'+s.end;
type Send=(action:string,input?:Record<string,unknown>)=>Promise<void>;
async function request(room:string,input:Record<string,unknown>):Promise<Data|null>{
 const {data,error}=await createClient().rpc('course_progress',{p_class:room,p_input:input});
 if(error)throw Error(error.message);
 return data;
}

function RecordSession({slot,info,send,room}:{slot:Slot;info:Data;send:Send;room:string}){
 const review=info.stats.phase==='review';
 const [content,setContent]=useState<Content|null>(null);
 const [draft,edit]=useState<LessonDraft>();
 const [mode,setMode]=useState(slot.mark?.mode??(review?'review':'teach'));
 const [items,setItems]=useState<Record<string,string>>(slot.mark?.items??{});
 const [reason,setReason]=useState('');
 const available=info.items.filter(x=>!['pending','waived'].includes(x.state));
 const candidates=available.filter(x=>!items[x.key]);
 const hints=candidates.filter(x=>x.assigned.includes(slot.id));
 function add(key:string){if(key)setItems({...items,[key]:'started'})}
 const needsReason=!!slot.mark||mode==='outside';
 return <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
  <h4 className="font-semibold">Chốt nội dung · {date(slot)}</h4>
  {slot.links.map(l=><label key={l.contest+l.category} className="block">
   {l.category==='homework'?'BTVN':'Trên lớp'} · Contest #{l.contest}
   <select className={field+' mt-1 w-full'} disabled={review} value={l.key||''}
     onChange={e=>send('map',{sid:slot.id,contest:l.contest,category:l.category,key:e.target.value})}>
    <option value="">Chưa ghép buổi mẫu</option>{info.items.map(x=><option key={x.key} value={x.key}>{hintName(x)}</option>)}
   </select>
  </label>)}
  {process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'&&slot.completed?<>
    <LessonContent allowNote room={room} sid={slot.id} draft={draft} edit={edit} onChange={setContent}/>
    <button type="button" className={primary} disabled={!content}
      onClick={()=>send('lesson',{sid:slot.id,content})}>{slot.mark?'Cập nhật nội dung':'Xác nhận đã dạy'}</button>
    {!info.admin&&<a className="ml-2 underline text-primary" href={'/tutor/classes/'+room+'/session/'+slot.id+'?section=attendance'}>Xem và điều chỉnh điểm danh</a>}
  </>:slot.integrated?<p>Đã chốt cùng điểm danh. {!info.admin&&<a className="underline text-primary" href={'/tutor/classes/'+room+'/session/'+slot.id+'?section=attendance'}>Xem và điều chỉnh</a>}</p>:!slot.completed?<p>Chỉ chốt sau khi buổi học kết thúc và đã điểm danh.</p>:review&&slot.mark?<p>Đã chốt trước khi ôn tập.</p>:<>
   <select className={field+' w-full'} aria-label="Hình thức buổi học" disabled={review} value={mode} onChange={e=>setMode(e.target.value as keyof typeof modes)}>
    {Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}
   </select>
   {mode==='teach'&&<>
    {hints.map(x=><button type="button" className={btn} key={x.key} onClick={()=>add(x.key)}>+ Đã giao · {hintName(x)}</button>)}
    <select className={field+' w-full'} aria-label="Thêm buổi mẫu" value="" onChange={e=>add(e.target.value)}>
     <option value="">+ Chọn buổi mẫu, kể cả khi dạy ngoài OJ</option>
     {candidates.map(x=><option key={x.key} value={x.key}>{hintName(x)} · {states[x.state]}</option>)}
    </select>
    {Object.entries(items).map(([key,status])=>{
     const x=available.find(i=>i.key===key);
     return <div key={key} className="flex flex-wrap items-center gap-2">
      <b className="mr-auto">{x?hintName(x):'Đã miễn hoặc chờ duyệt · '+key}</b>
      <select className={field} aria-label={'Kết quả '+key} value={status} onChange={e=>setItems({...items,[key]:e.target.value})}>
       <option value="started">Cần học tiếp</option><option value="done">Đã đạt mục tiêu</option>
      </select>
      <button type="button" className={btn} onClick={()=>{const next={...items};delete next[key];setItems(next)}}>Bỏ</button>
     </div>;
    })}
   </>}
   <input className={field+' w-full'} aria-label="Giải thích nội dung" placeholder={needsReason?'Lý do điều chỉnh (bắt buộc)':'Ghi chú hoặc nội dung thay thế'} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/>
   <button type="button" className={primary} disabled={(needsReason&&!reason.trim())||(mode==='teach'&&!Object.keys(items).length)}
    onClick={()=>send('record',{sid:slot.id,items:mode==='teach'?items:{},mode,reason})}>
    {slot.mark?'Cập nhật nội dung':'Xác nhận đã dạy'}
   </button>
   {slot.mark&&<p className="text-xs">Để mở lại buổi đã xong, đổi sang “Cần học tiếp” và ghi lý do. Các buổi khác vẫn giữ kết quả riêng.</p>}
  </>}
 </div>;
}

export function CourseProgress({room,session,expanded=false,onFinished}:{onFinished?:()=>void;room:string;session?:string;expanded?:boolean}){
 const {confirm,ConfirmDialog}=useConfirm();
 const [info,set]=useState<Data|null>(),[error,fail]=useState(''),[busy,lock]=useState(false),[epoch,reload]=useState(0);
 const [open,toggle]=useState(expanded),[sid,choose]=useState(session||''),[query,search]=useState(''),[status,filter]=useState(''),[assigned,delivery]=useState('');
 const [notice,notify]=useState(''),[minutes,duration]=useState('');
 useEffect(()=>{
  let active=true;
  request(room,{action:'read',sid:session}).then(r=>{if(active){set(r);fail('')}}).catch(e=>{if(active)fail(e.message)});
  return ()=>{active=false};
 },[room,session,epoch]);
 useEffect(()=>{
  const refresh=()=>reload(v=>v+1);
  window.addEventListener('course-assignment',refresh);
  return ()=>window.removeEventListener('course-assignment',refresh);
 },[]);
 const send:Send=async(action,input={})=>{
  if(!info||busy)return;
  if(['skip','approve','reject','reopen','resume','finish','review'].includes(action)){
   let reason='';
   const ok=await confirm({title:labels[action],description:
    <label className="block">Lý do xác nhận
     <textarea className="mt-2 block w-full rounded-lg border bg-background p-2 text-foreground"
       rows={3} required onChange={event=>{reason=event.target.value}}/>
    </label>});
   if(!ok)return;
   if(!reason.trim()){fail('Vui lòng ghi lý do xác nhận.');return}
   input.reason=reason;
  }
  lock(true);fail('');notify('');
  try{
   const r=await request(room,{action,revision:info.revision,course:info.id,sid:session,...input});
   if(action==='finish'){if(onFinished){reload(v=>v+1);onFinished()}else window.location.reload();return}
   if(action==='lesson')reload(v=>v+1);
   set(r);notify('Đã lưu · '+labels[action]);
  }catch(e){fail((e as Error).message)}finally{lock(false)}
 };
 if(!info&&!error)return info===null?null:<p role="status" className="text-sm">Đang tải tiến độ…</p>;
 const p=info?.stats;
 const slot=info?.sessions.find(x=>x.id===sid);
 const current=info?.items.find(i=>i.state==='started')??info?.items.find(i=>i.state==='new'&&!i.assigned.length)??info?.items.find(i=>i.state==='new');
 const rows=info?.items.filter(x=>(!status||x.state===status)&&(!assigned||Boolean(x.assigned.length)===(assigned==='yes'))&&
  (hintName(x)+' '+x.key+' '+x.module+'-'+x.num).toLowerCase().includes(query.trim().toLowerCase()))??[];
 const review=p?.phase==='review';
 return <section className="my-3 min-w-0 space-y-3 rounded-2xl border bg-card p-4 text-sm text-card-foreground" id={'tracking-'+(session||room)}>
  <ConfirmDialog/>
  <div className="flex flex-wrap items-center justify-between gap-2">
   <b>Tiến độ chương trình{info?' · '+classProgramLabel(info.code):''}{!session&&current&&!review&&<span className="ml-2 inline-block rounded-lg bg-primary/10 px-2 py-1 text-xs text-primary">Học phần {current.module}</span>}</b>
   <button type="button" className={btn} aria-expanded={open} onClick={()=>toggle(!open)}>{open?'Thu gọn':session?'Chốt nội dung':'Theo dõi buổi mẫu'}</button>
  </div>
  {error&&<p role="alert" className="text-destructive">{error} <button type="button" className="underline" onClick={()=>reload(epoch+1)}>Tải lại</button></p>}
  {notice&&<p role="status" className="text-primary">{notice}</p>}
  {p&&info&&<>
   <div className="flex flex-wrap items-center gap-3">
    <strong className="text-xl text-primary">{percentage(p.percent)}</strong>
    <progress className="h-2 min-w-24 flex-1 accent-primary" aria-label="Tiến độ chương trình" value={p.percent??0} max={100}/>
    <span>{p.d}/{p.n-p.waived} buổi mẫu · {paceLabel({...p,review})}</span>
   </div>
   <p className="text-muted-foreground">{p.n} buổi chuẩn · {p.waived} đã miễn · {p.pending} chờ duyệt · {p.missing} chưa chốt
    {info.updated&&' · Cập nhật '+new Date(info.updated).toLocaleString('vi-VN')}</p>
   {current&&!review&&<p>Gợi ý tiếp theo · <b>{hintName(current)}</b></p>}
   {open&&<fieldset disabled={busy} className="min-w-0 space-y-4">
    {!session&&<label className="block font-semibold">Buổi thực tế
     <select value={sid} className={field+' mt-1 w-full'} onChange={e=>choose(e.target.value)}>
      <option value="">Chọn ngày để ghép contest hoặc chốt nội dung</option>
      {info.sessions.map(s=><option key={s.id} value={s.id}>{date(s)} · {s.mark?modes[s.mark.mode]:s.completed?'Chưa chốt':'Chưa hoàn tất'}{s.links.some(l=>!l.key)?' · Cần ghép contest':''}</option>)}
     </select>
    </label>}
    {slot&&<RecordSession room={room} key={slot.id+':'+JSON.stringify(slot.mark)+':'+epoch} slot={slot} info={info} send={send}/>}
    {session&&!slot&&<p>Buổi này nằm ngoài khóa hiện tại.</p>}
     <div className="flex flex-wrap items-center gap-2">
      <input className={field+' flex-1'} aria-label="Tìm buổi mẫu" placeholder="Mã, học phần hoặc tên buổi" value={query} onChange={e=>search(e.target.value)}/>
      <select className={field} aria-label="Lọc giao bài" value={assigned} onChange={e=>delivery(e.target.value)}>
       <option value="">Giao bài · Tất cả</option><option value="yes">Đã giao</option><option value="no">Chưa giao</option>
      </select>
      <select className={field} aria-label="Lọc tiến độ" value={status} onChange={e=>filter(e.target.value)}>
       <option value="">Giảng dạy · Tất cả</option>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select>
     </div>
     <div className="max-h-96 divide-y overflow-y-auto rounded-xl border">
      {!rows.length&&<p className="p-4">Không có buổi phù hợp.</p>}
      {rows.map(x=><div key={x.key} className="flex flex-wrap items-center gap-2 px-3 py-3">
       <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium">{hintName(x)}</p>
        <span className="text-muted-foreground">{x.assigned.length?'Đã giao':'Chưa giao'} · {states[x.state]}</span>
        {x.reason&&<p>{x.reason}</p>}
        {[...new Set([...x.assigned,...x.sessions])].map(id=>{
         const s=info.sessions.find(t=>t.id===id);
         if(!s)return null;
         const text=date(s)+(x.sessions.includes(id)?' · Đã dạy':' · Giao bài');
         return <a className="block text-primary underline" key={id} href={info.admin?'/admin/classes/'+room+'?tab=schedule&session='+id:'/tutor/classes/'+room+'/session/'+id+'?section=attendance#tracking-'+id}>{text}</a>;
        })}
       </div>
       {info.admin&&<div className="text-xs">
        {!!x.goals.length&&<p>Kiến thức mới · {x.goals.join(', ')}</p>}
        {!!x.review.length&&<p>Ôn tập · {x.review.join(', ')}</p>}
        {process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'&&<a className="font-semibold text-primary underline" target="_blank" rel="noopener noreferrer"
         href={'http://127.0.0.1:19765/api/csat/v2/studio/?tab=templates&lesson='+encodeURIComponent(x.key)}>Kiến thức trên CSATOJ ↗</a>}
       </div>}
       {!review&&(x.state==='new'||x.state==='started')&&<button type="button" className={btn} onClick={()=>send('skip',{key:x.key})}>Đề nghị bỏ qua</button>}
       {info.admin&&x.state==='pending'&&<>
        <button type="button" className={primary} onClick={()=>send('approve',{key:x.key})}>Duyệt miễn</button>
        <button type="button" className={btn} onClick={()=>send('reject',{key:x.key})}>Không duyệt bỏ qua</button>
       </>}
       {info.admin&&!review&&x.state==='waived'&&<button type="button" className={btn} onClick={()=>send('reopen',{key:x.key})}>Mở lại</button>}
      </div>)}
     </div>
     <section className="space-y-2 rounded-xl border p-4 text-sm">
      <h4 className="font-semibold">Mốc thời gian để đánh giá tốc độ học</h4>
      <p>{p.standard ? 'Đang tính '+p.standard+' phút là 1 buổi chuẩn.' : 'Chưa có mốc quy đổi.'} Ví dụ, nếu chọn 90 phút thì 180 phút học được tính là 2 buổi chuẩn.</p>
      <p className="text-muted-foreground">Tính cả giờ ôn tập, không tính hoạt động ngoài khóa. Mốc này không thay đổi lịch học hay học phí.</p>
      {p.missing>0&&<p>Chốt đủ các buổi đã dạy để đánh giá tốc độ.</p>}
      {info.admin&&<div className="flex flex-wrap items-end gap-3">
       <label className="grid min-w-0 gap-1 font-medium">Số phút mỗi buổi chuẩn
        <input className={field+' w-full'} type="number" min={1} max={999} placeholder="Ví dụ 90" value={minutes} onChange={e=>duration(e.target.value)}/>
       </label>
       <button type="button" className={btn} disabled={review||!/^[1-9][0-9]{0,2}$/.test(minutes)} onClick={()=>send('standard',{minutes})}>Lưu thời lượng chuẩn</button>
      </div>}
     </section>
     {p.percent===100&&!p.missing&&<div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted p-3">
      <b>{p.proposal?'Gia sư đề xuất · '+choices[p.proposal]:'Chọn hướng tiếp theo'}</b>
      {!info.admin?Object.entries(choices).map(([k,v])=><button type="button" key={k} className={btn} onClick={()=>send('proposal',{choice:k})}>{v}</button>):<>
       {!review&&<button type="button" className={btn} onClick={()=>send('review')}>Chuyển sang ôn tập</button>}
       <a className={btn} href={'/admin/classes/'+room+'?tab=program#program-editor'}>Mở khóa tiếp theo</a>
       <button type="button" className={btn} onClick={()=>send('finish')}>Kết thúc khóa</button>
      </>}
     </div>}
     {review&&info.admin&&<button type="button" className={btn} onClick={()=>send('resume')}>Mở lại để điều chỉnh</button>}
     <details><summary className="cursor-pointer">Lịch sử điều chỉnh gần đây</summary>
      {info.log?.map(e=><p key={e.seq} className="my-2 break-words border-t pt-2">
       {new Date(e.stamp).toLocaleString('vi-VN')} · {labels[e.action]} · {info.sessions.find(s=>'s:'+s.id===e.target)?.date??(e.target.startsWith('w:')?e.target.slice(2):'')}
       {e.payload.choice&&choices[e.payload.choice]} {e.payload.reason}
       {e.payload.items&&Object.entries(e.payload.items).map(([key,value])=><small key={key} className="block">{key} · {value==='done'?'Đã xong':'Đang học'}</small>)}
       <small className="block break-all text-muted-foreground">Người ghi · {e.actor}</small>
      </p>)}
     </details>
   </fieldset>}
  </>}
 </section>;
}
