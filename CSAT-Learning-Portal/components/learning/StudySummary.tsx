'use client';
import {CircleCheck,Clock3,TriangleAlert,TrendingDown,TrendingUp} from 'lucide-react';
import {useLessonContests} from './ContestHistory';
import {classProgramLabel} from '@/lib/class-programs';
import type {StudyReport,StudyRoom} from '@/lib/study-report';
import type {ParentLearningData} from '@/lib/parent-learning';

import type {growthSummary} from './GrowthReport';

type Metrics={name:string;values:string[]}[];
function metricRows(metrics:Metrics){
 return metrics.map(m=><tr className="border-b" key={m.name}>
   <th scope="row" className="py-3 pr-2 text-left font-normal">{m.name}</th>
   {m.values.map((x,i)=><td key={i} className="text-center font-semibold tabular-nums">{x}</td>)}
 </tr>);
}

export function StudySummary({fallback,summary}:{fallback:StudyReport[];summary?:ReturnType<typeof growthSummary>}){

 const {study,loading,failed,partial}=useLessonContests();
 const report=study?.[0]??fallback[0];
 const warning=!!report&&summary?.room===report.room&&!!summary.alerts.length;
 const quick=report?.quick.filter(x=>x.tone!=='good'||!warning)??[];
 const guidance=quick[0]?.tone==='good'?quick.slice(-1):quick;
 const topics=report&&summary?[{name:'Chủ đề đã nắm vững',values:report.windows.map(([,end])=>
   summary.topics.find(p=>p.end===end)?.counts[report.room]??'—')}]:[];
 return <>
  <section className="parent-card" id="insights">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 className="parent-section-title parent-section-title--blue">Đánh giá nhanh</h2>
   </div>
   <p className="topic-caption">28 ngày gần đây{report&&' · '+report.name}</p>
   <div className="mt-3 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
    {quick.map(x=>{
     const Icon=x.tone==='good'?CircleCheck:x.tone==='watch'?TriangleAlert:Clock3;
     const badge=x.tone==='good'?'bg-emerald-100 text-emerald-900':x.tone==='watch'?'bg-amber-100 text-amber-950':'bg-blue-100 text-blue-900';
     return <article key={x.code} data-study-tag={x.code} className="rounded-2xl border bg-card p-4">
      <span className={'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold '+badge}><Icon size={15} aria-hidden/>{x.tag}</span>
      <strong className="mt-3 block leading-6">{x.title}</strong>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{x.proof}</p>
     </article>;
    })}
   </div>
   {!quick.length&&<p className="mt-2" role="status">{loading?'Đang đối chiếu kết quả…':'Chưa đủ căn cứ để phân loại. Xem nhận xét của gia sư bên dưới.'}</p>}
   {(failed||partial)&&<p className="mt-2 text-sm">Kết quả OJ chưa đầy đủ. Tạm ẩn đánh giá bài tập và thứ hạng.</p>}
  </section>
  {!!quick.length&&<section id="family-support" className="parent-card space-y-3">
   <h2 className="parent-section-title parent-section-title--mint">Gợi ý cho gia đình</h2>
   {guidance.map(x=><p key={x.code} className="leading-7">{guidance.length>1&&<b>{x.tag} · </b>}{x.tip}</p>)}
  </section>}
  <section id="growth" className="parent-card space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 className="parent-section-title parent-section-title--blue">Tiến bộ của con</h2>
   </div>
   {report&&<p className="text-sm text-muted-foreground">{report.name} · So sánh với tháng trước</p>}
   {report?.changes.map((x,i)=>{
    const better=report.directions[i],Icon=better?TrendingUp:TrendingDown;
    return <p key={x} className="flex flex-wrap items-center gap-2 rounded-xl border p-3">
     <span className={'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold '+(better?'bg-emerald-100 text-emerald-900':'bg-amber-100 text-amber-950')}>
      <Icon size={16} aria-hidden/>{better?'Tiến bộ':'Giảm sút'}
     </span>
     <span className="min-w-0 flex-1 basis-56 leading-6">{x}</span>
    </p>;
   })}
   {report?<table className="w-full table-fixed text-sm">
    <thead><tr className="border-b"><th scope="col" className="w-[44%] py-3 text-left">Chỉ số</th>
     {report.windows.map(([start,end])=><th scope="col" key={start} className="text-center">01–{end.slice(-2)}/{start.slice(5,7)}</th>)}
    </tr></thead>
    <tbody>{metricRows([...report.numbers,...report.extraNumbers,...topics,...report.classMetrics])}</tbody>
   </table>:<p>Chưa có dữ liệu lớp học.</p>}
   {warning&&<details id="growth-alerts" className="growth-more">
    <summary>Cảnh báo cần theo dõi</summary>
    {summary?.alerts.map(a=><p key={a.kind}><strong>{a.title}</strong> · {a.evidence}</p>)}
   </details>}
   <p className="text-xs leading-5 text-muted-foreground">Dấu — cho biết chưa đủ dữ liệu. {report&&'Mỗi tỷ lệ theo lớp cần ít nhất 4 lần ghi nhận trong kỳ.'}
   {!!report?.extraNumbers.length&&' Các chỉ số bổ sung được tính trung bình theo buổi hoặc đợt bài có dữ liệu.'}
   {report&&report.numbers.length>4&&' Hạng càng nhỏ càng cao. Trong ngoặc là số contest có hạng trên tổng số contest trên lớp.'}</p>
  </section>
 </>;
}

export function StudyPath({rooms,entries}:{rooms:StudyRoom[];entries:ParentLearningData['directions']}){
 return <section id="development" className="parent-card space-y-5">
  <h2 className="parent-section-title parent-section-title--mint">Định hướng của lớp</h2>
  {rooms.map(r=>{
   const desc=entries?.find(item=>item.classes.includes(r.name))?.description;
   return <article key={r.room} className="space-y-3 [overflow-wrap:anywhere]">
    <h3 className="font-bold">{r.name} · {classProgramLabel(r.code,'Chưa xác nhận chương trình')}</h3>
    {desc&&<p className="whitespace-pre-wrap leading-7">{desc}</p>}
    {r.review&&<p className="font-semibold text-primary">Lớp đang ôn tập cuối khóa.</p>}
   </article>;
  })}
 </section>
}
