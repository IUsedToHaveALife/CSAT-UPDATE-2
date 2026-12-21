'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronRight, Clock3, Copy, Plus, Search, X } from 'lucide-react';
import { ContestBuilder } from './ContestBuilder';
import type { OJGroups } from '@/lib/oj-grants';

const labels = {classwork:'Trên lớp', homework:'Bài tập về nhà', other:'Cuộc thi khác'};
const phases = {live:'Đang diễn ra', upcoming:'Sắp diễn ra', ended:'Đã kết thúc'};
type Category = keyof typeof labels;
type Room = {id:string; name:string; org:number|null};
type Lesson = {session_id:string; class_id:string; day:string; time:string; total:number; status:string};
type Schedule = {classes:Room[]; lessons:Lesson[]};
type Item = {
 id:number; name:string; key:string; org:string|null; scope:'class'|'copy'|'public'; state:keyof typeof phases;
 start:string; end:string; mine:boolean; reason:string; version:string; duration:number|null;
 problems:{code:string; name:string; points:number; limit:number|null}[];
};
type Catalog = {
 items:Item[]; room:Room; lesson?:Lesson; version:string; other:number[]; missing:string[]; verified:number;
 used:{id:number;day:string}[];
 current?:{session_id:string; contest_ids:number[]; contest_groups:OJGroups; revision:number};
};

const panel='min-w-0 rounded-2xl border border-border bg-card text-card-foreground shadow-sm';
const input='min-w-0 min-h-11 rounded-lg border border-input bg-background px-3 py-2 text-sm';
const button='inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold hover:bg-muted disabled:opacity-50';
const main='inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50';
const date=(day:string)=>day.split('-').reverse().join('/');
const time=(s:string)=>new Date(s).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
const normalized=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const link=(item:Item)=>'http://127.0.0.1:19765/contest/'+encodeURIComponent(item.key);
const errorText=(e:unknown)=>e instanceof Error?e.message:'Không kết nối được máy thử.';

export async function lessonRequest<T>(body:object,signal?:AbortSignal):Promise<T>{
 const res=await fetch('/api/local/lesson-contests',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Hãy mở lại phiên gia sư mẫu.');
 return result;
}

export function LessonSchedule(){
 const [schedule,setSchedule]=useState<Schedule>();
 const [filter,setFilter]=useState('');
 const [error,setError]=useState('');
 useEffect(()=>{
   const controller=new AbortController();
   lessonRequest<Schedule>({op:'schedule'},controller.signal).then(setSchedule).catch(e=>{if(!controller.signal.aborted)setError(errorText(e))});
   return ()=>controller.abort();
 },[]);
 if(!schedule)return <p role="status">{error||'Đang tải lịch dạy…'}</p>;
 const room=schedule.classes.find(c=>c.id===filter);
 return <main className="mx-auto max-w-5xl space-y-5">
   <header className="flex flex-wrap items-end justify-between gap-4">
     <div><p className="text-sm font-semibold text-teal-800">CSATOJ · Gia sư</p>
       <h1 className="mt-1 text-2xl font-bold">Giao bài theo buổi học</h1>
       <p className="mt-2 text-sm text-muted-foreground">Chọn buổi để tạo hoặc giao cuộc thi.</p></div>
     <select aria-label="Lớp" className={input} value={filter} onChange={e=>setFilter(e.target.value)}>
       <option value="">Tất cả lớp phụ trách</option>{schedule.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
     </select>
   </header>
   {room&&<details className={panel+' p-4'}><summary className="cursor-pointer font-medium">Giao cuộc thi riêng cho {room.name}</summary>
     <div className="mt-4"><LessonCatalog key={room.id} classId={room.id} session={null}/></div></details>}
   {['scheduled','completed'].map(state=>{
     const rows=schedule.lessons.filter(l=>(!filter||l.class_id===filter)&&l.status===state);
     if(!rows.length)return null;
     return <section key={state} className={panel+' divide-y overflow-hidden'}>
       <h2 className="bg-muted/50 px-5 py-3 font-semibold">{state==='scheduled'?'Buổi sắp tới':'Buổi đã học'} · {rows.length}</h2>
       {rows.map(l=><a key={l.session_id} className="flex items-center justify-between gap-3 p-4 hover:bg-teal-50/60 sm:px-5" href={'/tutor/classes/'+l.class_id+'/session/'+l.session_id}>
         <div className="grid flex-1 gap-1 sm:grid-cols-2 sm:items-center">
           <span className="inline-flex items-center gap-2 text-sm tabular-nums"><Clock3 size={16} aria-hidden/>{l.time} · {date(l.day)}</span>
           <strong className="text-sm">{schedule.classes.find(c=>c.id===l.class_id)?.name}</strong>
         </div>
         <span className="text-sm text-teal-800">{l.total?l.total+' cuộc thi':'Giao bài'}</span><ChevronRight size={17} aria-hidden/>
       </a>)}
     </section>;
   })}
   {!schedule.lessons.length&&<p>Chưa có buổi học.</p>}
 </main>;
}

function Details({item}:{item:Item}){
 return <details className="mt-1 text-sm">
   <summary className="cursor-pointer py-1 font-medium text-teal-800">Xem {item.problems.length} bài · {item.problems.reduce((sum,p)=>sum+p.points,0)} điểm</summary>
   <ol className="my-2 divide-y rounded-lg border px-3">{item.problems.map((p,index)=>
     <li key={p.code} className="flex justify-between gap-3 py-2"><span>{index+1}. {p.name} <small>{p.code}</small>{p.limit?' · Tối đa '+p.limit+' lượt':''}</span><span>{p.points}đ</span></li>)}</ol>
   <p>{time(item.start)} – {time(item.end)}{item.duration?' · '+Math.round(item.duration/60)+' phút':''}</p>
   <a className="inline-flex items-center gap-1 py-2 font-medium underline" href={link(item)} target="_blank" rel="noreferrer">Mở trên OJ <ArrowUpRight size={15}/></a>
 </details>;
}

export function LessonCatalog({classId,session}:{classId:string;session:string|null}){
 const [category,setCategory]=useState<Category>(session?'classwork':'other');
 const [data,setData]=useState<Catalog>();
 const [refresh,reload]=useState(0);
 const [open,setOpen]=useState(false);
 const [building,build]=useState(false);
 const [query,search]=useState('');
 const [scope,setScope]=useState('');
 const [phase,setPhase]=useState('');
 const [chosen,choose]=useState<number[]>([]);
 const [busy,setBusy]=useState(false);
 const [approved,approve]=useState(false);
 const [error,fail]=useState('');
 const [notice,notify]=useState('');
 useEffect(()=>{
   const controller=new AbortController();
   lessonRequest<Catalog>({op:'catalog',classId,session,category},controller.signal).then(result=>{
     if(!controller.signal.aborted)setData(result);
   }).catch(e=>{if(!controller.signal.aborted)fail(errorText(e))});
   return ()=>controller.abort();
 },[classId,session,category,refresh]);
 function reset(){
   choose([]);approve(false);search('');setScope('');setPhase('');fail('');setOpen(false);
 }
 function load(){
   reset();setData(undefined);reload(n=>n+1);
 }
 const current=data?.current;
 const items=data?.items||[];
 const assigned=(k:Category)=>k==='other'?data?.other||[]:current?.contest_groups.filter(g=>g.category===k).map(g=>g.contest_id)||[];
 const ids=assigned(category);
 const existing=category==='other'?ids:current?.contest_ids||[];
 const selected=items.filter(i=>chosen.includes(i.id));
 const repeat=(i:Item)=>data?.used.find(u=>u.id===i.id)?.day;
 const copies=selected.filter(i=>i.scope==='copy');
 const previous=selected.filter(i=>i.state==='ended'||repeat(i)||data?.other.includes(i.id));
 const warn=!!(data?.missing.length||copies.length||previous.length);
 const recency=(id:number)=>data?.used.findIndex(u=>u.id===id)??-1;
 const list=items.filter(i=>(!phase||phase===i.state)&&(!scope||scope===i.scope||scope==='mine'&&i.mine||
   scope==='used'&&(repeat(i)||data?.other.includes(i.id))||scope==='org:'+i.org)&&
   normalized([i.name,i.key,i.org,...i.problems.map(p=>p.name)].join(' ')).includes(normalized(query.trim())))
   .sort((a,b)=>scope==='used'?(recency(a.id)<0?Infinity:recency(a.id))-(recency(b.id)<0?Infinity:recency(b.id)):
      Number(existing.includes(a.id))-Number(existing.includes(b.id))||
      Number(b.scope==='class')-Number(a.scope==='class')||Number(a.state==='ended')-Number(b.state==='ended'));
 const over=chosen.length>20||(category!=='other'&&existing.length+chosen.length>20);
 async function save(remove?:number){
   if(!data||busy)return;
   if(remove&&!window.confirm('Gỡ liên kết khỏi '+labels[category]+'? Cuộc thi và các bài nộp trên OJ được giữ nguyên.'))return;
   setBusy(true);fail('');notify('');
   try{
     await lessonRequest({op:remove?'remove':'assign',classId,session,category,version:data.version,
       choices:remove?[{id:remove}]:selected.map(i=>({id:i.id,version:i.version})),
       confirmCopy:approved,confirmRepeat:approved,confirmMissing:approved});
     notify(remove?'Đã gỡ liên kết.':'Đã giao '+selected.length+' cuộc thi cho '+data.room.name+' · '+labels[category]+'.');
     load();
   }catch(e){fail(errorText(e))}
   finally{setBusy(false)}
 }
 return <section className={panel+' space-y-4 p-4 sm:p-6'} aria-label="Bài tập trên OJ">
   <div className="flex flex-wrap items-center justify-between gap-2">
     <h2 className="flex items-center gap-2 text-lg font-semibold"><BookOpen size={20}/> Bài tập trên OJ</h2>
   </div>
   {building&&data?<ContestBuilder classId={classId} room={data.room.name} session={session} category={category}
     close={()=>build(false)} done={(group,name)=>{build(false);setCategory(group);load();notify('Đã tạo “'+name+'” trên OJ và giao vào mục '+labels[group]+'.')}}/>:<>
   {session&&<div className="flex flex-wrap gap-2">{(Object.keys(labels) as Category[]).map(k=>
     <button key={k} disabled={busy} aria-pressed={category===k} className={category===k?main:button} onClick={()=>{
       if(category!==k){setCategory(k);notify('');load()}
     }}>{labels[k]}{data?' · '+assigned(k).length:''}</button>)}</div>}
   {notice&&<p role="status" className="text-sm font-semibold text-teal-800">{notice}</p>}
   {!data&&!error&&<p role="status">Đang kiểm tra quyền trên OJ…</p>}
   {data&&<>
     <div className="flex flex-wrap items-center justify-between gap-3">
       <div className="text-sm"><strong>{category==='other'?'Cả lớp · '+data.room.name:data.lesson?.time+' · '+date(data.lesson?.day||'')}</strong>
       <p className="text-muted-foreground">{data.verified}/{data.verified+data.missing.length} học sinh đã liên kết và có quyền vào tổ chức.</p>
       {category==='other'&&<p>Giao riêng cho lớp, không gắn với buổi học.</p>}</div>
       {!open&&<div className="flex flex-wrap gap-2">
         <button className={main} disabled={busy} onClick={()=>{notify('');build(true)}}><Plus size={17}/>{category==='other'?'Tự tạo cuộc thi':'Tạo từ mẫu'}</button>
         <button className={button} disabled={busy} onClick={()=>{setOpen(true);notify('')}}>Chọn cuộc thi có sẵn</button>
       </div>}
     </div>
     {!!data.missing.length&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Chưa liên kết OJ · {data.missing.join(', ')}. Cần liên kết để xem kết quả.</p>}
     {!data.verified&&<p className="text-sm">Có thể tạo cuộc thi trước. Để gắn cuộc thi đã có, cần ít nhất một học sinh đã liên kết.</p>}
     {!open&&category!=='other'&&current?.contest_ids.some(id=>!current.contest_groups.some(g=>g.contest_id===id))&&
       <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Buổi này còn cuộc thi cũ chưa phân loại. Các liên kết đó vẫn được giữ lại.</p>}
     {!open&&!ids.length&&<p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Chưa giao cuộc thi nào trong mục này.</p>}
     {!open&&ids.map(id=>{
       const item=items.find(i=>i.id===id);
       return <article key={id} className="min-w-0 space-y-3 break-words rounded-xl border p-3 sm:p-4">
         <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
           <div className="min-w-0 space-y-1"><strong>{item?.name||'Cuộc thi hiện không thể truy cập'}</strong>
             {item&&<>
               <p className="text-sm">{phases[item.state]} · {item.problems.length} bài · {item.problems.reduce((n,p)=>n+p.points,0)} điểm · {item.org||'Công khai'}</p>
               <p className="text-xs text-muted-foreground">{time(item.start)} – {time(item.end)}{item.duration?' · '+Math.round(item.duration/60)+' phút':''}</p>
             </>}
           </div>
         <div className="flex shrink-0 flex-wrap items-center gap-2">
           {item&&<a className={button+' text-teal-800'} href={link(item)} target="_blank" rel="noreferrer">Mở trên OJ <ArrowUpRight size={15}/></a>}
           <button className={button} disabled={busy} onClick={()=>save(id)}>Gỡ</button>
         </div>
         </div>
       </article>
     })}
     {open&&<fieldset disabled={busy} className="min-w-0 space-y-3">
       <div className="flex items-center justify-between"><h3 className="font-semibold">Chọn cuộc thi · {labels[category]}</h3>
         <button aria-label="Đóng danh sách" className={button} onClick={reset}><X size={17}/></button></div>
       <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
         <label className={input+' flex items-center gap-2'}><Search size={16}/><input className="min-w-0 flex-1" type="search" aria-label="Tìm cuộc thi" value={query} onChange={e=>search(e.target.value)} placeholder="Tìm tên, mã hoặc bài tập"/></label>
         <select className={input} aria-label="Nguồn cuộc thi" value={scope} onChange={e=>setScope(e.target.value)}>
           <option value="">Tất cả nguồn</option><option value="class">Của lớp này</option><option value="mine">Tôi tạo</option><option value="used">Đã giao gần đây</option>
           <option value="public">Công khai</option><option value="copy">Lớp khác</option>
           {[...new Set(items.map(i=>i.org).filter(Boolean))].map(org=><option key={org} value={'org:'+org}>{org}</option>)}
         </select>
         <select className={input} aria-label="Trạng thái" value={phase} onChange={e=>setPhase(e.target.value)}>
           <option value="">Mọi trạng thái</option>{Object.entries(phases).map(([k,v])=><option key={k} value={k}>{v}</option>)}
         </select>
       </div>
       <div className="max-h-[42vh] divide-y overflow-y-auto rounded-xl border">
         {!list.length&&<p className="p-4 text-sm">Không tìm thấy cuộc thi phù hợp.</p>}
         {list.map(i=>{
           const linked=existing.includes(i.id);
           return <article key={i.id} className={'p-3 sm:px-4 '+(chosen.includes(i.id)?'bg-teal-50 text-slate-900':'')}>
             <label className="flex cursor-pointer items-start gap-3">
               <input type="checkbox" className="mt-1 size-5 shrink-0 accent-teal-800" aria-label={i.name} checked={linked||chosen.includes(i.id)} disabled={linked||!!i.reason}
                 onChange={e=>{choose(e.target.checked?[...chosen,i.id]:chosen.filter(n=>n!==i.id));approve(false)}}/>
               <span className="min-w-0 flex-1 break-words"><strong>{i.name}</strong>
                 <span className="block text-sm">{i.org||'Công khai'} · {phases[i.state]} · {i.key}</span>
                 {i.scope==='copy'&&<span className="inline-flex items-center gap-1 text-sm text-teal-800"><Copy size={14}/>Tạo bản sao riêng cho lớp này</span>}
                 <span className="block text-sm text-amber-800">{linked?'Đã có trong danh sách':i.reason||(repeat(i)?'Đã giao ngày '+date(repeat(i)!):data.other.includes(i.id)?'Đã giao riêng cho lớp':'')}</span>
               </span>
             </label>
             <div className="pl-8"><Details item={i}/></div>
           </article>;
         })}
       </div>
       {!!selected.length&&<p className="text-sm font-medium">Đã chọn · {selected.map(i=>i.name).join(', ')}</p>}
       {!!selected.length&&warn&&<label className="flex items-start gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
         <input className="mt-1 size-5 shrink-0" aria-label="Xác nhận điều kiện" type="checkbox" checked={approved} onChange={e=>approve(e.target.checked)}/>
         <span>Xác nhận giao bài. {!!copies.length&&'Tạo '+copies.length+' bản sao riêng, giữ nguyên lịch và bản gốc. '}
         {!!previous.length&&'Có cuộc thi đã giao hoặc đã kết thúc. '}{!!data.missing.length&&'Có học sinh chưa liên kết OJ.'}</span>
       </label>}
       {over&&<p role="alert">Tối đa 20 cuộc thi mỗi lần và 20 cuộc thi trong một buổi.</p>}
       <div className="flex flex-wrap justify-end gap-2"><button className={button} onClick={reset}>Hủy</button>
         <button className={main} disabled={!selected.length||over||!data.verified||(warn&&!approved)} onClick={()=>save()}>{busy?'Đang giao…':selected.length?'Giao '+selected.length+' cuộc thi':'Giao bài'}</button></div>
     </fieldset>}
   </>}
   {error&&<div role="alert" className="space-y-2 text-sm text-red-800"><p>{error}</p><button className={button} onClick={load}>Tải lại</button></div>}
 </> }
 </section>;
}
