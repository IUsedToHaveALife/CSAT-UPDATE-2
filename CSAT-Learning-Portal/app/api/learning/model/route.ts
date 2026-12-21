import { z } from 'zod';
import { businessSession } from '@/lib/business-api';
import { createAdminClient } from '@/lib/supabase/service';
import { ojConfig } from '@/lib/csat-oj-server';
import { ojContext } from '@/lib/oj-grants';
import { grantRequest } from '@/lib/oj-grants-server';
import { getVietnamDate } from '@/lib/calendar';
import { studentModel } from '@/lib/student-model';

const scope=z.object({class_id:z.uuid(),student_id:z.uuid()}).strict();
const payload=z.object({profile_id:z.number().int().positive(),complete:z.literal(true),
 from_date:z.iso.date(),until_date:z.iso.date(),model_v2:z.unknown()});
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(request:Request){
 const auth=await businessSession('staff');
 if(auth.response)return auth.response;
 if(process.env.CSAT_OJ_MASTERY_ENABLED!=='true')return json({},503);
 const input=scope.safeParse(Object.fromEntries(new URL(request.url).searchParams));
 if(!input.success)return json({},422);
 const {student_id,class_id}=input.data;
 try{
  const db=createAdminClient();
  async function authorize(){
   const access=await auth.supabase!.rpc('learning_progress_view',{p_student:student_id,p_class:class_id});
   if(access.error)return;
   const context=await db.rpc('oj_account_context',{p_student:student_id,p_session:null,p_actor:auth.user!.id});
   if(context.error)return;
   const mapping=ojContext.parse(context.data).mapping;
   if(mapping?.student_id===student_id&&mapping.instance_id===ojConfig().instance)return mapping;
  }
  const mapping=await authorize();
  if(!mapping)return json({},403);
  const now=new Date(),until_date=getVietnamDate(now),from_date=getVietnamDate(new Date(now.getTime()-55*86400000));
  const path='accounts/'+mapping.profile_id+'/mastery/?'+new URLSearchParams({from_date,until_date});
  const {data,as_of}=await grantRequest(path,payload,{revision:mapping.grant_revision});
  if(data.profile_id!==mapping.profile_id||data.from_date!==from_date||data.until_date!==until_date||
    getVietnamDate(new Date(as_of))!==until_date)return json({},409);
  const report=studentModel(data.model_v2,as_of,Date.parse(from_date+'T00:00:00+07:00'));
  if(JSON.stringify(mapping)!==JSON.stringify(await authorize()))return json({},403);
  return json(report);
 }catch{return json({},503);}
}
