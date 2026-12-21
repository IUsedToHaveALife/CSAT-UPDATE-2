import { z } from 'zod';
import { difficulties, subjects, type Level, type Suggestion, type Progress, type Topic, type Mark, type Assessment, type ExamEntry, type ExamEvidence, type PartCheck } from './learning-progress';
import { getVietnamDate } from './calendar';

const stamp=z.iso.datetime({offset:true});
const difficulty=z.number().int().refine(v=>difficulties.includes(v));
const problem=z.object({
 problem_id:z.number().int().positive(), tags:z.array(z.string().regex(/^[A-D]\d{2}$/)).max(64), difficulty,
 seconds:z.number().int().nonnegative().nullable().optional(), returned:z.boolean().optional(),
});
const opening=problem.extend({
 b:z.number().finite().optional(), destination_b:z.number().finite().optional(),
 opened:stamp, switched:stamp.nullable().optional(), destination_difficulty:difficulty.nullable().optional(),
}).refine(r=>!r.switched||Date.parse(r.opened)<=Date.parse(r.switched));
const evidence=problem.extend({
 exam:z.object({code:z.string(),switches:z.number().nonnegative().optional(),longest:z.number().nonnegative().nullish(),
   debug:z.number().nonnegative().optional(),errors:z.array(z.string()),groups:z.array(z.object({
   batch:z.number().int().positive(),earned:z.number().nonnegative(),possible:z.number().positive(),
   seconds:z.number().nonnegative().nullish(),verdict:z.string()
 }).refine(x=>x.earned<=x.possible)).max(32)}).optional(),
 day:z.iso.date(),solved:z.boolean(),wrong:z.number().int().nonnegative(),
 help:z.enum(['solo','hint','tutor','solution']).nullable(),seconds:z.number().int().nonnegative().nullable(),
 last_attempt:stamp.optional(), unfinished_seconds:z.number().int().nonnegative().nullable().optional(), rapid:z.number().int().nonnegative().optional(),
});
export const masteryPayload=z.object({profile_id:z.number().int().positive(),complete:z.literal(true),
 model_v2:z.unknown().optional(),from_date:z.iso.date(),until_date:z.iso.date(),problems:z.array(evidence).max(10000),openings:z.array(opening).max(10000).optional()});
export type Evidence=z.infer<typeof evidence>;
const dayNumber=(value:string)=>Date.parse(value)/86400000;
const mean=(a:number[])=>a.reduce((n,x)=>n+x,0)/a.length;
const solvedRate=(rows:Evidence[])=>mean(rows.map(p=>Number(p.solved)));

// OJ supplies the outcome at the first official full AC, or the latest attempt for unsolved problems.
// One row per problem per window. Discard the older window's row for repeats.
function groupEvidence(rows:Evidence[],today:string){
 const age=(r:Evidence)=>dayNumber(today)-dayNumber(r.day);
 const groups=[new Map<number,Evidence>(),new Map<number,Evidence>()];
 for(const r of rows){
  const days=age(r);
  if(!Number.isInteger(days)||days<0||days>=56)throw new Error('Ngày nộp nằm ngoài kỳ.');
  const group=groups[Math.floor(days/28)];
  if(group.has(r.problem_id))throw new Error('Bài trùng trong cùng kỳ.');
  group.set(r.problem_id,r);
 }
 return {age,groups};
}
export function assess(rows:Evidence[],code:string,target:number,today=getVietnamDate(),mark?:Mark|null):Suggestion {
 return scoreTopic(groupEvidence(rows,today),code,target,mark);
}
function scoreTopic({age,groups}:ReturnType<typeof groupEvidence>,code:string,target:number,mark?:Mark|null,probability?:number):Suggestion {
 const [recent,previous]=groups.map(g=>[...g.values()].filter(r=>r.tags.includes(code)));
 const items=[...new Map([...groups[1],...groups[0]]).values()].filter(r=>r.tags.includes(code));
 const solved=items.filter(r=>r.solved), standard=items.filter(r=>r.difficulty>=target);
 const advanced=items.filter(r=>r.difficulty>target||target===2000&&r.difficulty===target);
 const timed=solved.filter(r=>r.help==='solo'&&r.seconds!==null&&r.seconds>=60);
 const summary={count:items.length,solved:solved.length,recent:recent.length,previous:previous.length,
   advanced:advanced.length,passed:advanced.filter(r=>r.solved).length,
   timed:timed.length,independent:solved.filter(r=>r.help==='solo').length};
 if(items.length<5)return {...summary,score:null,level:null};
 const weight=(r:Evidence)=>(age(r)<28?2:1)*(r.difficulty<target?.6:1);
 const sum=(list:Evidence[])=>list.reduce((n,r)=>n+weight(r),0);
 const shadow=probability!==undefined;
 const factors=[[shadow?15:30,sum(solved)/sum(items)]];
 if(shadow)factors.push([30,probability]);
 if(advanced.length)factors.push([shadow?10:15,solvedRate(advanced)]);
 if(solved.length)factors.push([5,mean(solved.map(r=>1/(1+.15*r.wrong)))]);
 const help={solo:1,hint:.7,tutor:.4,solution:.1};
 const declared=solved.flatMap(r=>r.help?[help[r.help]]:[]);
 if(declared.length)factors.push([5,mean(declared)]);
 if(timed.length>=3)factors.push([shadow?5:10,mean(timed.map(r=>Math.min(1,(15+10*difficulties.indexOf(r.difficulty))*60/r.seconds!)))]);
 const weeks=(list:Evidence[])=>new Set(list.map(r=>Math.floor(age(r)/7))).size;
 if(weeks(items)>=2)factors.push([shadow?10:15,weeks(solved)/weeks(items)]);
 if(mark!=null)factors.push([20,mark/100]);
 const raw=100*factors.reduce((s,[w,v])=>s+w*v,0)/factors.reduce((s,[w])=>s+w,0);
 const score=raw%1===.5&&Math.floor(raw)%2===0?Math.floor(raw):Math.round(raw);
 let level:Level=score>=45?'growing':'help';
 if(score>=85&&(!shadow||probability>=.85)&&advanced.filter(r=>r.solved&&r.help==='solo').length>=2&&solvedRate(advanced)>=.7)level='master';
 else if(shadow){
  if(score>=70&&probability>=.7&&standard.filter(r=>r.solved).length>=2)level='solid';
 }else if(score>=70&&standard.length>=2&&solvedRate(standard)>=.6&&standard.some(r=>r.solved&&r.help!=='tutor'&&r.help!=='solution'))level='solid';
 return {...summary,level,score,...(shadow&&level==='growing'&&score>=70&&probability>=.7&&standard.filter(r=>r.solved).length<2?{needsTarget:true}:{})};
}

export function publishedTopics(progress:Progress):Topic[] {
 return progress.entries.filter((entry):entry is Topic=>entry.kind==='topic'&&entry.published&&entry.body.taught
   && Object.hasOwn(subjects,entry.ref)&&difficulties.includes(entry.body.target));
}
export function buildTopicScores(rows:Evidence[],progress:Progress,today:string,probabilities?:ReadonlyMap<string,number>):Record<string,Suggestion> {
 const grouped=groupEvidence(rows,today);
 return Object.fromEntries(publishedTopics(progress).map(topic=>[
  topic.class_id+':'+topic.ref,scoreTopic(grouped,topic.ref,topic.body.target,publishedReview(progress,topic)?.body.mark,probabilities?.get(topic.class_id+':'+topic.ref))
 ]));
}
export function publishedReview(progress:Progress,topic:Topic) {
 return progress.entries.find((r):r is Assessment=>r.kind==='assessment'&&r.published&&r.class_id===topic.class_id&&
   r.ref===topic.ref&&r.body.topic_revision===topic.revision);
}

// Evaluate each unique (skill, difficulty) once. Do not transfer a tutor's mark
// or override across classes, unpublished lessons, versions or difficulty levels.
export function estimateExam(rows:Evidence[],progress:Progress,exam:ExamEntry,today:string):ExamEvidence {
 const grouped=groupEvidence(rows,today);
 const topics=publishedTopics(progress).filter(t=>t.class_id===exam.class_id);
 const strengths=new Map<string,Level|'unknown'|null>();
 let ready=0,unknown=0,unclassified=0,total=0;
 const checks:PartCheck[]=exam.body.parts.map(part=>{
  const tags=[part.code,...(part.requires??[])].filter(Boolean);
  const weak:string[]=[];
  let effort=0,missing=!tags.length;
  if(missing)unclassified++;
  for(const code of tags){
   const key=code+':'+part.target;
   if(!strengths.has(key)){
    const topic=topics.find(t=>t.ref===code&&t.body.target===part.target);
    const review=topic?publishedReview(progress,topic):undefined;
    strengths.set(key,review?.body.level??scoreTopic(grouped,code,part.target,review?.body.mark).level);
   }
   const level=strengths.get(key);
   if(!level||level==='unknown')missing=true;
   if(level!=='solid'&&level!=='master'){weak.push(code);effort+=level==='growing'?1:2;}
  }
  const points=Math.round(part.points*100);
  total+=points;
  if(missing)unknown+=points;
  else if(!weak.length)ready+=points;
  return {status:missing?'unknown':weak.length?'practice':'ready',weak,effort};
 });
 return {checks,total:total/100,credited:unknown===total?null:ready/100,unknown:unknown/100,
  mastered:[...strengths.values()].filter(level=>level==='solid'||level==='master').length,
  requirements:strengths.size+unclassified};
}
