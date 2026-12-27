'use client';

import {useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {Bell,Clock,CalendarDays,Wallet,ChevronLeft,ChevronRight,CheckCheck,Check,BookOpen,MessageSquareText,CalendarX2} from 'lucide-react';
import {addCalendarDays,weekOf,calendarRows,fees,shiftMonth,type FamilyData,type Notice} from '@/lib/family-board';
import './family-dashboard.css';
import {TuitionPanel} from './TuitionPanel';

export type Panel='calendar'|'fees'|'news';
const money=(n:number)=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(n);
const monthLabel=(s:string)=>s.split('-').reverse().join('/');
const dayLabel=(s:string)=>['CN','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'][new Date(s).getUTCDay()]+' · '+s.slice(5).split('-').reverse().join('/');
const statuses={scheduled:'Theo lịch',attended:'Có mặt',completed:'Đã học',absent:'Nghỉ học'};


function Calendar({board,monthView}:{board:FamilyData;monthView:boolean}){
 const params=useSearchParams();
 const [child,select]=useState(params.get('child')??'');
 const selected=board.children.some(c=>c.student_id===child)?child:'';
 const monthLink=(month:string)=>'/parents?panel=calendar&view=month&month='+month+(selected?'&child='+selected:'')+'#family-center';
 const [monthly,setMonthly]=useState(monthView);
 const [day,setDay]=useState(()=>{
   const start=board.month===board.calendar?board.today:board.calendar+'-01';
   return calendarRows(board.children).find(r=>r.date>=start&&r.date<=weekOf(start)[6])?.date??start;
 });
 const rows=calendarRows(board.children).filter(row=>!selected||board.children[row.index].student_id===selected);
 const days=Array.from(new Set(rows.map(r=>r.date)));
 const calendar=board.calendar;
 return <section className="fb-content" id="family-calendar">
   <div className="fb-header">
     <div className="fb-toggle">
       <button type="button" aria-pressed={!monthly} onClick={()=>setMonthly(false)}>Theo tuần</button>
       <button type="button" aria-pressed={monthly} onClick={()=>setMonthly(true)}>Cả tháng</button>
     </div>
     <select value={selected} aria-label="Lọc lịch theo con" onChange={e=>select(e.target.value)}>
       <option value="">Tất cả các con</option>
       {board.children.map(c=><option key={c.student_id} value={c.student_id}>{c.name}</option>)}
     </select>
   </div>
   {!monthly?<FamilyWeek board={board} selected={selected} day={day} setDay={setDay}/>:<>
   <div className="fb-header">
     <div className="fb-month">
       {calendar>'2000-01'&&<a aria-label="Tháng trước" href={monthLink(shiftMonth(calendar,-1))}><ChevronLeft size={17}/></a>}
       <h2>Tháng {monthLabel(calendar)}</h2>
       {calendar<'2099-12'&&<a aria-label="Tháng sau" href={monthLink(shiftMonth(calendar,1))}><ChevronRight size={17}/></a>}
       {calendar!==board.month&&<a href={monthLink(board.month)}>Tháng này</a>}
     </div>
   </div>
   {!days.length&&<p>Chưa có buổi học trong tháng này.</p>}
   {days.map(day=><div key={day} className="fb-day">
     <strong>{day===board.today?'Hôm nay':dayLabel(day)}</strong>
     <div>{rows.filter(r=>r.date===day).map(r=><div key={r.id+r.index} className="fb-lesson">
       <time>{r.start.slice(0,5)} – {r.end.slice(0,5)}</time>
       <b className={r.index%2?'fb-green':'fb-blue'}>{r.student}</b><span>{r.name}</span>
       <small data-state={r.state}>{statuses[r.state]}</small>
     </div>)}</div>
   </div>)}
   </>}
 </section>;
}

function Tuition({board}:{board:FamilyData}){
 const accounts=board.children.flatMap(c=>c.tuition?[{student_id:c.student_id,name:c.name,tuition:c.tuition}]:[]);
 if(accounts.length&&accounts.length===board.children.length)return <TuitionPanel accounts={accounts}/>;
 const all=fees(board.children);
 return <section className="fb-content" id="family-fees">
   <div className="fb-header"><h2>Học phí gia đình</h2><span>Tất cả các kỳ</span></div>
   <dl className="fb-money">{[ ['Đã chốt',all.charged],['Đã thanh toán',all.paid],['Còn phải đóng',all.due],['Đóng dư',all.credit] ].map(([label,v])=>
     <div key={label}><dt>{label}</dt><dd>{money(Number(v))}</dd></div>)}</dl>
   <p>Khoản dư được giữ riêng cho từng con và từng kỳ. Số còn phải đóng chỉ tính học phí đã chốt.</p>
   {board.children.map((child,i)=>{
     const total=fees([child]);
     return <details key={child.student_id} className="fb-account">
       <summary><strong className={i%2?'fb-green':'fb-blue'}>{child.name}</strong>
         <span>{child.invoices.length?total.due>0?'Còn phải đóng '+money(total.due):total.credit>0?'Dư '+money(total.credit):total.charged?'Đã đóng đủ':'Không thu':'Chưa chốt học phí'}</span>
         <span>Tạm tính {money(total.estimate)}{total.unknown?' *':''}</span>
       </summary>
       {child.invoices.map(item=><div className="fb-invoice" key={item.payment_id}>
         <b>{item.class_name} · {item.period==='Legacy'?'Kỳ cũ':item.period}</b>
         <span>Đã chốt {money(item.amount)}</span>
         <span>Đã đóng {money(item.amount-item.balance)}</span>
         <span>{Number(item.balance)===0?'Đã đóng đủ':(Number(item.balance)<0?'Dư ':'Còn phải đóng ')+money(Math.abs(item.balance))}</span>
       </div>)}
       {child.provisional.map((item,j)=><div className="fb-invoice" key={j}>
         <b>{item.class_name} · {monthLabel(item.month)}</b><span>Tạm tính {item.amount===null?'chưa đủ dữ liệu':money(item.amount)}</span>
         {item.unknown>0&&<span>Thiếu dữ liệu {item.unknown} buổi</span>}
       </div>)}
       <a href={'/parents?student='+child.student_id+'#tuition'}>Xem học phí của {child.name} →</a>
     </details>;
   })}
   <div className="fb-estimate"><span>Tạm tính · Chưa cần đóng</span><strong>{money(all.estimate)}</strong></div>
   {all.unknown>0&&<p>* Còn {all.unknown} buổi thiếu điểm danh hoặc đơn giá. Tổng tạm tính chưa đầy đủ.</p>}
 </section>;
}

const icons={tuition:Wallet,growth:Bell,review:MessageSquareText,homework:BookOpen,absence:CalendarX2};
export function FamilyDashboard({board,notices,initial,missing,monthView}:{
 board:FamilyData;notices:Notice[];initial?:Panel;missing:string[];monthView:boolean;
}){
 const [panel,open]=useState(initial);
 const [marked,setMarked]=useState<string[]>([]);
 const [saving,setSaving]=useState(false),[error,setError]=useState(false);
 const seen=new Set([...board.seen,...marked]);
 const unread=notices.filter(n=>!seen.has(n.key));
 const tuitionTotal=fees(board.children);
 const ribbon=[
   {id:'calendar',icon:CalendarDays,title:'Lịch học',value:calendarRows(board.children).length+' buổi · '+monthLabel(board.calendar)},
   {id:'fees',icon:Wallet,title:'Học phí',value:tuitionTotal.due>0?'Còn phải đóng '+money(tuitionTotal.due):tuitionTotal.credit>0?'Dư '+money(tuitionTotal.credit):tuitionTotal.charged?'Đã đóng đủ':'Chưa có khoản phải đóng'},
   {id:'news',icon:Bell,title:'Thông báo',value:unread.length?unread.length+' chưa đọc':notices.length?'Đã đọc hết':'Chưa có thông báo'}
 ] as const;
 async function read(keys:string[]){
   if(saving||!keys.length)return;
   setSaving(true);setError(false);
   try{
     for(let i=0;i<keys.length;i+=500){
       const batch=keys.slice(i,i+500);
       const response=await fetch('/api/parents/family',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({keys:batch})});
       if(response.status!==204)throw Error();
       setMarked(previous=>[...previous,...batch]);
     }
   }catch{setError(true)}finally{setSaving(false)}
 }
 return <div className="fb-board" id="family-center">
   <div className="fb-ribbon">
     {ribbon.map(({id,icon:Icon,title,value})=><a href={'/parents?month='+board.calendar+(panel===id?'':'&panel='+id)+'#family-center'} key={id} aria-expanded={panel===id}
       onClick={event=>{
         if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
         event.preventDefault();
         const next=panel===id?undefined:id;
         open(next);
         const url=new URL(location.href);
         if(next)url.searchParams.set('panel',next);else url.searchParams.delete('panel');
         window.history.replaceState(null,'',url);
       }}>
       <Icon size={21}/><span><strong>{title}</strong><small aria-live={id==='news'?'polite':undefined}>{value}</small></span>
       {id==='news'&&unread.length>0&&<i/>}
     </a>)}
   </div>
   <div hidden={panel!=='calendar'}><Calendar board={board} monthView={monthView}/></div>
   <div hidden={panel!=='fees'}><Tuition board={board}/></div>
   {panel==='news'&&<section className="fb-content" id="family-news">
     <div className="fb-header"><h2>Thông báo gần đây</h2>
       {unread.length>0&&<button type="button" disabled={saving} onClick={()=>read(unread.map(n=>n.key))}><CheckCheck size={17}/>Đánh dấu tất cả đã đọc</button>}
     </div>
     {error&&<p role="alert">Chưa đánh dấu được thông báo đã đọc. Hãy thử lại.</p>}
     {missing.length>0&&<p>Chưa tải được bài tập của {missing.join(', ')}.</p>}
     {!notices.length&&<p>Chưa có thông báo.</p>}
     {notices.map(n=>{
       const Icon=icons[n.kind],fresh=!seen.has(n.key);
       return <div key={n.key} className="fb-notice" data-kind={n.kind} data-new={fresh}>
         <Icon size={20}/><a href={n.href}><strong>{n.child} · {n.title}</strong><span>{n.detail}</span></a>
         {fresh?<button type="button" aria-label={'Đánh dấu đã đọc · '+n.child+' · '+n.title} disabled={saving} onClick={()=>read([n.key])}><Check size={16}/><span>Đánh dấu đã đọc</span></button>:<small>Đã đọc</small>}
       </div>;
     })}
   </section>}
 </div>;
}

const weekdays=['Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7','CN'];
const colors=['#2548ac','#087459','#8841ab','#ae4b0a','#af2266'];
type MonthRows=Pick<FamilyData['children'][number],'student_id'|'lessons'>[];
function FamilyWeek({board,selected,day,setDay}:{board:FamilyData;selected:string;day:string;setDay:(date:string)=>void}){
 const days=weekOf(day);
 const extra=[...new Set(days.map(d=>d.slice(0,7)))].filter(m=>m!==board.calendar&&m>='2000-01'&&m<='2099-12').join(',');
 const [retry,reload]=useState(0);
 const [remote,save]=useState<{key:string;data:MonthRows|null}>();
 useEffect(()=>{
   if(!extra)return;
   const controller=new AbortController();
   Promise.all(extra.split(',').map(async month=>{
     const res=await fetch('/api/parents/family?calendar='+month,{cache:'no-store',signal:controller.signal});
     if(!res.ok)throw Error();
     return await res.json() as MonthRows;
   })).then(results=>{if(!controller.signal.aborted)save({key:extra,data:results.flat()})})
   .catch(()=>{if(!controller.signal.aborted)save({key:extra,data:null})});
   return ()=>controller.abort();
 },[extra,board,retry]);
 const more=remote?.key===extra?remote.data:undefined;
 const rows=calendarRows(board.children.map(child=>({...child,lessons:[
   ...child.lessons,...(more??[]).filter(c=>c.student_id===child.student_id).flatMap(c=>c.lessons)
 ]}))).filter(r=>days.includes(r.date)&&(!selected||board.children[r.index].student_id===selected));
 const lessons=rows.filter(r=>r.date===day);
 const label=days[0].slice(5).split('-').reverse().join('/')+' – '+days[6].split('-').reverse().join('/');
 return <div className="fw">
   <div className="fw-bar">
    <button type="button" aria-label="Tuần trước" disabled={addCalendarDays(day,-7)<'2000-01-01'} onClick={()=>setDay(addCalendarDays(day,-7))}><ChevronLeft size={17}/></button>
    <h2><CalendarDays size={18}/>{label}</h2>
    <button type="button" aria-label="Tuần sau" disabled={addCalendarDays(day,7)>'2099-12-31'} onClick={()=>setDay(addCalendarDays(day,7))}><ChevronRight size={17}/></button>
    <button type="button" className="fw-now" onClick={()=>setDay(board.today)}><Clock size={15}/>Hôm nay</button>
   </div>
   <div className="fw-dates">{days.map((date,i)=>{
     const matches=rows.filter(r=>r.date===date);
     return <button key={date} type="button" aria-pressed={date===day} aria-current={date===board.today?'date':undefined}
       disabled={date<'2000-01-01'||date>'2099-12-31'}
       aria-label={dayLabel(date)+' · '+matches.length+' buổi'} onClick={()=>setDay(date)}>
       <span>{weekdays[i]}</span><strong>{date.slice(-2)}</strong>
       <span className="fw-dots">{matches.map(r=><i key={r.id+r.index} style={{backgroundColor:colors[r.index%colors.length]}}/>)}</span>
     </button>;
   })}</div>
   <div className="fw-body" aria-live="polite">
     <div className="fw-caption"><strong>{day===board.today?'Hôm nay · ':''}{dayLabel(day)}/{day.slice(0,4)}</strong>
       <div>{board.children.map((c,i)=>!selected||selected===c.student_id?<span key={c.student_id}><i style={{backgroundColor:colors[i%colors.length]}}/>{c.name}</span>:null)}</div>
     </div>
     {extra&&!more&&(more===null?<button type="button" onClick={()=>reload(n=>n+1)}>Tải lại lịch tháng liền kề</button>:<p>Đang tải lịch…</p>)}
     {!lessons.length&&(day.startsWith(board.calendar)||more)&&<div className="fw-empty"><Clock size={28}/>Không có buổi học trong ngày này.</div>}
     {lessons.map(r=><article className="fw-session" key={r.id+r.index} style={{borderLeftColor:colors[r.index%colors.length]}}>
        <div><time>{r.start.slice(0,5)}</time><i/><time>{r.end.slice(0,5)}</time></div>
        <div><b style={{color:colors[r.index%colors.length]}}>{r.student}</b><strong>{r.name}</strong></div>
        <span data-state={r.state}>{statuses[r.state]}</span>
     </article>)}
     {rows.some(r=>r.date!==day)&&<div className="fw-other"><b>Các buổi khác trong tuần</b>
       {rows.filter(r=>r.date!==day).map(r=><button key={r.id+r.index} type="button" onClick={()=>setDay(r.date)}>
         <i style={{backgroundColor:colors[r.index%colors.length]}}/>{r.student} · {r.start.slice(0,5)} ngày {r.date.slice(5).split('-').reverse().join('/')}
       </button>)}
     </div>}
   </div>
 </div>;
}
