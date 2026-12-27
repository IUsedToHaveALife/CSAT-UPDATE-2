import {paceLabel,percentage} from '@/lib/course-progress';
import { ContestHistory } from './ContestHistory';
import { ParentOJProvider, ParentOJActiveDays } from '@/components/oj/ParentOJPanel';
import { BookOpen } from 'lucide-react';
import { weekLabel } from '@/lib/class-week';
import { ParentTutors } from '@/components/tutors/ParentTutors';
import Link from 'next/link';
import { effectiveStages } from '@/lib/curriculum';
import { ReviewContent } from '@/components/reviews/ReviewContent';
import './parent-assessment.css';
import './family.css';
import type { ParentLearningData } from '@/lib/parent-learning';
import { getReviewTag, reviewPeriodLabel } from '@/lib/student-reviews';
import { FamilyRefresh } from './FamilyRefresh';
import { FamilySupport } from './FamilySupport';
import { ParentProgress, ParentInsights,PeerInsight } from './ParentProgress';
import { ParentAttendance } from './ParentAttendance';
import {TuitionPanel} from './TuitionPanel';
import {growthSummary} from './GrowthReport';
import {StudySummary,StudyPath} from './StudySummary';
import {studyReport} from '@/lib/study-report';
import { ExamGoals } from './ExamGoals';
import { ParentContact } from '@/app/parents/portal-actions';
import { ParentShell } from './ParentShell';

import { ParentDevelopment } from './ParentDevelopment';
import { parentRoadmapLinks } from '@/lib/parent-roadmap';

const money = (value:number|null) => value === null ? 'Chưa đủ dữ liệu' : new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(value);
const card='parent-card';
import {ChildPicker,ClassPicker} from './FamilyGuard';
export function ParentPortalView({portal,localUpdate=false}:{portal:ParentLearningData;localUpdate?:boolean}){
 if(!portal.student)return null;
 const {student,roomId,roomOptions}=portal;
 const original=portal.progress?.assessment;
 const assessment=original?.shadow?{...original,...original.shadow}:original;
 const goals=assessment?.exams;
 const local=localUpdate;
 const hasDevelopment=portal.study?.some(r=>r.route.length)|| (portal.directions ? !!portal.directions.length : !local||portal.plans.some(plan=>plan.kind==='class'&&['basic','advanced'].includes(plan.body.program??'')));
 const initials=student.name.split(' (')[0].trim().split(/\s+/).slice(-2).map(x=>x[0]).join('');
 const colorIndex=portal.students?.findIndex(c=>c.student_id===student.student_id)??0;
 const query=(page:number)=>'/parents?'+new URLSearchParams({student:student.student_id,month:portal.month,page:String(page),...(roomId?{room:roomId}:{})}).toString()+'#reviews';
 const totals=portal.invoices.reduce((s,p)=>({amount:s.amount+Number(p.amount),received:s.received+Number(p.amount)-Number(p.balance),owed:s.owed+Math.max(0,Number(p.balance)),credit:s.credit+Math.max(0,-Number(p.balance))}),{amount:0,received:0,owed:0,credit:0});
 return <ParentOJProvider key={student.student_id+portal.month} studentId={student.student_id}><ParentShell hasDevelopment={hasDevelopment} hasGrowth={local} hasExams={!!goals?.length}>
   {portal.students?.length>1&&<ChildPicker current={student.student_id} list={portal.students} month={portal.month}/>}
   {local?<h1 className="sr-only">CSAT UPDATE 2 · Hồ sơ học tập của {student.name}</h1>:
     <header id="overview" className="parent-welcome"><h1>Hành trình học tập của con.</h1></header>}
   <section id={local?"overview":undefined} className={local?"parent-profile update-profile"+(colorIndex%2===1?" update-green":""):"parent-profile"} aria-label="Thông tin học sinh">
    <div className="parent-profile-main">
     <div className="parent-avatar" aria-hidden="true">{local?initials:<BookOpen size={30} strokeWidth={2}/>}</div>
     <div className="min-w-0">
       {local&&<Link className="update-label underline" href="/parents?demo=0">Xem các hồ sơ minh họa →</Link>}
       <h2>{student.name}</h2>
       {roomId&&roomOptions&&roomOptions.length>1?<ClassPicker current={roomId} rooms={roomOptions} month={portal.month}/>:<div className="parent-chips">{portal.enrolledClasses.map(c=><span key={c.class_id}>{c.classes?.name}</span>)}</div>}
     </div>
    </div>
    <ParentOJActiveDays accountWide={(roomOptions?.length??0)>1}/>
    {local&&!!goals?.length&&<div className="update-goal-links">{goals.map(g=>
      <a key={g.goal.ref} href={'#goal-'+g.goal.ref}>
        <span>{g.goal.format==='specialized'?'Thi chuyên Tin':'Thi HSG tỉnh'}</span>
        <strong>{g.score===null?'Chưa đủ dữ liệu':g.score.toLocaleString('vi-VN')+'/'+g.max}</strong>
        <span>{g.level==='Tiệm cận'?'Gần mục tiêu':g.level} →</span>
      </a>)}</div>}
   </section>
   <ContestHistory room={roomId} key={student.student_id+portal.month+roomId} student={student.student_id}>
   {local?<StudySummary summary={growthSummary(portal.growthPeriods,assessment?.family?.growth)} fallback={(portal.study??[]).map(r=>studyReport(r,[],Date.now()))}/>:<ParentInsights assessment={assessment}/>}
   {(assessment?.family||portal.tuition)&&<FamilyRefresh/>}
   {!local&&assessment?.family&&<FamilySupport info={assessment.family}/>}
   <section id="roadmap" className={card}>
    <h2 className="parent-section-title parent-section-title--lime">Kiến thức của con</h2>
    {portal.progressUnavailable
      ? <p role="status">Chưa tải được đánh giá chủ đề và buổi tiếp theo. Hãy tải lại trang.</p>
      : <ParentProgress entries={portal.progress?.entries??[]} assessment={assessment} forecastView={!!goals}/>}
    {portal.courses?.map(c=>!c.closed&&c.tracking&&c.tracking.percent!=null&&
     <div key={c.id} className="mt-4 border-t pt-4 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong>Tiến độ chương trình lớp · {c.name}</strong>
       <strong>{percentage(c.tracking.percent)}</strong></div>
      <progress className="my-2 block h-2 w-full accent-primary" aria-label={'Tiến độ lớp '+c.name} max={100} value={c.tracking.percent}/>
      <p>{paceLabel(c.tracking)}{c.tracking.adjusted&&' · Theo lộ trình đã điều chỉnh'}</p>
     </div>)}
    {local&&assessment?.peer?.notes.length?<PeerInsight peer={assessment.peer}/>:null}
    {!!goals?.length&&<ExamGoals items={goals}/>}
    {portal.plans.some(p=>p.kind==='student' && p.published_at) && <details className="topic-library">
      <summary>Mục tiêu cá nhân đã công bố trước đây</summary>
    {portal.plans.filter(p=>p.kind==='student' && p.published_at).map(p=><article key={p.class_id} className="mt-6 space-y-3 rounded-xl bg-accent p-5"><h3 className="font-bold">{p.class_name} · {new Date(p.published_at).toLocaleDateString('vi-VN')}</h3><p className="whitespace-pre-wrap text-sm leading-7">{p.body.goal}</p><div className="flex flex-wrap gap-2">{p.body.focus_tags.map(id=><span className="rounded-lg border bg-card p-2 text-xs" key={id}>{getReviewTag(id)?.label || id}</span>)}</div>{p.body.next_step && <p className="whitespace-pre-wrap text-sm leading-7"><strong>Bước tiếp theo: </strong>{p.body.next_step}</p>}</article>)}
    </details>}
    {portal.plans.filter(p=>p.kind==='class'&&p.published_at).map(p=>{
      const stages=effectiveStages(p.template,p.body);
      if(!stages.length)return p.body.content || p.body.goal ? <details key={p.class_id} className="mt-4 space-y-2 text-sm">
        <summary>Kế hoạch đã công bố · {p.class_name}</summary>
        <p className="whitespace-pre-wrap">{p.body.content}</p>
        {p.body.goal&&<p>{p.body.goal}</p>}
      </details> : null;
      const {articleLinks,practiceLinks}=parentRoadmapLinks(p,{student:student.student_id,classId:p.class_id,month:portal.month,page:portal.reviewPage});
      return <details className="topic-library" key={p.class_id}>
        <summary>Tài liệu và bài luyện · {p.class_name}</summary>
        {stages.map(stage=><section key={stage.id??stage.originalIndex}>
          <h3 className="font-bold mt-4">{stage.title}</h3>
          {stage.description&&<p>{stage.description}</p>}
          {stage.lessons.map(({title,code,description},index)=><div key={code??index} className="topic-resource">
            <div><strong>{code&&code+' · '}{title}</strong>{description&&<p>{description}</p>}</div>
            {code&&articleLinks[code]&&<Link className="parent-read-topic" prefetch={false} href={articleLinks[code]}>Xem chuyên đề</Link>}
            {code&&practiceLinks[code]&&<a className="parent-practice-link" href={practiceLinks[code]} target="_blank" rel="noopener noreferrer">Luyện bài</a>}
          </div>)}
        </section>)}
      </details>;
    })}
   </section>
   <section id="reviews" className={card}><h2 className="parent-section-title parent-section-title--blue mb-4">Nhận xét của gia sư</h2>
    <div className="space-y-4">{portal.reviews.map(r=><article key={r.review_id} id={'review-'+r.review_id} className="rounded-xl border p-5"><div className="mb-4 flex flex-wrap justify-between gap-3"><strong>{r.classes?.name} · {reviewPeriodLabel(r)}</strong><span className="text-xs text-muted-foreground">Gia sư: {r.tutors?.name || 'Chưa cập nhật'}</span></div><ReviewContent review={r}/></article>)}</div>
    {!portal.reviews.length && <p className="rounded-lg border border-dashed p-5 text-sm">Chưa có nhận xét.</p>}
    <div className="mt-5 flex flex-wrap gap-3 print:hidden">{portal.reviewPage>0 && <Link className="csat-btn text-xs" href={query(portal.reviewPage-1)}>Mới hơn</Link>}{(portal.reviewPage+1)*12<portal.reviewCount && <Link className="csat-btn text-xs" href={query(portal.reviewPage+1)}>Nhận xét trước đó</Link>}</div>
   </section>

   <section id="attendance" className={card}><div className="mb-5 flex flex-wrap items-end justify-between gap-4"><h2 className="parent-section-title parent-section-title--blue">Buổi học{portal.studyMonths?.length?' · Tháng '+Number(portal.month.slice(5))+'/'+portal.month.slice(0,4):''}</h2>
    {(portal.studyMonths?.length??0)>1&&<form className="flex flex-wrap items-end gap-2 print:hidden" action="/parents#attendance">
     {roomId&&<input type="hidden" name="room" value={roomId}/>}
     <input type="hidden" name="student" value={student.student_id}/>
     <label className="text-xs">Chọn tháng
      <select key={portal.month} name="month" defaultValue={portal.month} className="mt-2 block min-h-11 rounded-lg border bg-background px-3 text-sm">
       {portal.studyMonths?.map(m=><option key={m} value={m}>Tháng {Number(m.slice(5))}/{m.slice(0,4)}</option>)}
      </select>
     </label>
     <button className="csat-btn text-sm" type="submit">Xem buổi học</button></form>}</div>
    <ParentAttendance sessions={portal.attendance} periods={portal.growthPeriods} upcoming={portal.progress?.next_lesson}/>
   </section>
   </ContestHistory>
   <div id="services" className="parent-services">
   {portal.contact?.url?.startsWith('https://') && <section className={card}>
    <h2 className="parent-section-title mb-3">Liên hệ trung tâm</h2>
    <ParentContact name={student.name} label={portal.contact.label} url={portal.contact.url}/>
   </section>}
   <section id="contact" className={card}><h2 className="parent-section-title parent-section-title--lime mb-3">Gia sư</h2>{portal.roomId && <p className="mb-3 text-sm">Lịch cố định · {weekLabel(portal.fixedWeek)}</p>}{portal.tutors.length ? <ParentTutors tutors={portal.tutors}/> : <p className="text-sm text-muted-foreground">Thông tin gia sư sẽ được cập nhật.</p>}</section>
   {local&&portal.tuition?<TuitionPanel single accounts={[{student_id:student.student_id,name:student.name,tuition:portal.tuition}]}/>:
   <section id="tuition" className={card}><h2 className="parent-section-title parent-section-title--mint">Học phí</h2><p className="my-4 text-sm leading-7 text-muted-foreground">Khoản tạm tính chưa phải học phí đã chốt.</p>
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">{[['Đã chốt',totals.amount],['Đã ghi nhận thanh toán (ròng)',totals.received],['Còn phải đóng',totals.owed],['Dư / cần hoàn',totals.credit]].map(([label,value])=><div key={label} className="rounded-xl border bg-accent/40 p-4"><p className="text-xs">{label}</p><strong className="mt-2 block text-lg">{money(portal.invoices.length?Number(value):null)}</strong></div>)}</div>
    <h3 className="mb-3 font-bold">Các kỳ đã chốt</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b"><th className="p-3">Kỳ / lớp</th><th className="p-3">Học phí đã chốt</th><th className="p-3">Đã thanh toán (ròng)</th><th className="p-3">Số dư</th></tr></thead><tbody>{portal.invoices.map(p=><tr className="border-b" key={p.payment_id}><td className="p-3">{p.period}<span className="block text-xs text-muted-foreground">{p.class_name || 'Chưa có liên kết lớp'}</span></td><td className="p-3">{money(p.amount)}</td><td className="p-3">{money(Number(p.amount)-Number(p.balance))}</td><td className="p-3">{Number(p.balance)<0?'Dư / cần hoàn: ':Number(p.balance)>0?'Còn phải đóng: ':'Đã đủ: '}{money(Math.abs(Number(p.balance)))}</td></tr>)}</tbody></table></div>
    {!portal.invoices.length && <p className="my-4 text-sm text-muted-foreground">Chưa có kỳ học phí đã chốt.</p>}
    <h3 className="mb-3 mt-6 font-bold">Tạm tính · Chưa chốt</h3><div className="space-y-3">{portal.provisional.map((p,i)=><div key={i} className="flex flex-wrap justify-between gap-3 rounded-xl border border-dashed p-4"><div><strong className="text-sm">{p.class_name} · {p.month}</strong><p className="mt-2 text-xs text-muted-foreground">{p.unknown>0?p.unknown+' buổi còn thiếu điểm danh hoặc học phí; số tiền dưới đây chưa đầy đủ.':'Theo buổi học và mức phí đã ghi nhận; chờ đối chiếu.'}</p></div><span className="font-bold">{money(p.amount)}</span></div>)}</div>{!portal.provisional.length && <p className="text-sm text-muted-foreground">Chưa có khoản tạm tính từ các buổi đã diễn ra.</p>}
   </section>}
   {hasDevelopment&&(portal.study?.some(r=>r.route.length)?<StudyPath rooms={portal.study} entries={portal.directions}/>:<ParentDevelopment plans={portal.plans} entries={portal.directions}/>)}
   </div>

 </ParentShell></ParentOJProvider>;
}
