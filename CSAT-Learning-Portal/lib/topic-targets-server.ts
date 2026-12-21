import 'server-only';
import {z} from 'zod';
import type {createClient} from './supabase/server';
import {createAdminClient} from './supabase/service';
import {ojConfig} from './csat-oj-server';
import {ojContext,ojDetailedResults,ojGroups} from './oj-grants';
import {grantRequest} from './oj-grants-server';
import {recommendTopics,type Suggestions,type TargetTask} from './topic-targets';

export const links=z.object({
  sessions:z.array(z.object({session_id:z.uuid(),date:z.iso.date(),contest_groups:ojGroups})),
  students:z.array(z.object({student_id:z.uuid(),state:z.string().nullish()})),
  other_ids:z.array(z.number()).default([])
});
const extras=ojContext.extend({other:z.array(z.object({
  room:z.uuid(),contest_id:z.number(),date:z.iso.date(),roster:ojContext.shape.roster,roster_complete:z.boolean()
}))});
type DB=Awaited<ReturnType<typeof createClient>>;

export type WeeklySource={program:string;links:unknown;until:string;tasks:TargetTask[]};
export async function classSuggestions(db:DB,classId:string,actor:string,weekly?:WeeklySource):Promise<Suggestions>{
  const cls=weekly?{data:{program_code:weekly.program},error:null}:await db.from('class_current_state').select('program_code').eq('class_id',classId).single();
  const program=cls.data?.program_code??'';
  const fallback=()=>({program,partial:true,topics:recommendTopics(program,[])});
  if(process.env.CSAT_OJ_DETAILS_ENABLED!=='true')return fallback();
  const today=weekly?.until??new Date(Date.now()+7*3600000).toISOString().slice(0,10);
  async function workspace(){
    if(weekly)return links.parse(weekly.links);
    const r=await db.rpc('oj_grants_workspace',{p_class:classId,p_search:''});
    return links.parse(r.data);
  }
  try{
    const initial=await workspace();
    const student=initial.students.find(s=>s.state==='active')?.student_id;
    if(!student)return fallback();
    const admin=createAdminClient();
    const args={p_actor:actor,p_student:student};
    const sessions=initial.sessions.filter(s=>s.date<=today&&s.contest_groups.length)
      .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6);
    const instance=ojConfig().instance;
    let partial=!!cls.error;
    type Scope=Pick<z.infer<typeof ojContext>,'mapping'|'roster'|'roster_complete'>;
    async function problems(ctx:Scope,ids:number[],groups:z.infer<typeof ojGroups>=[]):Promise<TargetTask[]>{
      const m=ctx.mapping;
      if(!m||m.student_id!==student||m.instance_id!==instance||!ctx.roster.some(r=>r.profile_id===m.profile_id))throw Error();
      const body={history:true,contest_ids:ids,roster_complete:ctx.roster_complete,
        roster_profile_ids:ctx.roster.map(r=>r.profile_id),roster_grants:ctx.roster.map(r=>({profile_id:r.profile_id,revision:r.revision}))};
      const {data}=await grantRequest('accounts/'+m.profile_id+'/class-results/',ojDetailedResults,{revision:m.grant_revision,body});
      if(data.account.profile_id!==m.profile_id||data.roster_complete!==ctx.roster_complete||
        data.contests.length!==ids.length||ids.some(id=>data.contests.filter(c=>c.contest.contest_id===id).length!==1))throw Error();
      return data.contests.flatMap(c=>{
        if(!(Date.parse(c.contest.start_time)<=Date.now())||!c.problems?.length||c.problems.some(p=>p.status==='withheld')){
          partial=true;return [];
        }
        const date=new Date(Date.parse(c.contest.start_time)+7*3600000).toISOString().slice(0,10);
        if(weekly&&date>today)return [];
        const category=groups.find(g=>g.contest_id===c.contest.contest_id)?.category??'other';
        // Keep only task metadata. Student scores, submissions and times never enter the calculation.
        return c.problems.flatMap(p=>p.evidence?[{id:p.problem_id,category,date,level:p.evidence.level,topics:p.evidence.topics,name:p.name}]:[]);
      });
    }
    async function lesson(s:typeof sessions[number]){
      const read=async()=>ojContext.parse((await admin.rpc('oj_account_context',{...args,p_session:s.session_id})).data);
      const ctx=await read();
      const ids=[...new Set(s.contest_groups.map(g=>g.contest_id))];
      if(!ids.every(id=>ctx.contest_ids.includes(id)&&ctx.contest_groups?.some(g=>g.contest_id===id)))throw Error();
      const rows=await problems(ctx,ids,s.contest_groups);
      if(JSON.stringify(await read())!==JSON.stringify(ctx))throw Error();
      return rows;
    }
    async function other(){
      const read=async()=>extras.parse((await admin.rpc('oj_practice_context',{...args,p_until:today})).data);
      const ctx=await read();
      const rows:TargetTask[]=[];
      const contests=ctx.other.filter(x=>x.room===classId&&x.date<=today&&initial.other_ids.includes(x.contest_id))
        .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,2);
      for(const x of contests){
        try{rows.push(...await problems({...x,mapping:ctx.mapping},[x.contest_id]))}catch{partial=true}
      }
      if(JSON.stringify(await read())!==JSON.stringify(ctx))throw Error();
      return rows;
    }
    const pending=sessions.map(lesson);
    if(initial.other_ids.length)pending.push(other());
    const results=await Promise.allSettled(pending);
    const tasks=results.flatMap(r=>{
      if(r.status==='fulfilled')return r.value;
      partial=true;return [];
    });
    if(JSON.stringify(initial)!==JSON.stringify(await workspace()))return fallback();
    weekly?.tasks.push(...tasks);
    return {program,partial,topics:recommendTopics(program,tasks)};
  }catch{return fallback()}
}
