import type {ExamCard,familyUpdate} from '@/lib/companion-local';
import {trajectory,type Period} from '@/lib/growth';
import './growth.css';

type Report=NonNullable<Awaited<ReturnType<typeof familyUpdate>>>['view']['growth'];
const fmt=(v:number)=>v.toLocaleString('vi-VN',{maximumFractionDigits:2});
const fraction=(n:number,total:number)=>total?n+'/'+total:'—';

export function growthSummary(periods?:Period[],data?:Report){
 const topics=(periods??[]).map(p=>{
   const counts:Record<string,string>={};
   for(const room of new Set(p.topics.map(t=>t.room))){
     const entries=p.topics.filter(t=>t.room===room);
     counts[room]=fraction(entries.filter(t=>t.solid).length,entries.length);
   }
   return {end:p.end,counts};
 });
 return {topics,room:data?.room,alerts:data?.alerts.map(({kind,title,evidence})=>({kind,title,evidence}))??[]};
}

export function GoalTiming({f}:{f:ExamCard}){
 const t=trajectory(f,f.trend);
 return <div className={'growth-timing'+(t.risk?' growth-risk':'')}>
   <strong>{t.status==='Thi thử đã chạm mốc'&&f.target!==null&&t.observedGap!==null?
    'Thi thử đạt '+fmt(f.target-t.observedGap)+'/'+f.max:t.status}</strong>
   {t.needed!==null&&<p>Điểm dự kiến cần tăng khoảng {fmt(t.needed)} điểm mỗi tuần.</p>}
   {t.risk||t.rate===null?<p>{t.action}</p>:null}
   {(t.rate!==null||f.skills)&&<details><summary>Xem tiến độ ôn thi</summary>
     {t.rate!==null&&<p>Ước tính từ {t.count} {t.source} gần nhất · {fmt(t.rate)} điểm/tuần.
       {t.weeks!==null&&' Nếu giữ nhịp này, con cần khoảng '+t.weeks+' tuần để bù '+fmt(t.observedGap!)+' điểm còn thiếu.'}</p>}
     {f.skills&&<p>{f.skills.total>f.skills.unknown&&'Con đã nắm vững '+f.skills.solid+'/'+(f.skills.total-f.skills.unknown)+' chủ đề đã đánh giá.'}{f.skills.unknown>0&&' Còn '+f.skills.unknown+' chủ đề chưa đủ dữ liệu.'}</p>}
     {!t.risk&&t.rate!==null&&<p>{t.action}</p>}
   </details>}
 </div>;
}
