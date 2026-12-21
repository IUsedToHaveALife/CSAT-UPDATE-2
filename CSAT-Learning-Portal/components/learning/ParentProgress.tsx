import { ChevronDown, Sparkles } from 'lucide-react';
import { getVietnamDate } from '@/lib/calendar';
import { targetLabels,levels,marks,difficulties,type LearningAssessment,type Assessment,type Topic,type Suggestion,subjects,type ExamEntry,type ProgressEntry } from '@/lib/learning-progress';

export function ExamSummary({entry}:{entry:ExamEntry}){
 const {body,history}=entry;
 const days=body.due?Math.max(0,(Date.parse(body.due)-Date.parse(getVietnamDate()))/86400000):null;
 const ready=body.credited;
 const practice=Number((body.total-(ready??0)-body.unknown).toFixed(2));
 const other=body.format==='specialized'?body.other:0, weight=body.weight??1;
 const need=body.cutoff!=null&&other!=null?Math.max(0,Math.round((body.cutoff-other)*100)):null;
 const required=need!=null?Math.ceil(need*100/Math.round(weight*100))/100:null;
 const combined=ready!=null&&other!=null?Number((ready*weight+other).toFixed(2)):null;
 const gap=combined!=null&&body.cutoff!=null?Number(Math.max(0,body.cutoff-combined).toFixed(2)):null;
 const parts=body.parts.map((part,i)=>{
  const check=body.checks?.[i];
  const effort=(check?.effort||1)*(days!=null&&days<=14?1+difficulties.indexOf(part.target)/4:1);
  return {...part,name:part.name||'Phần '+(i+1),check,priority:part.points/effort};
 });
 const plan=parts.filter(p=>p.check&&p.check.status!=='ready')
  .sort((a,b)=>Number(a.check?.status==='unknown')-Number(b.check?.status==='unknown')||b.priority-a.priority||a.target-b.target)
  .slice(0,days!=null&&days<=7?1:3);
 const states={ready:'Đã vững',practice:'Cần luyện',unknown:'Chưa đủ dữ liệu'};
 return <article className="space-y-2 rounded-xl border p-4 text-sm">
  <h4 className="font-bold">{body.school} · {body.exam} {body.year}</h4>
  <p>{entry.class_name} · {body.version} · Nguồn đề: {body.source}</p>
  <p className="font-semibold">{body.credited===null?'Chưa đủ dữ liệu để tính điểm':body.credited+' / '+body.total+' điểm có minh chứng'}
   {body.unknown>0&&' · '+body.unknown+' điểm chưa đủ dữ liệu'}</p>
  {body.requirements!=null&&body.requirements>0&&<p>{practice} điểm cần luyện · Đã vững {body.mastered}/{body.requirements} yêu cầu ({Math.floor(100*(body.mastered??0)/body.requirements)}%).</p>}
  {body.due&&<p>Ngày thi dự kiến {body.due.split('-').reverse().join('/')} · {days?('Còn '+days+' ngày'):'Đến ngày thi hoặc đã qua'}</p>}
  {body.cutoff!=null&&<div className="space-y-1 rounded-lg bg-muted p-3">
    <p>Mốc tham khảo {body.cutoff} điểm · {body.benchmark} · {body.rules}</p>
    {required!=null?<p>Cần {required} điểm Tin để đạt mốc{required>body.total?' (vượt thang điểm đề)':''}.</p>:<p>Chưa có điểm môn khác để tính tổng.</p>}
    {gap!=null&&<p>{body.format==='specialized'&&<>Tổng tham khảo {ready} × {weight} + {other} = {combined}. </>}Còn cách mốc {gap} điểm.</p>}
   </div>}
  {plan.length>0&&<div><strong>Ưu tiên luyện tập</strong><ol className="list-decimal pl-5">
   {plan.map(p=><li key={parts.indexOf(p)}>{p.name} · {p.check?.status==='unknown'?'Kiểm tra thêm':'Luyện'} {p.check?.weak.map(code=>subjects[code]).join(', ')||'nội dung đề'} · {p.points} điểm</li>)}
  </ol></div>}
  <p className="whitespace-pre-wrap">{body.note}</p>
  <details><summary className="cursor-pointer py-2 font-medium">Xem yêu cầu và lịch sử đánh giá</summary>
    <ul className="mb-3 list-disc pl-5">{parts.map((p,i)=><li key={i}>{p.name} · {[p.code,...(p.requires??[])].filter(Boolean).map(c=>subjects[c]).join(', ')||'Chưa phân loại'} · Mức {p.target} · {p.points} điểm{p.check&&' · '+states[p.check.status]}</li>)}</ul>
    {history?.map(h=><p key={h.month} className="border-t py-2"><strong>{h.month}</strong> · {h.credited===null?'Chưa đủ dữ liệu':h.credited+' điểm có minh chứng'} · {h.note}</p>)}
  </details>
 </article>;
}

const groups = {
  "Viết chương trình": "A01 A02 A03 A04 A08",
  "Mảng và xâu": "A05 A06 A07 A09",
  "Số học": "B03 B04 B05 B06 B07 B08 B09",
  "Dữ liệu và tìm kiếm": "B01 B02 B10 B11 B12 B13 B14 B15",
  "Xử lý dãy": "C01 C02 C03 C04",
  "Cấu trúc dữ liệu và băm": "C05 C06 C07 C13",
  "Chiến lược giải bài": "C08 C09 C10 C11 C12",
  "Quy hoạch động": "D01 D02 D03 D04 D05 D06 D07"
};
const names: Record<string,string> = {
  "A01": "Môi trường lập trình và nhập xuất",
  "A03": "Cấu trúc rẽ nhánh",
  "A04": "Vòng lặp",
  "A05": "Mảng một chiều cơ bản",
  "A06": "Thao tác trên mảng một chiều",
  "A07": "Mảng hai chiều",
  "A08": "Hàm, tham số và giá trị trả về",
  "B02": "Mảng đếm tần suất",
  "B04": "Số nguyên tố và đếm ước",
  "B05": "Sàng Eratosthenes",
  "B06": "Euclid, ƯCLN và BCNN",
  "B13": "Sắp xếp cơ bản với sort()",
  "B14": "Chặt nhị phân trên mảng",
  "B15": "Xử lý xâu nâng cao",
  "C05": "Cấu trúc dữ liệu tuyến tính",
  "C06": "Cây và băm",
  "C07": "Hàng đợi và ngăn xếp",
  "C08": "Đệ quy và chia để trị",
  "C09": "Quay lui để sinh tổ hợp",
  "C10": "Mô hình hóa bài toán quay lui",
  "C11": "Thuật toán tham lam",
  "C12": "Chặt nhị phân trên đáp án",
  "C13": "Thuật toán băm (hashing)",
  "D01": "Nhập môn quy hoạch động",
  "D02": "Quy hoạch động trên lưới",
  "D03": "Bài toán cái túi",
  "D05": "Dãy con tăng dài nhất (LIS)",
  "D06": "Dãy con chung dài nhất và xâu",
  "D07": "Quy hoạch động mở rộng"
};
const guides = {
  "master": "Con đã làm được cả bài nâng cao. Hãy thử giải trong thời gian giới hạn.",
  "solid": "Con đã nắm được dạng bài này. Nên thử thêm bài nâng cao.",
  "growing": "Con nên luyện thêm dạng bài này trước khi thử bài khó hơn.",
  "help": "Con nên cùng gia sư xem lại cách làm và thử một bài cơ bản tương tự.",
  "unknown": "Cần ít nhất 5 bài khác nhau trong 8 tuần để đánh giá tự động.",
  "new": "Chủ đề này chưa được ghi nhận là đã học."
};

const groupByCode=new Map(Object.entries(groups).flatMap(([group,codes])=>codes.split(' ').map(code=>[code,group] as const)));
const labels={...levels,unknown:'Chưa đủ dữ liệu',new:'Chưa học'};
const sources={gemini:'AI chọn nhận xét',sample:'AI chọn sẵn · Hồ sơ mẫu'};

export function insightTitle(item:LearningAssessment['items'][number]){
 return item.title;
}
export function PeerInsight({peer}:{peer:NonNullable<LearningAssessment['peer']>}){
 const duration=peer.months===0?'dưới 1 tháng':peer.months+' tháng';
 const sources={1:'Nhóm cùng khối',2:'Nhóm mở rộng',3:'Lộ trình tham khảo',4:'Tiến bộ cá nhân'};
 const first=peer.notes[0];
 return <details className="mt-4 border-t pt-3 text-sm" data-peer data-tier={first.tier}>
  <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
   <span className="min-w-0">
    <span className="block font-semibold text-primary">{peer.grade?
     (first.tier===1?'Cùng khối ':'Khối ')+peer.grade+' · Học lập trình '+duration:'Tiến bộ cá nhân'}</span>
    <span className="mt-2 flex flex-wrap gap-2">
     {peer.notes.map(note=><span key={note.tier} data-note={note.tier} className="rounded-lg bg-primary/5 px-2.5 py-1.5 font-semibold">{note.title}</span>)}
    </span>
   </span>
   <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary">
    <span className="show-detail">Chi tiết</span><span className="hide-detail">Thu gọn</span><ChevronDown size={16} aria-hidden/>
   </span>
  </summary>
  <div className="mt-3 space-y-2 leading-relaxed">
   {[...peer.notes,...(peer.extra?[peer.extra]:[])].map(note=><p key={note.tier}>
    <strong>{sources[note.tier]} · </strong>
    {note.tier<3&&process.env.NEXT_PUBLIC_CSAT_LOCAL_LESSONS==='1'?'Nhóm đối chiếu mô phỏng. ':''}{note.detail}
   </p>)}
  </div>
 </details>;
}
export function ParentInsights({assessment}:{assessment?:LearningAssessment}){
 const recent=assessment?.family?.growth.raw[1];
 return <section id="insights" className="parent-card">
  <div className="insight-heading">
   <h2 className="parent-section-title parent-section-title--blue">Đánh giá nhanh</h2>
   {assessment&&assessment.items.length>0&&assessment.source!=='rules'&&<span className="insight-source">
    <Sparkles size={16} aria-hidden/>{sources[assessment.source]}
   </span>}
  </div>
  <p className="topic-caption">Kết quả 4 tuần qua</p>
  {assessment?.items.length?<div className="insight-grid">
    {assessment.items.map(item=><article key={item.code}>
      <details>
        <summary>
          <h3>{insightTitle(item)}</h3>
          <span><span className="show-detail">Chi tiết</span><span className="hide-detail">Thu gọn</span><ChevronDown size={15} aria-hidden/></span>
        </summary>
        {item.code==='expected'&&!!recent?.count&&<p>Con giải đúng {recent.solved}/{recent.count} bài.</p>}
        <p>{item.detail}</p>
      </details>
    </article>)}
  </div>:<p className="text-sm mt-3">Chưa có đủ dữ liệu làm bài trên CSATOJ để nhận xét.</p>}
  {assessment?.peer&&<PeerInsight peer={assessment.peer}/>}
 </section>;
}

export function topicName(ref:string){
 return names[ref]??subjects[ref]?.split(': ').at(-1)??ref;
}
type TopicRow={topic:Topic; review?:Assessment; stats?:Suggestion; level:keyof typeof labels};
function TopicItem({row}:{row:TopicRow}){
 const {topic,review,stats,level}=row;
 const raised=topic.raised;
 const moving=raised&&!review?.body.level&&level==='growing'&&
   ['solid','master'].includes(raised.achievement??'')&&Date.parse(getVietnamDate())-Date.parse(raised.date)<28*86400000;
 const adjusted=!!review?.body.level&&!!stats?.level&&stats.level!==review.body.level;
 return <details className="topic-item">
  <summary>
   <strong>{topicName(topic.ref)}</strong>
   <span className={'topic-badge level-'+level}>{moving?'Đang chinh phục mức mới':labels[level]}{!moving&&!review?.body.level&&(stats?.needsTarget?' · Cần thêm bài ở mức mục tiêu':
      stats?.signal==='strong'&&(level==='solid'||level==='master')?' · Điểm mạnh':
      stats?.signal==='weak'&&(level==='help'||level==='growing')?' · Cần ưu tiên':null)}</span>
   <ChevronDown size={15} aria-hidden/>
  </summary>
  <div className="topic-evidence">
   {raised&&<p>{raised.achievement==='solid'||raised.achievement==='master'?
     'Con đã đạt mức '+targetLabels[raised.from]+'. ':''}Lớp chuyển từ mức {targetLabels[raised.from]} lên {targetLabels[topic.body.target]} từ tuần sau ngày {raised.date.split('-').reverse().join('/')}.</p>}
   {review?<><strong>{adjusted?'Gia sư điều chỉnh':'Gia sư nhận xét'}</strong>
    {review.body.mark!=null&&<p>{marks[review.body.mark]} ({review.body.mark}/100)</p>}
    <p>{review.body.reason}</p>
    {adjusted&&stats?.level&&<p>Đánh giá tự động · {levels[stats.level]}</p>}
   </>:<p>{guides[level]}</p>}
   {topic.body.taught&&<p>{stats?.count?
    <>Đúng {stats.solved}/{stats.count} bài{stats.advanced>0&&<> · Đúng {stats.passed}/{stats.advanced} bài nâng cao</>}</>:
    'Chưa có kết quả bài luyện'} · Mục tiêu {targetLabels[topic.body.target]}</p>}
  </div>
 </details>;
}

function byClass(entries:ProgressEntry[],assessment?:LearningAssessment){
 const rooms=new Map<string,{name:string;count:number;groups:Map<string,TopicRow[]>}>();
 const reviews=new Map(entries.filter(e=>e.kind==='assessment').map(e=>[e.class_id+':'+e.ref,e]));
 for(const topic of entries){
  if(topic.kind!=='topic')continue;
  const key=topic.class_id+':'+topic.ref;
  const current=reviews.get(key);
  const review=topic.body.taught&&current?.body.topic_revision===topic.revision?current:undefined;
  const stats=topic.body.taught?assessment?.topics[key]:undefined;
  const level=topic.body.taught?review?.body.level??stats?.level??'unknown':'new';
  const room=rooms.get(topic.class_id)??{name:topic.class_name,count:0,groups:new Map<string,TopicRow[]>()};
  const group=groupByCode.get(topic.ref)??'Kiến thức khác';
  const rows=room.groups.get(group)??[];
  rows.push({topic,stats,review,level});
  room.groups.set(group,rows);
  room.count++;
  rooms.set(topic.class_id,room);
 }
 return rooms;
}

export function ParentProgress({entries,assessment,forecastView}:{forecastView?:boolean;entries:ProgressEntry[];assessment?:LearningAssessment}){
 const shown=entries.filter(x=>x.published);
 const exams=shown.filter((e):e is ExamEntry=>e.kind==='exam'&&!(forecastView&&assessment?.examRefs?.includes(e.class_id+':'+e.ref)));
 const rooms=byClass(shown,assessment);
 return <>
  {rooms.size>0?<p className="topic-caption">{assessment?'Kết quả 8 tuần qua':'Chọn chủ đề để xem nhận xét của gia sư.'}</p>
   :<p className="text-sm">Gia sư chưa công bố danh sách kiến thức của lớp.</p>}
  {Array.from(rooms,([id,room])=><div className="topic-room" key={id}>
   <h3>{room.name}</h3>
   <div className="topic-groups">
    {Array.from(room.groups,([group,rows])=>{
     const solid=rows.filter(r=>r.level==='master'||r.level==='solid').length;
     return <details key={group} className="topic-group" open={room.count<=6}>
      <summary><strong>{group}</strong><span>{rows.length} mục{solid>0&&' · '+solid+' đã vững'}</span><ChevronDown size={16} aria-hidden/></summary>
      {rows.map(row=><TopicItem key={row.topic.ref} row={row}/>)}
     </details>;
    })}
   </div>
  </div>)}
  {exams.length>0&&<details className="topic-method">
   <summary>Mục tiêu thi</summary>
   <p>Điểm tham khảo dựa trên các chủ đề gia sư đã xác nhận ở đúng mức yêu cầu của đề. Kết quả thi thực tế có thể khác.</p>
   {exams.map(e=><ExamSummary key={e.class_id+e.ref} entry={e}/>)}
  </details>}
 </>;
}
