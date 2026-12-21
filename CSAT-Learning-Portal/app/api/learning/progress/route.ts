import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessSession,businessError } from '@/lib/business-api';
import { getVietnamDate } from '@/lib/calendar';
import { difficulties,subjects,type Progress } from '@/lib/learning-progress';
import { ojConfig,OJError } from '@/lib/csat-oj-server';
import { ojContext } from '@/lib/oj-grants';
import { grantRequest,grantErrorResponse } from '@/lib/oj-grants-server';
import { assess,estimateExam,masteryPayload,publishedReview } from '@/lib/oj-mastery';
import { createAdminClient } from '@/lib/supabase/service';

const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const uuid=z.uuid(), code=z.string().refine(v=>Object.hasOwn(subjects,v));
const target=z.number().int().refine(v=>difficulties.includes(v));
const scope=z.object({class_id:uuid,student_id:uuid});
const change=scope.extend({revision:z.number().int().nonnegative(),published:z.boolean()});
const save=z.discriminatedUnion('kind',[
 change.extend({kind:z.literal('topic'),ref:code,body:z.object({target,taught:z.boolean(),position:z.number().int().min(1).max(99).optional()}).strict()}).strict(),
 change.extend({kind:z.literal('assessment'),ref:code,body:z.object({topic_revision:z.number().int().positive(),
    level:z.enum(['help','growing','solid','master','unknown']).nullable().optional(),
    mark:z.union([z.literal(0),z.literal(50),z.literal(80),z.literal(100)]).nullable().optional(),
    reason:z.string().trim().min(1).max(600)}).strict().refine(v=>v.level!=null||v.mark!=null)}).strict(),
 change.extend({kind:z.literal('exam'),ref:uuid,body:z.object({
    library_id:uuid.optional(),school:z.string().trim().min(1).max(120),exam:z.string().trim().min(1).max(120),year:z.number().int().min(2000).max(2099),
    source:z.string().trim().min(1).max(400),version:z.string().trim().min(1).max(50),note:z.string().trim().min(1).max(1000),
    format:z.enum(['competition','specialized']).optional(),due:z.iso.date().optional(),
    weight:z.number().positive().lt(100).optional(),other:z.number().min(0).lt(10000).optional(),
    cutoff:z.number().min(0).lt(10000).optional(),benchmark:z.string().trim().max(400).optional(),rules:z.string().trim().max(400).optional(),
    parts:z.array(z.object({code:z.union([code,z.literal('')]),target,points:z.number().positive().lt(1000),
      name:z.string().trim().max(120).optional(),requires:z.array(code).max(43).optional()}).strict()).min(1).max(30)
 }).strict()}).strict()
]);
export async function POST(request:Request){
 const auth=await businessSession('staff',request);
 if(auth.response)return auth.response;
 const parsed=save.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return json({error:'Kiểm tra chủ đề, minh chứng và các trường bắt buộc.'},422);
 const input=parsed.data;
 const result=await auth.supabase.rpc('record_learning_progress',{p_class:input.class_id,
  p_student:input.kind==='topic'?null:input.student_id,p_kind:input.kind,p_ref:input.ref,
  p_revision:input.revision,p_publish:input.published,p_body:input.body});
 return result.error?businessError(result.error):json({revision:result.data});
}

export async function GET(request:Request){
 const auth=await businessSession('staff');
 if(auth.response)return auth.response;
 const parsed=scope.extend({topic:code.optional(),exam:uuid.optional()}).strict().refine(v=>!(v.topic&&v.exam)).safeParse(Object.fromEntries(new URL(request.url).searchParams));
 if(!parsed.success)return json({error:'Lớp hoặc học sinh không hợp lệ.'},422);
 const {class_id,student_id,topic,exam}=parsed.data;
 const view=()=>auth.supabase.rpc('learning_progress_view',{p_student:student_id,p_class:class_id});
 const result=await view();
 if(result.error)return businessError(result.error);
 const enabled=process.env.CSAT_OJ_MASTERY_ENABLED==='true';
 if(!topic&&!exam)return json({...result.data,enabled});
 if(!enabled)return json({error:'Chưa bật dữ liệu theo chủ đề từ CSATOJ.'},503);
 const progress=result.data as Progress;
 const chosen=progress.entries.find(t=>t.kind===(exam?'exam':'topic')&&t.ref===(exam??topic));
 if(!chosen||chosen.kind==='assessment'||(chosen.kind==='topic'&&(!chosen.published||!chosen.body.taught)))return json({error:'Chủ đề chưa được công bố và xác nhận đã dạy.'},409);
 const db=createAdminClient();
 const context=async()=>{
  const r=await db.rpc('oj_account_context',{p_student:student_id,p_session:null,p_actor:auth.user.id});
  if(r.error)throw new OJError('link_unavailable',403);
  return ojContext.parse(r.data);
 };
 try {
  const before=await context(),mapping=before.mapping;
  if(!mapping||mapping.instance_id!==ojConfig().instance)return json({error:'Chưa có liên kết CSATOJ hợp lệ.'},409);
  const now=new Date(),until=getVietnamDate(now),from=getVietnamDate(new Date(now.getTime()-55*86400000));
  const path='accounts/'+mapping.profile_id+'/mastery/?'+new URLSearchParams({from_date:from,until_date:until});
  const remote=await grantRequest(path,masteryPayload,{revision:mapping.grant_revision}).catch(async error=>{
   if(error instanceof OJError&&['account_unavailable','revision_conflict','grant_revoked','grant_revision_mismatch'].includes(error.code))
    await db.rpc('oj_invalidate_account',{p_student:student_id,p_revision:mapping.revision});
   throw error;
  });
  if(remote.data.profile_id!==mapping.profile_id||remote.data.from_date!==from||remote.data.until_date!==until)throw new OJError('invalid_response');
  const current=await view();
  if(current.error||JSON.stringify(result.data)!==JSON.stringify(current.data)||JSON.stringify(before)!==JSON.stringify(await context()))
   return json({error:'Quyền, liên kết hoặc hồ sơ vừa thay đổi. Hãy tải lại.'},409);
  if(chosen.kind==='exam')return json(estimateExam(remote.data.problems,progress,chosen,until));
  const mark=publishedReview(progress,chosen)?.body.mark;
  return json(assess(remote.data.problems,chosen.ref,chosen.body.target,until,mark));
 }catch(error){
  return error instanceof OJError?grantErrorResponse(error):json({error:'Dữ liệu chưa đầy đủ. Chưa thể đánh giá tự động.'},503);
 }
}
