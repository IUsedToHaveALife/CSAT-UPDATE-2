import type {Work,Row} from './companion';
import type {Forecast,Point} from './exam-forecast';
import type {FeedbackLabel} from './attendance-labels';

const day=86400000;
const vn=(t:number)=>new Date(t+25200000).toISOString().slice(0,10);
const diff=(a:string,b:string)=>(Date.parse(a)-Date.parse(b))/day;
const fmt=(n:number)=>n.toLocaleString('vi-VN',{maximumFractionDigits:2});
export type MarkedLesson={id:string;room:string;date:string;start:string;status:'attended'|'absent'|null};
export type Period={lessons?:MarkedLesson[];start:string;end:string;sessions:{present:number;absent:number};topics:{room:string;code:string;solid:boolean;since:string}[]};
export type GrowthAlert={kind:string;level:'Theo dõi'|'Cần trao đổi';title:string;evidence:string;action:string};
type Submission={submitted_at:string;problem_id:number;official:boolean;status:string;score:number|null;max_score:number};
export function monthlyDates(today:string){
 const current=today.slice(0,7)+'-01';
 const end=new Date(Date.parse(current)-day).toISOString().slice(0,10);
 const prior=end.slice(0,7)+'-01';
 return [{start:prior,end:prior.slice(0,8)+(today.slice(-2)<end.slice(-2)?today.slice(-2):end.slice(-2))},{start:current,end:today}];
}
export function monthlyActivity(today:string,attempts:Submission[],work:Work[],coveredFrom:string,asOf=Date.parse(today+'T23:59:59.999+07:00')){
 return monthlyDates(today).map(({start,end})=>{
   if(start<coveredFrom)return null;
   const inRange=(time:number)=>vn(time)>=start&&vn(time)<=end;
   const valid=attempts.filter(s=>s.official&&s.status==='available'&&inRange(Date.parse(s.submitted_at)));
   const tasks=work.filter(w=>inRange(w.due)&&w.due<=asOf)
     .flatMap(w=>w.tasks.filter(t=>!['unknown','pending','exempt'].includes(t.state)).map(t=>({task:t,due:w.due})));
   return {start,days:new Set(valid.map(s=>vn(Date.parse(s.submitted_at)))).size,
    tried:new Set(valid.map(s=>s.problem_id)).size,
    solved:new Set(valid.filter(s=>s.score===s.max_score).map(s=>s.problem_id)).size,
    total:tasks.length,done:tasks.filter(({task:t,due})=>t.state==='done'&&t.completed!==undefined&&t.completed<=due).length};
 });
}

const ratio=(a:number,b:number)=>Math.round(a*100/b);
function metrics(rows:Row[]){
 const known=rows.filter(r=>r.help!=null);
 const assisted=known.filter(r=>r.help!=='solo').length;
 const timed=rows.filter(r=>r.solved&&r.help==='solo'&&r.seconds!=null&&r.seconds>=60).map(r=>r.seconds!).sort((a,b)=>a-b);
 return {count:rows.length,solved:rows.filter(r=>r.solved).length,solo:known.filter(r=>r.help==='solo'&&r.solved).length,
  known:known.length,assisted,seconds:timed.length>=5?timed[Math.floor(timed.length/2)]:null};
}
export function learningSignals(today:string,rows:Row[],work:Work[],attempts:Submission[],names:Record<string,string>,paused:boolean){
 const alerts:GrowthAlert[]=[],sensitive:GrowthAlert[]=[];
 const recent=rows.filter(r=>!r.pending&&diff(today,r.day)>=0&&diff(today,r.day)<56);
 const windows=[recent.filter(r=>diff(today,r.day)>=28),recent.filter(r=>diff(today,r.day)<28)];
 const raw=windows.map(metrics);
 // Compare only the same topic and difficulty, using the smaller sample as the weight.
 const groups=new Map<string,Row[][]>();
 windows.forEach((set,i)=>set.forEach(r=>{
   const code=r.tags.filter(t=>names[t]).sort()[0];
   if(!code)return;
   const k=code+':'+r.difficulty;
   if(!groups.has(k))groups.set(k,[[],[]]);
   groups.get(k)![i].push(r);
 }));
 const sums=[0,0],help=[0,0],times=[0,0];
 const sampleDays=[new Set<string>(),new Set<string>()],helpDays=[new Set<string>(),new Set<string>()];
 let size=0,known=0,timed=0;
 for(const pair of groups.values()){
   const [a,b]=pair.map(metrics),n=Math.min(a.count,b.count),m=Math.min(a.known,b.known);
   if(n<3)continue;
   pair.forEach((set,i)=>set.forEach(r=>{
     sampleDays[i].add(r.day);
     if(m>=3&&r.help!=null)helpDays[i].add(r.day);
   }));
   size+=n;
   [a,b].forEach((s,i)=>sums[i]+=n*s.solved/s.count);
   if(m>=3){known+=m;[a,b].forEach((s,i)=>help[i]+=m*s.assisted/s.known)}
   if(a.seconds&&b.seconds){timed+=n;times[0]+=a.seconds*n;times[1]+=b.seconds*n}
 }
 const enoughDays=sampleDays.every(set=>set.size>=2);
 const matched=enoughDays&&size>=8?sums.map(n=>ratio(n,size)):null;
 const support=helpDays.every(set=>set.size>=2)&&known>=8?help.map(n=>ratio(n,known)):null;
 alerts.push(...practiceAlerts(today,work,attempts,paused));
 const decline=matched&&matched[0]-matched[1]>=15;
 if(decline)alerts.push({kind:'results',level:'Cần trao đổi',title:'Tỉ lệ giải đúng giảm',evidence:'Từ '+matched[0]+'% xuống '+matched[1]+'% ở các nhóm bài cùng chủ đề và độ khó.',action:'Nhờ gia sư xem lại hai bài gần nhất và kiểm tra phần con chưa tự làm được.'});
 const current=windows[1];
 const impact=(code:string)=>current.filter(r=>!r.solved&&r.wrong>0&&r.tags.includes(code)).length;
 for(const [code,name] of Object.entries(names).sort(([a],[b])=>impact(b)-impact(a))){
   const missed=current.filter(r=>!r.solved&&r.wrong>0&&r.tags.includes(code));
   const days=new Set(missed.map(r=>r.day)).size;
   if(days>=3&&missed.length>=3&&missed.length*2>=current.filter(r=>r.tags.includes(code)).length){
     alerts.push({kind:'topic',level:'Theo dõi',title:'Cần ôn lại '+name,evidence:missed.length+' bài chưa giải đúng trong '+days+' ngày khác nhau.',action:'Nhờ gia sư kiểm tra lại một bài cơ bản cùng dạng trước khi học tiếp.'});break;
   }
 }
 if(support&&support[1]>=50&&support[1]-support[0]>=20)
   sensitive.push({kind:'support',level:'Cần trao đổi',title:'Con cần hỗ trợ thường xuyên hơn',evidence:'Tỉ lệ bài có ghi nhận hỗ trợ tăng từ '+support[0]+'% lên '+support[1]+'% trên nhóm bài tương đương.',action:'Cho con tự giải thích một bài đã học rồi thử lại với dữ liệu khác.'});
 if(!paused&&decline&&timed>=8&&times[1]>=1.4*times[0])
   sensitive.push({kind:'pace',level:'Cần trao đổi',title:'Nên xem lại khối lượng bài',evidence:'Thời gian làm bài tự lực tăng ít nhất 40% trong nhóm tương đương và tỉ lệ đúng giảm.',action:'Gia đình cùng gia sư xem lại lịch và thử chia nhỏ bài trong tuần tới.'});
 return {raw,matched,alerts,sensitive};
}

export function parentAlerts(alerts:GrowthAlert[],warnings:(GrowthAlert&{id:string})[],approved:string[]=[]){
 const visible=warnings.filter(w=>approved.includes(w.id)).map(({kind,level,title,evidence,action})=>({kind,level,title,evidence,action}));
 return [...alerts,...visible];
}

export type Trajectory=ReturnType<typeof trajectory>;
export function comparableTrials(f:Pick<Forecast,'date'|'goal'|'weights'>){
 return f.goal.trials.filter((t,i)=>t.comparable&&t.minutes<=f.goal.minutes&&
   diff(f.date,t.date)>=0&&diff(f.date,t.date)<=56&&(f.weights[i]?.similarity==null||f.weights[i].similarity!>=.5));
}
type Activity={matched:number[]|null;months:ReturnType<typeof monthlyActivity>};
export function progressLabels(periods:Period[]|undefined,data:Activity|undefined,exams:(Forecast&{nearTopic?:string;trend?:Point[]})[],names:Record<string,string>={}):FeedbackLabel[]{
 const labels:FeedbackLabel[]=[];
 function add(tone:FeedbackLabel['tone'],text:string){labels.push({tone,text})}
 const [before,now]=periods??[];
 if(now?.topics.length){
   const changed=now.topics.filter(t=>before?.topics.some(p=>p.room===t.room&&p.code===t.code&&p.solid!==t.solid));
   const up=changed.find(t=>t.solid),down=changed.find(t=>!t.solid);
   if(down)add('watch',names[down.code]?'Cần ôn lại · '+names[down.code]:'Có kiến thức cần ôn lại');
   if(up)add('good',names[up.code]?'Đã vững · '+names[up.code]:'Nắm vững thêm kiến thức');
   if(!changed.length&&now.topics.every(t=>t.solid))add('good','Vững các chủ đề đã đánh giá');
   else if(!changed.length&&now.topics.some(t=>t.solid))add('note','Đã nắm vững một số chủ đề');
 }
 // matched already enforces comparable topics, difficulty, sample sizes and days.
 if(data?.matched){
   const [a,b]=data.matched;
   if(b-a>=10)add('good','Tỉ lệ giải đúng tăng ở cùng độ khó');
   else if(a-b>=10)add('watch','Tỉ lệ giải đúng giảm ở cùng độ khó');
   else if(Math.abs(a-b)<=3&&b>=70)add('good','Giữ vững tỉ lệ giải đúng');
 }
 const [prior,current]=data?.months??[];
 if(current&&current.total>=3){
   if(current.done===current.total)add('good','Hoàn thành đủ bài tập');
   else if(prior&&prior.total>=3){
     const delta=100*(current.done*prior.total-prior.done*current.total);
     const threshold=15*current.total*prior.total;
     if(delta>=threshold)add('good','Tỉ lệ hoàn thành bài tập tăng');
     else if(delta<=-threshold)add('watch','Tỉ lệ hoàn thành bài tập giảm');
   }
 }
 const recent=exams.filter(f=>!f.expired).map(f=>({f,points:comparableTrials(f).slice(-3)}))
   .filter(({f,points})=>points.length===3&&diff(points[2].date,points[0].date)>=14&&diff(f.date,points[2].date)<=14
     &&points[0].date<points[1].date&&points[1].date<points[2].date);
 for(const {f,points:[a,b,c]} of recent){
   const exam=recent.some(other=>other.f!==f&&other.f.goal.format===f.goal.format)?f.exam:
     f.goal.format==='specialized'?'Thi thử chuyên Tin':'Thi thử HSG tỉnh';
   const speed=trajectory(f,f.trend??[]);
   if(a.score<b.score&&b.score<c.score){
     if(speed.source==='đề thi thử'&&speed.risk&&speed.rate!==null&&speed.rate>0)add('watch',exam+' · Điểm tăng, cần tăng tốc để kịp mục tiêu');
     else add('good',exam+' · Điểm tăng liên tiếp');
   }
   else if(a.score>b.score&&b.score>c.score)add('watch',exam+' · Điểm giảm liên tiếp');
   else if(f.target!==null&&c.score>=f.target&&b.score>=f.target)add('good',exam+' · Giữ vững mục tiêu');
 }
 for(const f of exams)if(!f.expired&&f.nearTopic)add('note',(f.goal.format==='specialized'?'Chuyên Tin':'HSG tỉnh')+' · Còn thiếu ít điểm ở '+f.nearTopic);
 if(current&&prior&&prior.days>=2&&current.days>=prior.days+2)add('good','Luyện bài nhiều ngày hơn');
 return labels.sort((a,b)=>Number(b.tone==='watch')-Number(a.tone==='watch')).filter((label,i)=>labels.findIndex(l=>l.text===label.text)===i).slice(0,3);
}
export function trajectory(f:Pick<Forecast,'date'|'goal'|'days'|'target'|'max'|'score'|'expired'|'weights'>,trend:Point[]){
 const trials=comparableTrials(f);
 const usable=(points:Point[])=>points.length>=3&&diff(points.at(-1)!.date,points[0].date)>=14&&diff(f.date,points.at(-1)!.date)<=14;
 const history=trend.filter(t=>t.date<=f.date&&diff(f.date,t.date)<=56);
 const measured=usable(history);
 const points=measured?history:trials;
 const source=measured?'dự báo tuần':'đề thi thử';
 const gap=f.target===null||f.score===null?null:Math.round((f.target-f.score)*100)/100;
 const needed=gap!==null&&gap>0&&f.days>0?Math.ceil(gap*700/f.days-1e-9)/100:null;
 // Keep trial marks and composite forecasts on separate trajectories.
 const observedGap=measured?gap:f.target!==null&&trials.length?Math.round((f.target-trials.at(-1)!.score)*100)/100:null;
 const base={source,needed,gap,observedGap,rate:null as number|null,weeks:null as number|null,reserve:null as number|null,count:points.length,risk:false};
 if(f.expired||f.days<0)return {...base,status:'Đã kết thúc',action:'Đối chiếu với kết quả thi thực tế.'};
 if(f.target!==null&&f.target>f.max)return {...base,needed:null,status:'Cần xem lại mục tiêu',risk:true,action:'Trao đổi với gia sư về điểm các môn chung và mốc xét tuyển.'};
 if(gap===null)return {...base,status:'Chưa đủ dữ liệu',action:f.target===null?'Cần cập nhật mốc mục tiêu hoặc điểm các môn chung.':'Cần thêm bài tự làm ở các chủ đề còn thiếu.'};
 if(gap<=0)return {...base,status:'Đã chạm mốc dự kiến',action:'Duy trì luyện đề đúng giờ và kiểm tra lại ở lần thi thử tiếp theo.'};
 if(f.days===0)return {...base,status:'Đến ngày thi',risk:true,action:'Ưu tiên phần đã nắm vững và kiểm tra lại bài.'};
 if(!usable(points))return {...base,status:'Chưa đủ dữ liệu về tốc độ',action:'Cần ít nhất 3 mốc tương đương cách nhau tổng cộng 14 ngày, mốc gần nhất trong 14 ngày qua.'};
 const rates=points.slice(1).map((p,i)=>(p.score-points[i].score)*7/diff(p.date,points[i].date));
 if(rates.some(r=>!Number.isFinite(r)))return {...base,status:'Chưa đủ dữ liệu',action:'Đối chiếu lại ngày thi thử.'};
 // Use the slower of the overall pace and the latest interval. Do not extrapolate a surge.
 const overall=(points.at(-1)!.score-points[0].score)*7/diff(points.at(-1)!.date,points[0].date);
 const rate=Math.min(overall,rates.at(-1)!);
 if(!measured&&observedGap!==null&&observedGap<=0)return {...base,rate,status:'Thi thử đã chạm mốc',action:'Dự báo tổng hợp vẫn dưới mục tiêu. Cho con thử thêm một đề cùng mức độ trong đúng thời gian quy định.'};
 if(rate<=0)return {...base,rate,status:'Cần kiểm tra lại tiến độ',risk:true,action:'Điểm chưa tăng đều. Nhờ gia sư kiểm tra phần mất điểm trong đề gần nhất.'};
 const remaining=observedGap??gap;
 const weeks=Math.ceil(remaining/rate-1e-9),reserve=Math.floor(f.days/7)-weeks;
 const risk=remaining/rate*7>f.days+1e-8;
 return {...base,rate,weeks,reserve,risk,status:risk?'Có nguy cơ chậm tiến độ':!measured?'Điểm thi thử đang tăng':reserve<2?'Cần duy trì nhịp ôn':'Đang đúng tiến độ',
  action:risk?'Nhờ gia sư chọn phần có thể cải thiện sớm và hẹn một lần đánh giá lại.':'Làm thêm một đề tương đương để kiểm tra lại sau '+Math.min(f.days,14)+' ngày.'};
}
export function progressLine(before:number,after:number){
 return before===after?'Giữ ở '+fmt(after)+'%':(after>before?'Tăng ':'Giảm ')+fmt(Math.abs(after-before))+' điểm phần trăm';
}

export function practiceAlerts(today:string,work:Work[],attempts:Submission[],paused:boolean){
 const alerts:GrowthAlert[]=[];
 const dates=new Set(attempts.filter(a=>a.official&&a.status==='available').map(a=>vn(Date.parse(a.submitted_at))));
 const weekly=[3,2,1,0].map(i=>[...dates].filter(d=>Math.floor(diff(today,d)/7)===i).length);
 if(!paused&&weekly[0]>=3&&weekly[0]>weekly[1]&&weekly[1]>weekly[2]&&weekly[2]>=weekly[3])
   alerts.push({kind:'activity',level:'Theo dõi',title:'Số ngày luyện tập giảm liên tiếp',evidence:'Số ngày có bài được chấm trong 4 tuần lần lượt là '+weekly.join(', ')+'.',action:'Hỏi con về lịch học tuần này và cùng chọn hai buổi luyện ngắn.'});

 const finished=work.filter(w=>diff(today,vn(w.due))>=1&&diff(today,vn(w.due))<=28)
   .sort((a,b)=>a.due-b.due).slice(-3);
 const late=finished.filter(w=>w.tasks.some(t=>t.state==='missing'||t.state==='retry'||(t.state==='done'&&t.completed!==undefined&&t.completed>w.due)));
 if(!paused&&late.length>=2)alerts.push({kind:'deadline',level:'Theo dõi',title:'Nhiều đợt bài tập chưa xong đúng hạn',evidence:late.length+' trong '+finished.length+' đợt gần nhất có bài trễ hoặc còn phải sửa.',action:'Cùng con dành một khoảng thời gian để sửa bài trước hạn nộp.'});
 const rushed=finished.filter(w=>w.due-w.start>=day&&w.tasks.some(t=>t.state!=='exempt')&&w.tasks.filter(t=>t.state!=='exempt').every(t=>t.first!==undefined&&t.first>=w.due-3600000&&t.first<=w.due));
 if(!paused&&rushed.length>=2&&!late.length)alerts.push({kind:'rush',level:'Theo dõi',title:'Nộp bài sát hạn',evidence:rushed.length+' đợt có toàn bộ lượt nộp đầu trong giờ cuối.',action:'Khuyến khích con nộp sớm một bài để còn thời gian kiểm tra.'});
 return alerts;
}
