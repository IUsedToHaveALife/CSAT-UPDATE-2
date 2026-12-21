'use client';
import {useState} from 'react';
import {fees} from '@/lib/family-board';
import {feeMoney as money,feeDate as date,feePeriod,feeState,dueStatus,tuitionMessages,type Account,type FeeLine,type Invoice} from '@/lib/tuition';
import './tuition.css';

function Lines({lines}:{lines:FeeLine[]}){
 if(!lines.length)return <p>Kỳ này chỉ có tổng học phí.</p>;
 return <div className="tu-lines">
   <p>{lines.filter(l=>l.status==='attended').length} buổi có mặt · {lines.filter(l=>Number(l.amount)>0).length} buổi tính phí</p>
   {lines.map((l,j)=><div className="tu-line" key={j}>
     <span>{date(l.date)} · {l.time.slice(0,5)}</span>
     <span>{feeState(l)}<small>{l.fee!=null?'Đơn giá '+money(l.fee):''}
       {l.delta!=null&&' · Đã điều chỉnh '+(l.delta>0?'+':'')+money(l.delta)}</small></span>
     <b>{l.amount==null?'Đang kiểm tra':money(l.amount)}</b>
   </div>)}
 </div>;
}
function Bill({item:i,today}:{item:Invoice;today:string}){
 const balance=i.balance;
 const status=balance>0?'Còn phải đóng '+money(balance):balance<0?'Dư '+money(-balance):i.amount===0?'Không thu':'Đã đóng đủ';
 const mismatch=i.lines.length>0&&Math.abs(i.lines.reduce((sum,l)=>sum+(l.amount??0),0)-i.amount)>.005;
 return <details className="tu-bill">
   <summary>{i.class_name||'Học phí'} · {i.period==='Legacy'?'Kỳ cũ':i.period}
    <strong>{status}</strong>
    {balance>0&&<small>{i.due?dueStatus(i.due,today)+' · '+date(i.due):'Chưa có hạn đóng'}</small>}
   </summary>
   <p>Học phí {money(i.amount)} · Đã đóng {money(i.amount-balance)}</p>
   <Lines lines={i.lines}/>
   {mismatch&&<p role="alert">Bảng kê chưa khớp số đã chốt. Vui lòng liên hệ trung tâm để kiểm tra.</p>}
 </details>;
}
function Statement({a}:{a:ReturnType<typeof feePeriod>}){
 return <>
   {a.invoices.map(i=><Bill key={i.payment_id} item={i} today={a.tuition.today}/>)}
   {a.provisional.map((i,k)=><details key={i.month+k} className="tu-bill">
     <summary>{i.class_name} · {date(i.month)}<strong>Tạm tính {i.amount===null?'chưa đủ dữ liệu':money(i.amount)}</strong></summary>
     <Lines lines={i.lines}/>
   </details>)}
   {!a.invoices.length&&!a.provisional.length&&<p>Chưa phát sinh học phí trong kỳ này.</p>}
   {a.older>0&&<p>Các kỳ trước còn phải đóng {money(a.older)}. Chọn “Tất cả các kỳ” để xem.</p>}
 </>;
}
export function TuitionPanel({accounts,single=false}:{accounts:Account[];single?:boolean}){
 const [selected,setMonth]=useState('');
 const today=accounts[0].tuition.today;
 const months=[...new Set([today.slice(0,7),...accounts.flatMap(a=>[...a.tuition.invoices,...a.tuition.provisional].flatMap(i=>i.month?[i.month]:[]))])].sort().reverse();
 const month=months.includes(selected)?selected:'';
 const rows=accounts.map(a=>feePeriod(a,month));
 const all=fees(rows);
 const nearest=rows.flatMap(a=>a.invoices.flatMap(i=>i.balance>0&&i.due?[i.due]:[])).sort()[0];
 const messages=single?tuitionMessages(accounts):[];
 return <section className={(single?'parent-card':'fb-content')+' tuition-panel'} id={single?'tuition':'family-fees'}>
  <header><h2>{single?'Học phí':'Học phí gia đình'}</h2>
    <select aria-label="Kỳ học phí" value={month} onChange={e=>setMonth(e.target.value)}>
      <option value="">Tất cả các kỳ</option>{months.map(m=><option key={m} value={m}>Tháng {date(m)}</option>)}
    </select></header>
  {month&&<p className="tu-note">Học phí đã chốt theo tháng cuối kỳ, tạm tính theo ngày học.</p>}
  <dl className="fb-money">{[['Đã chốt',all.charged],['Đã đóng',all.paid],['Còn phải đóng',all.due],['Đóng dư',all.credit]].map(([label,v])=>
    <div key={label}><dt>{label}</dt><dd>{money(Number(v))}</dd></div>)}</dl>
  {nearest&&<p className="tu-due">{dueStatus(nearest,today)} · {date(nearest)} · {money(rows.flatMap(a=>a.invoices).filter(i=>i.due===nearest&&i.balance>0).reduce((s,i)=>s+i.balance,0))}</p>}
  {all.credit>0&&<p className="tu-note">Tiền dư được giữ riêng theo từng con và từng kỳ.</p>}
  {month&&rows.some(a=>a.older>0)&&!single&&<p>Các kỳ trước còn phải đóng {money(rows.reduce((s,a)=>s+a.older,0))} ngoài tổng tháng này.</p>}
  {rows.map((a,i)=>{
    const total=fees([a]);
    if(single)return <Statement key={a.student_id+month} a={a}/>;
    return <details key={a.student_id+month} className="fb-account">
      <summary><strong className={i%2?'fb-green':'fb-blue'}>{a.name}</strong>
       <span>{a.invoices.length?total.due>0?'Còn phải đóng '+money(total.due):total.credit>0?'Dư '+money(total.credit):total.charged?'Đã đóng đủ':'Không thu':'Chưa chốt học phí'}</span>
       {a.provisional.length>0&&<span>Tạm tính {total.unknown&&a.provisional.every(x=>x.amount==null)?'chưa đủ dữ liệu':money(total.estimate)}</span>}
      </summary>
      <Statement a={a}/>
      <a href={'/parents?student='+a.student_id+'#tuition'}>Xem học phí của {a.name} →</a>
    </details>;
  })}
  {rows.some(a=>a.provisional.length>0)&&<div className="fb-estimate"><span>Tạm tính · Chưa cần đóng</span><strong>{all.unknown&&rows.every(a=>a.provisional.every(x=>x.amount==null))?'Chưa đủ dữ liệu':money(all.estimate)}</strong></div>}
  {all.unknown>0&&<p className="tu-note">Còn {all.unknown} buổi chưa có điểm danh hoặc đơn giá.</p>}
  {messages.length>0&&<details className="tu-bill"><summary>Thông báo học phí ({messages.length})</summary>
    {messages.map(m=><p key={m.id}><b>{m.title}</b> · {m.detail}</p>)}</details>}
 </section>;
}
