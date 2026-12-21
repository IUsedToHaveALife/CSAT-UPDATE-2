import {homeworkLedger} from './homework-ledger';
import {parentAlerts,practiceAlerts,learningSignals,monthlyActivity,monthlyDates} from './growth';
import {homeworkSummary} from './family-board';
import {familyDirectory} from './family-storage';
import 'server-only';
import {trialAnalysis,repeatedLoss} from './exam-trials';
import {examBank} from './exam-depth';
import {calibrate} from './exam-validation';
import {examSettings} from './exam-settings';
import {forecast,weekly as weeklyPoints,type Close,type Forecast,type Point} from './exam-forecast';
import {coach} from './exam-coach';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import catalog from './companion-cards.json';
import {createAdminClient} from '@/lib/supabase/service';
import {grantRequest} from './oj-grants-server';
import {ojContext} from './oj-grants';
import {practiceData,practiceLessons} from './oj-practice';
import {publishedReview,publishedTopics,type Evidence} from './oj-mastery';
import {subjects,type Progress,type LearningAssessment} from './learning-progress';
import type {evaluateShadow} from './assessment-shadow';
import {day,eligible,pickCards,quickLabels,taskState,vnDay,type Card,type Settings,type Row,type Work,type TopicState} from './companion';

type Mapping=NonNullable<z.infer<typeof ojContext>['mapping']>;
type Insight=LearningAssessment['items'][number];
type Batch={key:string;start:number;due:number;late:boolean;contests:number[];exempt:number[];optional:number[]};
type Config=Settings&{makeups?:Record<string,{date:string;start:string;state:'assigned'|'done'}>;approvedWarnings?:string[];student:string;room:string;batches:Batch[];version:number};
export type ExamCard=Forecast & {nearTopic?:string;skills?:{solid:number;total:number;unknown:number};validation?:ReturnType<typeof calibrate>;trend:Point[];advice:Awaited<ReturnType<typeof coach>>};
type RecordDay=Close & {date:string;at:string;topics:Record<string,TopicState>;cards:Card[];quick:Insight[];signature:string;phase:string;version:number;weekly?:string};
const digest=(input:unknown)=>createHash('sha256').update(JSON.stringify(input)).digest('hex');
async function read<T>(path:string):Promise<T|undefined>{
 try{return JSON.parse(await readFile(path,'utf8'))}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
}
async function put(file:string,data:unknown){
 const tmp=file+'.'+randomUUID();
 await writeFile(tmp,JSON.stringify(data),{mode:0o600});
 await rename(tmp,file);
}
const localTime=(ms:number)=>new Date(ms+25200000).toISOString().slice(11,16);
type Input={periods?:import('./growth').Period[];student:string;actor:string;mapping:Mapping;progress:Progress;rows:Evidence[];next?:ReturnType<typeof evaluateShadow>;shadow:NonNullable<LearningAssessment['shadow']>;date:string;from:string;now:number;phase?:string};
const ctxSchema=ojContext.extend({lessons:practiceLessons,other:z.array(z.object({contest_id:z.number().int().positive()})).optional()});
async function context(student:string,actor:string,date:string){
 const db=createAdminClient();
 const r=await db.rpc('oj_practice_context',{p_student:student,p_actor:actor,p_until:date});
 if(r.error)throw new Error('Không đọc được buổi học');
 return ctxSchema.parse(r.data);
}
export async function aiPreference(cards:Card[]){
 const key=process.env.GEMINI_API_KEY,model=process.env.GEMINI_MODEL;
 const pool=cards.filter(c=>!c.pin&&!c.urgent&&c.priority>1);
 if(process.env.CSAT_MODEL_RANKING_ENABLED!=='true'||!key||!model||!/^[-.a-zA-Z0-9_]+$/.test(model)||pool.length<2)return [];
 const ids=[...new Set(pool.map(c=>c.id))];
 try{
   const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
     method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),headers:{'Content-Type':'application/json','x-goog-api-key':key},
     body:JSON.stringify({contents:[{parts:[{text:'Ưu tiên một việc cần làm và một lời động viên độc lập. Chỉ trả mảng JSON chứa tối đa hai số trong danh sách. '+JSON.stringify(ids.map(id=>[id,catalog[id-1][3],catalog[id-1][1]]))}]}],generationConfig:{temperature:0,responseMimeType:'application/json'}})
   });
   if(!response.ok)return [];
   const selected=z.array(z.number().int()).max(2).parse(JSON.parse((await response.json()).candidates[0].content.parts[0].text));
   return new Set(selected).size===selected.length&&selected.every(n=>ids.includes(n))?selected:[];
 }catch{return []}
}

async function loadPractice(ctx:Awaited<ReturnType<typeof context>>,mapping:Mapping,config:Config,from:string,date:string,now:number){
 const lessons=ctx.lessons;
 const ids=[...new Set([...lessons.flatMap(l=>l.contest_ids),...(ctx.other??[]).map(o=>o.contest_id)])];
 const body={from_date:from,until_date:date,contest_ids:ids};
 const {data}=await grantRequest('accounts/'+mapping.profile_id+'/practice/',practiceData,{revision:mapping.grant_revision,body});
 if(data.account.profile_id!==mapping.profile_id||data.status!=='available'||data.until_date!==date||data.from_date!==from||data.submissions.some(s=>s.status==='withheld'))return;
 const catalog=new Map(data.contests.map(c=>[c.contest_id,c.problem_ids]));
 if(ids.some(id=>!catalog.has(id)))return;
 const homework=new Set(lessons.flatMap(l=>l.contest_groups.filter(g=>g.category==='homework').map(g=>g.contest_id)));
 const assigned=new Set(data.contests.flatMap(c=>c.problem_ids));
 const work:Work[]=[];
 const submissions=new Map<number,typeof data.submissions>();
 for(const sub of data.submissions){
   const values=submissions.get(sub.problem_id)??[];values.push(sub);submissions.set(sub.problem_id,values);
 }
 const ledger=homeworkLedger(config.batches,catalog,data.submissions,now);
 for(const batch of config.batches){
   if(batch.contests.some(id=>!homework.has(id))||batch.start<Date.parse(from+'T00:00:00+07:00')||batch.start>now)continue;
   const problems=[...new Set(batch.contests.flatMap(id=>catalog.get(id)??[]))];
   const scoped=[...ledger.get(batch)!.values()].flat();
   const tasks=problems.map(id=>taskState(id,scoped,batch.start,batch.optional.includes(id)||batch.exempt.includes(id)));
   work.push({...batch,tasks});
 }
 return {lessons,work,assigned,submissions};
}

// Fetch only assignment evidence. Opening the overview must never run AI for all children.
export async function liveHomework(student:string,actor:string,now:number){
 const root=await familyDirectory(student);
 if(!root)return null;
 const config=await read<Config>(join(root,'settings.json'));
 if(!config||config.student!==student)return null;
 const date=vnDay(now);
 const ctx=await context(student,actor,date);
 if(!ctx.mapping||ctx.mapping.student_id!==student||ctx.mapping.instance_id!==process.env.CSAT_OJ_INSTANCE_ID)return null;
 const practice=await loadPractice(ctx,ctx.mapping,config,vnDay(now-55*day),date,now);
 if(!practice||digest(await context(student,actor,date))!==digest(ctx)||
   digest(await read<Config>(join(root,'settings.json')))!==digest(config))return null;
 const alerts=practiceAlerts(date,practice.work,[...practice.submissions.values()].flat(),config.rest||config.exam);
 return {...homeworkSummary(practice.work,now),alerts};
}

export async function familyUpdate(input:Input){
 const {student,actor,mapping,progress,rows,next,shadow,date,from,now,phase}=input;
 const root=await familyDirectory(student);
 if(!root||process.env.NODE_ENV!=='development'||!/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.APP_ORIGIN??''))return;
 const config=await read<Config>(join(root,'settings.json'));
 if(!config||config.student!==student||!publishedTopics(progress).some(t=>t.class_id===config.room))return;
 const ctx=await context(student,actor,date);
 if(digest(ctx.mapping)!==digest(mapping))return;
 const practiceFrom=[from,monthlyDates(date)[0].start].sort()[0];
 const practice=await loadPractice(ctx,mapping,config,practiceFrom,date,now);
 if(!practice)return;
 const {lessons,assigned,submissions}=practice;
 const work=practice.work.filter(w=>vnDay(w.start)>=from);
 const library=examBank.safeParse(await read<unknown>(join(root,'exam-bank.json')).catch(()=>undefined)).data;
 const methods=new Map<string,Set<string>>();
 for(const bank of library??[])for(const task of bank.tasks)for(const code of task.codes){
   const key=task.topic+':'+code;
   const set=methods.get(key)??new Set<string>();set.add(task.method.trim().toLowerCase());methods.set(key,set);
 }
 const expanded:Row[]=rows.map(r=>{
   const recent=(Date.parse(date)-Date.parse(r.day))<28*day;
   const attempts=(submissions.get(r.problem_id)??[]).filter(x=>vnDay(Date.parse(x.submitted_at))>=from&&(Date.parse(date)-Date.parse(vnDay(Date.parse(x.submitted_at)))<28*day)===recent);
   const independent=!assigned.has(r.problem_id)&&attempts.some(x=>{
     const d=vnDay(Date.parse(x.submitted_at)),time=localTime(Date.parse(x.submitted_at))+':00';
     return !x.contest_id&&!lessons.some(l=>l.attended&&l.date===d&&time>=l.start_time&&time<l.end_time);
   });
   const byTopic=Object.fromEntries(r.tags.flatMap(t=>{
     const types=methods.get(t+':'+r.exam?.code);
     return types?.size===1?[[t,[...types][0]]]:[];
   }));
   return {...r,methods:byTopic,independent,partial:!r.solved&&attempts.some(x=>x.official&&x.score!==null&&x.score>0&&x.score<x.max_score),
     pending:attempts.some(x=>x.status==='pending'),prediction:next?.performance.get('p'+r.problem_id+':'+Number(recent))};
 });
 const topics:Record<string,TopicState>={};
 for(const t of publishedTopics(progress).filter(t=>t.class_id===config.room)){
   const stats=shadow.topics[t.class_id+':'+t.ref],review=publishedReview(progress,t);
   topics[t.ref]={name:subjects[t.ref].split(': ').at(-1)!,level:review?.body.level??stats?.level??'unknown',revision:t.revision,taughtAt:Date.parse(t.recorded_at),
     target:t.body.target,count:stats?.count??0,signal:stats?.signal,auto:stats?.level??'unknown',override:!!review?.body.level,confirmedAt:review?Date.parse(review.recorded_at):undefined};
 }
 const dir=join(root,digest([student,config.room,mapping.instance_id,mapping.grant_id,mapping.grant_revision,mapping.revision]));
 const past=(await Promise.all(Array.from({length:30},(_,i)=>read<RecordDay>(join(dir,vnDay(now-i*day)+'.json'))))).filter((x):x is RecordDay=>!!x);
 const earlier=past.filter(d=>d.date<date);
 const saved=past.find(d=>d.date===date);
 
 const history=earlier.flatMap(d=>d.cards.map(c=>({day:d.date,key:c.key,evidence:c.detail})));
 const absences=(input.periods??[]).flatMap(p=>p.lessons??[]).filter(l=>l.room===config.room&&l.status==='absent'&&l.date<=date);
 const makeups=absences.flatMap(l=>{
   const mark=config.makeups?.[l.id];
   return mark?.date===l.date&&mark.start===l.start?[{id:l.id,date:l.date,done:mark.state==='done'}]:[];
 });
 const choices=eligible({rows:expanded,history:earlier.map(d=>d.topics),makeups,topics,prior:earlier[0]?.topics,older:earlier[1]?.topics,now,work,
   codes:next?.choices.map(x=>x.code)??[],settings:config});
 const exams:ExamCard[]=[];
 const reviews:unknown[]=[];
 const adjustedTopics={...shadow.topics};
 const priors:Record<string,number>={};
 for(const code of Object.keys(topics)){
   const value=shadow.topics[config.room+':'+code]?.probability;
   if(value!==undefined)priors[code]=value;
 }
 const examRefs:string[]=[];
 const forecasts:Close['forecasts']=[];
 const examPath=join(root,'exams.json');
 const examConfig=examSettings.safeParse(await read<unknown>(examPath).catch(()=>undefined));
 if(examConfig.success&&examConfig.data.student===student&&examConfig.data.room===config.room){

   const outcomes=await read<unknown>(join(root,'verified-outcomes.json')).catch(()=>undefined);
   // Migration 50 locks the paper and scoring rules for a ref. A later revision
   // may change publication, date, other subjects and the teacher's note.
   const goals=examConfig.data.goals.map(g=>{
     const e=progress.entries.find(x=>x.kind==='exam'&&x.class_id===config.room&&x.ref===g.ref);
     if(e?.kind!=='exam'||!e.published||e.revision<=g.revision||e.body.format!==g.format)return g;
     const due=e.body.due??g.due;
     const patch={revision:e.revision,due,note:e.body.note,trials:g.trials.filter(t=>t.date<=due)};
     return g.format==='specialized'?{...g,...patch,other:e.body.other??null}:{...g,...patch};
   });
   const detailed=goals.filter(g=>g.visible&&g.due>=date&&progress.entries.some(e=>
     e.kind==='exam'&&e.published&&e.ref===g.ref&&e.revision===g.revision&&e.class_id===config.room))
     .flatMap(g=>g.trials.filter(t=>t.paper));
   const unique=[...new Map(detailed.map(t=>[t.date+'|'+t.paper!.name,t])).values()];
   for(const t of trialAnalysis(unique,date,priors).at(-1)?.topics??[]){
     const key=config.room+':'+t.code;
     if(t.after!==null&&t.attempted&&adjustedTopics[key]&&!topics[t.code]?.override)
       adjustedTopics[key]={...adjustedTopics[key],probability:t.after};
   }
   for(const goal of goals){
     const entry=progress.entries.find(e=>e.kind==='exam'&&e.ref===goal.ref&&e.class_id===config.room);
     if(entry?.kind!=='exam')continue;
     if(!goal.visible){examRefs.push(entry.class_id+':'+entry.ref);continue;}
     const f=forecast(entry,goal,progress,next?.topics??{},rows,date,library,next?.examBands);
     if(!f)continue;
     examRefs.push(entry.class_id+':'+entry.ref);
     const key=digest([f.weights.some(w=>w.similarity!==null)?'trials-v2':f.depth?'groups-v1':'topic',library,entry.ref,entry.revision,entry.body.parts,goal.minutes,goal.due,
       publishedTopics(progress).filter(t=>t.class_id===config.room).map(t=>t.ref).sort()]);
     const trend=f.score===null?[]:weeklyPoints(earlier,key,{date,score:f.score});
     if(f.score!==null)forecasts.push({key,score:f.score});
     const validation=f.weights.some(w=>w.similarity!==null)?undefined:calibrate(outcomes,f);
     if(f.depth){
       reviews.push({target:{school:entry.body.school,parts:entry.body.parts},priors,title:f.exam,version:f.version,ref:goal.ref,minutes:goal.minutes,depth:f.depth,validation});
       // Staff-only diagnostic evidence stays out of the parent payload.
       f.depth=structuredClone(f.depth);
       f.depth.diagnosis.findings=[];
       f.depth.diagnosis.skills=[];
       for(const part of f.depth.groups)for(const stage of part.stages)stage.observed=[];
     }
     const required=new Map(entry.body.parts.flatMap(part=>[part.code,...(part.requires??[])].map(code=>
       [code+':'+part.target,topics[code]?.target===part.target?topics[code].level:'unknown'] as const)));
     const levels=[...required.values()];
     const skills={total:levels.length,solid:levels.filter(l=>['solid','master'].includes(l)).length,unknown:levels.filter(l=>l==='unknown').length};
     const loss=repeatedLoss(goal.trials,f.weights,f.target,f.score,f.max);
     const nearTopic=loss&&entry.body.parts.some(p=>p.code===loss)?subjects[loss]?.split(': ').at(-1):undefined;
     exams.push({...f,nearTopic,skills,validation,trend,advice:await coach(f,subjects)});
   }
   if(digest(examConfig.data)!==digest(examSettings.safeParse(await read<unknown>(examPath)).data??null))return;
 }
 const attempts=[...submissions.values()].flat();
 const names=Object.fromEntries(Object.entries(topics).map(([code,t])=>[code,t.name]));
 const {sensitive,...signals}=learningSignals(date,expanded,work,attempts,names,config.rest||config.exam);
 const warnings=sensitive.map(a=>({...a,id:digest([student,config.room,mapping.grant_id,mapping.grant_revision,mapping.revision,date,a])}));
 const assessed=Object.values(topics).filter(t=>t.level!=='unknown');
 const byTopic=Object.entries(topics).flatMap(([code,t])=>{
   const matching=expanded.filter(r=>!r.pending&&r.difficulty===t.target&&r.tags.includes(code)&&r.day<=date&&Date.parse(date)-Date.parse(r.day)<28*day);
   return matching.length>=3?[{name:t.name,solved:matching.filter(r=>r.solved).length,total:matching.length}]:[];
 }).sort((a,b)=>b.solved/b.total-a.solved/a.total);
 const knowledge={solid:assessed.filter(t=>['solid','master'].includes(t.level)).length,total:assessed.length,
   best:byTopic[0],review:byTopic.findLast(t=>t!==byTopic[0]&&t.solved*2<=t.total)};
 const growth={completedMakeups:makeups.filter(m=>m.done).map(m=>m.id),...signals,knowledge,months:monthlyActivity(date,attempts,practice.work,practiceFrom,now),
   alerts:parentAlerts(signals.alerts,warnings,config.approvedWarnings)};
 const signature=digest(['labels-v3',makeups,choices.map(c=>c.key),topics,expanded,work,config.version,shadow.items,choices,forecasts]);
 const previous=saved??earlier[0];
 const reusable=previous?.signature===signature;
 const cached=reusable?previous.cards.map(c=>c.id):[];
 const preferred=!reusable&&phase?await aiPreference(choices):cached;
 const cards=pickCards(choices,history,date,preferred);
 const selected=quickLabels(cards,shadow.items,config,date);
 const fresh=!!phase||!previous||!reusable||previous.cards.some(c=>!choices.some(k=>k.key===c.key));
 const result=fresh?{cards,quick:selected}:previous;
 const weekly= new Date(date).getUTCDay()===0&&expanded.some(r=>Date.parse(date)-Date.parse(r.day)<7*day)
   ? 'Tuần này con đã giải đúng '+expanded.filter(r=>r.solved&&Date.parse(date)-Date.parse(r.day)<7*day).length+' bài. '+
     (choices.find(c=>c.intent==='Động viên'&&c.id!==cards[0]?.id)?.title??'')+' Tuần tới, anh/chị cùng con chọn một bài muốn thử lại.':undefined;
 if(digest(await context(student,actor,date))!==digest(ctx)||digest(await read<Config>(join(root,'settings.json')))!==digest(config))return;
 const at=reusable&&previous?previous.at:new Date(now).toISOString();
 const current:RecordDay={forecasts,date,topics,signature,at,cards:result.cards,quick:result.quick,phase:phase??'live',version:1,weekly};
 const commit=async()=>{
    await mkdir(dir,{recursive:true});
    if(phase&&(!saved||!reusable||saved.phase!==phase))await put(join(dir,date+'.json'),current);
    if(date===vnDay(Date.now()))await put(join(root,'review.json'),{version:config.version,date,absences:absences.map(({id,date,start})=>({id,date,start})),warnings,exams:reviews,available:choices.map(c=>({id:c.id,title:c.title,topic:c.topic})),topics:Object.keys(topics),work:work.map(w=>({key:w.key,tasks:w.tasks.map(t=>({id:t.id,state:t.state}))}))});
 };
 return {commit,adjustedTopics,exams,examRefs,quick:result.quick,view:{growth,cards:result.cards.map(({title,detail,intent,action})=>({title,detail,intent,action})),weekly,
   at:!fresh&&previous?previous.at:at,closed:!!phase||!fresh,
   tasks:work.filter(w=>w.start<=now).flatMap(w=>w.tasks.flatMap((t,i)=>t.state==='exempt'?[]:[{number:i+1,state:t.state,due:w.due}]))}};
}
