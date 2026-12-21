import catalog from './companion-cards.json';
import type {Evidence} from './oj-mastery';
import type {Performance} from './learning-insights';

export const day=86400000;
export const vnDay=(ms:number)=>new Date(ms+7*3600000).toISOString().slice(0,10);
export type Row=Evidence & {prediction?:Performance;methods?:Record<string,string>;partial?:boolean;pending?:boolean;independent?:boolean};
export type Task={id:number;state:'missing'|'pending'|'retry'|'done'|'unknown'|'exempt';first?:number;repaired?:boolean;completed?:number};
export type Work={key:string;start:number;due:number;late:boolean;tasks:Task[]};
export type TopicState={name:string;target:number;level:string;revision:number;taughtAt?:number;confirmedAt?:number;signal?:string|null;override?:boolean;auto?:string;count:number};
export type Decision={id:number;action:'pin'|'hide'|'approve';reason:string;until:string;topic?:string;next?:number};
export type Settings={flags:number[];focus:string;review:string[];rest:boolean;exam:boolean;next?:number;decisions:Decision[]};
export type Data={now:number;rows:Row[];work:Work[];topics:Record<string,TopicState>;prior?:Record<string,TopicState>;older?:Record<string,TopicState>;history?:Record<string,TopicState>[];makeups?:{id:string;date:string;done:boolean}[];codes:string[];settings:Settings};
export type Card={id:number;key:string;title:string;detail:string;action:string;intent:string;priority:number;topic:string;urgent:boolean;pin:boolean};
export type Past={day:string;key:string;evidence:string};
const pct=(x:number)=>Math.round(100*x);
const median=(ns:number[])=>{const a=ns.slice().sort((a,b)=>a-b);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2};
const rate=(a:Row[])=>a.filter(r=>r.solved).length/a.length;
const days=(a:Row[])=>new Set(a.map(r=>r.day)).size;
const hard=(r:Row)=>(r.prediction?.p??1)<=.4;
const solo=(r:Row)=>r.solved&&r.help==='solo';
const timed=(r:Row)=>solo(r)&&(r.seconds??0)>=60;
const known=(r:Row)=>r.solved&&!!r.help;
const clock=(ms:number)=>new Date(ms+7*3600000).toISOString().slice(11,16);
const shortDate=(ms:number)=>vnDay(ms).slice(5).split('-').reverse().join('/');
export function taskState(id:number,submissions:{problem_id:number;submitted_at:string;official:boolean;score:number|null;max_score:number;status:string}[],start:number,exempt:boolean):Task{
 if(exempt)return {id,state:'exempt'};
 const attempts=submissions.filter(x=>x.problem_id===id&&Date.parse(x.submitted_at)>=start).sort((a,b)=>Date.parse(a.submitted_at)-Date.parse(b.submitted_at));
 if(!attempts.length)return {id,state:'missing'};
 if(attempts.some(x=>x.status==='withheld'))return {id,state:'unknown'};
 const full=attempts.find(x=>x.official&&x.status==='available'&&x.score===x.max_score);
 const state=full?'done':attempts.some(x=>!x.official||x.status==='pending')?'pending':'retry';
 return {id,state,repaired:!!full&&attempts.slice(0,attempts.indexOf(full)).some(x=>x.official&&x.status==='available'&&x.score!==null&&x.score<x.max_score),first:Date.parse(attempts[0].submitted_at),completed:full?Date.parse(full.submitted_at):undefined};
}

export function eligible(input:Data){
 const {now,work,settings:s,topics,prior,older}=input;
 const today=vnDay(now);
 const age=(r:Row)=>(Date.parse(today)-Date.parse(r.day))/day;
 const valid=input.rows.filter(r=>!r.pending&&age(r)>=0&&age(r)<56);
 const a=valid.filter(r=>age(r)<28),b=valid.filter(r=>age(r)>=28);
 const week=a.filter(r=>age(r)<7);
 const cards:Card[]=[];
 const add=(id:number,detail:string,topic='',unit='',priority=50,urgent=false)=>{
   const [,intent,,title,,action]=catalog[id-1];
   if(title.includes('{chủ đề}')&&!topics[topic])return;
   const fill=(t:string)=>t.replaceAll('{chủ đề}',topics[topic]?.name??'');
   const decision=s.decisions.find(d=>d.id===id&&d.until>=today&&(!d.topic||d.topic===topic)&&d.reason.trim());
   if(decision?.action==='hide')return;
   const pin=decision?.action==='pin';
   const rank=pin?0:decision?.action==='approve'?1:priority;
   const key=[id,topic,unit].join('/');
   if(!cards.some(c=>c.key===key))cards.push({id,key,topic,title:fill(title),intent,action:fill(action),detail,priority:rank,urgent,pin});
 };
 const batches=work.filter(w=>w.start<=now&&w.due>w.start&&w.tasks.some(t=>t.state!=='exempt')&&!w.tasks.some(t=>t.state==='unknown')).sort((x,y)=>x.due-y.due);
 let outstanding=false;
 for(const w of batches){
   const tasks=w.tasks.filter(t=>t.state!=='exempt'),n=tasks.length;
   const missing=tasks.filter(t=>t.state==='missing').length;
   const done=tasks.filter(t=>t.state==='done').length;
   const left=(w.due-now)/3600000;
   const detail='Đã nộp '+(n-missing)+'/'+n+' bài bắt buộc. Hạn '+clock(w.due)+' ngày '+shortDate(w.due)+'.';
   if(missing){
     outstanding ||= left>0||w.late;
     if(!s.rest&&left>0&&left<=24)add(1,detail,'',w.key,4,true);
     if(!s.rest&&left<=-12&&left>=-168&&w.late)add(2,detail,'',w.key,3,true);
   }else if(tasks.some(t=>t.state==='pending')){
     add(61,detail,'',w.key,11);
   }else{
     if(done<n&&left>=-168){
       add(3,'Con đã nộp đủ '+n+' bài. Còn '+(n-done)+' bài chưa đạt trọn điểm.','',w.key,10);
       const card=cards.find(c=>c.id===3&&c.key==='3//'+w.key);
       if(card&&n-done===1){
         const number=w.tasks.findIndex(t=>t.state==='retry')+1;
         card.title='Con đã nộp đủ bài, còn một bài cần sửa';
         card.action='Anh/chị hãy khen con đã nộp đủ bài và hỏi “Ở bài '+number+', con còn vướng bước nào?”';
       }
     }
     if(done===n){
       const last=Math.max(...tasks.map(t=>t.completed??0));
       if(last<=w.due&&now-last<=2*day&&tasks.some(t=>t.repaired))add(62,detail,'',w.key,13);
       else if(last<=w.due&&n>=3&&now-last<=2*day)add(4,detail,'',w.key,18);
       if(last>w.due&&now-last<=day)add(5,'Con đã hoàn tất cả '+n+' bài trong đợt này.','',w.key,13);
     }
   }
 }
 const latest=batches.filter(w=>w.due>w.start&&w.tasks.some(t=>t.first!=null&&t.state!=='exempt')).sort((a,b)=>b.start-a.start)[0];
 if(latest&&latest.due>=now-7*day){
   const required=(w:Work)=>w.tasks.filter(t=>t.state!=='exempt');
   const onset=(w:Work)=>(Math.min(...required(w).map(t=>t.first??Infinity))-w.start)/(w.due-w.start);
   const lastTwo=batches.filter(w=>w.due<=latest.start&&w.due-w.start===latest.due-latest.start&&required(w).length===required(latest).length).slice(-2);
   if(onset(latest)<=.5&&lastTwo.length===2&&lastTwo.every(w=>onset(w)>=.75&&onset(w)<=1))add(63,'Con đã nộp bài đầu tiên trong nửa đầu thời gian được giao.','',latest.key,19);
 }
 const closed=batches.filter(w=>w.due<=now&&w.due-w.start>=2*day).slice(-3);
 if(!cards.some(c=>c.id===63)&&closed.length===3&&closed.filter(w=>{
   const first=Math.min(...w.tasks.filter(t=>t.state!=='exempt').map(t=>t.first??Infinity));return first<=w.due&&w.due-first<=day/4;
 }).length>=2)add(6,'Ít nhất 2 trong 3 đợt gần đây có bài nộp đầu trong 6 giờ cuối.');
 const confirm=(id:number)=>s.flags.includes(id)&&s.decisions.some(d=>d.id===id&&(![7,10].includes(id)||d.next===s.next)&&(!d.topic||d.topic===s.focus)&&d.action!=='hide'&&d.reason.trim()&&d.until>=today);
 const focus=topics[s.focus];
 const soon=s.next&&s.next>now&&s.next-now<=2*day;
 if(confirm(7)&&focus&&soon&&['help','growing'].includes(focus.level))add(7,'Gia sư xác nhận con cần ôn '+focus.name+' trước buổi tới.',s.focus,'',2);
 const makeup=input.makeups??[];
 const open=makeup.find(x=>!x.done);
 if(open)add(8,'Gia sư đã giao nội dung học bù cho buổi '+shortDate(Date.parse(open.date))+'.','',open.id,8);
 else if(makeup.length===1)add(9,'Gia sư xác nhận đã học bù buổi '+shortDate(Date.parse(makeup[0].date))+'.','',makeup[0].id);
 if(confirm(10)&&focus?.level==='growing'&&soon)add(10,'Phần cần xem lại là '+focus.name+'.',s.focus,'',9);
 if(confirm(11)&&focus&&!['master','solid'].includes(focus.level))add(11,'Gia sư đã chọn ví dụ ôn '+focus.name+'.',s.focus);
 if(!s.exam&&!s.rest&&a.length>=8&&days(a)<=2)add(13,'Con làm '+a.length+' bài trong '+days(a)+' ngày. Có thể chia bài thành các buổi ngắn hơn.','','',35);
 const activeWeeks=(rows:Row[])=>new Set(rows.map(r=>Math.floor(age(r)/7))).size;
 if(!s.rest&&!s.exam&&activeWeeks(a)>=3&&activeWeeks(b)<=2&&Math.abs(days(a)-days(b))<=1)
   add(66,'Con đã luyện trong '+activeWeeks(a)+' tuần thay vì '+activeWeeks(b)+' tuần ở kỳ trước.');
 else if(days(a)>=12&&activeWeeks(a)>=3)add(14,'Con đã luyện tập trong '+days(a)+' ngày trên 28 ngày qua.');
 if(!s.rest&&!s.exam&&!input.rows.some(r=>r.pending&&age(r)<7)&&!week.length&&days(a.filter(r=>age(r)<21))>=4&&outstanding)add(15,'Trong 7 ngày vừa qua chưa ghi nhận bài nộp mới.');
 const offsets=[...new Set(a.map(age))].sort((x,y)=>x-y);
 if(days(week)>=2&&offsets.some((gap,i)=>i>=2&&offsets[i-1]<7&&gap-offsets[i-1]>=8))
   add(16,'Có ít nhất hai ngày nộp bài sau quãng nghỉ một tuần.');
 const self=days(week.filter(r=>r.independent));
 if(self>=3)add(17,'Con đã tự luyện trong '+self+' ngày ở tuần vừa qua.');
 const successes=a.filter(r=>r.solved);
 const retry=successes.filter(r=>r.wrong>=2),returned=successes.filter(r=>r.returned);
 if(retry.length>=3)add(25,'Con giải đúng '+retry.length+' bài sau ít nhất hai lần sửa mỗi bài.');
 if(returned.length>=3)add(26,'Con hoàn thành '+returned.length+' bài sau khi quay lại.');
 const stuck=week.filter(r=>!r.solved&&r.wrong>=3);
 if(stuck.length>=2)add(27,'Có '+stuck.length+' bài con đã thử ít nhất ba lần trong tuần qua.','','',21);
 const partial=week.filter(r=>r.partial&&!r.solved);
 if(partial.length>=3)add(28,'Có '+partial.length+' bài đã có điểm thành phần.');
 const first=successes.filter(r=>!r.wrong).length;
 if(first>=5&&first>=.8*a.length)add(29,'Con giải đúng ngay lần đầu ở '+first+'/'+a.length+' bài.');
 if(week.filter(r=>(r.rapid??0)>=2).length>=3)add(30,'Trong tuần có ít nhất 3 bài con nộp lại sau chưa đầy một phút.');
 for(const [help,id,min] of [['solo',31,5],['hint',32,4],['solution',33,3],['tutor',34,3]] as const){
   const n=successes.filter(r=>r.help===help).length;
   if(n>=min&&(id===31?n>=.8*successes.length:n>successes.length/2))add(id,'Con đã ghi nhận cách làm này ở '+n+'/'+successes.length+' bài đúng.');
 }
 const codeMap:Record<string,number>={switch:24,gain:37,rising:38,decline:39,challenge:40,foundation:41,ready:42};
 for(const code of input.codes)if(codeMap[code])add(codeMap[code],code==='switch'?'Con chưa quay lại những bài này sau 7 ngày.':codeMap[code]<=39?'Đã đối chiếu hai mốc cách nhau bốn tuần.':'Đã xét độ khó và mức trợ giúp khi làm bài.','','',code==='switch'?12:26);
 const hardReturn=a.filter(r=>r.returned&&hard(r)&&solo(r)).length;
 if(hardReturn>=3)add(52,'Con đã quay lại và tự giải đúng '+hardReturn+' bài khó.');
 const allTime=(xs:Row[])=>median(xs.filter(timed).map(r=>r.seconds!));
 const meanR=(xs:Row[])=>xs.reduce((n,r)=>n+r.prediction!.residual*r.prediction!.weight,0)/xs.reduce((n,r)=>n+r.prediction!.weight,0);
 const ma=a.filter(r=>r.prediction),mb=b.filter(r=>r.prediction);
 if(Math.min(ma.length,mb.length)>=10&&rate(ma)<=rate(mb)-.1&&ma.filter(r=>hard(r)&&solo(r)).length>=mb.filter(r=>hard(r)&&solo(r)).length+2&&meanR(ma)>=meanR(mb))add(57,'Con đã tự giải thêm ít nhất hai bài khó so với bốn tuần trước.');

 for(const [key,t] of Object.entries(topics)){
   const current=a.filter(r=>r.tags.includes(key)),previous=b.filter(r=>r.tags.includes(key));
   const same=(q?:TopicState)=>q&&q.revision===t.revision&&q.target===t.target?q:undefined;
   const last=same(prior?.[key]),before=same(older?.[key]);
   const detail='Chủ đề '+t.name+(current.length?' · '+current.filter(r=>r.solved).length+'/'+current.length+' bài đúng trong 4 tuần.':'.');
   const offer=(id:number,text=detail,rank=45)=>add(id,text,key,'',rank);
   const strong=['solid','master'].includes(t.level);
   const trail=(input.history??[]).map(snapshot=>same(snapshot[key])).filter((x):x is TopicState=>!!x);
   const solid=(x:TopicState)=>['solid','master'].includes(x.level);
   const dip=trail.findIndex(x=>['help','growing'].includes(x.level));
   const regained=strong&&dip>=0&&trail.slice(dip+1).some(solid)&&
     ((t.override&&dip===0)||(dip===1&&last&&solid(last)&&t.count>last.count));
   if(regained)offer(64,detail,14);
   const novel=current.filter(r=>solo(r)&&r.difficulty>=t.target&&r.last_attempt&&Date.parse(r.last_attempt)>(t.taughtAt??Infinity)&&
     !input.rows.some(old=>age(old)>=28&&old.problem_id===r.problem_id)&&r.methods?.[key]);
   if(new Set(novel.map(r=>r.problem_id)).size>=3&&new Set(novel.map(r=>r.methods![key])).size>=2)offer(65,detail,22);
   if(!regained&&strong&&last?.level==='help'&&current.length)offer(12);
   if(t.signal==='strong'&&current.length&&strong)offer(43);
   if(t.signal==='weak'&&current.length&&!strong)offer(44,detail,19);
   const promoted=last?.level===t.level&&before&&before.level!==t.level&&t.count>last.count;
   if(!regained&&t.level==='solid'&&((t.override&&last?.level==='growing')||(promoted&&before?.level==='growing')))offer(45);
   if(!s.rest&&!s.exam&&strong&&s.review.includes(key)&&[...current,...previous].length&&!current.some(r=>age(r)<21)&&!cards.some(c=>c.urgent))offer(46,'Đã ít nhất 21 ngày từ lần luyện gần nhất.');
   const standard=current.filter(r=>r.difficulty===t.target),advanced=current.filter(r=>r.difficulty>t.target||t.target===2000&&r.difficulty===2000);
   if(confirm(47)&&s.focus===key&&standard.length>=5&&rate(standard)>=.8&&advanced.length>=3&&rate(advanced)<.4)offer(47);
   if(!regained&&t.level==='master'&&(promoted||(t.override&&last&&last.level!=='master'))&&advanced.filter(solo).length>=2&&rate(advanced)>=.7)offer(48);
   if(current.filter(r=>!r.solved&&(r.unfinished_seconds??0)>=1500&&age(r)<7&&r.last_attempt&&now-Date.parse(r.last_attempt)>=day).length>=2)offer(53,'Con đã dành ít nhất 25 phút cho mỗi bài trong hai bài còn vướng ở '+t.name+'.',16);
   const prevStd=previous.filter(r=>r.difficulty===t.target);
   const guided=(xs:Row[])=>xs.filter(r=>r.help==='solution').length/xs.length;
   if(Math.min(standard.length,prevStd.length)>=5&&rate(standard)-rate(prevStd)>=.15-1e-10&&guided(standard)<=guided(prevStd)&&[standard,prevStd].every(xs=>xs.filter(r=>r.help).length>=.8*xs.length))
     offer(55,t.name+' · Tỉ lệ đúng tăng từ '+pct(rate(prevStd))+'% lên '+pct(rate(standard))+'%.');
   if([current,previous].every(xs=>{
      const low=xs.filter(r=>r.difficulty<t.target),mid=xs.filter(r=>r.difficulty===t.target);
      return low.length>=5&&rate(low)>=.8&&mid.length>=5&&rate(mid)<.5;
   }))offer(56);
   if(current.filter(r=>!r.solved&&r.partial&&r.prediction&&r.prediction.residual<=-.15).length>=3)offer(58);
   const ordered=[...previous,...current].sort((x,y)=>x.day.localeCompare(y.day));
   if(ordered.some((r,i)=>i>0&&age(ordered[i-1])-age(r)>=15&&age(r)<7&&ordered.slice(i).filter(x=>solo(x)&&x.difficulty>=t.target&&age(r)-age(x)<7&&!ordered.slice(0,i).some(old=>old.problem_id===x.problem_id)).length>=2))offer(59);
   if(confirm(60)&&s.focus===key&&t.override&&['growing','help'].includes(t.level)&&last&&before&&[t,last].every(x=>['solid','master'].includes(x.auto??''))&&standard.filter(r=>r.solved&&r.last_attempt&&Date.parse(r.last_attempt)>(t.confirmedAt??Infinity)).length>=5)offer(60);
   let pairs=0;
   for(const level of new Set(current.map(r=>r.difficulty))){
     const x=current.filter(r=>r.difficulty===level),y=previous.filter(r=>r.difficulty===level);
     const match=x.filter(r=>age(r)<14).sort((u,v)=>(u.last_attempt??u.day).localeCompare(v.last_attempt??v.day));
     let waiting=0;
     for(const r of match){
       if(solo(r)&&waiting){waiting--;pairs++}
       if(known(r)&&!solo(r))waiting++;
     }
     if(x.length>=10&&y.length>=10&&x.length>=1.5*y.length&&x.filter(r=>r.solved).length<=y.filter(r=>r.solved).length)offer(18);
     const share=(list:Row[])=>list.filter(solo).length/list.filter(r=>r.solved).length;
     if([x,y].every(list=>list.filter(known).length>=.8*list.filter(r=>r.solved).length&&list.filter(r=>r.solved).length>=8)&&share(x)-share(y)>=.2-1e-10)offer(35);
     if(y.filter(timed).length<5)continue;
     const base=allTime(y);
     if(x.filter(r=>timed(r)&&r.seconds!>=1.5*base).length>=3)offer(23);
     if(x.filter(timed).length<5)continue;
     const ratio=allTime(x)/base,delta=rate(x)-rate(y);
     const msg=t.name+' · Thời gian tự giải điển hình thay đổi từ '+Math.round(base/60)+' đến '+Math.round(allTime(x)/60)+' phút. Tỉ lệ đúng từ '+pct(rate(y))+'% đến '+pct(rate(x))+'%.';

     if(ratio<=.8&&delta>=-.03000001)offer(19,msg,23);
     if(ratio<=.8&&delta<=-.09999999)offer(20,msg,20);
     if(ratio>=1.2&&delta>=.09999999)offer(21,msg,23);
     if(ratio>=1.3&&delta<=0)offer(22,msg,22);
     if(Math.abs(ratio-1)<.1&&[ma,mb].every(list=>list.filter(timed).length>=5)&&allTime(ma)>=1.2*allTime(mb)&&ma.filter(hard).length/ma.length-mb.filter(hard).length/mb.length>=.2-1e-10&&meanR(ma)>=0)offer(49,msg,21);
     if(ratio<=.8&&delta>=-.03000001&&current.filter(hard).length>=3)offer(50,msg,20);
     for(const [id,filter] of [[51,(r:Row)=>(r.prediction?.p??0)>=.75],[54,hard]] as const){
       const m=x.filter(filter),n=y.filter(filter);
       if(Math.min(m.filter(timed).length,n.filter(timed).length)<5)continue;
       const speed=allTime(m)/allTime(n);
       const wrong=(xs:Row[])=>median(xs.filter(timed).map(r=>r.wrong));
       if((id===51&&speed<=.8&&wrong(m)>=wrong(n)+1)||(id===54&&speed<=1.1&&wrong(m)<=wrong(n)-1&&rate(m)>=rate(n)))offer(id,t.name+' · Số lần sửa điển hình từ '+wrong(n)+' thành '+wrong(m)+'.',18);
     }
   }
   if(pairs>=2)offer(36);
 }
 return cards.sort((x,y)=>x.priority-y.priority);
}

export function pickCards(candidates:Card[],history:Past[],date:string,preferred:number[]=[]){
 const allowed=candidates.filter(c=>{
   if(c.pin||c.urgent||c.priority===1)return true;
   const praise=c.intent==='Động viên';
   return !history.some(h=>h.key===c.key&&h.day<date&&((Date.parse(date)-Date.parse(h.day))/day<(praise?7:3)||(praise&&h.evidence===c.detail)));
 }).sort((a,b)=>{
   // Manual decisions, deadlines and required remediation always outrank optional AI choices.
   if(a.priority<=12||b.priority<=12)return a.priority-b.priority;
   return Number(preferred.includes(b.id))-Number(preferred.includes(a.id))||a.priority-b.priority;
 });
 const main=allowed[0];
 if(!main)return [];
 const incompatible=[[7,42],[10,42],[41,42],[19,20,50,51],[13,14,66],[15,16],[37,38,39],[25,26,52],[22,49]];
 const praise=allowed.find(c=>!incompatible.some(set=>set.includes(main.id)&&set.includes(c.id))&&c.intent==='Động viên'&&c.id!==main.id&&!([1,2,3,4,5,61,62,63].includes(main.id)&&[1,2,3,4,5,61,62,63].includes(c.id))&&(!c.topic||c.topic!==main.topic)&&Math.floor((c.id-1)/6)!==Math.floor((main.id-1)/6));
 return main.intent==='Động viên'||!praise?[main]:[main,praise];
}

// One observation per meaning. Preserve confirmed and urgent cards before model ranking.
type Quick={code:string;title:string;detail:string};
const meanings:Record<string,string>={
  burst:'13',regular:'14',switch:'24',persist:'25',return:'26',first:'29',solo:'31',hint:'32',
  gain:'37',rising:'38',decline:'39',challenge:'40',foundation:'41',ready:'42',progress:'37',drop:'39',flat:'steady'
};
const exclusive=[
 ['13','14','15','16','66'],['25','26','52'],['31','32','33','34','support'],
 ['37','38','39','steady','57'],['40','try'],['41','42','24','hard','basic'],
 ['7','42'],['10','42'],['19','20','50','51'],['43','44'],
 ['above','below','expected','excellent','good','practice','review']
];
export function quickLabels(cards:Card[],items:Quick[],settings:Settings,date:string):Quick[]{
 const hidden=new Set(settings.decisions.filter(d=>d.action==='hide'&&d.until>=date&&!d.topic).map(d=>String(d.id)));
 const chosen:Quick[]=[],used=new Set<string>();
 const add=(id:string,item:Quick)=>{
   if(used.has(id)||chosen.length===3||chosen.some(x=>x.title===item.title))return;
   if(exclusive.some(group=>group.includes(id)&&group.some(x=>used.has(x))))return;
   used.add(id);chosen.push(item);
 };
 for(const c of cards)add(String(c.id),{code:'family-'+c.id,title:c.title,detail:c.detail});
 const priority=(code:string)=>['below','foundation','decline','support','switch','drop'].includes(code)?0:
   ['gain','rising','progress','challenge','above'].includes(code)?1:2;
 for(const item of [...items].sort((a,b)=>priority(a.code)-priority(b.code))){
   const id=meanings[item.code]??item.code;
   if(hidden.has(id)||id==='support'&&(hidden.has('33')||hidden.has('34'))||id==='13'&&(settings.rest||settings.exam))continue;
   add(id,item);
 }
 return chosen;
}
