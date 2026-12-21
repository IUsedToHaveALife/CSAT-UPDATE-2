import type {LearningAssessment} from '@/lib/learning-progress';
import {HeartHandshake} from 'lucide-react';
import './family-support.css';

const states={done:'Đã hoàn thành',retry:'Cần sửa',missing:'Chưa nộp',pending:'Đang chấm',unknown:'Chờ xác nhận',exempt:'Được miễn'};
const fmt=(time:number|string)=>new Date(time).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'});
export function FamilySupport({info}:{info:NonNullable<LearningAssessment['family']>}){
 if(!info.cards.length&&!info.weekly&&!info.tasks.length)return null;
 return <section id="family-support" className="parent-card" aria-labelledby="family-heading">
   <header><h2 id="family-heading"><HeartHandshake size={22} aria-hidden/>Gợi ý cho gia đình</h2>
     <small>Cập nhật {fmt(info.at)}</small></header>
   <div className="family-grid">{info.cards.map(c=><div key={c.title} className="family-tip">
     <b>{c.intent}</b>
     <p>{c.action}</p>
     <details><summary>Vì sao?</summary>{c.detail}</details>
   </div>)}</div>
   {info.tasks.length>0&&<details className="family-tasks"><summary>Bài tập về nhà · Đã nộp {info.tasks.filter(t=>['pending','done','retry'].includes(t.state)).length}/{info.tasks.length} bài</summary>
     <ul>{info.tasks.map((t,i)=><li key={i}>Bài {t.number} · Hạn {fmt(t.due)} · <strong>{states[t.state]}</strong></li>)}</ul></details>}
   {info.weekly&&<details className="family-tasks"><summary>Nhìn lại tuần này</summary><p>{info.weekly}</p></details>}
 </section>;
}
