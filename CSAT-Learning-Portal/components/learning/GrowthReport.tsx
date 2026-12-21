import {subjects} from '@/lib/learning-progress';
import type {ExamCard,familyUpdate} from '@/lib/companion-local';
import {trajectory,progressLabels,type GrowthAlert,type Period} from '@/lib/growth';
import {FeedbackLabels} from './FeedbackLabels';
import './growth.css';

type Report=NonNullable<Awaited<ReturnType<typeof familyUpdate>>>['view']['growth'];
const fmt=(v:number)=>v.toLocaleString('vi-VN',{maximumFractionDigits:2});
const range=(p:Period)=>'01–'+p.end.slice(8)+'/'+p.end.slice(5,7);
const fraction=(n:number,total:number)=>total?n+'/'+total:'—';
const topicSummary=(p:Period)=>fraction(p.topics.filter(t=>t.solid).length,p.topics.length);
const attendance=(p:Period)=>fraction(p.sessions.present,p.sessions.present+p.sessions.absent);

function changes([prior,current]:Period[],data?:Report){
 const newly=current.topics.filter(t=>t.solid&&prior.topics.some(p=>p.room===t.room&&p.code===t.code&&!p.solid));
 if(newly.length)return 'Con đã nắm vững '+newly.map(t=>subjects[t.code]?.split(': ').at(-1)??t.code).join(', ')+'. Kỳ trước con còn cần luyện thêm.';
 if(!current.topics.length&&data)return null;
 if(!current.topics.length)return 'Chưa có đánh giá kiến thức từ gia sư.';
 const count=current.topics.filter(t=>t.solid).length;
 return 'Con đã nắm vững '+count+'/'+current.topics.length+' chủ đề gia sư đã đánh giá.';
}

export function GrowthReport({periods,data,exams}:{periods?:Period[];data?:Report;exams:ExamCard[]}){
 const now=periods?.[1];
 const alerts:GrowthAlert[]=[...data?.alerts??[]];
 const done=new Set(data?.completedMakeups);
 const unaddressed=now?.lessons?.filter(l=>l.status==='absent'&&!done.has(l.id)).length??now?.sessions.absent??0;
 if(now&&unaddressed>=2)alerts.push({kind:'attendance',level:'Theo dõi',title:'Con vắng nhiều buổi',
  evidence:'Đã ghi nhận '+now.sessions.absent+' buổi vắng từ đầu tháng.',action:'Hỏi gia sư xem con cần học bù phần nào.'});
 if(periods){
   const [prior,current]=periods;
   const weaker=current.topics.filter(t=>!t.solid&&prior.topics.some(p=>p.room===t.room&&p.code===t.code&&p.solid));
   if(weaker.length)alerts.push({kind:'review',level:'Theo dõi',title:'Gia sư ghi nhận phần con cần ôn lại',
     evidence:'Kỳ trước con đã vững '+weaker.map(t=>subjects[t.code]?.split(': ').at(-1)??t.code).join(', ')+'. Lần đánh giá mới nhất con vẫn cần hỗ trợ.',
     action:'Trao đổi với gia sư về bài cụ thể và hẹn thời điểm kiểm tra lại.'});
 }
 const goals=exams.map(f=>({f,t:trajectory(f,f.trend)}));
 for(const {f,t} of goals)if(t.risk)alerts.push({kind:f.goal.ref,level:'Cần trao đổi',title:f.exam+' · '+t.status,
  evidence:'Mốc cần đạt '+fmt(f.target!)+'/'+f.max+'. '+(t.gap!==null&&t.gap>0?'Còn thiếu '+fmt(t.gap)+' điểm. ':'')+'Còn '+f.days+' ngày.',action:t.action});
 const labels=progressLabels(periods,data,exams,Object.fromEntries(Object.entries(subjects).map(([k,v])=>[k,v.split(': ').at(-1)!])))
   .filter(label=>!(label.text==='Tỉ lệ giải đúng giảm ở cùng độ khó'&&alerts.some(a=>a.kind==='results'))&&
     !(label.text.startsWith('Cần ôn lại ·')&&alerts.some(a=>a.kind==='review')));
 const trials=exams.filter(f=>f.goal.trials.length>1||f.trend.length>1);
 const rows:[string,(p:Period,i:number)=>string][]=[
   ['Buổi có mặt',attendance],['Chủ đề đã nắm vững',topicSummary]
 ];
 if(data)rows.push(['Bài tập đúng hạn / đã đến hạn',(_,i)=>{const m=data.months[i];return m?fraction(m.done,m.total):'—'}],
   ['Ngày có bài được chấm',(_,i)=>{const m=data.months[i];return m?String(m.days):'—'}],
   ['Bài đúng / bài đã làm',(_,i)=>{const m=data.months[i];return m?fraction(m.solved,m.tried):'—'}]);
 return <>
  {alerts.length>0&&<aside className="growth-alerts" id="growth-alerts" aria-labelledby="alerts-heading">
   <h2 id="alerts-heading">Cảnh báo sớm</h2>
   {alerts.map(a=><details key={a.kind}>
    <summary>{a.level} · {a.title}</summary>
    <p>{a.evidence}</p><p>{a.action}</p>
   </details>)}
  </aside>}
  <section className="parent-card growth" id="growth" aria-labelledby="growth-heading">
  <h2 id="growth-heading">Tiến bộ của con</h2>
  <FeedbackLabels name="Nhận xét tiến bộ" labels={labels}/>
  <details className="growth-more"><summary>Xem bảng so sánh</summary>
  {periods&&<div className="growth-brief">{changes(periods,data)}</div>}
  {periods?<>
    <table><caption>So sánh từ đầu tháng đến ngày {now!.end.split('-').reverse().join('/')}</caption>
     <thead><tr><th scope="col">Nội dung</th>{periods.map(p=><th scope="col" key={p.start}>{range(p)}</th>)}</tr></thead>
     <tbody>{rows.map(([label,render])=><tr key={label}><th scope="row">{label}</th>
       {periods.map((p,i)=><td key={p.start}>{render(p,i)}</td>)}</tr>)}</tbody></table>
    {!data&&<p className="growth-note">Chưa có dữ liệu luyện bài trên CSATOJ.</p>}
   </>:<p>Chưa tải được số liệu theo tháng.</p>}
  {trials.length>0&&<div className="growth-trials"><h3>Điểm thi thử và dự báo</h3>
    {trials.map(f=><div key={f.goal.ref}>{f.goal.trials.length>1&&<a href={'#goal-'+f.goal.ref}>
     <span>{f.exam} · thang {f.max}</span><strong>{f.goal.trials.map(t=>fmt(t.score)).join(' → ')}</strong></a>}
     {f.trend.length>1&&<a href={'#goal-'+f.goal.ref}><span>Dự báo theo tuần · {f.exam}</span><strong>{f.trend.map(t=>fmt(t.score)).join(' → ')}</strong></a>}</div>)}
    <p className="growth-note">Điểm thi thử minh họa. Dự báo còn tính cả bài luyện và thời gian làm bài.</p>
   </div>}
  </details>
 </section>
 </>;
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
