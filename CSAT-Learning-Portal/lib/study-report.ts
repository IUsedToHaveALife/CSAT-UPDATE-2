import type {Contest} from './contest-feedback';

type Lesson={id:string;date:string;present:boolean;everyone:boolean;distracted?:boolean};
export type StudyRoom={room:string;name:string;course:string|null;code:string;today:string;review:boolean;
 route:{state:'new'|'started'|'done';module:string;num:number;title:string;goals:string[];last:string|null}[];lessons:Lesson[]};
const day=86400000;
const date=(ms:number)=>new Date(ms).toISOString().slice(0,10);
const mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
const ratio=(a:number[])=>a.length>=4?mean(a):null;
const pct=(n:number)=>Math.round(100*n)+'%';
const rankText=(n:number)=>n.toFixed(1).replace('.',',');
// Labels are selected by evidence and priority, never at random.
// The short tag names the pattern. The sentence and figures explain it.
const labels={
 absence:['Nghỉ nhiều','Con thường xuyên nghỉ học không phép.','Gia đình chú ý nhắc con đi học đầy đủ.'],
 missing:['Bỏ bài về nhà','Con thường xuyên bỏ bài tập về nhà.','Gia đình nhắc con làm bài tập sau mỗi buổi học.'],
 partial:['Hay bỏ sót bài','Con thường chỉ nộp một phần bài tập về nhà.','Gia đình nhắc con kiểm tra danh sách bài cần nộp trước hạn.'],
 gaps:['Làm bài ngắt quãng','Con có những đợt nộp đủ bài xen với những đợt không nộp bài nào.','Gia đình giúp con giữ lịch làm bài đều sau mỗi buổi học.'],
 low:['Dưới mục tiêu','Con thường làm được ít bài hơn yêu cầu của lớp.','Gia đình nhắc con ôn lại bài và trao đổi với gia sư nếu con còn gặp khó khăn.'],
 blank:['Ít nộp bài trên lớp','Con có mặt nhưng thường không nộp bài trong giờ.','Gia đình trao đổi với gia sư để biết con đang vướng ở đâu khi thực hành.'],
 uneven:['Kết quả không đều','Có buổi con đạt mục tiêu, có buổi con làm được chưa tới một nửa.','Gia đình nhắc con ôn lại nội dung của những buổi làm được ít bài.'],
 focus:['Mất tập trung','Con thường mất tập trung trong giờ học.','Gia đình chú ý nhắc con tập trung trong giờ học.'],
 retry:['Ít thử lại','Con hay dừng sau lần nộp sai đầu tiên trên lớp.','Gia đình nhắc con xem lỗi và thử sửa trước khi bỏ qua bài.'],
 stuck:['Cần hỗ trợ sửa lỗi','Con đã thử lại nhiều lần trên lớp nhưng vẫn còn bài chưa làm đúng.','Gia đình nhắc con đánh dấu những bài đã thử nhiều lần để nhờ gia sư hỗ trợ.'],
 homeworkErrors:['Cần sửa bài ở nhà','Con nộp gần đủ bài về nhà nhưng nhiều bài chưa đạt trọn điểm khi đến hạn.','Gia đình nhắc con dành thời gian sửa các bài chưa đúng trước hạn nộp.'],
 rush:['Sát hạn','Con hay dồn bài tập vào sát hạn nộp.','Gia đình nhắc con chia bài ra làm trong tuần.'],
 clustered:['Dồn bài theo ngày','Con thường nộp bài của nhiều đợt vào cùng một vài ngày.','Gia đình nhắc con làm từng đợt sau khi được giao để tránh dồn bài.'],
 solution:['Dùng lời giải mẫu','Con thường dùng lời giải mẫu khi làm bài trên lớp.','Gia đình động viên con thử tự làm trước khi xem lời giải.'],
 hints:['Cần gợi ý','Con thường cần gợi ý khi làm bài trên lớp.','Gia đình khuyến khích con tự làm lại những bài đã được gợi ý.'],
 tutor:['Cần gia sư hỗ trợ','Con thường cần gia sư hướng dẫn khi làm bài trên lớp.','Gia đình nhắc con thử làm lại những bài gia sư đã hướng dẫn.'],
 good:['Học đều','Con học đều và đạt yêu cầu của lớp.','Gia đình có thể yên tâm và động viên con tiếp tục phát huy.'],
 independent:['Tự giải bài','Con thường tự giải đúng bài trên lớp.','Gia đình động viên con tiếp tục phát huy khả năng tự học.'],
 repaired:['Biết sửa lỗi','Con thường sửa được bài sau lần nộp sai trên lớp.','Gia đình ghi nhận sự kiên trì của con và động viên con tiếp tục phát huy.'],
 first:['Đúng ngay lần đầu','Con thường giải đúng ngay lần nộp đầu trên lớp.','Gia đình động viên con tiếp tục phát huy.'],
 leading:['Nhóm dẫn đầu','Con thường nằm trong nhóm đầu ở các contest trên lớp.','Gia đình có thể yên tâm và động viên con giữ phong độ.'],
 early:['Hoàn thành sớm','Con thường giải đúng toàn bộ bài tập về nhà trước hạn ít nhất một ngày.','Gia đình động viên con duy trì thói quen hoàn thành bài sớm.'],
 spread:['Chia đều bài tập','Con thường chia bài tập về nhà ra làm trong nhiều ngày.','Gia đình khích lệ con duy trì lịch học đều đặn.'],
 homeRepair:['Sửa bài ở nhà','Con thường sửa được bài tập về nhà từng làm sai trước hạn nộp.','Gia đình ghi nhận nỗ lực sửa bài của con và động viên con tiếp tục phát huy.'],
 steady:['Theo kịp lớp','Con đạt mục tiêu trên lớp trong phần lớn các buổi gần đây.','Gia đình động viên con tiếp tục phát huy.'],
 near:['Hay thiếu bài trên lớp','Con thường còn một phần bài tập trên lớp chưa làm đúng hoặc chưa nộp.','Gia đình nhắc con xem lại phần bài còn vướng sau buổi học.']
} as const;
type Label=keyof typeof labels;
type Quick={code:Label;tag:string;title:string;tip:string;proof:string;tone:'good'|'watch'|'note'};
const known=(x:number|null):x is number=>x!==null;
const vnDay=(ms:number)=>date(ms+7*3600000);
const fraction=(n:number,total:number)=>n+'/'+total;

// Compute one observation per session or homework deadline. Large contests
// cannot, by themselves, trigger a repeated-behaviour label.
function behavior(tasks:Contest['tasks'],due:number){
 const attempted=tasks.filter(t=>t.tries>0&&(t.first==null||t.first<=due));
 const solved=(t:typeof tasks[number])=>t.max>0&&t.score>=t.max&&(t.finished==null||t.finished<=due);
 const wins=attempted.filter(solved);
 const firstTry=attempted.filter(t=>t.tries===1||!solved(t)||t.wrong>0||t.finished!=null&&t.first!=null);
 const firstRight=(t:typeof tasks[number])=>solved(t)&&(t.tries===1||t.wrong===0&&t.first!=null&&t.first===t.finished);
 const errors=firstTry.filter(t=>!firstRight(t));
 const help=attempted.filter(t=>t.solo==='solo'||t.solo==='hint'||t.solo==='solution'||t.solo==='tutor');
 const times=attempted.map(t=>t.first).filter((x):x is number=>x!=null&&Number.isFinite(x));
 const dates=[...new Set(times.map(vnDay))];
 const recorded=help.length>=2&&help.length>=attempted.length*.75;
 return {
  attempted:attempted.length, accuracy:attempted.length?wins.length/attempted.length:null,
  first:firstTry.length>=2&&firstTry.length>=attempted.length*.75?firstTry.filter(firstRight).length/firstTry.length:null,
  repair:errors.length?errors.filter(solved).length/errors.length:null,
  stopped:errors.length?errors.filter(t=>t.tries===1).length/errors.length:null,
  stuck:errors.length?errors.filter(t=>!solved(t)&&t.tries>=3).length/errors.length:null,
  solo:recorded?help.filter(t=>t.solo==='solo'&&solved(t)).length/help.length:null,
  tutor:recorded?help.filter(t=>t.solo==='tutor').length/help.length:null,
  hints:recorded?help.filter(t=>t.solo==='hint').length/help.length:null,
  solution:recorded?help.filter(t=>t.solo==='solution').length/help.length:null,
  early:wins.length===tasks.length&&wins.every(t=>t.finished!=null&&t.finished<=due-day),
  dates:times.length===attempted.length?dates:[],
 };
}
type Attempt={contest_id:number|null;problem_id:number;official:boolean;status:string;submitted_at:string;score:number|null;max_score:number};
export function studyReport(room:StudyRoom,contests:Contest[],now:number,partial=false,attempts?:Attempt[]){
 const {today}=room;
 const lessons=Array.from(new Map(room.lessons.map(l=>[l.id,l])).values());
 const recent=date(Date.parse(today)-27*day);
 const current=today.slice(0,7)+'-01',last=date(Date.parse(current)-day),prior=last.slice(0,7)+'-01';
 const full=date(Date.parse(today)+day).slice(-2)==='01';
 const length=full?31:Math.min(+last.slice(-2),+today.slice(-2));
 const end=(d:string)=>d.slice(0,8)+String(Math.min(length,+d.slice(-2))).padStart(2,'0');
 const windows=[[prior,end(last)],[current,end(today)]];
 const present=new Map(lessons.filter(x=>x.present).map(x=>[x.id,x]));
 // Only count official submissions for a problem assigned to this class.
 // A shared contest cannot establish which class a submission belongs to.
 const scope=new Map<number,Set<number>>();
 const ambiguous=new Set(contests.filter(c=>c.room!==room.room).map(c=>c.id));
 for(const c of contests){
   if(c.room!==room.room||ambiguous.has(c.id)||c.away||c.pending||
      (c.category!=='other'&&(!c.sessionId||!present.has(c.sessionId))))continue;
   scope.set(c.id,new Set(c.tasks.map(t=>t.id)));
 }
 const practice=!partial&&scope.size?attempts?.filter(s=>s.official&&s.status==='available'&&s.contest_id!==null&&
   scope.get(s.contest_id)?.has(s.problem_id)).map(s=>({day:vnDay(Date.parse(s.submitted_at)),id:s.problem_id,ok:s.score===s.max_score})):undefined;
 const seen=new Set<string>();
 const rows=contests.filter(c=>c.room===room.room&&c.sessionId&&present.has(c.sessionId)&&!c.away&&c.category!=='other'&&c.due<=now)
 .sort((a,b)=>a.date.localeCompare(b.date)).flatMap(c=>{
   const key=c.category+c.id;
   if(seen.has(key))return [];
   seen.add(key);
   const tasks=c.tasks.filter(t=>!t.optional);
   if(!tasks.length)return [];
   const home=c.category==='homework',when=home?date(c.due+7*3600000):c.date;
   const submitted=tasks.filter(t=>t.tries>0&&(t.first==null||t.first<=c.due));
   const done=tasks.filter(t=>t.score>=t.max&&(!home||(t.finished??t.first??c.due)<=c.due)).length;
   const goal=c.threshold&&c.threshold>0?c.threshold/100:1;
   const total=Math.min(c.minimum??tasks.length,tasks.length);
   const achieved=c.minimum?Math.min(1,done/total):goal===1?done/tasks.length:Math.min(1,tasks.reduce((v,t)=>v+t.score,0)/tasks.reduce((v,t)=>v+t.max,0)/goal);
   const size=c.cohort?.split(',').length??0;
   const position=c.studyRank??c.rank;
   const rank=!home&&!c.pending&&present.get(c.sessionId!)?.everyone&&size>=2&&(c.studyRank||c.classSize===size)&&position&&position>=1&&position<=size?position:null;
   return [{c,when,home,tasks,done,submitted:submitted.length,credit:Math.min(submitted.length,total),total,achieved,size,rank,
    late:c.due-c.start>=3*day&&submitted.length&&submitted.every(t=>t.first!=null)?submitted.filter(t=>t.first!>=c.due-day).length/submitted.length:null}];
 });
 function sample(start:string,until:string){
   const inside=(d:string)=>d>=start&&d<=until;
   const days=lessons.filter(l=>inside(l.date));
   const papers=rows.filter(x=>inside(x.when)&&!x.home&&x.size!==1);
   const groups=new Map<string,typeof rows>();
   const blocked=new Set(rows.filter(x=>x.c.pending).map(x=>x.home?'hw'+x.c.due:x.c.sessionId));
   for(const x of rows.filter(x=>inside(x.when)&&!x.c.pending&&!partial)){
     const k=x.home?'hw'+x.c.due:x.c.sessionId!;
     if(blocked.has(k))continue;
     const group=groups.get(k)??[];
     group.push(x);groups.set(k,group);
   }
   const sets=Array.from(groups.values());
   const classes=sets.filter(a=>!a[0].home);
   const due=sets.filter(a=>a[0].home).flat();
   const required=due.reduce((sum,x)=>sum+x.total,0);
   const finished=due.reduce((sum,x)=>sum+Math.min(x.done,x.total),0);
   const goals=classes.map(a=>a.reduce((s,x)=>s+x.achieved*x.total,0)/a.reduce((s,x)=>s+x.total,0));
   const work=classes.map(a=>{
     const stats=behavior(a.flatMap(x=>x.tasks),Infinity);
     if(a.every(x=>x.achieved>=1)&&a.some(x=>x.c.minimum)){
       stats.stopped=null;
       stats.stuck=null;
     }
     return stats;
   });
   const homework=sets.filter(a=>a[0].home).sort((a,b)=>a[0].c.due-b[0].c.due).map(a=>{
     const n=a.reduce((s,x)=>s+x.submitted,0);
     const stats=behavior(a.flatMap(x=>x.tasks),a[0].c.due);
     if(a.some(x=>x.c.minimum)){
       const attempted=a.reduce((s,x)=>s+x.credit,0);
       const correct=a.reduce((s,x)=>s+Math.min(x.done,x.total),0);
       stats.accuracy=attempted?Math.min(1,correct/attempted):null;
       stats.early=a.every(x=>x.tasks.filter(t=>t.score>=t.max&&t.finished!=null&&t.finished<=x.c.due-day).length>=x.total);
     }
     return {...stats,
       long:a.every(x=>x.c.due-x.c.start>=3*day),rate:a.reduce((s,x)=>s+x.credit,0)/a.reduce((s,x)=>s+x.total,0),
       late:n&&a.every(x=>!x.submitted||x.late!=null)?a.reduce((s,x)=>s+(x.late??0)*x.submitted,0)/n:null};
   });
   const ranked=papers.filter(x=>x.rank!==null);
   const valid=!partial&&ranked.length>=3&&ranked.length>=.75*papers.length;
   const average=(key:keyof Pick<typeof work[number],'first'|'repair'|'stopped'|'stuck'|'solo'|'hints'|'solution'|'tutor'>)=>
     ratio(work.map(x=>x[key]).filter(known));
   return {days,goals,work,homework,onTime:required?fraction(finished,required):"—",attendance:ratio(days.map(x=>+x.present)),goal:ratio(goals),hw:ratio(homework.map(x=>x.rate)),
     first:average('first'),repair:average('repair'),stopped:average('stopped'),stuck:average('stuck'),
     solo:average('solo'),hints:average('hints'),solution:average('solution'),tutor:average('tutor'),
     accuracy:ratio(homework.map(x=>x.accuracy).filter(known)),
     homeRepair:ratio(homework.map(x=>x.repair).filter(known)),
     late:ratio(homework.filter(x=>x.long).map(x=>x.late).filter(known)),
     ranked,coverage:ranked.length+'/'+papers.length,rank:valid?mean(ranked.map(x=>x.rank!)):null};
 }
 const r=sample(recent,today),quick:Quick[]=[];
 function add(code:Label,proof:string,tone:Quick['tone']='watch'){
   const [tag,title,tip]=labels[code];
   quick.push({code,tag,title,tip,proof,tone});
 }
 const absent=r.days.filter(x=>!x.present).length,missing=r.homework.filter(x=>!x.rate).length;
 const low=r.goals.slice(-4).filter(x=>x<.7).length;
 const long=r.homework.filter(x=>x.long);
 const rush=long.slice(-4).filter(x=>x.late!==null&&x.late>=.7).length;
 const focus=r.days.filter(x=>x.present&&x.distracted).length;
 const blank=r.work.filter(x=>!x.attempted).length;
 const below=r.goals.filter(x=>x<.5).length,met=r.goals.filter(x=>x>=1).length;
 const some=r.homework.filter(x=>x.rate>0&&x.rate<1).length;
 const fullSets=r.homework.filter(x=>x.rate===1).length;
 const usable=long.filter(x=>x.dates.length);
 const calendar=new Set(usable.flatMap(x=>x.dates));
 const missed=r.attendance!==null&&absent>=2&&absent>=r.days.length*.25;
 if(missed)add('absence',fraction(absent,r.days.length)+' buổi nghỉ không phép');
 if(r.hw!==null){
   if(missing>=r.homework.length*.5)add('missing',fraction(missing,r.homework.length)+' đợt không nộp bài');
   else if(missing>=2&&fullSets>=2)add('gaps',missing+' đợt không nộp bài · '+fullSets+' đợt nộp đủ');
   else if(some>=3&&some>=r.homework.length*.5)add('partial',fraction(some,r.homework.length)+' đợt chỉ nộp một phần bài');
 }
 if(r.goal!==null){
   if(blank>=3&&blank>=r.goals.length*.5)add('blank',fraction(blank,r.goals.length)+' buổi có mặt nhưng không nộp bài trên lớp');
   else if(low>=3)add('low',low+'/4 buổi gần nhất đạt dưới 70% mục tiêu');
   else if(below>=2&&met>=2)add('uneven',met+' buổi đạt mục tiêu · '+below+' buổi đạt dưới 50%');
 }
 if(focus>=2)add('focus','Gia sư đã xác nhận trong '+focus+' buổi');
 if(r.hw!==null&&r.hw>=.9&&r.accuracy!==null&&r.accuracy<.7)
   add('homeworkErrors','Nộp '+pct(r.hw)+' số bài · Trung bình '+pct(r.accuracy)+' bài đã nộp đạt trọn điểm đúng hạn');
 if(r.stopped!==null&&r.stopped>=.6)add('retry',pct(r.stopped)+' số bài sai không được nộp lại, tính trung bình theo buổi');
 else if(r.stuck!==null&&r.stuck>=.5)add('stuck',pct(r.stuck)+' số bài sai vẫn chưa đúng sau ít nhất 3 lần nộp, tính trung bình theo buổi');
 if(long.length>=4&&rush>=3)add('rush',rush+'/4 đợt gần nhất chủ yếu nộp trong 24 giờ cuối');
 else if(usable.length>=4&&calendar.size<=2&&usable.reduce((s,x)=>s+x.attempted,0)>=8)
   add('clustered',usable.length+' đợt bài tập được nộp tập trung trong '+calendar.size+' ngày');
 if(r.solution!==null&&r.solution>=.5)add('solution','Có dùng lời giải ở '+pct(r.solution)+' số bài ghi nhận cách làm, tính trung bình theo buổi');
 else if(r.tutor!==null&&r.tutor>=.6)add('tutor','Gia sư hỗ trợ ở '+pct(r.tutor)+' số bài ghi nhận cách làm, tính trung bình theo buổi');
 else if(r.hints!==null&&r.hints>=.6)add('hints','Có dùng gợi ý ở '+pct(r.hints)+' số bài ghi nhận cách làm, tính trung bình theo buổi');

 // Never mix a concern with reassurance. Prefer specific strengths and
 // only reassure about both school and homework when both are supported.
 if(!quick.length&&r.goal!==null&&r.attendance!==null){
   const strong=r.attendance>=.9&&r.goal>=.9&&(!rows.some(x=>x.home&&x.when>=recent&&x.when<=today)||
     (r.hw!==null&&r.hw>=.9&&r.accuracy!==null&&r.accuracy>=.9));
   if(strong){
     const early=long.filter(x=>x.early).length;
     const spread=usable.filter(x=>x.dates.length>=2&&x.rate===1).length;
     const top=r.ranked.filter(x=>x.size>=4&&x.rank!<=Math.floor(x.size/4)).length;
     if(r.repair!==null&&r.repair>=.8)add('repaired',pct(r.repair)+' số bài ban đầu làm sai được sửa đúng, tính trung bình theo buổi','good');
     else if(r.solo!==null&&r.solo>=.8)add('independent',pct(r.solo)+' bài có ghi nhận cách làm được con tự giải đúng, tính trung bình theo buổi','good');
     else if(r.first!==null&&r.first>=.85)add('first',pct(r.first)+' bài đã nộp đạt trọn điểm ngay lần đầu, tính trung bình theo buổi','good');
     if(r.rank!==null&&r.ranked.length>=4&&top>=r.ranked.length*.75)
       add('leading',fraction(top,r.ranked.length)+' contest có hạng thuộc nhóm 25% dẫn đầu','good');
     if(r.homeRepair!==null&&r.homeRepair>=.8)add('homeRepair',pct(r.homeRepair)+' số bài ban đầu làm sai được sửa đúng hạn, tính trung bình theo đợt','good');
     else if(long.length>=4&&early>=.75*long.length)add('early',fraction(early,long.length)+' đợt đã làm đúng hết trước hạn ít nhất 24 giờ','good');
     else if(usable.length>=4&&spread>=.75*usable.length)add('spread',fraction(spread,usable.length)+' đợt nộp đủ bài trong ít nhất hai ngày khác nhau','good');
     if(!quick.length)add('good','Đi học '+pct(r.attendance)+' · Đạt '+pct(r.goal)+' mục tiêu bài tập trên lớp','good');
   }else if(r.attendance>=.9&&r.goal>=.7&&r.goal<.9){
     if(met>=r.goals.length*.75)add('steady',fraction(met,r.goals.length)+' buổi đạt mục tiêu trên lớp','note');
     else if(r.goals.filter(x=>x>=.7&&x<1).length>=r.goals.length*.75)
       add('near','Trung bình đạt '+pct(r.goal)+' mục tiêu trong '+r.goals.length+' buổi','note');
   }
 }
 const [a,b]=windows.map(([s,e])=>sample(s,e));
 const changes:string[]=[],directions:boolean[]=[];
 function change(text:string,better:boolean){changes.push(text);directions.push(better)}
 if(room.course&&a.rank!==null&&b.rank!==null){
   const ranked=[...a.ranked,...b.ranked];
   const groups=ranked.map(x=>new Set(x.c.cohort!.split(',')));
   const all=new Set(groups.flatMap(g=>[...g]));
   const shared=[...all].filter(id=>groups.every(g=>g.has(id))).length/all.size;
   if(shared===1&&Math.abs(a.rank-b.rank)>=1)change('Hạng trung bình trong contest trên lớp '+(b.rank<a.rank?'tăng':'giảm')+' từ '+rankText(a.rank)+(b.rank<a.rank?' lên ':' xuống ')+rankText(b.rank)+'.',b.rank<a.rank);
   if(shared>=.7&&shared<1){
     const position=(x:typeof a)=>mean(x.ranked.map(y=>(y.size-y.rank!)/(y.size-1)));
     const delta=position(b)-position(a);
     if(Math.abs(delta)>=.1-1e-9)change('Vị trí tương đối của con trong nhóm thi '+(delta>0?'tăng':'giảm')+' '+Math.round(Math.abs(delta)*100)+' điểm phần trăm.',delta>0);
   }
 }
 const metrics=[
   {name:'Chuyên cần',key:'attendance'},
   {name:'Mức đạt mục tiêu trên lớp',key:'goal'},
   {name:'Tỷ lệ nộp BTVN',key:'hw'},
   {name:'Tỷ lệ giải đúng hạn trong số bài về nhà đã nộp',key:'accuracy'},
   {name:'Tỷ lệ bài trên lớp đúng ngay lần nộp đầu',key:'first'},
   {name:'Tỷ lệ bài sai trên lớp được sửa đúng',key:'repair'},
   {name:'Tỷ lệ bài sai ở nhà được sửa đúng hạn',key:'homeRepair'},
   {name:'Tỷ lệ bài về nhà nộp sát hạn',key:'late'},
   {name:'Tỷ lệ tự giải đúng trong số bài có ghi nhận cách làm trên lớp',key:'solo'}
 ] as const;
 const extraNumbers:{name:string;values:string[]}[]=[];
 if(room.course)for(const {name,key} of metrics){
   const x=a[key],y=b[key];
   if(x===null||y===null||Math.abs(y-x)<.1-1e-9)continue;
   if(changes.length>=2)break;
   const better=key==='late'?y<x:y>x;
   // Fewer last-day submissions may just mean more missed homework.
   if(key==='late'&&better&&(a.hw===null||b.hw===null||b.hw<a.hw))continue;
   change(name+' '+(y>x?'tăng từ '+pct(x)+' lên ':'giảm từ '+pct(x)+' xuống ')+pct(y)+'.',better);
   if(!['attendance','goal','hw'].includes(key))extraNumbers.push({name,values:[pct(x),pct(y)]});
 }
 const activity=windows.map(([start,end])=>{
   const period=practice?.filter(x=>x.day>=start&&x.day<=end);
   return {days:period?String(new Set(period.map(x=>x.day)).size):'—',
     solved:period?.length?fraction(new Set(period.filter(x=>x.ok).map(x=>x.id)).size,new Set(period.map(x=>x.id)).size):'—'};
 });
 const classMetrics=[
   {name:'BTVN đúng hạn / số bài yêu cầu',values:[a.onTime,b.onTime]},
   {name:'Ngày có bài được chấm',values:activity.map(x=>x.days)},
   {name:'Bài đúng / bài đã làm',values:activity.map(x=>x.solved)}
 ];
 return {room:room.room,name:room.name,classMetrics,quick:quick.slice(0,2),changes,directions,windows,extraNumbers,
   numbers:[{name:'Buổi có mặt',values:[a,b].map(x=>x.days.length?x.days.filter(l=>l.present).length+'/'+x.days.length:'—')},...metrics.slice(0,3).map(({name,key})=>({name,values:[a,b].map(x=>x[key]===null?'—':pct(x[key]))})),
    ...(a.rank!==null||b.rank!==null?[{name:'Hạng trung bình trên lớp',values:[a,b].map(x=>x.rank===null?'—':rankText(x.rank)+' ('+x.coverage+')')}]:[])]};
}
export type StudyReport=ReturnType<typeof studyReport>;
