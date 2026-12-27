'use client';
import {useConfirm} from '@/components/ui/use-dialog';

import { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, Copy, Plus, Search, X } from 'lucide-react';
import { ContestBuilder } from './ContestBuilder';
import type { OJGroups } from '@/lib/oj-grants';

import {localContestUrl,ContestTabs,ContestRow,categoryNames as labels,contestInput as input,contestButton as button,contestMain as main} from './ContestControls';
const phases = {live:'Đang diễn ra', upcoming:'Sắp diễn ra', ended:'Đã kết thúc'};
type Category = keyof typeof labels;
type Room = {id:string; name:string; org:number|null};
type Lesson = {session_id:string; class_id:string; day:string; time:string; finish:string; total:number; status:string};
export type Schedule = {classes:Pick<Room,'id'|'name'>[]; lessons:Lesson[]};
type Item = {
 id:number; name:string; key:string; org:string|null; scope:'class'|'copy'|'public'; state:keyof typeof phases;
 start:string; end:string; mine:boolean; reason:string; version:string; duration:number|null;
 problems:{code:string; name:string; points:number; limit:number|null}[];
};
import {suggested,hintName,type TemplateHint} from '@/lib/course-progress';
type Catalog = {
 minimums?:Record<number,number|null>;
 track?:TemplateHint[];
 items:Item[]; room:Room; lesson?:Lesson; version:string; other:number[]; missing:string[]; verified:number;
 used:{id:number;day:string}[];
 current?:{session_id:string; contest_ids:number[]; contest_groups:OJGroups; revision:number};
};

const panel='min-w-0 rounded-2xl border border-border bg-card text-card-foreground shadow-sm';
const date=(day:string)=>day.split('-').reverse().join('/');
const time=(s:string)=>new Date(s).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
const normalized=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
const errorText=(e:unknown)=>e instanceof Error?e.message:'Không kết nối được máy thử.';

export async function lessonRequest<T>(body:object,signal?:AbortSignal):Promise<T>{
 const res=await fetch('/api/local/lesson-contests',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify(body),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Hãy mở lại phiên gia sư mẫu.');
 return result;
}

function Details({item}:{item:Item}){
 return <details className="mt-1 text-sm">
   <summary className="cursor-pointer py-1 font-medium text-blue-800">Xem {item.problems.length} bài · {item.problems.reduce((sum,p)=>sum+p.points,0)} điểm</summary>
   <ol className="my-2 divide-y rounded-lg border px-3">{item.problems.map((p,index)=>
     <li key={p.code} className="flex justify-between gap-3 py-2"><span>{index+1}. {p.name} <small>{p.code}</small>{p.limit?' · Tối đa '+p.limit+' lượt':''}</span><span>{p.points}đ</span></li>)}</ol>
   <p>{time(item.start)} – {time(item.end)}{item.duration?' · '+Math.round(item.duration/60)+' phút':''}</p>
   <a className="inline-flex items-center gap-1 py-2 font-medium underline" href={localContestUrl(item.key)} target="_blank" rel="noreferrer">Mở trên OJ <ArrowUpRight size={15}/></a>
 </details>;
}

export function LessonCatalog({classId,session,onBusy,onBuilding}:{onBuilding?:(value:boolean)=>void;classId:string;session:string|null;onBusy?:(value:boolean)=>void}){
 const {confirm,ConfirmDialog}=useConfirm();
 const [category,setCategory]=useState<Category>(session?'classwork':'other');
 const [data,setData]=useState<Catalog>();
 const [refresh,reload]=useState(0);
 const [open,setOpen]=useState(false);
 const [building,build]=useState(false);
 useEffect(()=>{onBuilding?.(building||open)},[onBuilding,building,open]);
 const [query,search]=useState('');
 const [scope,setScope]=useState('');
 const [phase,setPhase]=useState('');
 const [matches,match]=useState<Record<number,string>>({});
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
   match({});choose([]);approve(false);search('');setScope('');setPhase('');fail('');setOpen(false);
 }
 function load(changed=true){
   if(changed)window.dispatchEvent(new Event('tutor-session-saved'));
   reset();setData(undefined);reload(n=>n+1);
 }
 const current=data?.current;
 const items=data?.items||[];
 const assigned=(k:Category)=>k==='other'?data?.other||[]:current?.contest_groups.filter(g=>g.category===k).map(g=>g.contest_id)||[];
 const ids=assigned(category);
 const existing=category==='other'?ids:current?.contest_ids||[];
 const hint=suggested(data?.track??[]);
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
 async function setMinimum(item:Item,minimum:number|null){
   if(!data||busy)return;
   setBusy(true);onBusy?.(true);fail('');notify('');
   try{
     await lessonRequest({op:'minimum',classId,session,category,version:data.version,contestId:item.id,itemVersion:item.version,minimum});
     notify('Đã lưu yêu cầu cho '+item.name+'.');load();
   }catch(e){fail(errorText(e))}
   finally{setBusy(false);onBusy?.(false)}
 }
 async function save(remove?:number){
   if(!data||busy)return;
   if(remove&&!await confirm({title:'Gỡ liên kết',description:'Gỡ liên kết khỏi '+labels[category]+'? Cuộc thi và các bài nộp trên OJ được giữ nguyên.',confirmText:'Gỡ liên kết',variant:'destructive'}))return;
   setBusy(true);onBusy?.(true);fail('');notify('');
   try{
     await lessonRequest({op:remove?'remove':'assign',classId,session,category,version:data.version,
       choices:remove?[{id:remove}]:selected.map(i=>({id:i.id,version:i.version,template:matches[i.id]??hint?.key??''})),
       confirmCopy:approved,confirmRepeat:approved,confirmMissing:approved});
     window.dispatchEvent(new Event('course-assignment'));
     notify(remove?'Đã gỡ liên kết.':'Đã giao '+selected.length+' cuộc thi cho '+data.room.name+' · '+labels[category]+'.');
     load();
   }catch(e){fail(errorText(e))}
   finally{setBusy(false);onBusy?.(false)}
 }
 return <section className={panel+' space-y-2 p-3 sm:p-4'} aria-label="Bài tập trên OJ">
  <ConfirmDialog/>
   <div className="flex flex-wrap items-center justify-between gap-2">
     <h2 className="flex items-center gap-2 text-lg font-semibold"><BookOpen size={20}/> Bài tập trên OJ</h2>
   </div>
   {building&&data?<ContestBuilder onBusy={onBusy} classId={classId} room={data.room.name} session={session} category={category}
     close={()=>build(false)} done={(group,name)=>{build(false);setCategory(group);load();notify('Đã tạo “'+name+'” trên OJ và giao vào mục '+labels[group]+'.')}}/>:<>
   {session&&<ContestTabs busy={busy} active={category} groups={(Object.keys(labels) as Category[]).map(key=>({key,count:data?assigned(key).length:undefined}))}
     select={k=>{if(category!==k){setCategory(k);notify('');load(false)}}}/>}
   {notice&&<p role="status" className="text-sm font-semibold text-blue-800">{notice}</p>}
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
       return <article key={id} className="min-w-0 border-b pb-2">
         <ContestRow name={item?.name||'Contest #'+id} actions={<>
           {item&&<a className="inline-flex items-center gap-1 text-sm text-blue-800 hover:underline" href={localContestUrl(item.key)} target="_blank" rel="noreferrer">Mở trên OJ <ArrowUpRight size={14}/></a>}
           <button className={button} disabled={busy} onClick={()=>save(id)}>Gỡ</button>
         </>}>
          {item&&<><p className="text-xs text-muted-foreground">{phases[item.state]} · {item.problems.length} bài · {item.problems.reduce((n,p)=>n+p.points,0)} điểm · {item.org||'Công khai'}</p>
          <p className="text-xs text-muted-foreground">{time(item.start)} – {time(item.end)}{item.duration?' · '+Math.round(item.duration/60)+' phút':''}</p></>}
         </ContestRow>
         {item&&item.problems.length>0&&<div className="flex flex-wrap items-center gap-2 text-sm">
           <label className="flex flex-wrap items-center gap-2">Số bài tối thiểu
            <select key={data.version} className={input} disabled={busy} value={data.minimums?.[id]??''}
             onChange={e=>setMinimum(item,e.target.value?Number(e.target.value):null)}>
             <option value="">Tất cả bài bắt buộc</option>
             {item.problems.map((_,i)=><option key={i} value={i+1}>{i+1} / {item.problems.length} bài</option>)}
            </select>
           </label>
           <span className="text-muted-foreground">Tự lưu · Chỉ tính bài đạt trọn điểm.</span>
         </div>}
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
           return <article key={i.id} className={'p-3 sm:px-4 '+(chosen.includes(i.id)?'bg-blue-50 text-slate-900':'')}>
             <label className="flex cursor-pointer items-start gap-3">
               <input type="checkbox" className="mt-1 size-5 shrink-0 accent-blue-800" aria-label={i.name} checked={linked||chosen.includes(i.id)} disabled={linked||!!i.reason}
                 onChange={e=>{choose(e.target.checked?[...chosen,i.id]:chosen.filter(n=>n!==i.id));approve(false)}}/>
               <span className="min-w-0 flex-1 break-words"><strong>{i.name}</strong>
                 <span className="block text-sm">{i.org||'Công khai'} · {phases[i.state]} · {i.key}</span>
                 {i.scope==='copy'&&<span className="inline-flex items-center gap-1 text-sm text-blue-800"><Copy size={14}/>Tạo bản sao riêng cho lớp này</span>}
                 <span className="block text-sm text-amber-800">{linked?'Đã có trong danh sách':i.reason||(repeat(i)?'Đã giao ngày '+date(repeat(i)!):data.other.includes(i.id)?'Đã giao riêng cho lớp':'')}</span>
               </span>
             </label>
             {chosen.includes(i.id)&&!!data.track?.length&&<label className="mt-2 block pl-8 text-sm">Buổi mẫu tương ứng
              <select className={input+' block w-full max-w-full'} value={matches[i.id]??hint?.key??''} onChange={e=>match({...matches,[i.id]:e.target.value})}>
               <option value="">Chưa xác định hoặc ngoài lộ trình</option>
               {data.track.map(x=><option key={x.key} value={x.key}>{hint?.key===x.key?'Gợi ý · ':''}{hintName(x)}</option>)}
              </select></label>}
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
   {error&&<div role="alert" className="space-y-2 text-sm text-red-800"><p>{error}</p><button className={button} onClick={()=>load(false)}>Tải lại</button></div>}
 </> }
 </section>;
}
