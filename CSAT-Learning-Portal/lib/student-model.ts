import { z } from 'zod';

// Cong_thuc_mo_hinh_v2.pdf, 11/12/2026. Never infer submissions from totals.
const instant=z.iso.datetime({offset:true});
const score=z.number().nonnegative().max(1e9);
const rate=z.number().min(0).max(1);
const theta=z.number().min(-100).max(100);
const count=z.number().int().nonnegative().max(1e7);
const metric=z.enum(['attempts','afterBest','seconds','burst']);
const processGroup=z.object({
 metric, best:score, values:z.array(score).max(20000), fallback:z.array(score).max(20000).optional(),
}).strict();
const reference=z.object({
 abilities:z.array(theta).max(20000), meanFraction:rate, full:count,
 prior:z.object({mean:rate,variance:rate}).strict().optional(),
 subtasks:z.array(count).max(100).optional(),
}).strict();
const task=z.object({
 id:z.string().regex(/^[a-zA-Z0-9_.-]{1,64}$/), max:score.positive(), opened:instant.optional(),
 tags:z.array(z.string().regex(/^[A-D]\d{2}$/)).max(44),
 difficulty:theta.optional(), difficultyIndex:z.number().min(0).max(100).optional(),
 reference:reference.optional(), process:z.array(processGroup).max(4).optional(),
 submissions:z.array(z.object({at:instant,score,verdict:z.string().trim().min(1).max(32)}).strict()).min(1).max(5000),
}).strict();
const modelInput=z.object({
 version:z.literal(2), asOf:instant, initial:theta.default(0),
 group:z.array(theta).min(1).max(20000).optional(),
 comparison:z.object({theta,se:z.number().positive(),n:count}).strict().optional(),
 fourWeeksAgo:z.object({asOf:instant,theta,se:z.number().positive(),n:count}).strict().optional(),
 tasks:z.array(task).min(1).max(5000),
}).strict();
type Task=z.infer<typeof task>;
type Submit=Task['submissions'][number];
const mean=(xs:number[])=>xs.reduce((s,x)=>s+x,0)/xs.length;
export const logistic=(x:number)=>1/(1+Math.exp(-x));
const info=(p:number)=>p*(1-p);
const standardError=(i:number)=>i>0?1/Math.sqrt(i):null;
function median(xs:number[]){
 const a=xs.slice().sort((x,y)=>x-y);
 return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
}
function valid(condition:boolean){
 if(!condition)throw new Error('Dữ liệu đánh giá không nhất quán.');
}

// (1)–(5). A first best is counted once even if matched later.
export function describe(submissions:Submit[],max:number,opened?:string){
 const ordered=submissions.slice().sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 let best=-Infinity, first=0, rapid=0;
 const milestones:number[]=[], gaps:number[]=[];
 for(const [i,s] of ordered.entries()){
  valid(s.score>=0&&s.score<=max);
  if(s.score>best){best=s.score;first=i;milestones.push(i+1);}
  if(i){
   const gap=(Date.parse(s.at)-Date.parse(ordered[i-1].at))/1000;
   gaps.push(gap);
   if(gap<60&&s.verdict===ordered[i-1].verdict)rapid++;
  }
 }
 const bestAt=Date.parse(ordered[first].at);
 if(opened)valid(Date.parse(opened)<=Date.parse(ordered[0].at));
 return {best,fraction:best/max,bestAt,firstBest:first+1,milestones,gaps,
  metrics:{attempts:ordered.length,afterBest:ordered.length-first-1,
   burst:rapid/ordered.length,seconds:opened?(bestAt-Date.parse(opened))/1000:null}};
}

// (6)–(14). No invented prior for an empty or degenerate historical sample.
export function betaEstimate(m:number,v:number,n:number,full:number){
 if(!(m>0&&m<1&&v>0&&v<m*(1-m)&&n>=0&&full>=0&&full<=n))return null;
 const k=Math.min(m*(1-m)/v-1,10);
 const alpha=m*k+full,beta=(1-m)*k+n-full;
 return {k,alpha,beta,p:alpha/(alpha+beta)};
}
function calibrate(t:Task){
 const r=t.reference,n=r?.abilities.length??0;
 if(r)valid(r.full<=n&&(r.subtasks??[]).every(x=>x<=n));
 const reliable=n>=10;
 const s=r?Math.max(.05,Math.min(.95,r.meanFraction)):null;
 const b=t.difficulty??(r&&reliable&&s!==null?mean(r.abilities)-Math.log(s/(1-s)):null);
 const se=r&&reliable&&b!==null?standardError(r.abilities.reduce((total,a)=>total+info(logistic(a-b)),0)):null;
 const prior=r?.prior;
 const posterior=r&&prior&&reliable?betaEstimate(prior.mean,prior.variance,n,r.full):null;
 return {b,se,n,posterior,subtasks:r&&reliable?r.subtasks?.map(x=>(1+x)/(2+n)):undefined};
}

// (19)–(20). Normal CDF approximation with absolute error below 8e-8.
export function probability(z:number){
 if(!z)return .5;
 const t=1/(1+.2316419*Math.abs(z));
 const tail=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return z>0?1-tail:tail;
}
function midrank(xs:number[],x:number,lowerBetter=false){
 return 100*xs.reduce((sum,y)=>sum+(y===x?.5:Number(lowerBetter?y>x:y<x)),0)/xs.length;
}

// (23)–(25). Never mix scores, and never divide by a zero fallback median.
function processRanks(t:Task,d:ReturnType<typeof describe>){
 const groups=t.process??[];
 valid(new Set(groups.map(g=>g.metric)).size===groups.length);
 return groups.map(g=>{
  const x=d.metrics[g.metric];
  valid(g.best===d.best);
  const base=g.fallback?.length?median(g.fallback):null;
  return {metric:g.metric,value:x,n:g.values.length,
   percentile:x!==null&&g.values.length>=5?midrank(g.values,x,true):null,
   ratio:x!==null&&base!==null&&base>0?x/base:null};
 });
}
export function difficultyLabel(d:number):'easy'|'medium'|'hard'|'very_hard'{return d<25?'easy':d<50?'medium':d<80?'hard':'very_hard';}
export function residualLabel(r:number):'above_expected'|'below_expected'|'as_expected'{return r>=.15?'above_expected':r<=-.15?'below_expected':'as_expected';}
const enough=(n:number,se:number|null)=>n>=8&&se!==null&&se<=.5;

// (15)–(32). A task is one observation, not one update per submission.
// Use the same pre-update ability and difficulty for all of its simultaneous updates.
export function studentModel(raw:unknown,cutoff?:string,start=-Infinity,weights?:(id:string,bestAt:number)=>number){
 const data=modelInput.parse(raw),asOf=Date.parse(data.asOf);
 if(cutoff)valid(asOf===Date.parse(cutoff));
 const ids=new Set<string>();
 const ordered=data.tasks.map(t=>{
  valid(!ids.has(t.id)&&new Set(t.tags).size===t.tags.length);
  ids.add(t.id);
  valid(t.submissions.every(s=>Date.parse(s.at)<=asOf&&Date.parse(s.at)>=start));
  return {t,d:describe(t.submissions,t.max,t.opened)};
 }).sort((a,b)=>a.d.bestAt-b.d.bestAt||(a.t.id<b.t.id?-1:1));
 let ability=data.initial,n=0,information=0;
 const topics=new Map<string,{offset:number;sum:number;information:number;n:number}>();
 const problems=ordered.map(({t,d})=>{
  const calibration=calibrate(t),b=calibration.b;
  const base={id:t.id,max:t.max,...d,calibration,ranks:processRanks(t,d),
   difficulty:t.difficultyIndex===undefined?null:difficultyLabel(t.difficultyIndex)};
  if(b===null)return {...base,prediction:null};
  // Shadow mode reduces both evidence and information for assisted attempts.
  const weight=weights?.(t.id,d.bestAt)??1;
  valid(weight>0&&weight<=1);
  const p=logistic(ability-b),residual=d.fraction-p;
  for(const code of t.tags){
   const topic=topics.get(code)??{offset:0,sum:0,information:0,n:0};
   topic.offset+=weight*.2/t.tags.length*(d.fraction-logistic(ability+topic.offset-b));
   topic.sum+=residual;
   topic.information+=weight*info(p);
   topic.n++;
   topics.set(code,topic);
  }
  ability+=weight*.4/Math.sqrt(1+n/5)*residual;
  n++;
  information+=weight*info(p);
  return {...base,prediction:{p,expected:p*t.max,residual,label:residualLabel(residual),nextDifficulty:b-.15*residual}};
 });
 const se=standardError(information);
 const sufficient=enough(n,se);
 const ci=se!==null?[ability-1.96*se,ability+1.96*se]:null;
 const prev=data.fourWeeksAgo,peer=data.comparison;
 if(prev)valid(asOf-Date.parse(prev.asOf)===28*86400000);
 const improved=prev&&enough(prev.n,prev.se)&&ci&&sufficient?ci[0]>prev.theta+1.96*prev.se:null;
 const greater=peer&&enough(peer.n,peer.se)&&se!==null&&sufficient?
   probability((ability-peer.theta)/Math.hypot(se,peer.se)):null;
 return {asOf:data.asOf,n,total:problems.length,theta:n?ability:null,se,ci,sufficient,improved,
  percentile:sufficient&&data.group?midrank(data.group,ability):null,greater,better:greater===null?null:greater>=.9,
  topics:Array.from(topics,([code,t])=>{
   const error=standardError(t.information);
   const label:'strong'|'weak'|null=t.n>=5&&error!==null&&Math.abs(t.offset)>1.96*error?(t.offset>0?'strong':'weak'):null;
   return {code,n:t.n,offset:t.offset,delta:100*t.sum/t.n,se:error,label};
  }),problems};
}
export type ModelReport=ReturnType<typeof studentModel>;

// Restrict family output to aggregated metrics and previously published topics.
export function familyModel(raw:unknown,asOf:string,codes:Set<string>,start?:number){
 if(raw===undefined)return;
 try{
  const r=studentModel(raw,asOf,start);
  return {...r,topics:r.topics.filter(t=>codes.has(t.code)),greater:null,better:null,problems:[]};
 }catch{return;}
}
