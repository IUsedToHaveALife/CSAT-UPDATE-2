import {GraduationCap,Medal,ChartNoAxesCombined} from 'lucide-react';
import {awards,type Point} from '@/lib/exam-forecast';
import type {ExamCard} from '@/lib/companion-local';
import {GoalTiming} from './GrowthReport';
import './exam-goals.css';

const fmt=(x:number|null)=>x===null?'—':x.toLocaleString('vi-VN',{maximumFractionDigits:2});
const date=(d:string)=>d.split('-').reverse().join('/');
function Chart({points,max,title}:{points:Point[];max:number;title:string}){
 if(!points.length)return null;
 const x=(i:number)=>points.length===1?150:24+i*252/(points.length-1);
 return <figure className="eg-chart"><figcaption>{title}</figcaption>
 <svg viewBox="0 0 300 82" role="img" aria-label={points.map(p=>date(p.date)+' đạt '+fmt(p.score)+' điểm').join(', ')}>
  {[18,38,58].map(y=><path key={y} d={'M20 '+y+'H280'} stroke="#d9dfdf" strokeDasharray="3 4"/>)}
  <polyline points={points.map((p,i)=>x(i)+','+(58-p.score*40/max)).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" />
  {points.map((p,i)=><g key={p.date} transform={'translate('+x(i)+' 0)'}>
    <circle cy={58-p.score*40/max} r="4" fill="currentColor"/>
    <text textAnchor="middle" y={48-p.score*40/max} fontSize="12" fontWeight="700">{fmt(p.score)}</text>
    <text textAnchor="middle" y="77" fontSize="11" fill="#505760">{date(p.date).slice(0,5)}</text>
  </g>)}
 </svg></figure>;
}
function Depth({f}:{f:ExamCard}){
 const d=f.depth;
 if(!d)return null;
 const first=d.study[0],direct=d.groups.some(part=>part.stages.some(s=>s.samples));
 return <>
   {first&&f.score!==null&&<p className="eg-priority"><b>Ôn trước</b> · {first.name}.</p>}
   <details className="eg-depth"><summary>Điểm từng phần của mỗi bài</summary>
    <p>{d.diagnosis.solved}/{d.diagnosis.count} bài luyện đã đúng. {direct?'Điểm ước tính dựa trên chủ đề đã học và các phần con tự làm.':'Chưa có bài tự làm tương ứng. Điểm từng phần được ước tính theo chủ đề.'}</p>
    {d.groups.map((part,i)=><div key={part.code} className="eg-task">
      <h4>Bài {i+1} · {part.name}</h4>
      {part.stages.map(s=><div key={s.batch}><span>{s.batch}. {s.name}{s.samples>0&&<small> · {s.samples} bài tự làm</small>}</span>
       <strong>{fmt(s.p===null?null:s.p*s.points)} / {fmt(s.points)}</strong></div>)}
    </div>)}
    <p>Điểm từng phần chưa điều chỉnh theo thời gian và thi thử.</p>
   </details>
   {!!d.scenarios.length&&<details className="eg-depth"><summary>Ba kịch bản điểm thi</summary>
    <p>4.000 lượt mô phỏng với giả định về độ khó, phong độ, tốc độ{f.goal.format==='specialized'?' và biến động điểm chuẩn, môn chung':''}. Các mốc 20%, 50%, 80% xếp theo chênh lệch với mục tiêu nếu có.</p>
    {d.scenarios.map((s,i)=><div className="eg-part" key={i}><span>{['Bất lợi','Mức giữa','Thuận lợi'][i]}</span>
      <strong>{fmt(s.score)} điểm{s.need!==null?' · cần '+fmt(s.need):''}</strong></div>)}
    {f.goal.format==='specialized'&&<p>{f.validation?'Xác suất đỗ ước tính '+f.validation.percent+'% · kiểm tra trên '+f.validation.validation+' hồ sơ năm '+f.validation.year+'.':'Chưa đủ dữ liệu thi thật để ước tính khả năng đỗ.'}</p>}
   </details>}
   {!!d.timing.length&&<details className="eg-depth"><summary>Thời gian làm bài và lịch ôn</summary>
     <p>Gợi ý theo đề mẫu. Khi hết thời gian của một phần, con lưu lời giải rồi chuyển sang phần tiếp theo.</p>
     {d.timing.map(s=><div className="eg-part" key={s.name}><strong>{s.start}–{s.end}′</strong><span>Bài {s.i+1} · {s.name}</span></div>)}
     <p>Dành {f.goal.minutes-d.timing[d.timing.length-1].end} phút còn lại để kiểm tra và thử lại phần bỏ dở.</p>
     {!!d.study.length&&<><h4>Lịch ôn gợi ý · tối đa {d.budget} giờ</h4>
      {d.study.map(s=><div className="eg-part" key={s.name}><span>{s.name}</span><strong>{s.cost} giờ</strong></div>)}</>}
   </details>}
 </>;
}
function Card({f}:{f:ExamCard}){
 const g=f.goal,Icon=g.format==='specialized'?GraduationCap:Medal;
 const delta=(d:number|null)=>d===null?'Chưa thể so sánh':Math.abs(d)<.005?'Vừa đủ':(d>0?'Thiếu ':'Vượt ')+fmt(Math.abs(d));
 return <article id={'goal-'+g.ref} className={'eg-card eg-'+g.format}>
   <header><div><Icon size={23} aria-hidden/><h3>{g.format==='specialized'?'Thi chuyên Tin':'Thi học sinh giỏi tỉnh'}</h3></div>
     <span>{f.days>0?'Còn '+f.days+' ngày':f.days===0?'Hôm nay':'Đã qua'}</span></header>
   <p className="eg-meta">{f.school} · {date(g.due)}</p>
   <div className="eg-result"><div><small>Điểm Tin dự kiến</small><b data-score={f.score}>{fmt(f.score)}</b> / {f.max}</div>
     <span className={'eg-level'+(f.gap===null?' unknown':f.gap>0?' under':'')}>{f.expired?'Đã kết thúc':f.level==='Tiệm cận'?'Gần mục tiêu':f.level}</span></div>
   <div className="eg-track" aria-hidden><i style={{width:((f.score??0)*100/f.max)+'%'}}/>
    {f.target!==null&&f.target<=f.max&&<b style={{left:f.target*100/f.max+'%'}}/>}</div>
   <p className="eg-goal-line"><span>{g.format==='specialized'?'Mục tiêu':'Giải '+awards[g.award]} · {fmt(f.target)}/{f.max}</span>
     {f.gap!==null&&<strong>{delta(f.gap)} điểm</strong>}</p>
   <GoalTiming f={f}/>
   {(g.trials.length>0||f.trend.length>0)&&<details className="eg-trials">
    <summary>Kết quả thi thử và dự báo</summary>
    {g.trials.length?<Chart points={g.trials} max={f.max} title="Điểm thi thử"/>:<p>Chưa có kết quả thi thử.</p>}
    {f.trend.length>1?<Chart points={f.trend} max={f.max} title="Dự báo theo tuần"/>:
      f.trend.length===1?<p>Dự báo tuần này · {fmt(f.trend[0].score)}/{f.max}. Biểu đồ sẽ hiện khi có thêm một tuần dữ liệu.</p>:
      <p>Chưa đủ dữ liệu để dự báo theo tuần.</p>}
   </details>}
   <div className="eg-comment"><h4><ChartNoAxesCombined size={17}/> {f.advice.ai?'Gợi ý từ AI':'Gợi ý ôn tập'}</h4>
    <p>{f.advice.observation}</p>
    {g.note&&<p><strong>Gia sư nhắn</strong> · {g.note}</p>}</div>
   <Depth f={f}/>
   <details><summary>Cách tính điểm dự kiến</summary>
   <div className="eg-bench">
    {g.format==='specialized'?<>
      <div><span>Mốc điểm xét tuyển</span><strong>{fmt(g.cutoff)} điểm</strong></div>
      <div><span>Tổng điểm các môn khác</span><strong>{fmt(g.other)}</strong></div>
      <div><span>Tổng điểm dự kiến · Tin × {fmt(g.weight)}</span><strong>{fmt(f.total)}</strong></div>
      <div className="eg-target"><span>Tin cần đạt {fmt(f.target)}/{f.max}</span><strong>{delta(f.gap)}</strong></div>
    </>:g.levels.map((n,i)=><div key={i} className={i===g.award?'eg-target':''}>
      <span>{awards[i]}{i===g.award?' · Mục tiêu':''}</span><b>{fmt(n)}</b><strong>{delta(f.score===null?null:n-f.score)}</strong></div>)}
   </div>

    <p>{f.exam} · {f.version} · {g.minutes} phút</p>
    {f.parts.map((p,i)=><div className="eg-part" key={i}><span>{p.name}</span><b>{fmt(p.estimate)} / {fmt(p.max)}</b></div>)}
    <p>{f.duration===null?'Chưa đủ dữ liệu về tốc độ làm bài để điều chỉnh điểm.':
      'Ước tính cần '+fmt(f.duration)+' phút. '+(f.limited?'Đã giảm điểm dự kiến do vượt thời lượng.':'Con có thể hoàn thành trong thời gian cho phép.')}</p>
    {f.base!==null&&<p>Điểm từ bài luyện là {fmt(f.base)}/{f.max}. {g.trials.length?
     'Tỉ lệ đóng góp của từng đề thi thử vào điểm dự kiến · '+f.weights.map(w=>date(w.date)+' — '+fmt(w.weight*100)+'%').join(', ')+'.':'Chưa có lần thi thử phù hợp.'}</p>}
    <p>Nguồn mốc điểm · {g.source} ({g.year})</p>
   </details>
 </article>;
}
export function ExamGoals({items}:{items:ExamCard[]}){
 return <section id="exam-goals" aria-label="Mục tiêu thi">
   <div className="eg-heading"><h2>Mục tiêu thi</h2><span>Cập nhật {date(items[0].date)}</span></div>
   <p>Điểm minh họa, có thể thay đổi sau mỗi lần thi thử.</p>
   <div className="eg-grid">{items.map(f=><Card key={f.goal.ref} f={f}/>)}</div>
 </section>;
}
