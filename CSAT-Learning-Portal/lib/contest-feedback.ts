export const categories={classwork:'Bài trên lớp',homework:'Bài tập về nhà',other:'Khác'};
export type Category=keyof typeof categories;
export type Exercise={
 id:number;b?:number|null;max:number;score:number;tries:number;wrong:number;correct:number;level:number;topics:string[];
 solo?:string|null;opened:boolean;returned:boolean;seconds?:number|null;median?:number|null;faster?:number|null;
 rate?:number|null;first?:number;finished?:number;optional:boolean
};
export type Contest={
 key:string;sessionId:string|null;id:number;room:string;category:Category;date:string;name:string;start:number;due:number;
 tasks:Exercise[];away:boolean;pending:boolean;minimum?:number;threshold?:number;prediction?:number;
 cohort?:string;studyRank?:number;rank?:number;classSize?:number;average?:number;avgSolved?:number;note?:string;hidden:number[];approved?:number;wording?:string;
};
export type Label={id:number;text:string;attention:boolean;proof:string};
const sum=(a:number[])=>a.reduce((x,y)=>x+y,0);
const mean=(a:number[])=>sum(a)/a.length;
const pct=(a:number)=>Math.round(100*a)+'%';
const won=(t:Exercise)=>t.score>=t.max;
const day=86400000;
export function facts(c:Contest,now:number){
 const tasks=c.tasks.filter(t=>!t.optional),n=tasks.length;
 const total=sum(tasks.map(t=>t.max)),score=sum(tasks.map(t=>t.score));
 const done=tasks.filter(won),left=tasks.filter(t=>!t.tries),retry=tasks.filter(t=>t.tries&&!won(t));
 const tried=tasks.filter(t=>t.tries),count=sum(tasks.map(t=>t.tries));
 const times=tasks.filter(t=>won(t)&&t.seconds&&t.seconds>=60);
 const first=Math.min(...tried.map(t=>t.first??Infinity));
 const finish=done.length===n?Math.max(...done.map(t=>t.finished??Infinity)):Infinity;
 const late=first<=c.due&&first>=c.due-((c.due-c.start)>=2*day?day/4:(c.due-c.start)*.1);
 const signature=[c.room,c.category,c.due-c.start,...tasks.map(t=>t.level+':'+t.max+':'+(t.topics[0]??'unknown')).sort()].join('|');
 return {c,tasks,n,total,done,left,retry,tried,count,times,first,finish,late,signature,closed:now>=c.due,
  points:total?100*score/total:0,speed:n&&times.length===n?mean(times.map(t=>t.seconds!)):null};
}
type Entry=ReturnType<typeof facts>;
export function evaluate(f:Entry,past:Entry[],now:number){
 const {c,tasks,n,total,done,left,retry,tried,count,times,first,finish,late,closed,points:p}=f;
 const out:Label[]=[];
 const previous=past.filter(v=>f.tasks.every(t=>t.level&&t.topics.length)&&v.signature===f.signature&&v.c.id!==c.id&&v.c.due<c.due&&v.closed&&!v.c.away&&!v.c.pending&&v.n>0)
   .sort((x,y)=>y.c.due-x.c.due);
 const [a,b]=previous;
 const home=c.category==='homework',rank=c.rank,size=c.classSize,goal=c.threshold;
 const full=n>0&&done.length===n,over=c.due<=now,window=c.due-c.start;
 const complete=done.length+'/'+n+' bài bắt buộc đã làm đúng';
 const score=displayScore(p,goal).toLocaleString('vi-VN',{maximumFractionDigits:6})+'/100 điểm quy đổi';
 const comparableClass=(e:Entry)=>!!c.cohort&&c.cohort===e.c.cohort;
 const strict=past.filter(x=>x.closed&&!x.c.pending&&!x.c.away&&x.c.room===c.room&&x.c.category===c.category&&x.c.id!==c.id&&x.c.due<c.due&&x.c.due-x.c.start===window);
 const harder=closed&&strict.sort((x,y)=>y.c.due-x.c.due).find(x=>x.n===n&&n>=2&&x.total===total&&x.tasks.every(t=>t.b!=null&&t.topics.length)&&
   tasks.every(t=>t.b!=null&&t.topics.length)&&
   x.tasks.map(t=>[...t.topics].sort().join(',')).sort().join('|')===tasks.map(t=>[...t.topics].sort().join(',')).sort().join('|'));
 const timing=times.length+' bài có thời gian làm đã xác nhận';
 const add=(id:number,ok:unknown,text:string,proof:string,attention=false)=>{
   if(ok&&(!attention||!c.away)&&!(c.category==='homework'&&!closed&&[17,18,27,39].includes(id)))out.push({id,text,proof,attention});
 };
 if(!n||c.pending||!total||now<c.start||c.away)return {out,previous};
 const delta=a?p-a.points:0;
 const classDiff=p-(c.average??0),current=rank&&size&&size>=5&&closed&&tried.length>0&&p>0;
 const evidence='Hạng '+rank+'/'+size+' trong lớp';
 const diff='So với trung bình lớp '+Math.round(c.average??0)+'/100';
 const change='Từ '+Math.round(a?.points??0)+' lên '+Math.round(p)+' điểm trên thang 100';
 const basic=tasks.filter(t=>t.level>0&&t.level<=800),hard=tasks.filter(t=>t.level>800);
 const correct=sum(tasks.map(t=>t.correct)),accuracy=correct/count;
 const pace=times.filter(t=>t.faster!=null&&t.median!=null&&t.median>0);
 const faster=pace.length>=2?mean(pace.map(t=>t.faster!)):null;
 const duration=sum(tasks.map(t=>t.seconds??0));
 const weak=tried.filter(t=>t.solo==='tutor'||t.solo==='solution');
 const speedRatio=a?.speed&&f.speed?f.speed/a.speed:null;
 const trend=!!(a&&b&&closed);
 const low=goal!==undefined&&p<goal;
 const expected=c.prediction,forecast='Dự kiến trước cuộc thi '+Math.round(expected??0)+'/100';
 const detail='Đã thử '+tried.length+'/'+n+' bài bắt buộc';
 const firstWins=done.filter(t=>t.wrong===0&&t.correct>0).length;
 const submitted='Đúng '+correct+'/'+count+' lượt nộp';
 const allTimes=tasks.every(t=>t.seconds&&t.seconds>=60);
 add(1,current&&rank===1&&p>0,'Dẫn đầu lớp',evidence);
 add(2,current&&rank!>1&&rank!/size!<=.2,'Thuộc nhóm 20% dẫn đầu',evidence);
 add(3,current&&rank!>1&&rank!/size!>.2&&rank!/size!<=.5,'Trong nửa trên của lớp',evidence);
 add(4,current&&c.average!=null&&classDiff>=15,'Vượt trung bình lớp',diff);
 add(5,current&&c.average!=null&&Math.abs(classDiff)<=5,'Điểm gần trung bình lớp',diff);
 add(6,current&&c.average!=null&&classDiff<=-20,'Cần hỗ trợ để theo kịp lớp',diff,true);
 add(7,current&&a?.c.rank&&comparableClass(a)&&a.c.classSize===size&&a.c.rank-rank!>=3,'Tăng ít nhất 3 bậc',evidence);
 add(8,current&&trend&&[f,a,b].every(x=>comparableClass(x)&&x.c.rank&&x.c.classSize&&x.c.rank/x.c.classSize<=.2),'Giữ vững nhóm dẫn đầu','Ba lần liên tiếp trong nhóm 20% đầu');
 add(9,closed&&done.some(t=>t.rate!=null&&t.rate<=.2),'Chinh phục bài khó của lớp','Không quá 1/5 lớp giải được bài này');
 add(10,closed&&previous.length>=4&&previous.slice(0,4).every(x=>p>x.points),'Điểm cao nhất 5 lần gần đây',score);
 add(11,faster!==null&&faster>=.9,'Làm bài cực kỳ nhanh',timing);
 add(12,faster!==null&&faster>=.75&&faster<.9,'Làm bài nhanh',timing);
 add(13,times.some(t=>t.level>0&&t.level<=800&&t.median&&t.seconds!<=.7*t.median),'Giải nhanh một bài cơ bản',timing);
 add(14,full&&finish>=c.start&&finish<=c.start+.75*window,'Hoàn thành sớm',complete);
 add(15,faster!==null&&faster>=.75&&accuracy>=.9,'Vừa nhanh vừa chính xác',submitted);
 add(16,speedRatio&&speedRatio<=.8&&a&&tasks.every(t=>!a.tasks.some(v=>t.id===v.id)),'Tốc độ đang cải thiện',timing);
 add(17,pace.length>=2&&mean(pace.map(t=>t.seconds!/t.median!))>=1.5,'Cần thêm thời gian khi làm bài',timing,true);
 add(18,allTimes&&n>=3&&tasks.some(t=>t.seconds!>=duration*.5),'Dành nhiều thời gian cho một bài',timing,true);
 add(19,closed&&tried.every(t=>t.seconds&&t.seconds>=60)&&basic.some(t=>!t.tries)&&duration>=600&&hard.some(t=>(t.seconds??0)>duration/2),'Cần chia thời gian hợp lý hơn','Còn bài cơ bản chưa thử khi đã dành hơn nửa thời gian cho bài khó',true);
 add(20,closed&&!full&&retry.some(t=>t.seconds&&t.seconds>=60&&t.first&&t.first>=c.due-60000&&t.first<=c.due),'Còn bài nộp lần đầu ở phút cuối','Có bài bắt đầu nộp ở phút cuối và chưa hoàn thành',true);
 add(21,full&&p>=95,'Hoàn thành xuất sắc',score);
 add(22,p>=80&&!full&&!left.length&&!home,'Đạt điểm cao',score);
 add(23,goal!==undefined&&p>=goal,'Đạt yêu cầu của gia sư',score);
 add(24,closed&&low,'Chưa đạt yêu cầu',score+' · mục tiêu '+goal,true);
 add(25,tried.length>=3&&tried.length>=.7*n&&firstWins/tried.length>=.8,'Thường đúng ngay lần đầu','Đúng ngay lần nộp đầu ở '+firstWins+'/'+tried.length+' bài đã thử');
 add(26,count>=3&&accuracy>=.85,'Tỉ lệ lượt nộp đúng cao',submitted);
 add(27,count>=3&&accuracy<=.5&&p<80,'Cần kiểm tra kỹ trước khi nộp',submitted,true);
 add(28,basic.length>=2&&basic.every(won),'Giải đúng các bài cơ bản',basic.length+' bài cơ bản đều đúng');
 add(29,hard.length>=2&&hard.filter(won).length/hard.length>=.75,'Giải tốt bài nâng cao',complete);
 add(30,closed&&basic.length>=2&&basic.filter(t=>t.tries&&!won(t)).length>=basic.length*.5,'Cần củng cố kiến thức nền','Chưa giải đúng ít nhất nửa số bài cơ bản',true);
 add(31,done.some(t=>t.wrong>=5),'Rất kiên trì','Đã giải đúng sau ít nhất 5 lần thử sai');
 add(32,done.filter(t=>t.wrong>0).length>=2,'Biết tìm và sửa lỗi','Đã sửa được ít nhất 2 bài đã nộp sai');
 add(33,hard.filter(t=>t.tries).length>=2,'Đã thử nhiều bài nâng cao','Đã thử ít nhất 2 bài nâng cao');
 add(34,done.length>=2&&done.filter(t=>t.solo==='solo').length/done.length>=.8,'Tự giải phần lớn bài đúng','Ít nhất 80% bài đúng được ghi nhận tự làm');
 add(35,done.some(t=>t.returned),'Quay lại giải đúng bài từng bỏ dở','Đã mở lại bài và làm đúng');
 const extra=c.tasks.some(t=>t.optional&&won(t));
 add(36,!home&&extra,'Chủ động làm bài bổ sung','Có bài tự chọn đã giải đúng');
 add(37,!home&&closed&&left.length>=n*.5,'Cần chủ động thử thêm bài',detail,true);
 add(38,closed&&left.filter(t=>t.opened).length>=3,'Còn nhiều bài đã mở nhưng chưa nộp',detail,true);
 add(39,tried.length>=2&&weak.length>=tried.length*.6,'Cần luyện tự giải nhiều hơn','Ít nhất 60% bài đã thử cần trợ giúp đáng kể',true);
 add(40,closed&&basic.length&&basic.every(won)&&hard.length&&hard.every(t=>!t.tries),'Có thể thử thêm bài nâng cao',complete);
 add(41,home&&full&&!(Number.isFinite(finish)&&finish>c.due),'Hoàn thành đầy đủ bài về nhà',complete);
 add(42,home&&full&&finish<=c.due-day,'Hoàn thành trước hạn ít nhất một ngày',complete);
 add(43,home&&first>=c.start&&first<=c.start+Math.min(day,window/4)&&first<=c.due&& !late,'Nộp bài sớm','Bắt đầu trong ngày đầu tiên');
 add(44,home&&extra,'Làm thêm bài ngoài yêu cầu','Có bài tự chọn đã giải đúng');
 add(45,home&&full&&a&&b&&[a,b].every(v=>v.done.length===v.n),'Hoàn thành đủ 3 đợt bài về nhà','Ba đợt liên tiếp hoàn thành đầy đủ');
 add(46,home&&!over&&left.length&&c.due-now<=day,'Sắp đến hạn nộp bài',complete,true);
 add(47,home&&!over&&!tried.length&&now>=c.start+window/2,'Chưa có lượt nộp bài về nhà',detail,true);
 add(48,home&&over&&left.length,p>=80?'Điểm cao, còn '+left.length+' bài chưa nộp':'Chưa nộp đủ bài về nhà',left.length+' bài bắt buộc còn thiếu',true);
 add(49,home&&!left.length&&retry.length&&!(closed&&tasks.every(t=>t.first!=null&&t.first<=c.due)),p>=80?'Điểm cao, còn bài cần sửa':'Đã nộp đủ, còn bài cần sửa',retry.length+' bài chưa đạt điểm tối đa',true);
 add(50,home&&late&&a?.late&&b?.late,'Thường làm bài sát hạn','Ba đợt liên tiếp có lượt nộp đầu sát hạn',true);
 add(51,closed&&delta>=25,'Điểm tăng ít nhất 25 điểm',change);
 add(52,closed&&delta>=10&&delta<25,'Điểm tăng so với lần trước',change);
 add(53,trend&&p>=60&&Math.max(p,a.points,b.points)-Math.min(p,a.points,b.points)<=5,'Phong độ ổn định','Ba lần gần đây chênh nhau tối đa 5 điểm');
 add(54,closed&&expected!=null&&p-expected>=15,'Vượt kỳ vọng',forecast);
 add(55,closed&&expected!=null&&Math.abs(p-expected)<=10,'Điểm gần dự kiến ở đề này',forecast);
 add(56,closed&&expected!=null&&p-expected<=-15,'Điểm thấp hơn dự kiến ở đề này',forecast,true);
 add(57,trend&&delta<=-15&&a.points-b.points<=-15,'Kết quả giảm hai lần liên tiếp','Mỗi lần giảm ít nhất 15 điểm trên thang 100',true);
 add(58,closed&&a&&a.points<50&&p>=80,'Cải thiện rõ ở dạng bài từng gặp khó',change);
 add(59,trend&&[f,a,b].every(x=>x.points>=90),'Ba lần liên tiếp đạt từ 90 điểm','Ba lần liên tiếp đạt từ 90 điểm');
 add(60,trend&&low&&[a,b].every(x=>x.c.threshold!=null&&x.points<x.c.threshold),'Nên trao đổi thêm với gia sư','Ba lần dưới mức gia sư yêu cầu',true);
 const partial=retry.filter(t=>t.score>0);
 const recovered=done.filter(t=>t.wrong>0);
 const firstTwo=tasks.slice(0,2);
 const starts=tried.filter(t=>t.first!==undefined);
 add(61,!home&&!full&&n>=3&&!left.length,'Đã thử sức tất cả các bài',detail);
 add(62,!full&&n>=3&&firstTwo.every(t=>won(t)&&t.correct&&t.wrong===0),'Đúng ngay lần đầu ở hai bài đầu đề','Cả bài 1 và bài 2 đều đúng ngay lượt nộp đầu');
 add(63,!home&&closed&&n>=3&&retry.length===1&&!left.length,'Chỉ còn một bài cần sửa','Bài '+(tasks.indexOf(retry[0])+1)+' chưa đạt điểm tối đa',true);
 add(64,partial.length>0,'Đã lấy được một phần điểm',partial.length+' bài đã có điểm nhưng chưa đạt điểm tối đa');
 add(65,recovered.length===1&&recovered[0].wrong<5,'Đã sửa đúng bài '+(tasks.indexOf(recovered[0])+1),'Con đã đạt điểm tối đa cho bài này sau khi nộp lại');
 add(66,closed&&a&&a.retry.length>retry.length&&done.length>a.done.length&&!left.length,'Ít bài cần sửa hơn','Số bài cần sửa giảm từ '+a?.retry.length+' xuống '+retry.length);
 add(67,done.length>=2&&hard.some(won)&&basic.some(won),'Giải được cả bài cơ bản và nâng cao','Có bài đúng ở cả hai mức độ');
 add(68,home&&starts.length===n&&starts.every(t=>t.first!<=c.due)&&!full&&closed,'Nộp đúng hạn, còn bài cần sửa','Tất cả bài bắt buộc đã có lượt nộp trước hạn',true);
 add(69,home&&full&&finish>c.due&&Number.isFinite(finish),'Đã hoàn thành bù','Con đã làm đúng tất cả bài sau khi hết hạn');
 add(70,closed&&a&&a.left.length>0&&!left.length&&n>=2,'Không còn bỏ sót bài','Lần trước chưa nộp '+a?.left.length+' bài, lần này đã nộp đủ');
 add(71,closed&&a&&b&&done.length>a.done.length&&a.done.length>b.done.length,'Tăng số bài đúng hai lần liền','Số bài đúng qua ba lần là '+[b?.done.length,a?.done.length,done.length].join(' → '));
 add(72,home&&starts.length>=2&&new Set(starts.map(t=>Math.floor((t.first!+7*3600000)/day))).size>=2,'Chia bài tập ra nhiều ngày','Có bài bắt đầu nộp vào ít nhất hai ngày khác nhau');
 if(harder&&p>=80&&harder.points>=80&&p>=harder.points-3&&tasks.every(t=>!harder.tasks.some(v=>v.id===t.id))){
   const difficulty=(list:Exercise[])=>sum(list.map(t=>t.b!*t.max))/total;
   add(73,difficulty(tasks)>difficulty(harder.tasks)+1e-6,'Giữ điểm cao khi đề khó hơn','Hai đề cùng chủ đề và thời lượng đều đạt từ 80 điểm');
 }
 return {out,previous};
}

function displayScore(value:number,goal?:number){
 const rounded=Math.round(value);
 if([80,95,goal].some(t=>t!=null&&value<t&&rounded>=t))return Math.floor(value*1e6)/1e6;
 return rounded;
}

const priority=[60,48,57,49,47,46,1,51,9,15,31,41,59,8,7,10,52,11,54,56,24,30,6,32,34,21,22,25,28,43];
function group(id:number){
 if([37,38,46,47,48,49,61,63,68,70].includes(id))return 'submission';
 if([72].includes(id))return 'participation';
 if(id===62)return 'accuracy';
 if([42,69,41,45].includes(id))return 'completion';
 if([64,67].includes(id))return 'result';
 if(id===65)return 'habit';
 if([1,2,3,4,5,6,7,8].includes(id))return 'rank';
 if([21,22,23,24,28,29,30].includes(id))return 'result';
 if([25,26,27].includes(id))return 'accuracy';
 if(id>=11&&id<=20)return 'pace';
 if(id>=51||id===10)return 'trend';
 if(id>=42)return 'home';
 return 'habit';
}
export function chooseLabels(c:Contest,eligible:Label[],preferred?:number,seen=new Set<number>()){
 const options=eligible.filter(x=>!c.hidden.includes(x.id));
 const selected:Label[]=[];
 const ranked=[preferred,...priority,...options.map(x=>x.id)];
 const order=[c.approved,69,48,68,49,46,47,63,60,57,73,42,45,...ranked.filter(id=>id&&!seen.has(id)),...ranked];
 for(const id of order){
  const item=options.find(x=>x.id===id);
  if(!item||selected.some(x=>group(x.id)===group(item.id))||selected.length===3)continue;
  const conflicts=[[21,22,41,42,45,69],[14,42,69],[43,50,47],[23,24,60],[21,24,60],[22,24,60],[28,30],[34,39],[54,56],[25,62],[61,63,64,68,49],[66,63],[59,60],[31,65],[14,43],[73,21,22]];
  if(conflicts.some(ids=>ids.includes(item.id)&&selected.some(s=>ids.includes(s.id))))continue;
  if(seen.has(item.id)&&selected.length>=1&&item.id!==c.approved&&!item.attention)continue;
  if(item.attention&&selected.filter(x=>x.attention).length>=2)continue;
  if(item.id===53&&c.approved!==53&&options.some(x=>x.id===60))continue;
  const label=c.approved===id&&c.wording?{...item,text:c.wording}:item;
  if(!selected.some(t=>t.text===label.text))selected.push(label);
 }
 return selected;
}
export function parentCard(f:Entry,analysis:ReturnType<typeof evaluate>,ai?:number,seen=new Set<number>()){
 const {c,n,done,left,retry,points,closed}=f;
 const {out,previous}=analysis;
 const home=c.category==='homework',full=done.length===n;
 const minimum=Math.min(c.minimum??n,n);
 const solved=home?done.filter(t=>(t.finished??t.first??c.due)<=c.due).length:done.length;
 const status=c.away?'Vắng mặt':c.pending?'Đang chấm':solved>=minimum?'Đã hoàn thành':
   left.length===n?'Chưa làm':!solved?'Cần sửa':'Chưa làm hết';
 // A task quota supersedes the previous score goal and full-paper reminders.
 const options=c.minimum?out.filter(t=>t.id!==23&&t.id!==24&&t.id!==60&&
   (!t.attention||solved<minimum)):out;
 const labels=chooseLabels(c,options,ai,seen);
 const attention=c.away||c.pending?[]:out.filter(x=>[57,60,17,30].includes(x.id)&&!c.hidden.includes(x.id));
 const slow=f.speed&&previous[0]?.speed&&f.speed>=1.5*previous[0].speed;
 const alerts=attention.map(x=>x.text);
 if(!c.away&&!c.pending&&slow)alerts.push('Cần thêm thời gian so với lần trước');
 if(home&&!c.away&&!c.pending&&closed&&left.length&&previous[0]?.left.length)alerts.push('Hai đợt liên tiếp còn bài chưa nộp');
 const tasks=c.tasks.flatMap((t,i)=>t.optional?[]:[{number:i+1,status:won(t)?'Đã đúng':t.tries?'Cần sửa':'Chưa nộp'}]);
 const story=c.pending?'Đang chờ kết quả chính thức.':c.away?'Chưa ghi nhận con có mặt ở buổi học này.':
   full?'Con đã giải đúng toàn bộ bài bắt buộc.':
   [left.length?'Còn '+left.length+' bài chưa nộp':'',retry.length?'Bài '+tasks.filter(t=>t.status==='Cần sửa').map(t=>t.number).join(', ')+' cần sửa':''].filter(Boolean).join('. ')+'.';
 const action=c.away?'Anh/chị nhờ gia sư gửi nội dung buổi con đã nghỉ.':
  c.pending?'Anh/chị đợi kết quả chấm xong rồi cùng con xem lại bài.':
  alerts.length?'Anh/chị trao đổi với gia sư để chọn một dạng bài cần ôn trước buổi tới.':
  home&&left.length?'Anh/chị cùng con chọn thời gian làm nốt bài '+tasks.find(t=>t.status==='Chưa nộp')?.number+'.':
  retry.length?'Anh/chị nhờ con kể đã vướng ở đâu trong bài '+tasks.find(t=>t.status==='Cần sửa')?.number+' rồi cùng con chọn lúc thử lại.':
  full?'Anh/chị ghi nhận nỗ lực của con và để con kể cách giải bài mình thích nhất.':
  'Anh/chị khuyến khích con thử một bài vừa sức trước.';
 return {key:c.key,room:c.room,sessionId:c.sessionId,name:c.name,date:c.date,category:c.category,due:c.due,pending:c.pending,away:c.away,
   total:n,solved,minimum,status,left:left.length,retry:retry.length,closed,points:displayScore(points,c.threshold),
   rank:c.rank,size:c.classSize,average:c.average===undefined?undefined:Math.round(c.average),
   avgSolved:c.avgSolved===undefined?undefined:Math.round(c.avgSolved*10)/10,
   labels,ai:!!ai&&labels.some(x=>x.id===ai),approved:labels.some(x=>x.id===c.approved),note:c.note,
   story:c.minimum&&!c.pending&&!c.away?(solved>=minimum?'Con đã đạt yêu cầu của gia sư.':'Con còn thiếu '+(minimum-solved)+' bài đúng so với yêu cầu.'):story,
   action,alerts:c.minimum?[]:alerts,tasks,question:retry.length?'Nếu được làm lại, con muốn thử cách nào khác?':
    full?'Bài nào con thấy thú vị nhất? Con kể cho bố mẹ nghe được không?':'Con muốn được giúp ở bước nào nhất?',
   trend:closed&&!c.pending&&!c.away?[f,...previous].slice(0,5).reverse().map(x=>({date:x.c.date,name:x.c.name,points:Math.round(x.points)})):[]};
}
export type HistoryCard=ReturnType<typeof parentCard>;

