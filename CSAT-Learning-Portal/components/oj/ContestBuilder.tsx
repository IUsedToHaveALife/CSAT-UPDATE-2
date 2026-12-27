'use client';
import {useConfirm} from '@/components/ui/use-dialog';

import {useEffect, useRef, useState} from 'react';
import {ArrowDown, ArrowUp, BookOpen, ChevronRight, Plus, Search, Trash2, X} from 'lucide-react';

const groups={classwork:'Trên lớp',homework:'Bài tập về nhà',other:'Cuộc thi khác'};
type Group=keyof typeof groups;
type SourceProblem={code:string;name:string;required?:string;role?:string;minutes?:number};
type Source={code:string;course:string;lesson:number;title:string;method:string;required:number;minutes:number;problems:SourceProblem[]};
import {suggested,hintName,type TemplateHint} from '@/lib/course-progress';
type Bank={track?:TemplateHint[];templates:Source[];bank:[string,string][];version:string;versionCatalog:string;prefix:string;
 students:{id:number;username:string}[];missing:string[];format_name:[string,string][];scoreboard_visibility:[string,string][];
 lesson?:{day:string;time:string;finish:string}};
type Props={onBusy?:(value:boolean)=>void;classId:string;session:string|null;category:Group;room:string;close:()=>void;done:(group:Group,name:string)=>void};
const field='mt-1 block w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-base font-normal text-foreground';
import {contestButton as secondary,contestMain as main} from './ContestControls';

const icon='inline-flex size-9 items-center justify-center rounded-md hover:bg-muted disabled:opacity-30';
const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
function vn(ms:number){return new Date(ms+7*3600000).toISOString().slice(0,16)}
function ms(s:string){return Date.parse(s+':00+07:00')}
async function call<T>(body:object,signal?:AbortSignal):Promise<T>{
 const res=await fetch('/api/local/lesson-contests',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(body),signal:signal||AbortSignal.timeout(30000)});
 const answer=await res.json();
 if(!res.ok)throw Error(answer.error||'Chưa thể tạo cuộc thi. Hãy mở lại phiên gia sư.');
 return answer;
}
const message=(e:unknown)=>e instanceof Error?e.message:'Không kết nối được OJ.';

export function ContestBuilder(props:Props){
 const {category,classId,session}=props;
 const [bank,setBank]=useState<Bank>();
 const [error,fail]=useState('');
 const [course,setCourse]=useState('A1');
 const [delivery,filterDelivery]=useState(''),[state,filterState]=useState('');
 const [query,search]=useState('');
 const [source,select]=useState<Source>();
 useEffect(()=>{
   const controller=new AbortController();
   call<Bank>({op:'builder',classId,session,category},controller.signal).then(b=>{
     if(controller.signal.aborted)return;
     setBank(b);
     const next=suggested(b.track??[]);
     setCourse(next?.module??'A1');
   })
    .catch(e=>{if(!controller.signal.aborted)fail(message(e))});
   return ()=>controller.abort();
 },[classId,session,category]);
 if(!bank)return <div className="space-y-3"><p role="status">{error||'Đang tải kho bài từ OJ…'}</p><button className={secondary} onClick={props.close}>Quay lại</button></div>;
 if(source||category==='other')return <Editor {...props} bank={bank} source={source} back={()=>select(undefined)}/>;
 const next=suggested(bank.track??[]);
 const recommended=bank.templates.find(x=>x.code===next?.key||x.code===next?.hw);
 const byCode=new Map(bank.track?.flatMap(x=>[ [x.key,x] as const,[x.hw,x] as const ]));
 const rows=bank.templates.filter(t=>{
   const item=byCode.get(t.code);
   if(t.course!==course||(delivery&&item?.assigned!==(delivery==='yes'))||(state&&item?.state!==state))return false;
   return normalize([t.title,t.code,t.course+'-'+t.lesson,t.method,...t.problems.map(x=>x.name)].join(' ')).includes(normalize(query.trim()));
 });
 return <div className="space-y-4">
   <div className="flex items-start justify-between gap-3">
     <div><h3 className="text-lg font-semibold">Chọn mẫu {groups[category].toLowerCase()}</h3>
     <p className="mt-1 text-sm text-muted-foreground">Chọn buổi trong lộ trình để điền sẵn tên và danh sách bài. Bạn có thể chỉnh sửa trước khi tạo.</p></div>
     <button className={secondary} onClick={props.close} aria-label="Đóng kho mẫu"><X size={16}/></button>
   </div>
   <div className="flex flex-wrap items-center gap-2">
     {[...new Set(bank.templates.map(t=>t.course))].map(c=><button key={c} className={course===c?main:secondary} aria-pressed={course===c}
       onClick={()=>{setCourse(c);search('')}}>{c} · {bank.templates.filter(t=>t.course===c).length}</button>)}
     <label className="flex min-h-9 min-w-0 flex-1 basis-56 items-center gap-2 rounded-lg border bg-background px-3"><Search size={16}/>
       <input className="min-w-0 flex-1" aria-label="Tìm mẫu" placeholder="Tên bài, số buổi hoặc chủ đề" value={query} onChange={e=>search(e.target.value)}/></label>
   </div>
   {!!bank.track?.length&&<div className="flex flex-wrap gap-2">
     <select className={secondary} aria-label="Giao buổi mẫu" value={delivery} onChange={e=>filterDelivery(e.target.value)}>
       <option value="">Giao bài · Tất cả</option><option value="no">Chưa giao</option><option value="yes">Đã giao</option>
     </select>
     <select className={secondary} aria-label="Tiến độ buổi mẫu" value={state} onChange={e=>filterState(e.target.value)}>
       <option value="">Giảng dạy · Tất cả</option><option value="new">Chưa học</option><option value="started">Đang học</option><option value="done">Đã xong</option>
     </select>
   </div>}
   {next&&recommended&&rows.includes(recommended)&&<button type="button" className="w-full rounded-xl bg-primary/10 p-3 text-left font-medium text-primary" onClick={()=>select(recommended)}>
     Gợi ý · {hintName(next)}{next.here?' · Đã gắn với buổi này':''}
   </button>}
   <div key={course+query} className="max-h-[48vh] divide-y overflow-y-auto rounded-xl border">
     {rows.map(t=><button key={t.code} data-template={t.code} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted" onClick={()=>select(t)}>
       <span className="shrink-0 rounded-lg bg-blue-50 px-2 py-2 text-sm font-semibold text-blue-900">Buổi {String(t.lesson).padStart(2,'0')}</span>
       <span className="min-w-0 flex-1 break-words"><strong>{t.title}</strong>
       <span className="mt-1 block text-sm text-muted-foreground">{t.method} · {t.problems.length} bài · {t.required} bắt buộc · {t.minutes} phút bắt buộc</span></span>
       <ChevronRight size={17} className="shrink-0"/>
     </button>)}
     {!rows.length&&<p className="p-5">Không tìm thấy mẫu trong {course}.</p>}
   </div>
 </div>;
}

function Editor({bank,category,classId,room,session,source,back,close,done,onBusy}:Props&{bank:Bank;source?:Source;back:()=>void}){
 const {confirm,ConfirmDialog}=useConfirm();
 const [request]=useState(()=>crypto.randomUUID());
 const [group,setGroup]=useState(category);
 const [name,setName]=useState(source?.title||'');
 const [suffix,setSuffix]=useState(()=>((source?source.course.toLowerCase()+source.lesson+(category==='classwork'?'tl':'btvn'):'khac')+'_'+request.slice(0,8)).slice(0,32-bank.prefix.length));
 const [start,setStart]=useState(()=>{
    if(!bank.lesson||category==='other')return vn(Date.now());
    const proposed=bank.lesson.day+'T'+(category==='homework'?bank.lesson.finish:bank.lesson.time);
    return ms(proposed)<Date.now()?vn(Date.now()):proposed;
 });
 const [end,setEnd]=useState(()=>{
   const finish=bank.lesson?.day+'T'+bank.lesson?.finish;
   if(category==='classwork'&&bank.lesson&&ms(finish)>ms(start))return finish;
   return vn(ms(start)+(category==='classwork'?90:7*24*60)*60000);
 });
 const [rows,setRows]=useState(()=>(source?.problems||[]).map(p=>({...p,points:'100',limit:''})));
 const [query,search]=useState('');
 const [missing,approve]=useState(false);
 const [format,setFormat]=useState('default');
 const [board,setBoard]=useState('V');
 const [description,describe]=useState('');
 const [pass,setPass]=useState('');
 const [ids,setIds]=useState<number[]>([]);
 const [privateList,privateOnly]=useState(false);
 const [flags,setFlags]=useState({is_visible:true,use_clarifications:true,hide_problem_tags:false,hide_problem_authors:false,show_short_display:false});
 const [busy,setBusy]=useState(false);
 const saving=useRef(false);
 const [error,fail]=useState('');
 const titles={is_visible:'Hiển thị cuộc thi trong tổ chức',use_clarifications:'Cho phép hỏi đáp',hide_problem_tags:'Ẩn nhãn bài tập',hide_problem_authors:'Ẩn tác giả bài tập',show_short_display:'Hiển thị rút gọn'};
 const byCode=new Map(bank.bank);
 const found=query.trim()?bank.bank.filter(([code,title])=>normalize(code+' '+title).includes(normalize(query.trim()))&&!rows.some(p=>p.code===code)).slice(0,15):[];
 const invalid=rows.find(r=>!byCode.has(r.code)||!Number.isSafeInteger(+r.points)||+r.points<1||(r.limit!==''&&(!Number.isSafeInteger(+r.limit)||+r.limit<1)));
 const warning=!name.trim()?'Điền tên cuộc thi.':!suffix?'Điền mã cuộc thi.':!start||!end||ms(end)<=ms(start)?'Thời gian đóng phải sau thời gian mở.':
   !rows.length?'Thêm ít nhất một bài tập.':invalid?'Kiểm tra lại mã bài, điểm hoặc số lần nộp của '+invalid.code+'.':
   privateList&&!ids.length?'Chọn học sinh được tham gia.':bank.missing.length&&!missing?'Cần xác nhận học sinh chưa liên kết.':'';
 function move(index:number,delta:number){
   const next=rows.slice();const [row]=next.splice(index,1);next.splice(index+delta,0,row);setRows(next);
 }
 async function leave(fn:()=>void){
   if(!busy&&await confirm({title:'Bỏ bản nháp',description:'Bỏ bản nháp này? Mẫu gốc vẫn được giữ nguyên.',confirmText:'Bỏ bản nháp',variant:'destructive'}))fn();
 }
 async function save(){
   if(saving.current||warning)return;
   saving.current=true;setBusy(true);onBusy?.(true);fail('');
   try{
     const draft={...flags,request,template:source?.code||'',version:bank.version,key:bank.prefix+suffix,name:name.trim(),
       start_time:start+':00+07:00',end_time:end+':00+07:00',description,access_code:pass,
       format_name:format,scoreboard_visibility:board,participants:privateList?ids:[],
       problems:rows.map(r=>({code:r.code,points:Number(r.points),limit:r.limit?Number(r.limit):null}))};
     await call({op:'create',classId,session,category,assignAs:group,draft,version:bank.versionCatalog,confirmMissing:missing});
     window.dispatchEvent(new Event('course-assignment'));
     done(group,name);
   }catch(e){fail(message(e))}finally{saving.current=false;setBusy(false);onBusy?.(false)}
 }
 return <form className="min-w-0" onSubmit={e=>{e.preventDefault();void save()}} onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault()}}>
  <ConfirmDialog/>
  <fieldset disabled={busy} className="min-w-0 space-y-5">
   <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-50 p-4 text-blue-950">
    <div><h3 className="font-bold">{source?source.course+' · Buổi '+source.lesson+' · '+source.method:'Tạo cuộc thi tùy chỉnh'}</h3>
    <p className="mt-1 break-all text-sm">{source?source.code+' · '+source.required+' bài bắt buộc trong mẫu':'Tự chọn bài từ kho OJ, giao riêng cho lớp.'}</p></div>
    {source&&<button type="button" className={secondary+' text-foreground'} onClick={()=>leave(back)}>Đổi mẫu</button>}
   </div>
   <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_190px]">
     <label className="min-w-0 text-sm font-medium">Tên cuộc thi<input required maxLength={100} className={field} value={name} onChange={e=>setName(e.target.value)}/></label>
     <label className="text-sm font-medium">Phân loại<select className={field} value={group} onChange={e=>setGroup(e.target.value as Group)}>
       {(category==='other'?['other'] as const:['classwork','homework'] as const).map(k=><option key={k} value={k}>{groups[k]}</option>)}</select></label>
   </div>
   <div className="grid min-w-0 gap-4 sm:grid-cols-2">
     <label className="min-w-0 text-sm font-medium">Mở lúc · giờ Việt Nam<input required type="datetime-local" className={field} value={start} onChange={e=>setStart(e.target.value)}/></label>
     <label className="min-w-0 text-sm font-medium">Đóng lúc · giờ Việt Nam<input required type="datetime-local" className={field} value={end} onChange={e=>setEnd(e.target.value)}/></label>
   </div>
   <div className="space-y-2">
     <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="inline-flex items-center gap-2 font-semibold"><BookOpen size={18}/>Danh sách bài</h3>
       <span className="text-sm tabular-nums">{rows.length} bài · {rows.reduce((n,r)=>n+Number(r.points),0)} điểm</span></div>
     <p className="text-xs text-muted-foreground">Điểm mặc định 100 mỗi bài. Để trống số lượt nộp nếu không giới hạn.</p>
     <ol className="divide-y rounded-xl border">{rows.map((r,i)=><li key={r.code} data-problem={r.code} className="flex flex-wrap items-center gap-2 p-3">
       <span className="w-5 text-sm font-semibold">{i+1}</span>
       <div className="min-w-0 flex-1 basis-48 break-words"><a href={'http://127.0.0.1:19765/problem/'+encodeURIComponent(r.code)} target="_blank" rel="noreferrer" className="font-medium hover:underline">{r.name}</a>
         <p className="break-all text-xs text-muted-foreground">{[r.code,r.required,r.role,r.minutes?r.minutes+' phút':''].filter(Boolean).join(' · ')}</p>
         {byCode.get(r.code)!==r.name&&<p className="text-xs text-amber-800">{byCode.has(r.code)?'Tên trên OJ · '+byCode.get(r.code):'Thiếu bài trên OJ'}</p>}
       </div>
       <div className="flex flex-wrap items-end gap-2">
       <label className="w-[68px] text-xs">Điểm<input type="number" min={1} required className={field+' px-1! py-1!'} value={r.points} onChange={e=>setRows(rows.map((p,k)=>k===i?{...p,points:e.target.value}:p))}/></label>
       <label className="w-[68px] text-xs">Lượt nộp<input type="number" min={1} placeholder="∞" className={field+' px-1! py-1!'} value={r.limit} onChange={e=>setRows(rows.map((p,k)=>k===i?{...p,limit:e.target.value}:p))}/></label>
       <div className="flex"><button disabled={!i} type="button" aria-label={'Đưa bài '+(i+1)+' lên'} className={icon} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button>
       <button disabled={i===rows.length-1} type="button" aria-label={'Đưa bài '+(i+1)+' xuống'} className={icon} onClick={()=>move(i,1)}><ArrowDown size={16}/></button>
       <button type="button" aria-label={'Bỏ bài '+(i+1)} className={icon+' text-red-700'} onClick={()=>setRows(rows.filter((_,k)=>k!==i))}><Trash2 size={16}/></button></div>
       </div>
     </li>)}</ol>
     <label className="block text-sm font-medium">Thêm bài từ kho OJ<input type="search" className={field} placeholder="Nhập mã hoặc tên bài tập" value={query} onChange={e=>search(e.target.value)}/></label>
     {query.trim()&&<div className="max-h-60 divide-y overflow-y-auto rounded-lg border">
       {found.map(([code,title])=><button key={code} type="button" className="flex w-full items-center gap-2 p-3 text-left text-sm hover:bg-muted" onClick={()=>{setRows([...rows,{code,name:title,points:'100',limit:''}]);search('')}}><Plus size={15}/>{title} · {code}</button>)}
       {!found.length&&<p className="p-3 text-sm">Không có bài phù hợp ngoài danh sách đã chọn.</p>}</div>}
   </div>
   <details className="rounded-xl border p-4">
    <summary className="cursor-pointer font-semibold">Cấu hình trên OJ</summary>
    <div className="mt-4 grid min-w-0 gap-4 text-sm sm:grid-cols-2">
      <label className="min-w-0">Mã cuộc thi · tiền tố {bank.prefix}<input className={field} value={suffix} onChange={e=>setSuffix(e.target.value)} required maxLength={32-bank.prefix.length} pattern="[a-z0-9_]+"/></label>
      <label className="min-w-0">Mã tham gia (tùy chọn)<input className={field} type="password" autoComplete="new-password" value={pass} onChange={e=>setPass(e.target.value)} maxLength={255}/></label>
      <label className="min-w-0">Thể thức<select className={field} value={format} onChange={e=>setFormat(e.target.value)}>{bank.format_name.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label className="min-w-0">Bảng xếp hạng<select className={field} value={board} onChange={e=>setBoard(e.target.value)}>{bank.scoreboard_visibility.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label className="sm:col-span-2">Mô tả cuộc thi<textarea rows={4} className={field} value={description} maxLength={16000} onChange={e=>describe(e.target.value)}/></label>
      {(Object.keys(flags) as (keyof typeof flags)[]).map(k=><label key={k}><input type="checkbox" checked={flags[k]} onChange={e=>setFlags({...flags,[k]:e.target.checked})}/> {titles[k]}</label>)}
      <label><input type="checkbox" checked={privateList} onChange={e=>privateOnly(e.target.checked)}/> Chỉ cho phép học sinh được chọn</label>
      {privateList&&<div className="flex flex-wrap gap-4 sm:col-span-2">{bank.students.map(p=><label key={p.id}><input type="checkbox" checked={ids.includes(p.id)} onChange={e=>setIds(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/> {p.username}</label>)}</div>}
    </div>
   </details>
   <p className="text-sm">Chỉ trong tổ chức <strong>{room}</strong> · {groups[group]}{group!=='other'&&bank.lesson?' · '+bank.lesson.day.split('-').reverse().join('/'):''}</p>
   {!flags.is_visible&&<p className="text-sm text-amber-800">Cuộc thi sẽ được liên kết nhưng học sinh chưa thể nhìn thấy trên OJ.</p>}
   {!!bank.missing.length&&<label className="block rounded-lg bg-amber-50 p-3 text-sm text-amber-950"><input type="checkbox" checked={missing} onChange={e=>approve(e.target.checked)}/> Vẫn tạo cho lớp khi {bank.missing.join(', ')} chưa liên kết tài khoản OJ.</label>}
   {warning&&<p className="text-sm text-amber-800">{warning}</p>}
   {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
   <div className="flex flex-wrap justify-end gap-2"><button type="button" className={secondary} onClick={()=>leave(close)}>Hủy</button><button className={main} disabled={!!warning} type="submit">{busy?'Đang tạo trên OJ…':'Tạo và giao'}</button></div>
  </fieldset>
 </form>;
}
