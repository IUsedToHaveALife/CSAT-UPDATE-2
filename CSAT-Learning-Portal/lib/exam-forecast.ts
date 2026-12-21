import {trialWeights,eligibleTrials} from './exam-trials.ts';
import {breakdown,plan,scenarios,diagnose,type Bank} from './exam-depth.ts';
import type {ExamEntry,Progress,Suggestion} from './learning-progress';
import type {Evidence} from './oj-mastery';
import type {ExamGoal} from './exam-settings';

const day=86400000;
const round=(v:number)=>Math.round((v+1e-9)*100)/100;
export const awards=['Nhất','Nhì','Ba','Khuyến khích'];
export type Point={date:string;score:number};
export type Close={date:string;forecasts?:{key:string;score:number}[]};

// Keep the last observation within each Monday–Sunday week, with no interpolation.
export function weekly(history:Close[],key:string,live:Point){
  const weeks=new Map<number,Point>();
  const rows=history.flatMap(h=>h.date>=live.date?[]:(h.forecasts??[]).filter(f=>f.key===key).map(f=>({date:h.date,score:f.score})));
  for(const p of [...rows.sort((a,b)=>a.date.localeCompare(b.date)),live]){
    weeks.set(Math.floor((Date.parse(p.date)/day+3)/7),p);
  }
  return [...weeks.values()].slice(-5);
}
export function readiness(gap:number|null,max:number){
  if(gap===null)return 'Chưa đủ dữ liệu';
  if(gap<=-.05*max)return 'Vượt mức';
  if(gap<=0)return 'Đạt mức';
  if(gap<=.10*max)return 'Tiệm cận';
  if(gap<=.25*max)return 'Cần nỗ lực thêm';
  return 'Còn khoảng cách lớn';
}
export function forecast(exam:ExamEntry,g:ExamGoal,progress:Progress,topics:Record<string,Suggestion>,
  rows:Evidence[],date:string,library:Bank=[],examBands?:ReadonlyMap<string,number>){
  const body=exam.body,max=body.total;
  if(!exam.published||g.ref!==exam.ref||g.revision!==exam.revision||g.format!==body.format||
    max!==(g.format==='specialized'?10:20)||!body.parts.length||round(body.parts.reduce((a,p)=>a+p.points,0))!==max)return;
  const recent=new Map<number,Evidence>();
  for(const r of rows)if(r.day<=date&&(!recent.has(r.problem_id)||recent.get(r.problem_id)!.day<r.day))recent.set(r.problem_id,r);
  const parts=body.parts.map(part=>{
    const codes=[part.code,...(part.requires??[])];
    const skills=codes.map(code=>{
      const topic=progress.entries.find(t=>t.kind==='topic'&&t.class_id===exam.class_id&&t.ref===code&&t.published&&t.body.taught);
      const key=exam.class_id+':'+code;
      const p=topic?.kind!=='topic'?undefined:topic.body.target===part.target
        ?topics[key]?.probability:examBands?.get(key+':'+part.target);
      return {code,p:p!==undefined&&p>=0&&p<=1?p:null};
    }).sort((a,b)=>(a.p??-1)-(b.p??-1));
    const {code,p}=skills[0];
    const times=[...recent.values()].flatMap(r=>r.difficulty===part.target&&r.solved&&r.help==='solo'&&
      codes.every(c=>r.tags.includes(c))&&r.seconds&&r.seconds>=60?[r.seconds/60]:[]).sort((a,b)=>a-b);
    const n=times.length;
    return {name:part.name||code,code,max:part.points,estimate:p===null?null:p*part.points,
      time:n>=3?(times[Math.floor(n/2)]+times[Math.floor((n-1)/2)])/2:null};
  });
  const evidence=[...recent.values()].filter(r=>body.parts.some(p=>p.target===r.difficulty&&r.tags.includes(p.code)));
  const groups=breakdown(body,evidence,parts.map(p=>p.estimate===null?null:p.estimate/p.max),library);
  groups?.forEach((part,i)=>{
    if(part.stages.some(s=>s.samples))parts[i].estimate=part.estimate;
  });
  const duration=parts.some(p=>p.time===null)?null:parts.reduce((a,p)=>a+p.time!,0);
  const factor=duration?Math.min(1,g.minutes/duration):1;
  const expired=g.due<date;
  const base=expired||parts.some(p=>p.estimate===null)?null:parts.reduce((a,p)=>a+p.estimate!,0)*factor;
  const selected=eligibleTrials(g.trials,date).filter(t=>t.comparable&&t.minutes<=g.minutes).slice(-3);
  const weights=trialWeights(selected,body,g.minutes);
  const trials=selected.map(({date,score,minutes,comparable})=>({date,score,minutes,comparable}));
  const w=weights.reduce((n,t)=>n+t.weight,0);
  const contribution=trials.reduce((a,t,i)=>a+t.score*weights[i].weight,0);
  const score=base===null?null:round(base*(1-w)+contribution);
  const target=g.format==='specialized'?(g.other===null?null:Math.max(0,Math.ceil((g.cutoff-g.other)*100/g.weight-1e-8)/100)):g.levels[g.award];
  const gap=score===null||target===null?null:round(target-score);
  const days=(Date.parse(g.due)-Date.parse(date))/day;
  const depth=groups&&!expired?{groups,diagnosis:diagnose(evidence),
    ...plan(groups,g,days),scenarios:score===null?[]:scenarios(groups,{...g,trials},factor,target,w,contribution)}:undefined;
  const focus=depth?.study.length&&score!==null?groups![depth.study[0].i].topic:parts.slice().sort((a,b)=>(b.max-(b.estimate??0))-(a.max-(a.estimate??0)))[0].code;
  const best=parts.filter(p=>p.estimate!==null).sort((a,b)=>b.estimate!/b.max-a.estimate!/a.max)[0]?.code;
  return {date,school:body.school,exam:body.exam,version:body.version,goal:{...g,trials},max,target,gap,expired,
    days,depth,weights,base:base===null?null:round(base),score,focus,best,
    level:readiness(gap,max),duration:duration===null?null:round(duration),limited:factor<1,
    total:g.format==='specialized'&&g.other!==null&&score!==null?round(g.other+score*g.weight):null,
    parts:parts.map(p=>({...p,estimate:p.estimate===null?null:round(p.estimate)}))};
}
export type Forecast=NonNullable<ReturnType<typeof forecast>>;

