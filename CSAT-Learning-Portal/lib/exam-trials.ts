import {z} from 'zod';

const label=z.string().trim().min(1).max(160);
const positive=z.number().positive().max(1000);
export const trialPaper=z.strictObject({
 name:label,school:label.optional(),minutes:z.number().int().min(1).max(480),max:positive,
 groups:z.array(z.strictObject({
   task:z.number().int().min(1).max(40),stage:z.number().int().min(1).max(32),
   topic:z.string().regex(/^[A-D]\d{2}$/),skill:label,points:positive,
   result:z.enum(['pass','untaught','wrong','late','unknown'])
 })).min(1).max(120)
}).refine(p=>Math.abs(p.groups.reduce((a,s)=>a+s.points,0)-p.max)<1e-6&&
 new Set(p.groups.map(s=>s.task+'-'+s.stage)).size===p.groups.length);
export type Paper=z.infer<typeof trialPaper>;
export type Trial={date:string;score:number;minutes:number;comparable:boolean;paper?:Paper};
type Target={school:string;parts:{code:string;points:number}[]};
const round=(x:number)=>Math.round((x+1e-9)*100)/100;
const ratio=(a:number,b:number)=>Math.min(a,b)/Math.max(a,b);
export function paperScore(p:Paper,max:number){
 return round(p.groups.reduce((n,s)=>n+(s.result==='pass'?s.points:0),0)*max/p.max);
}
export function eligibleTrials(trials:Trial[],date:string){
 return trials.filter(t=>t.date<=date&&Date.parse(date)-Date.parse(t.date)<=56*86400000)
  .sort((a,b)=>a.date.localeCompare(b.date));
}
export function trialWeights(trials:Trial[],target:Target,minutes:number){
 const max=target.parts.reduce((a,b)=>a+b.points,0);
 const weights=trials.map(t=>{
   const p=t.paper;
   if(!p)return {date:t.date,similarity:null,weight:.1};
   const codes=new Set(target.parts.map(x=>x.code));
   let overlap=0;
   for(const c of codes){
     const a=target.parts.reduce((n,x)=>n+(x.code===c?x.points:0),0)/max;
     const b=p.groups.reduce((n,x)=>n+(x.topic===c?x.points:0),0)/p.max;
     overlap+=Math.min(a,b);
   }
   const structure=ratio(new Set(p.groups.map(s=>s.task)).size,target.parts.length);
   const timing=ratio(p.minutes,minutes);
   const similarity=.65*overlap+.2*structure+.15*timing;
   return {date:t.date,similarity,overlap,structure,timing,weight:.1+.15*similarity};
 });
 const total=weights.reduce((n,x)=>n+x.weight,0);
 return weights.map(x=>({...x,weight:x.weight*(total>.6?.6/total:1)}));
}
export function repeatedLoss(trials:Trial[],weights:{date:string;similarity:number|null}[],target:number|null,score:number|null,max:number){
 if(target===null||score===null||score>=target||target-score>max*.1+1e-8)return;
 const recent=weights.filter(w=>w.similarity!=null&&w.similarity>=.5).slice(-2);
 if(recent.length!==2)return;
 const losses=recent.map(w=>{
   const p=trials.find(t=>t.date===w.date&&t.comparable)?.paper;
   if(!p||p.groups.some(g=>g.result==='unknown'))return [];
   const missed=p.groups.filter(g=>g.result!=='pass');
   const total=missed.reduce((n,g)=>n+g.points,0);
   const byTopic=new Map<string,number>();
   for(const g of missed)byTopic.set(g.topic,(byTopic.get(g.topic)??0)+g.points);
   return [...byTopic].filter(([,v])=>v>=total*.5).map(([k])=>k);
 });
 return losses[0].find(k=>losses[1].includes(k));
}
export function trialAnalysis(trials:Trial[],date:string,priors:Record<string,number>){
 const state=new Map<string,{before:number|null;earned:number;attempted:number;late:number;unknown:number;untaught:number}>();
 const needs=new Map<string,{topic:string;skill:string;reason:string;action:string;source:string;priority:number;date:string}>();
 const reasons={
   untaught:['Chưa học','Dạy mới'],wrong:['Đã học, làm sai','Ôn lại và sửa lỗi'],
   late:['Đúng sau giờ','Luyện có giới hạn thời gian'],unknown:['Chưa rõ nguyên nhân','Kiểm tra trước khi dạy']
 };
 return eligibleTrials(trials,date).flatMap(t=>{
   const p=t.paper;
   if(!p)return [];
   for(const s of p.groups){
     const code=s.topic,key=code+'|'+s.skill;
     const r=state.get(code)??{before:priors[code]??null,earned:0,attempted:0,late:0,unknown:0,untaught:0};
     // A late independent solution is evidence of knowledge, but earns no timed points.
     if(s.result==='pass'||s.result==='late'||s.result==='wrong'){
       r.attempted++;
       if(s.result!=='wrong')r.earned++;
     }
     if(s.result==='late'||s.result==='unknown'||s.result==='untaught')r[s.result]++;
     state.set(code,r);
     if(s.result==='pass'){needs.delete(key);continue}
     const [reason,action]=reasons[s.result];
     needs.set(key,{topic:code,skill:s.skill,reason,action,date:t.date,
        source:p.name+' · C'+s.task+' S'+s.stage,priority:s.points/p.max});
   }
   const topics=[...state].map(([code,r])=>{
     // Preserve uncertainty for topics with no independent evidence or no prior.
     const after=r.before===null?null:(4*r.before+r.earned)/(4+r.attempted);
     return {code,...r,after};
   });
   const candidates=[...needs.values()].map(item=>{
     const repeats=[...needs.values()].filter(v=>v.topic===item.topic).length;
     const urgency=item.action===reasons.unknown[1]?.5:1;
     return {...item,priority:item.priority*urgency*(item.date===t.date?1:.75)*(1+.2*(repeats-1))};
   }).sort((a,b)=>b.priority-a.priority||a.source.localeCompare(b.source,'vi'));
   const suggestions=candidates.filter((x,i)=>candidates.findIndex(y=>y.topic===x.topic)===i).slice(0,3);
   return [{date:t.date,name:p.name,topics,suggestions}];
 });
}
