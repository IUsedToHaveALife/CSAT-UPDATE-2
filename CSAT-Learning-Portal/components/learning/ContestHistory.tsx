'use client';
import {createContext,useContext,type ReactNode,useCallback,useEffect,useRef,useState} from 'react';
import {ChevronDown,RefreshCw} from 'lucide-react';
import {categories,type HistoryCard} from '@/lib/contest-feedback';
import './contest-history.css';

type Report={items:HistoryCard[];partial:boolean};
const date=(day:string)=>day.split('-').reverse().join('/');
function Entry({card:c}:{card:HistoryCard}){

 const due=new Date(c.due+7*3600000).toISOString();
 return <details name={c.sessionId??"other-result"} className={'ch-card ch-'+c.category} data-item={c.key}>
  <summary>
   <span className="ch-name"><small>{c.category==='other'?date(c.date):categories[c.category]}</small><b>{c.name}</b></span>
   <span className="ch-number"><small>Giải đúng </small>{c.pending?'—':c.solved+'/'+c.total}</span>
   <span className="ch-number"><small>Điểm </small>{c.pending?'—':c.points.toLocaleString('vi-VN',{maximumFractionDigits:6})}<small>{!c.pending&&'/100'}</small></span>
   <span className="ch-number ch-rank"><small>Hạng lớp </small>{c.rank?c.rank+'/'+c.size:<span className="ch-unranked">{c.pending?'Chờ chấm':!c.closed?'Chưa kết thúc':'—'}</span>}</span>
   <span className="ch-tags">
    {c.labels.length?c.labels.slice(0,1).map(t=><span key={t.id} title={t.proof} className={t.attention?'ch-warn':
      (t.id>=51&&t.id<=59)||[66,70,71].includes(t.id)?'ch-rise':
      [25,26,31,32,33,35,61,62,65,72].includes(t.id)?'ch-effort':''}>{t.text}</span>):
      <span className="ch-neutral">{c.pending?'Đang chấm':c.away?'Chưa có mặt':c.retry?'Còn '+c.retry+' bài cần sửa':c.left?'Còn '+c.left+' bài chưa nộp':'Đã hoàn thành'}</span>}
   </span>
   <ChevronDown size={18} aria-hidden/>
  </summary>
  <div className="ch-body">
   <p>{c.story}</p>
   {c.category==='homework'&&<p>Hạn nộp · {due.slice(11,16)} ngày {date(due.slice(0,10))}</p>}
   {!c.pending&&<>
    {c.rank&&<p>Hạng {c.rank}/{c.size} trong lớp · Điểm trung bình lớp {c.average}/100</p>}
    <div className="ch-tasks">{c.tasks.map(t=><span key={t.number} data-state={t.status}>Bài {t.number} · {t.status}</span>)}</div>
    {c.labels.map(t=><p key={t.id}><b>{t.text}</b> · {t.proof}</p>)}
    {c.alerts.filter(a=>!c.labels.some(l=>l.text===a)).map(a=><p key={a}>{a}</p>)}
    {c.note&&<p><b>Gia sư nhắn</b> · {c.note}</p>}
   </>}
  </div>
 </details>;
}

const HistoryContext=createContext<HistoryCard[]>([]);
export const useLessonContests=()=>useContext(HistoryContext);

export function ContestRows({items:visible}:{items:HistoryCard[]}){
 return <>
  <div className="ch-columns" aria-hidden="true"><span>Cuộc thi</span><span>Giải đúng</span><span>Điểm / 100</span><span>Hạng lớp</span><span>Nhận xét</span></div>
  {visible.map(c=><Entry key={c.key} card={c}/>)}
  {visible.some(c=>!c.rank&&c.closed&&!c.pending)&&<p className="ch-rank-help">Chỉ xếp hạng khi có đủ danh sách lớp và ít nhất 5 học sinh dự thi hợp lệ.</p>}
 </>;
}

export function ContestHistory({student,children}:{student:string;children:ReactNode}){
 const [report,setReport]=useState<Report>(),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false);

 const request=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
   if(request.current)return;
   const controller=new AbortController();request.current=controller;
   setBusy(true);
   try{
     const res=await fetch('/api/parents/oj?'+new URLSearchParams({student,kind:'contests'}),{signal:controller.signal,cache:'no-store'});
     if(!res.ok)throw Error();
     const data=await res.json();
     if(!Array.isArray(data.items))throw Error();
     if(!controller.signal.aborted){setReport(data);setFailed(false)}
   }catch{if(!controller.signal.aborted){setReport(undefined);setFailed(true)}}
   finally{if(request.current===controller){request.current=null;setBusy(false)}}
 },[student]);
 useEffect(()=>{
   const tick=()=>{if(!document.hidden)void refresh()};
   const start=setTimeout(tick,0),timer=setInterval(tick,60000);
   document.addEventListener('visibilitychange',tick);
   return ()=>{clearTimeout(start);clearInterval(timer);document.removeEventListener('visibilitychange',tick);request.current?.abort();request.current=null};
 },[refresh]);
 const items=report?.items??[];
 const others=items.filter(c=>c.category==='other').sort((a,b)=>b.date.localeCompare(a.date));
 return <HistoryContext.Provider value={items.filter(c=>c.category!=='other'&&c.sessionId)}>
  {children}
  <section id="oj" className="parent-card ch-history" aria-label="Cuộc thi khác">
   <div className="ch-title">
    <h2 className="parent-section-title parent-section-title--blue">Cuộc thi khác</h2>
    <div className="ch-actions">
     <button type="button" disabled={busy} onClick={refresh} title="Cập nhật kết quả các cuộc thi" aria-label="Cập nhật lịch sử"><RefreshCw size={16}/></button>
    </div>
   </div>
   {failed?<p role="alert">Chưa tải được kết quả cuộc thi. Vui lòng thử lại.</p>:!report?<p role="status">Đang tải kết quả…</p>:
    others.length?<ContestRows items={others}/>:<p>Chưa có kết quả khác.</p>}
   {report?.partial&&<p role="status">Một số kết quả chưa tải được. Hãy thử lại sau.</p>}
  </section>
 </HistoryContext.Provider>;
}
