import {studyReport,type StudyRoom} from './study-report';
import {homeworkLedger} from './homework-ledger';
import {familyDirectory} from './family-storage';
import 'server-only';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {createAdminClient} from '@/lib/supabase/service';
import {ojConfig,OJError} from './csat-oj-server';
import {grantRequest} from './oj-grants-server';
import {ojGroups,ojContext,ojDetailedResults} from './oj-grants';
import {practiceData} from './oj-practice';
import {masteryPayload} from './oj-mastery';
import {studentModel,logistic} from './student-model';
import {facts,evaluate,parentCard,categories,type Contest,type Exercise} from './contest-feedback';
import {join,resolve} from 'node:path';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {randomUUID,createHmac} from 'node:crypto';

const lessonList=z.array(z.object({id:z.uuid(),room:z.uuid(),date:z.iso.date(),attended:z.boolean(),groups:ojGroups,revision:z.number()}));
type Rule={approved?:number;wording?:string;hidden:number[];note?:string;threshold?:number};
type Settings={student:string;room:string;version:number;batches:{contests:number[];start:number;due:number;late:boolean;optional:number[];exempt:number[]}[]};
type Rules={version:number;student:string;room:string;items:Record<string,Rule>};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const dated=(s?:string|null)=>s?Date.parse(s):undefined;
const aiCache=new Map<string,number>();
async function rank(groups:string[][],dir:string){
 const missing=groups.filter(g=>g.length>2&&!aiCache.has(JSON.stringify(g))).slice(0,40);
 if(missing.length)await new Promise<void>(done=>{
  const proc=execFile('python',['-X','utf8',join(process.cwd(),'scripts','local-exam-coach.py'),resolve(process.env.CSAT_COMPANION_DIR??dir,'../..')],
   {timeout:8000,windowsHide:true,maxBuffer:4096},(err,stdout)=>{
    if(!err)try{
     const indices:unknown=JSON.parse(stdout);
     if(Array.isArray(indices)&&indices.length===missing.length)indices.forEach((i,j)=>{
       if(Number.isInteger(i)&&i>=0&&i<missing[j].length-1){
         if(aiCache.size>=256)aiCache.delete(aiCache.keys().next().value!);
         aiCache.set(JSON.stringify(missing[j]),i);
       }
     });
    }catch{/* Stay with eligible labels only. */}
    done();
   });
  proc.stdin?.on('error',()=>done());
  proc.stdin?.end(JSON.stringify(missing));
 });
 return groups.map(g=>aiCache.get(JSON.stringify(g)));
}

// Reconstruct ability before the start, excluding every task on this paper.
function expected(raw:unknown,c:Contest){
 const tasks=c.tasks.filter(x=>!x.optional);
 if(!tasks.length||tasks.some(t=>t.b==null))return;
 const before=z.object({tasks:z.array(z.object({id:z.string(),max:z.number(),tags:z.array(z.string()),difficulty:z.number().optional(),
    submissions:z.array(z.object({at:z.string(),score:z.number(),verdict:z.string()}))}))}).safeParse(raw);
 if(!before.success)return;
 const known=new Set(tasks.map(t=>'p'+t.id));
 const rows=before.data.tasks.filter(t=>!known.has(t.id)).map(t=>({...t,submissions:t.submissions.filter(s=>Date.parse(s.at)<c.start)})).filter(t=>t.submissions.length);
 if(!rows.length)return;
 const report=studentModel({version:2,asOf:new Date(c.start).toISOString(),tasks:rows});
 if(!report.sufficient||report.theta===null)return;
 return tasks.reduce((s,t)=>s+t.max*logistic(report.theta!-t.b!),0)*100/tasks.reduce((s,t)=>s+t.max,0);
}
export async function historyForParent(student:string,actor:string,today:string,staffClass?:string){
 const db=createAdminClient(),parent=await createClient();
 const now=Date.now();
 let targets:Record<string,number>={};
 const file=process.env.CSAT_MINIMUM_FILE;
 if(file&&process.env.NODE_ENV==='development'){
   const raw=await readFile(file,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e});
   if(raw){
     const {items,signature}=JSON.parse(raw);
     if(signature!==createHmac('sha256',ojConfig().manage).update(JSON.stringify(items)).digest('hex'))throw new OJError('invalid_response');
     targets=items;
   }
 }
 async function staffScope(){
   const result=await parent.rpc('tutor_study',{p_student:student,p_class:staffClass});
   if(result.error||!result.data?.rooms?.length||result.data.rooms[0].room!==staffClass)throw new OJError('link_unavailable',403);
   return result.data as {rooms:StudyRoom[];links:unknown};
 }
 async function linked(){
  if(staffClass)return lessonList.parse((await staffScope()).links);
  const r=await parent.rpc('parent_contest_lessons',{p_student:student});
  if(r.error)throw new OJError('link_unavailable',403);
  return lessonList.parse(r.data);
 }
 async function scope(session:string){
  const r=await db.rpc('oj_account_context',{p_student:student,p_session:session,p_actor:actor});
  if(r.error)throw new OJError('link_unavailable',403);
  const ctx=ojContext.parse(r.data),m=ctx.mapping;
  if(!m||m.student_id!==student||m.instance_id!==ojConfig().instance||!ctx.roster.some(x=>x.profile_id===m.profile_id))
    throw new OJError('link_unavailable',403);
  return {...ctx,mapping:m};
 }
 const independent=ojContext.extend({other:z.array(z.object({
   id:z.uuid(),room:z.uuid(),date:z.iso.date(),legacy:z.string().nullable(),contest_id:z.number().int().positive(),
   revision:z.number().int(),roster:ojContext.shape.roster,roster_complete:z.boolean()
 })).default([])});
 async function extraScope(){
   const r=await db.rpc('oj_practice_context',{p_student:student,p_actor:actor,p_until:today});
   if(r.error)throw new OJError('link_unavailable',403);
   return independent.parse(r.data);
 }
 const extras=staffClass?{other:[],mapping:null,access:null}:await extraScope();
 const links=[...await linked(),...extras.other.map(x=>({id:x.id,room:x.room,date:x.date,attended:true,
   groups:[{category:'other' as const,contest_id:x.contest_id}],revision:x.revision}))];
 if(!links.length)return {connected:true,items:[],partial:false,study:staffClass?(await staffScope()).rooms.map(x=>studyReport(x,[],now)):undefined};
 const dir=await familyDirectory(student);
 async function settings(){
   if(!dir)return;
   const config:Settings=JSON.parse(await readFile(join(dir,'settings.json'),'utf8'));
   const rules:Rules=JSON.parse(await readFile(join(dir,'history.json'),'utf8'));
   if(config.student===student&&rules.student===student&&config.room===rules.room)return {config,rules};
 }
 const local=await settings(),ctxs=new Map<string,Awaited<ReturnType<typeof scope>>>();
 // OJ permits up to 20 IDs per request. Only batch links with identical audiences.
 const batches=new Map<string,number[]>(),otherById=new Map(extras.other.map(x=>[x.id,x]));
 const batchFor=new Map<string,number[]>(),results=new Map<number[],z.infer<typeof ojDetailedResults>['contests']>();
 for(const link of extras.other){
   const audience=JSON.stringify([link.room,link.roster_complete,link.roster]);
   let batch=batches.get(audience);
   if(!batch||batch.length===20){batch=[];batches.set(audience,batch)}
   batch.push(link.contest_id);
   batchFor.set(link.id,batch);
 }
 const all:Contest[]=[];
 let partial=false;
 for(const l of links){
   const extra=otherById.get(l.id);
   const ctx=extra?{...extras,mapping:extras.mapping!,contest_ids:[extra.contest_id],contest_groups:l.groups,
     contest_revision:extra.revision,roster:extra.roster,roster_complete:extra.roster_complete}:await scope(l.id);
   if(!ctx.mapping||ctx.mapping.instance_id!==ojConfig().instance||ctx.mapping.student_id!==student||
     !ctx.roster.some(x=>x.profile_id===ctx.mapping.profile_id))throw new OJError('link_unavailable',403);
   if(!same(l.groups,ctx.contest_groups)||l.revision!==ctx.contest_revision)throw new OJError('link_unavailable',409);
   ctxs.set(l.id,ctx);
   const ids=[...new Set(l.groups.map(g=>g.contest_id))].filter(id=>ctx.contest_ids.includes(id));
   if(!ids.length)continue;
   const body={history:true,contest_ids:ids,roster_complete:ctx.roster_complete,roster_profile_ids:ctx.roster.map(r=>r.profile_id),
     roster_grants:ctx.roster.map(r=>({profile_id:r.profile_id,revision:r.revision}))};
   const path='accounts/'+ctx.mapping.profile_id+'/class-results/';
   // A frozen or private contest can invalidate a batch. Retry the same authorized
   // groups separately, never substitute general participation history.
   async function readGroup(subset:number[]):Promise<z.infer<typeof ojDetailedResults>['contests']>{
     const response=await grantRequest(path,ojDetailedResults,{revision:ctx.mapping.grant_revision,body:{...body,contest_ids:subset}}).catch(e=>{
       if(e instanceof OJError&&e.status===403&&e.code==='invalid_roster')return null;
       throw e;
     });
     if(!response){
       if(subset.length===1){partial=true;return []}
       const mid=Math.floor(subset.length/2);
       return [...await readGroup(subset.slice(0,mid)),...await readGroup(subset.slice(mid))];
     }
     const result=response.data;
     if(result.account.profile_id!==ctx.mapping.profile_id||result.roster_complete!==ctx.roster_complete||
       result.contests.length!==subset.length||!subset.every(id=>result.contests.filter(x=>x.contest.contest_id===id).length===1))
       throw new OJError('invalid_response');
     return result.contests;
   }
   const batch=batchFor.get(l.id)??ids;
   const rows=results.get(batch)??await readGroup(batch);
   if(extra)results.set(batch,rows);
   for(const item of rows.filter(x=>ids.includes(x.contest.contest_id))){
     const id=item.contest.contest_id;
     if(!item.problems?.length||(item.status!=='not_participated'&&(item.status!=='available'||item.participation?.mode!=='live'))||item.problems.some(x=>x.status==='withheld')){
       partial=true;continue;
     }
     for(const {category} of l.groups.filter(g=>g.contest_id===id)){
       const key=l.id+'_'+id+'_'+category;
       const prefs=local?.config.room===l.room?local:undefined;
       const rule=prefs?.rules.items[key]??(extra?.legacy?prefs?.rules.items[extra.legacy]:undefined);
       const batch=category==='homework'?prefs?.config.batches.find(b=>b.contests.includes(id)):undefined;
       const group=ctx.roster_complete?item.group:undefined;
       const tasks:Exercise[]=item.problems.filter(p=>!batch?.exempt.includes(p.problem_id)).map(p=>{
         const e=p.evidence;
         return {id:p.problem_id,max:p.max_score,score:p.score??0,tries:p.submission_count??0,
           wrong:e?.failures??0,correct:e?.correct??0,level:e?.level??0,topics:e?.topics??[],b:e?.b,solo:e?.help,
           opened:!!e?.opened,returned:!!e?.returned,seconds:e?.seconds,median:group?e?.median:null,
           faster:group?e?.faster:null,rate:group?e?.rate:null,first:dated(e?.first),finished:dated(e?.solved_at),
           optional:batch?.optional.includes(p.problem_id)??false};
       });
       const due=batch?.due??Date.parse(item.contest.end_time),start=batch?.start??Date.parse(item.contest.start_time);
       const target=targets[[l.room,extra?'other':l.id,category,id].join(':')];
       if(target)for(const t of tasks)t.optional=false;
       if(!Number.isFinite(start)||!Number.isFinite(due)||start>=due||start>now||!tasks.some(t=>!t.optional))continue;
       const compare=group&&due<=now&&!batch&&item.metrics?.class_participants===group.size;
       // Small classes may receive an authorized score rank without a group benchmark.
       // Keep this rank server-side, never add it to an individual contest card.
       const studyRank=category==='classwork'&&ctx.roster_complete&&ctx.roster.length>=2&&ctx.roster.length<5&&
         item.participation?.state==='finished'&&item.metrics?.rank_scope==='score'&&item.metrics.class_participants===ctx.roster.length?
         item.metrics.class_rank??undefined:undefined;
       const max=tasks.reduce((s,t)=>s+t.max,0);
       all.push({key,minimum:target,studyRank,cohort:ctx.roster_complete?ctx.roster.map(r=>r.profile_id).sort((a,b)=>a-b).join(','):undefined,sessionId:extra?null:l.id,id,room:l.room,category,date:extra?new Date(start+7*3600000).toISOString().slice(0,10):l.date,name:item.contest.name,start,due,tasks,away:!l.attended,
         pending:item.problems.some(p=>p.status==='pending'),hidden:rule?.hidden??[],approved:rule?.approved,wording:rule?.wording,note:rule?.note,threshold:rule?.threshold,
         rank:compare?item.metrics?.class_rank??undefined:undefined,classSize:compare?group.size:undefined,
         average:compare?100*group.average/max:undefined,avgSolved:compare?group.solved:undefined});
     }
   }
 }
 const first=ctxs.values().next().value!;
 const root='accounts/'+first.mapping.profile_id+'/',revision=first.mapping.grant_revision;
 const priorMonth=new Date(Date.parse(today.slice(0,7)+'-01')-86400000).toISOString().slice(0,7)+'-01';
 const from=new Date(Date.parse(today)-55*86400000).toISOString().slice(0,10);
 const practiceFrom=[priorMonth,from].sort()[0];
 const homework=all.filter(c=>c.room===local?.config.room&&c.category==='homework'&&local.config.batches.some(b=>b.contests.includes(c.id)));
 // Match the family homework ledger: include standalone retries of assigned tasks only in the assignment window.
 const body={contest_ids:[...new Set(homework.map(c=>c.id))],from_date:practiceFrom,until_date:today};
 const response=homework.length||(!staffClass&&all.length)?
   await grantRequest(root+'practice/',practiceData,{revision,body}).catch(error=>{
     if(homework.length)throw error;
     return undefined;
   }):undefined;
 const data=response?.data;
 if(data&&(data.status!=='available'||data.account.profile_id!==first.mapping.profile_id||data.from_date!==practiceFrom||data.until_date!==today))throw new OJError('invalid_response');
 const activity=data?.submissions.filter(s=>s.contest_id!==null);
 if(homework.length&&local&&data){
   const ledger=homeworkLedger(local.config.batches,new Map(data.contests.map(c=>[c.contest_id,c.problem_ids])),data.submissions,now);
   for(const c of homework)for(const t of c.tasks){
     if(c.start<Date.parse(practiceFrom+'T00:00:00+07:00'))continue;
     const batch=local.config.batches.find(b=>b.contests.includes(c.id))!;
     const attempts=(ledger.get(batch)?.get(c.id)??[]).filter(x=>x.problem_id===t.id);
     for(const s of attempts)if(s.contest_id===null)activity?.push({...s,contest_id:c.id});
     if(attempts.some(x=>x.status==='withheld')){c.pending=true;continue}
     const win=attempts.findIndex(x=>x.official&&x.status==='available'&&x.score===x.max_score);
     if(win<0&&attempts.some(x=>x.status!=='available'||!x.official)){c.pending=true;continue}
     if(attempts.every(x=>x.contest_id===c.id)&&attempts.length===t.tries)continue;
     if(!attempts.length){
       Object.assign(t,{tries:0,correct:0,wrong:0,score:0,first:undefined,finished:undefined,seconds:null,returned:false,solo:null});
       continue;
     }
     t.first=dated(attempts[0].submitted_at);t.finished=win>=0?dated(attempts[win].submitted_at):undefined;
     t.tries=attempts.length;t.correct=attempts.filter(x=>x.official&&x.score===x.max_score).length;
     t.wrong=win<0?t.tries:win;t.score=t.max*Math.max(0,...attempts.filter(x=>x.official&&x.status==='available').map(x=>x.score!/x.max_score));
     t.solo=null;t.seconds=null;t.returned=false;
   }
 }
 if(staffClass){
   const check=await staffScope();
   if(!same(links,lessonList.parse(check.links)))throw new OJError('link_unavailable',409);
   for(const [id,ctx] of ctxs)if(!same(ctx,await scope(id)))throw new OJError('link_unavailable',409);
   return {connected:true,items:[],partial,study:check.rooms.map(r=>studyReport(r,all,now,partial))};
 }
 const prior=await grantRequest(root+'mastery/?'+new URLSearchParams({from_date:from,until_date:today}),masteryPayload,{revision}).catch(()=>undefined);
 if(prior?.data.profile_id===first.mapping.profile_id&&prior.data.from_date===from&&prior.data.until_date===today){
   for(const c of all)if(!c.pending&&c.due<=now&&c.start>=Date.parse(from+'T00:00:00+07:00'))c.prediction=expected(prior.data.model_v2,c);
 }
 // The authorized lesson list is already sorted by date and start time, newest first.
 const order=new Map(links.map((l,i)=>[l.id,i]));
 all.sort((a,b)=>(order.get(a.sessionId??'')??links.length)-(order.get(b.sessionId??'')??links.length)||(['classwork','homework','other'].indexOf(a.category)-['classwork','homework','other'].indexOf(b.category))||b.due-a.due||b.id-a.id);
 const entries=all.map(c=>facts(c,now));
 const analyses=entries.map((f,i)=>evaluate(f,entries.slice(i+1).sort((a,b)=>b.c.due-a.c.due),now));
 const prompts=analyses.map(({out},i)=>{
   const f=entries[i];
   return [categories[f.c.category]+'. '+(f.left.length?'Còn bài chưa nộp.':f.retry.length?'Con cần sửa lỗi.':'Con đã hoàn thành toàn bộ.')+
     (f.c.due<=now?' Đã kết thúc.':' Còn thời gian làm bài.'),...out.filter(x=>!f.c.hidden.includes(x.id)).map(x=>x.text+' · '+x.proof)];
 });
 const indices=dir?await rank(prompts,dir):[];
 const byLesson=new Map<string,Set<number>>();
 const items=entries.map((f,i)=>{
   const bucket=f.c.sessionId??f.c.room;
   const seen=byLesson.get(bucket)??new Set<number>();
   const ai=analyses[i].out.filter(x=>!f.c.hidden.includes(x.id))[indices[i]!]?.id;
   const card=parentCard(f,analyses[i],ai,seen);
   card.labels.forEach(t=>seen.add(t.id));
   byLesson.set(bucket,seen);
   return card;
 });
 if(!same(extras,await extraScope())||!same(links.slice(0,links.length-extras.other.length),await linked())||!same(local,await settings()))throw new OJError('link_unavailable',409);
 for(const [id,ctx] of ctxs)if(!otherById.has(id)&&!same(ctx,await scope(id)))throw new OJError('link_unavailable',409);
 if(local&&dir){
   const review=entries.flatMap(({c},i)=>c.room===local.config.room?[{key:c.key,name:c.name,category:categories[c.category],date:c.date,options:analyses[i].out}]:[]);
   const temp=join(dir,randomUUID()+'.tmp');
   await writeFile(temp,JSON.stringify(review),{mode:0o600});
   await rename(temp,join(dir,'history-review.json'));
 }
 const scopeReport=await parent.rpc('parent_study',{p_student:student});
 const reports:StudyRoom[]=!scopeReport.error&&Array.isArray(scopeReport.data)?scopeReport.data:[];
 return {connected:true,items,partial,study:reports.map(r=>studyReport(r,all,now,partial,activity))};
}
