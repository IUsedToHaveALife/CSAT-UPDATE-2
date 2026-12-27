import {ClassPicker} from './FamilyGuard';
import {StudyPath,StudySummary} from './StudySummary';
import {studyReport} from '@/lib/study-report';
import {examples,studyExample} from '@/lib/study-examples';
import {paceLabel,percentage,type Pace} from '@/lib/course-progress';
import demo from '@/lib/study-demo.json';
import './parent-portal.css';

function sampleReport({room,contests,now}:ReturnType<typeof studyExample>){
 const attempts=contests.flatMap(c=>c.tasks.flatMap(t=>t.first==null?[]:[{
   contest_id:c.id,problem_id:t.id,official:true,status:'available',
   submitted_at:new Date(t.first).toISOString(),score:t.score,max_score:t.max
 }]));
 return studyReport(room,contests,now,false,attempts);
}

export function StudyDemo({index,selected}:{index:number;selected?:string}){
 const k=examples[index]?index:0;
 const [name,scenario,n]=examples[k];
 const second=k===0&&selected==='demo-2';
 const snapshot=demo.snapshots[second?examples[1][2]:n];
 const {done,review,exempt,percent}=snapshot;
 const example=studyExample(second?1:k),{room,contests}=example;
 room.review=review;
 const rooms=[{id:'demo',name:name+' · A1'},{id:'demo-2',name:name+' · Luyện thi chuyên Tin'}];
 if(second){
   room.name=rooms[1].name;
   room.code='B';
   room.room=rooms[1].id;
   for(const c of contests)c.room=room.room;
 }
 return <div className="parent-portal"><main className="parent-report mx-auto max-w-4xl p-3 md:p-6">
  <section className="parent-card space-y-3">
   <a href="/parents" className="text-sm font-semibold text-primary">← Về cổng phụ huynh</a>
   <h1 className="text-2xl font-bold">Hồ sơ minh họa · {name}</h1>
   {k===0&&<ClassPicker rooms={rooms} current={room.room}/>}
   <p className="text-sm">Dữ liệu giả ngày 25/12/2026 · Chọn tình huống để xem kết quả.</p>
   <nav className="flex items-center justify-between gap-2 text-sm font-semibold text-primary" aria-label="Chuyển hồ sơ mẫu">
    <a className="rounded-lg border p-2" href={'/parents?demo='+(k+examples.length-1)%examples.length}>← Trước</a>
    <span>{k+1} / {examples.length}</span>
    <a className="rounded-lg border p-2" href={'/parents?demo='+(k+1)%examples.length}>Tiếp →</a>
   </nav>
   <details>
    <summary className="cursor-pointer rounded-xl bg-muted p-3 font-semibold">Chọn hồ sơ · {scenario}</summary>
    <div className="mt-2 grid max-h-72 gap-2 overflow-y-auto text-sm sm:grid-cols-2">{examples.map(([child,label],i)=>
     <a key={child} href={'/parents?demo='+i} aria-current={i===k?'page':undefined}
      className="rounded-xl border p-3 hover:border-blue-600 aria-[current=page]:bg-blue-600 aria-[current=page]:!text-white"><b>{child}</b> · {label}</a>)}</div>
   </details>
  </section>
  <StudySummary fallback={[sampleReport(example)]}/>
  <section id="roadmap" className="parent-card space-y-3">
   <h2 className="parent-section-title">Tiến độ chương trình lớp {room.name} · {percentage(percent)}</h2>
   <progress className="h-2 w-full accent-primary" value={percent} max={100}/>
   <p>{paceLabel(snapshot as Pace)}{exempt>0&&' · Theo lộ trình đã điều chỉnh'}</p>
   <details><summary className="cursor-pointer text-sm font-semibold">Kiểm tra số liệu mẫu</summary>
    <p>Đã xong {done} buổi mẫu · Miễn {exempt} · Còn {25-exempt-done} · Đã học {room.lessons.length} buổi thực tế.</p>
    <p>Mỗi contest có 4 bài bắt buộc.</p>
    {room.lessons.map(l=>{
     const [c,h]=contests.filter(x=>x.sessionId===l.id);
     const submitted=h?.tasks.filter(t=>t.tries);
     return <p key={l.id} className="border-t py-2 text-sm">{l.date.split('-').reverse().join('/')} · {c?
      'Trên lớp nộp '+c.tasks.filter(t=>t.tries).length+'/4, đúng '+c.tasks.filter(t=>t.score).length+'/4 · Hạng '+
      (c.rank&&c.classSize!>1?c.rank+'/'+c.classSize:'—')+' · BTVN nộp '+submitted.length+'/4, đúng '+submitted.filter(t=>t.score).length+'/4'+
      (submitted.length&&submitted.every(t=>t.first!>=h.due-86400000)?' sát hạn':'')+(l.distracted?' · Mất tập trung':''):'Nghỉ không phép'}</p>
    })}
   </details>
  </section>
  <StudyPath rooms={[room]} entries={[]}/>
 </main></div>
}
