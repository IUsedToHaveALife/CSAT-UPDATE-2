import 'server-only';
import {createAdminClient} from './supabase/service';
import {ojConfig} from './csat-oj-server';
import {grantRequest} from './oj-grants-server';
import {masteryPayload} from './oj-mastery';
import {evaluateShadow} from './assessment-shadow';
import {lastSunday,shiftDate} from './weekly-targets';

type Job={student:string;profile:number;grant:number;revision:number;mapping:number;version:number};

// Independent weekly observations. No grade or experience field enters the v2 calculation.
export async function collectPeers(week:string){
  const db=createAdminClient(),{instance}=ojConfig();
  const from=shiftDate(week,-55);
  const batch=(p_measure:unknown)=>db.rpc('oj_peer_batch',{p_week:week,p_instance:instance,p_measure});
  const list=await batch(null);
  if(list.error)throw Error('Không tải được danh sách đối chiếu.');
  let saved=0,failed=0;
  for(const job of list.data as Job[]){
    try{
      const {data,as_of}=await grantRequest('accounts/'+job.profile+'/mastery/?from_date='+from+'&until_date='+week,
        masteryPayload,{revision:job.revision});
      if(data.profile_id!==job.profile||data.from_date!==from||data.until_date!==week||
        data.problems.some(r=>r.day<from||r.day>week))throw Error();
      if(!data.model_v2||!data.problems.some(r=>r.day>=shiftDate(week,-27)))continue;
      const report=evaluateShadow(data.model_v2,data.problems,data.openings??[],{entries:[],next_lesson:null},{},week,as_of);
      if(!report?.current||!report.recent)continue;
      const result=await batch({...job,...report.current});
      if(result.error)throw Error();
      saved++;
    }catch{failed++}
  }
  return {saved,failed};
}

const state=globalThis as typeof globalThis & {csatPeerTimer?:ReturnType<typeof setInterval>};
export function startPeerSnapshots(){
  if(state.csatPeerTimer)return;
  let busy=false,done='',retryAt=0;
  async function tick(){
    const week=lastSunday(new Date());
    if(busy||done===week||Date.now()<retryAt)return;
    busy=true;
    try{
      const {saved,failed}=await collectPeers(week);
      if(!failed)done=week;
      console.info('Đối chiếu khối lớp',week,'đã lưu',saved,'chưa tải được',failed);
    }catch{console.warn('Chưa chốt được nhóm đối chiếu. Sẽ thử lại.')}
    finally{busy=false;retryAt=done===week?0:Date.now()+15*60000}
  }
  state.csatPeerTimer=setInterval(tick,60000);
  state.csatPeerTimer.unref();
  void tick();
}
