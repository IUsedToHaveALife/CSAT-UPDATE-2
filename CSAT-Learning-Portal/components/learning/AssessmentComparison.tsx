import Link from 'next/link';
import {insightTitle,topicName} from './ParentProgress';
import {verdicts,type ProgressEntry,type LearningAssessment} from '@/lib/learning-progress';
import './assessment-comparison.css';

export function AssessmentComparison({assessment,entries,compare,student}:{student:string;
  assessment:LearningAssessment;entries:ProgressEntry[];compare:boolean;
}){
  const next=assessment.shadow;
  if(!next)return null;
  const rows=entries.flatMap(t=>{
    if(t.kind!=='topic'||!t.published||!t.body.taught)return [];
    const id=t.class_id+':'+t.ref;
    const old=assessment.topics[id],updated=next.topics[id];
    const review=entries.find(e=>e.kind==='assessment'&&e.published&&e.ref===t.ref&&e.class_id===t.class_id&&e.body.topic_revision===t.revision);
    const override=review?.kind==='assessment'?review.body.level:null;
    const before=override??old?.level??'unknown',after=override??updated?.level??'unknown';
    return [{id,name:topicName(t.ref),room:t.class_name,old,updated,override,before,after}];
  });
  const changed=rows.filter(r=>r.before!==r.after).length;
  return <section id="comparison" className="shadow-compare print:hidden">
    <div className="compare-heading">
      <strong>{compare?'So sánh thẻ đánh giá':'Bản xem thử · Cách đánh giá mới'}</strong>
      <nav aria-label="Chế độ xem thử">
        <Link prefetch={false} href={'/parents?student='+student+'&preview=legacy'}>Bản gốc</Link>
        <Link prefetch={false} href={'/parents?student='+student+(compare?'':'&preview=compare')}>{compare?'Xem hồ sơ mới':'So sánh hai bản'}</Link>
      </nav>
    </div>
    {compare&&<>
      <p>{next.count} bài có độ khó đã hiệu chuẩn · {changed}/{rows.length} chủ đề đổi mức
        {!next.reliable?' · Chưa đủ độ tin cậy, giữ kết quả cũ.':next.recent<5?' · Chưa đủ bài gần đây, giữ nhận xét cũ.':!next.history?' · Chưa có mốc 4 tuần trước.':''}</p>
      <div className="compare-columns">{[assessment,next].map((version,index)=>
        <div key={index}><h3>{index?'Cách mới':'Cách hiện tại'}</h3>
          {version.items.map(item=><div key={item.code} className="compare-item">
            <strong>{insightTitle(item)}</strong>
            <small>{[next,assessment][index].items.some(c=>c.code===item.code)?'Giữ nguyên':index?'Mới':'Chỉ ở bản hiện tại'}</small>
            <p>{item.detail}</p>
          </div>)}
          {!version.items.length&&<p>Chưa đủ dữ liệu nhận xét.</p>}
        </div>)}</div>
      <h3>Kiến thức · Điểm tự động trên thang 100</h3>
      {rows.map(r=><div className="compare-topic" key={r.id}>
        <div><strong>{r.name}</strong><p>{r.room} · Đúng {r.old?.solved??0}/{r.old?.count??0} bài</p></div>
        <div><p>Hiện tại</p>{r.old?.score??'—'} · {verdicts[r.before]}</div>
        <div><p>Cách mới</p><strong>{r.updated?.score??'—'} · {verdicts[r.after]}</strong></div>
        <div><small>{r.override?'Gia sư xác nhận':r.updated?.probability===undefined?'Giữ cách cũ':r.before===r.after?'Giữ mức':'Đổi mức'}</small>
          {r.updated?.probability!==undefined&&<p>Kỳ vọng ở mức mục tiêu {Math.round(r.updated.probability*100)}%</p>}</div>
      </div>)}
      <p>Hồ sơ bên dưới dùng cách mới. Mức gia sư đã xác nhận luôn được giữ nguyên.</p>
      <details><summary>Vì sao mức đánh giá có thể thay đổi?</summary>
        <p>Cách mới dành 30 phần trọng số cho kết quả dự kiến ở mức mục tiêu. Nếu thiếu tiêu chí, hệ thống chia lại trọng số còn lại. Mức “Đã vững” cần ít nhất 70 điểm, kỳ vọng từ 70% và giải đúng ít nhất hai bài từ mức mục tiêu.</p>
        <p>Hồ sơ mẫu dùng hệ số khó và nhãn chủ đề giả lập. Một bài có thể kiểm tra nhiều chủ đề.</p>
      </details>
    </>}
  </section>;
}
