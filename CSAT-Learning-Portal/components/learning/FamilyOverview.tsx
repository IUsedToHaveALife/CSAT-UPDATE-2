import {ArrowRight,CalendarDays,CheckCheck,MessageSquareText,NotebookPen} from 'lucide-react';
import {tuitionMessages} from '@/lib/tuition';
import {ParentShell} from './ParentShell';
import {createHash} from 'node:crypto';
import {homeworkLabel,type FamilyData,type Notice} from '@/lib/family-board';
import {FamilyDashboard,type Panel} from './FamilyDashboard';
import {FamilyRefresh} from './FamilyRefresh';
import './family.css';

const key=(...parts:unknown[])=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const datetime=(d:number)=>new Date(d).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
export function FamilyOverview({family,homework,panel,monthView,local}:{
 local:boolean;
 family:FamilyData;homework:(Awaited<ReturnType<typeof import('@/lib/companion-local').liveHomework>>|null)[];panel?:Panel;monthView:boolean;
}){
 const notices:Notice[]=[];
 const children=family.children.map((child,i)=>{
   const sid=child.student_id,href='/parents?student='+sid;
   const name=family.children.some((other,j)=>i!==j&&other.name===child.name)?child.name+' · '+(i+1):child.name;
   for(const e of child.events){
     const review=e.kind==='review',time=Date.parse(e.at);
     const day=new Date(time+25200000).toISOString().slice(0,10);
     const reason=e.period==='excused'?' có phép':e.period==='unexcused'?' không phép':'';
     notices.push({key:key(sid,e.kind,e.id,time,e.period),kind:e.kind,child:name,time,
       title:review?'Có nhận xét mới':'Nghỉ học'+reason,
       detail:e.name+' · '+datetime(time),
       href:review?href+'&page='+Math.floor((e.position??0)/12)+'#review-'+e.id:href+'&month='+day.slice(0,7)+'#attendance'});
   }
   const study=href+(local&&homework[i]?.room?'&room='+encodeURIComponent(homework[i].room):'');
   for(const alert of homework[i]?.alerts??[]){
     notices.push({key:key(sid,alert.kind,alert.evidence),kind:'growth',child:name,
       time:Date.parse(family.today+'T00:00:00+07:00'),title:alert.title,detail:alert.evidence,href:local?study+'#growth':href+'#growth-alerts'});
   }
   for(const r of homework[i]?.reminders??[]){
     notices.push({key:key(sid,r.batch,r.start,r.due,r.missed,r.toFix,r.overdue),kind:'homework',child:name,
       time:r.overdue?r.due:r.start,title:homeworkLabel(r.missed.length,r.toFix),
       detail:'Bài '+r.missed.join(', ')+' · '+(r.overdue?'Đã quá hạn từ ':'Hạn ')+datetime(r.due),
       href:local?study+'&month='+r.month+'#attendance':href+'#family-support'});
   }
   return {...child,name};
 });
 const accounts=children.flatMap(c=>c.tuition?[{student_id:c.student_id,name:c.name,tuition:c.tuition}]:[]);
 for(const m of tuitionMessages(accounts))notices.push({kind:'tuition',child:'Học phí',key:key('tuition',m.id),
   time:m.time,title:m.title,detail:m.detail,href:'/parents?panel=fees#family-fees'});
 notices.sort((a,b)=>b.time-a.time);
 return <ParentShell navigationEnabled={false}><div className="family-home">
   <div className="family-intro"><div>{process.env.CSAT_QA_FAMILY==='1'&&<small>GIA ĐÌNH MẪU</small>}<h1>Các con của tôi</h1></div>
     <span>Tháng {family.month.split('-').reverse().join('/')}</span></div>
   <FamilyRefresh/>
   <FamilyDashboard board={{...family,children}} notices={notices} initial={panel} monthView={monthView}
     missing={children.filter((c,i)=>c.oj&&!homework[i]).map(c=>c.name)}/>
   <div className="family-grid">{children.map((c,i)=>{
     const next=c.upcoming, att=c.attendance, work=homework[i];
     const initials=c.name.split(' (')[0].split(/\s+/).slice(-2).map(x=>x[0]).join('');
     const query=new URLSearchParams({student:c.student_id});
     return <a key={c.student_id} className="family-child" href={'/parents?'+query}>
       <div className="family-name"><b aria-hidden>{initials}</b><div><h2>{c.name}</h2><p>{c.classes.join(' · ')||'Chưa có lớp đang học'}</p></div></div>
       <div className="family-next"><CalendarDays size={21}/><div>Buổi học tiếp theo<strong>{next?next.time.slice(0,5)+' · '+next.date.split('-').reverse().join('/'):'Chưa có lịch mới'}</strong>{next&&(c.classes.length!==1||c.classes[0]!==next.name)&&<span>{next.name}</span>}</div></div>
       <div className="family-line"><CheckCheck size={18}/><span>Đã học tháng này</span><strong>{att.total?att.present+'/'+att.total+' buổi':'Chưa có buổi học'}</strong></div>
       <div className="family-line"><NotebookPen size={18}/><span>Bài tập về nhà</span><strong>{!c.oj?'Chưa liên kết CSATOJ':!work?'Chưa có dữ liệu mới':work.uncertain?'Đang cập nhật':!work.total?'Không có bài còn hạn':homeworkLabel(work.left,work.retry)}</strong></div>
       <div className="family-review"><div><MessageSquareText size={17}/>Nhận xét{c.review?.month&&' · '+c.review.month.split('-').reverse().join('/')}</div>
       <p>{c.review?.summary|| (c.review?'Mở hồ sơ để đọc nhận xét.':'Chưa có nhận xét.')}</p></div>
       <div className="family-open">Xem hồ sơ <ArrowRight size={18}/></div>
     </a>;
   })}</div>
 </div></ParentShell>;
}
