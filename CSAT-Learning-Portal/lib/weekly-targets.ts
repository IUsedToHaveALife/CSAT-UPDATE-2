import {difficulties,type Suggestion,type Topic} from './learning-progress';
import type {TargetTask} from './topic-targets';
import type {Evidence} from './oj-mastery';

const DAY=86400000;
export const shiftDate=(date:string,n:number)=>new Date(Date.parse(date)+n*DAY).toISOString().slice(0,10);
export function lastSunday(now:Date){
  const local=new Date(now.getTime()+7*3600000);
  const weekday=local.getUTCDay();
  return shiftDate(local.toISOString().slice(0,10),-(weekday||((local.getUTCHours()===23&&local.getUTCMinutes()===59)?0:7)));
}
export type Learner={id:string;rows:Evidence[];scores:Record<string,Suggestion>};
export type Decision={status:'hold'|'ready';reason:string;achievements?:Record<string,string>;
  facts?:{classwork:number;homework:number;other:number;support:number;coverage:number;goal:boolean}};
export const hold=(reason:string):Decision=>({status:'hold',reason});

export function weeklyDecision(topic:Topic,week:string,tasks:TargetTask[],students:Learner[],size:number,goalCount:number):Decision{
  const target=topic.body.target;
  if(!topic.published||!topic.body.taught||target===2000)return hold('Giữ nguyên mức hiện tại.');
  const start=shiftDate(week,-27),monday=shiftDate(week,-6);
  const byId=new Map<number,TargetTask>();
  for(const t of tasks){
    if(!t.date||t.date<start||t.date>week||!t.topics.includes(topic.ref)||!difficulties.includes(t.level))continue;
    if(byId.has(t.id)&&byId.get(t.id)?.level!==t.level)return hold('Độ khó bài tập chưa thống nhất.');
    byId.set(t.id,t);
  }
  const assigned=[...byId.values()];
  if(assigned.length<3||assigned.filter(t=>t.level>target).length<2)
    return hold('Chưa đủ bài vượt mức trong 4 tuần gần nhất.');
  const achievements:Record<string,string>={};
  let eligible=0,support=0,weak=0;
  for(const student of students){
    const score=student.scores[topic.class_id+':'+topic.ref];
    if(!score)continue;
    if(score.level==='solid'||score.level==='master')achievements[student.id]=score.level;
    const unique=new Map<number,Evidence>();
    for(const r of student.rows){
      if(r.day<start||r.day>week||!r.tags.includes(topic.ref)||byId.get(r.problem_id)?.level!==r.difficulty||r.difficulty<target)continue;
      if((unique.get(r.problem_id)?.day??'')<=r.day)unique.set(r.problem_id,r);
    }
    const rows=[...unique.values()];
    const fresh=rows.filter(r=>r.day>=monday);
    if(rows.length<3||!fresh.length)continue;
    eligible++;
    const solved=rows.filter(r=>r.solved&&r.help!=='solution'&&r.help!=='tutor');
    const rate=solved.length/rows.length;
    if(rate<.5||score.level==='help')weak++;
    const timed=solved.filter(r=>r.help==='solo'&&r.seconds!==null&&r.seconds>=60);
    const slow=timed.filter(r=>r.seconds!>60*(15+10*difficulties.indexOf(r.difficulty)));
    const fastEnough=timed.length<3||slow.length<=timed.length/2;
    if(achievements[student.id]&&rate>=.8&&fastEnough&&
      solved.filter(r=>r.difficulty>target&&r.help==='solo').length>=2&&
      solved.some(r=>r.day>=monday&&r.difficulty>target))support++;
  }
  // Count each learner once, including missing accounts in the denominator.
  if(size<1||eligible<Math.ceil(size*2/3))return hold('Chưa đủ học sinh có bài làm mới trong tuần.');
  if(weak>=Math.ceil(size/3))return hold('Nhiều học sinh còn gặp khó khăn. Gia sư nên ôn lại chủ đề này.');
  if(support<Math.ceil(size*2/3))return hold('Lớp cần luyện thêm trước khi nâng mức.');
  const count=(kind:string)=>assigned.filter(t=>t.category===kind).length;
  return {status:'ready',achievements,reason:'Đa số học sinh đã tự giải được bài vượt mức.',
    facts:{classwork:count('classwork'),homework:count('homework'),other:count('other'),
      coverage:Math.round(eligible*100/size),support:Math.round(support*100/size),goal:goalCount>=2&&goalCount>size/2}};
}
