'use client';
import {useEffect,useState} from 'react';
import {createClient} from '@/lib/supabase/client';
import {subjects} from '@/lib/learning-progress';
import {hintName} from '@/lib/course-progress';

type Lesson={key:string;module:string;num:number;title:string;state:string;goals:string[];review:string[];linked:boolean};
type Results=Record<string,'started'|'done'>;
type Mode='teach'|'review'|'outside';
type Mark={mode:Mode;items:Results};
export type Content=Mark&{seq:number;revision:number|null;course:string|null;topics:string[];reason:string};
type Info=Pick<Content,'course'|'revision'|'seq'|'topics'> & {
  items:Lesson[];recent:string[];scope:string[];review:boolean;archived:boolean;mark:Mark|null;mode:Mode|null
};
const field='max-w-full min-w-0 rounded-lg border bg-background px-3 py-2 text-sm';
const normalize=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim();
const unique=(codes:string[])=>[...new Set(codes)];
const title=(k:string)=>k+' · '+subjects[k];
const same=(a:string[],b:string[])=>a.length===b.length&&a.every(k=>b.includes(k));
const modes={teach:'Học kiến thức',review:'Chỉ ôn tập',outside:'Kiểm tra / Hoạt động khác'};

function Topics({value,ideas,scope,change}:{value:string[];ideas:string[];scope:string[];change:(v:string[])=>void}){
 const [query,search]=useState(''),[more,expand]=useState(false);
 const list=unique([...ideas,...value,...scope,...Object.keys(subjects)]);
 const visible=query?list.filter(k=>normalize(title(k)).includes(normalize(query))):more?list:list.filter(k=>ideas.includes(k)||value.includes(k));
 return <div className="space-y-2">
  <div className="flex flex-wrap gap-2">
   <input type="search" aria-label="Tìm kiến thức" className={field+' flex-1 basis-44'} placeholder="Tìm tên hoặc mã kiến thức" value={query}
    onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}} onChange={e=>search(e.target.value)}/>
   <button className={field} type="button" onClick={()=>{expand(!more);search('')}}>{more?'Thu gọn':'Tất cả kiến thức'}</button>
  </div>
  <div className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">
   {!visible.length&&<p>Không tìm thấy kiến thức.</p>}
   {visible.map(k=><label key={k} className={'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm '+(value.includes(k)?'border-primary/40 bg-primary/5 font-medium':'border-transparent hover:bg-muted')}>
    <input className="size-4 shrink-0 accent-primary" type="checkbox" checked={value.includes(k)}
      onChange={e=>change(e.target.checked?[...value,k]:value.filter(v=>v!==k))}/>
    <span>{title(k)}</span>
   </label>)}
  </div>
  {!!value.length&&<p className="text-xs text-muted-foreground">Đã chọn · {value.join(', ')}</p>}
 </div>;
}

export type LessonDraft=Mark&{topics:string[];reason:string;version:string};
type Editing={draft?:LessonDraft;edit:(lesson:LessonDraft)=>void};
type Props=Editing&{allowNote?:boolean;room:string;sid:string;onChange:(v:Content|null)=>void};
export function LessonContent({room,sid,onChange,draft,edit,allowNote}:Props){
 const [info,set]=useState<Info>(),[error,fail]=useState(''),[version,refresh]=useState(0);
 useEffect(()=>{
  let live=true;
  function load(){set(undefined);refresh(v=>v+1)}
  window.addEventListener('course-assignment',load);
  createClient().rpc('lesson_content',{p_class:room,p_input:{action:'read',sid}}).then(({data,error})=>{
   if(!live)return;
   if(error)fail(error.message);else{fail('');set(data)}
  });
  return ()=>{live=false;window.removeEventListener('course-assignment',load)};
 },[room,sid,version]);
 if(error)return <p role="alert">{error} <button type="button" className="underline" onClick={()=>refresh(version+1)}>Tải lại</button></p>;
 if(!info)return <p role="status">Đang tải nội dung buổi học…</p>;
 if(info.archived)return <p>Buổi thuộc khóa cũ. Liên hệ quản trị để chỉnh điểm danh.</p>;
 return <ContentForm allowNote={allowNote} draft={draft} edit={edit} info={info} onChange={onChange}/>;
}

function ContentForm({draft,edit,info,onChange,allowNote}:Editing&{allowNote?:boolean;info:Info;onChange:Props['onChange']}) {
 const saved=info.mark, linked=info.items.filter(x=>x.linked&&['new','started'].includes(x.state));
 const reviewOnly=linked.length>0&&linked.every(x=>!x.goals.length&&x.review.length>0);
 const version=JSON.stringify([info.course,info.revision,info.seq]);
 const stale=draft&&draft.version!==version;
 const mode= draft?.mode??saved?.mode??info.mode??(info.review||reviewOnly?'review':'teach');
 const items:Results=draft?.items??saved?.items??Object.fromEntries(linked.map(x=>[x.key,x.goals.length?'done':'started']));
 const topics=draft?.topics??(info.seq?info.topics:unique(linked.flatMap(x=>x.goals)));
 const reason=draft?.reason??'';
 function update(patch:Partial<LessonDraft>){edit({mode,items,topics,reason,version,...patch})}
 const selected=info.items.filter(x=>items[x.key]);
 const goals=unique(selected.flatMap(x=>x.goals));
 const reviewTopics=unique(selected.flatMap(x=>x.review)).filter(k=>!goals.includes(k));
 const words=normalize(selected.map(x=>x.title).join(' '));
 const related=info.scope.filter(k=>normalize(subjects[k]||'').split(/[, /]+/).some(w=>w.length>3&&words.includes(w)));
 const ideas=unique([...goals,...info.topics,...related.slice(0,3),...info.recent.slice(0,2),...info.scope]).slice(0,Math.max(4,goals.length));
 const teaching=mode==='teach';
 const modified=!!saved&&(mode!==saved.mode||teaching&&(!same(Object.keys(items),Object.keys(saved.items))||selected.some(x=>saved.items[x.key]!==items[x.key])));
 const needsReason=modified||!!info.seq&&(!same(teaching?topics:[],info.topics)||mode!==info.mode)||!info.seq&&mode==='outside';
 const valid=!stale&&(!teaching||topics.length>0)&&(!needsReason||!!reason.trim());
 useEffect(()=>{
  onChange(valid?{seq:info.seq,course:info.course,revision:info.revision,mode,items:mode==='teach'?items:{},topics:mode==='teach'?topics:[],reason}:null);
  return ()=>onChange(null);
 },[info,items,mode,topics,reason,onChange,valid]);
 if(stale)return <p role="alert">Chương trình hoặc nội dung đã thay đổi. Hãy kiểm tra trước khi hủy bản nháp cũ.</p>;
 function updateTopics(next:string[]){

  const updated={...items};
  for(const x of selected)if(x.goals.some(k=>topics.includes(k)&&!next.includes(k)))updated[x.key]='started';
  update({items:updated,topics:next});
 }
 function add(key:string){
  const lesson=info.items.find(i=>i.key===key);
  if(!lesson)return;
  update({items:{...items,[key]:lesson.goals.length?'done':'started'},topics:unique([...topics,...lesson.goals])});
 }
 function remove(lesson:Lesson){
  const next={...items};delete next[lesson.key];
  update({items:next,topics:topics.filter(k=>!lesson.goals.includes(k)||selected.some(x=>next[x.key]&&x.goals.includes(k)))});
 }
 return <div className="min-w-0 space-y-3 rounded-2xl border bg-card p-4 text-sm">
  <h3 className="text-base font-semibold">Nội dung đã học hôm nay</h3>
  <div className="flex flex-wrap gap-2">
   {Object.entries(modes).map(([k,v])=><button type="button" key={k} aria-pressed={mode===k}
     className={field+(mode===k?' border-primary font-semibold text-primary':'')} onClick={()=>update({mode:k as Mode})}>{v}</button>)}
  </div>
  {!info.seq&&mode!=='outside'&&!!reviewTopics.length&&<p className="text-muted-foreground">Ôn tập · {reviewTopics.map(title).join(', ')}</p>}
  {teaching&&<>
   {!!info.course&&<>
    {selected.map(x=><div key={x.key} className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 p-2">
     <span className="min-w-0 flex-1 basis-52 font-medium">{hintName(x)}</span>
     <select className={field} aria-label={'Kết quả '+x.key} value={items[x.key]} onChange={e=>update({items:{...items,[x.key]:e.target.value as Results[string]}})}>
      <option value="started">Cần học tiếp</option><option value="done">Đã đạt mục tiêu</option>
     </select>
     <button className="p-2 underline" type="button" onClick={()=>remove(x)}>Bỏ</button>
    </div>)}
    <select className={field+' w-full'} value="" aria-label="Thêm buổi mẫu" onChange={e=>add(e.target.value)}>
     <option value="">{selected.length?'+ Thêm buổi học gộp':'+ Chọn buổi mẫu nếu có'}</option>
     {info.items.filter(x=>!items[x.key]&&!['pending','waived'].includes(x.state)).map(x=><option key={x.key} value={x.key}>
      {hintName(x)}{x.state==='done'?' · Đã xong':x.state==='started'?' · Học tiếp':''}
     </option>)}
    </select>
    {!selected.length&&<p>Buổi này chưa gắn mẫu. Kiến thức vẫn được lưu, số buổi mẫu hoàn thành giữ nguyên.</p>}
   </>}
   <p>{info.seq?'Đang hiển thị nội dung đã chốt.':goals.length?'Đã điền theo mục tiêu được duyệt. Bỏ chọn phần chưa dạy.':'Chọn kiến thức đã dạy. Các gợi ý chưa được đánh dấu sẵn.'}</p>
   <Topics value={topics} ideas={ideas} scope={info.scope} change={updateTopics}/>
   {selected.some(x=>items[x.key]==='started')&&<p className="text-muted-foreground">Buổi “Cần học tiếp” chưa được tính hoàn thành.</p>}
  </>}
  {!teaching&&<p>{mode==='review'?'Ghi nhận thời gian ôn tập, không thêm kiến thức mới.':'Không cộng buổi mẫu hoặc thời gian vào tốc độ học.'}</p>}
  {(needsReason||allowNote)&&<input className={field+' w-full'} aria-label="Lý do điều chỉnh nội dung" placeholder="Lý do điều chỉnh hoặc hoạt động khác" maxLength={500} value={reason} onChange={e=>update({reason:e.target.value})}/>}
 </div>;
}
