import { classSuggestions } from '@/lib/topic-targets-server';
import { z } from 'zod';
import { businessSession, businessError } from '@/lib/business-api';
import type { Progress } from '@/lib/learning-progress';
import { parentAssessment } from '@/lib/parent-assessment';

const uuid=z.uuid();
const schema=z.object({
  classId:uuid,studentId:uuid.nullable(),version:z.number().int().nonnegative(),
  action:z.enum(['profile','read','draft','publish','preview','copy']),
  payload:z.unknown().optional()
}).strict();
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){
  const auth=await businessSession('tutor',request);
  if(auth.response)return auth.response;
  const parsed=schema.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return reply({error:'Kiểm tra lớp và hồ sơ đã chọn.'},422);
  const {classId,studentId,version,action,payload}=parsed.data;
  if(action==='copy'&&!z.object({to:z.array(uuid).min(1).max(100),ref:z.guid(),revision:z.number().int().positive()}).strict().safeParse(payload).success)
    return reply({error:'Chọn mục tiêu và học sinh nhận.'},422);
  const db=auth.supabase;
  if(action==='profile'){
    if(!studentId||process.env.CSAT_PEER_ENABLED!=='true')return reply({error:'Chưa bật nhóm đối chiếu.'},422);
    const change=z.discriminatedUnion('action',[
      z.object({action:z.literal('save'),grade:z.number().int().min(1).max(12),started:z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/)}).strict(),
      z.object({action:z.literal('clear')}).strict()
    ]).safeParse(payload);
    if(!change.success)return reply({error:'Kiểm tra khối lớp và tháng bắt đầu.'},422);
    const result=await db.rpc('peer_profile',{p_student:studentId,p_class:classId,p_change:{...change.data,version}});
    return result.error?businessError(result.error):reply(result.data);
  }
  const args={p_class:classId,p_student:studentId,p_action:action,p_version:version,p_payload:payload??null};
  if(action!=='preview'||!studentId){
    const result=await db.rpc('tutor_publication',args);
    if(result.error)return businessError(result.error);
    if(action==='read'&&studentId&&process.env.CSAT_PEER_ENABLED==='true'){
      const profile=await db.rpc('peer_profile',{p_student:studentId,p_class:classId,p_change:null});
      if(!profile.error)return reply({...result.data,peerProfile:profile.data});
    }
    if(action==='read'&&!studentId){
      const suggestions=await classSuggestions(db,classId,auth.user.id);
      return reply({...result.data,suggestions});
    }
    return reply(result.data);
  }
  const view=()=>db.rpc('learning_progress_view',{p_class:classId,p_student:studentId});
  const before=await view();
  if(before.error)return businessError(before.error);
  const projection=await db.rpc('tutor_publication',args);
  if(projection.error)return businessError(projection.error);
  const progress=projection.data as Progress;
  const report=await parentAssessment(studentId,auth.user.id,before.data,undefined,classId,progress);
  const after=await view();
  if(after.error)return businessError(after.error);
  if(JSON.stringify(after.data)!==JSON.stringify(before.data))return reply({error:'Hồ sơ vừa thay đổi. Vui lòng tải lại.'},409);
  const active=report?.shadow??report;
  const entries=progress.entries.filter(e=>e.published&&(e.kind!=='assessment'||progress.entries.some(t=>
    t.kind==='topic'&&t.published&&t.body.taught&&t.ref===e.ref&&t.revision===e.body.topic_revision)))
    .map(e=>e.kind==='assessment'?{...e,history:null}:e);
  return reply({entries,assessment:active&&report?{
    peer:report.peer,items:active.items,topics:active.topics,source:active.source,asOf:report.asOf,
    exams:report.exams,examRefs:report.examRefs
  }:undefined});
}
