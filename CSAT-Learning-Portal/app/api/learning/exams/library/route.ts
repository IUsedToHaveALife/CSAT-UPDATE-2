import { z } from 'zod';
import { businessSession,businessError } from '@/lib/business-api';

const action=z.object({class_id:z.uuid(),student_id:z.uuid(),action:z.enum(['list','share','global','retire']),ref:z.uuid().optional()}).strict();
export async function POST(req:Request){
 const auth=await businessSession('staff',req);
 if(auth.response)return auth.response;
 const input=action.safeParse(await req.json().catch(()=>null));
 if(!input.success)return Response.json({}, {status:422});
 const {class_id,student_id,action:op,ref}=input.data;
 const {data,error}=await auth.supabase.rpc('learning_exam_library',{p_class:class_id,p_student:student_id,p_action:op,p_ref:ref??null});
 return error?businessError(error):Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
}
