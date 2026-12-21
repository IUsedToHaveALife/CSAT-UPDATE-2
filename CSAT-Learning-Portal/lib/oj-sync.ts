import 'server-only';
import { createAdminClient } from '@/lib/supabase/service';
import { ojConfig } from '@/lib/csat-oj-server';
import { grantRequest } from '@/lib/oj-grants-server';
import { ojDetailedResults } from '@/lib/oj-grants';

type Job = {lease:string;context:{instance:string;profile:number;revision:number;ids:number[];complete:boolean;
  roster:{profile_id:number;revision:number}[]}};
export async function syncContests() {
  const db=createAdminClient(), {instance}=ojConfig();
  const claimed=await db.rpc('oj_sync_claim',{p_instance:instance});
  if(claimed.error)throw new Error('Không đọc được danh sách đồng bộ OJ.');
  const jobs:Job[]=claimed.data;
  let completed=0;
  async function work(){
    for(let job=jobs.shift();job;job=jobs.shift()){
      const {context:c,lease}=job;
      let result=null,asOf=null;
      try{
        const body={contest_ids:c.ids,roster_complete:c.complete,roster_profile_ids:c.roster.map(r=>r.profile_id),
          roster_grants:c.roster.map(({profile_id,revision})=>({profile_id,revision}))};
        if(c.instance!==instance||!body.roster_profile_ids.includes(c.profile)||Buffer.byteLength(JSON.stringify(body))>16384)
          throw new Error('invalid context');
        const {data,as_of}=await grantRequest('accounts/'+c.profile+'/class-results/',ojDetailedResults,{revision:c.revision,body});
        if(data.account.profile_id!==c.profile||new Set(data.contests.map(x=>x.contest.contest_id)).size!==c.ids.length||
           data.contests.some(x=>!c.ids.includes(x.contest.contest_id)))throw new Error('invalid results');
        // Never store participant identity, credentials or non-public scores.
        result=data.contests.map(x=>({id:x.contest.contest_id,status:x.status,
          ...(x.status==='available'&&x.participation&&x.participation.state!=='disqualified'?
            {score:x.metrics?.score,problems:x.problems?.map(p=>({id:p.problem_id,status:p.status,score:p.score}))}:{})}));
        asOf=as_of;
      }catch{ /* A revoked or unavailable result must not keep the old snapshot. */ }
      const saved=await db.rpc('oj_sync_finish',{p_lease:lease,p_as_of:asOf,p_result:result});
      if(saved.data && result)completed++;
    }
  }
  const total=jobs.length;
  await Promise.all(Array.from({length:4},work));
  return {total,completed};
}

const state=globalThis as typeof globalThis & {csatSync?:ReturnType<typeof setInterval>};
export function startContestSync(){
  if(state.csatSync)return;
  let busy=false;
  async function tick(){
    if(busy)return;
    busy=true;
    try{
      const {total,completed}=await syncContests();
      if(total)console.info('Đồng bộ CSATOJ',completed,'/',total);
    }catch{console.warn('Chưa đồng bộ được CSATOJ. Sẽ thử lại sau một phút.');}
    finally{busy=false;}
  }
  state.csatSync=setInterval(tick,60000);
  state.csatSync.unref();
  void tick();
}
