import {z} from 'zod';
import {isSameOrigin} from '@/lib/parents';
import {familyRevision,parentSession} from '@/lib/parent-auth';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const session=await parentSession();
 if(session?.access.state!=='active')return new Response(null,{status:403});
 const month=new URL(request.url).searchParams.get('calendar');
 if(month!==null){
   if(!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month))return new Response(null,{status:400});
   const {data,error}=await session.supabase.rpc('parent_family_board',{p_month:month});
   if(error||!data?.children)return new Response(null,{status:503});
   return Response.json(data.children.map((c:{student_id:string;lessons:unknown[]})=>({student_id:c.student_id,lessons:c.lessons})),
     {headers:{'Cache-Control':'private, no-store'}});
 }
 return Response.json(familyRevision(session.access), {headers:{'Cache-Control':'private, no-store'}});
}

export async function POST(request:Request){
 if(!isSameOrigin(request))return new Response(null,{status:403});
 const session=await parentSession();
 if(session?.access.state!=='active')return new Response(null,{status:403});
 const data=z.strictObject({keys:z.array(z.string().regex(/^[a-f0-9]{64}$/)).min(1).max(500)}).safeParse(await request.json().catch(()=>null));
 if(!data.success)return new Response(null,{status:400});
 const {error}=await session.supabase.rpc('parent_mark_read',{p_keys:data.data.keys});
 return new Response(null,{status:error?(error.code==='42501'?403:503):204});
}
