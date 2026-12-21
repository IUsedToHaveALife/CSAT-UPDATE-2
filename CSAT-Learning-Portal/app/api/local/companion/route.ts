import {parentSession} from '@/lib/parent-auth';
import {parentAssessment} from '@/lib/parent-assessment';
import {vnDay,day} from '@/lib/companion';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 const secret=process.env.CSAT_COMPANION_WORKER;
 if(process.env.NODE_ENV!=='development'||!secret||!process.env.CSAT_COMPANION_DIR||
    req.headers.get('x-family-job')!==secret||req.headers.get('host')!=='127.0.0.1:3116')return new Response(null,{status:404});
 const session=await parentSession();
 const query=new URL(req.url).searchParams,student=query.get('student'),date=query.get('date'),phase=query.get('phase');
 if(!student||session?.access.state!=='active'||(session.access.student_id!==student&&!session.access.children?.some(c=>c.student_id===student)))return new Response(null,{status:403});
 if(!date||!phase||!['close','review'].includes(phase)||!Array.from({length:8},(_,i)=>vnDay(Date.now()-day*i)).includes(date))return new Response(null,{status:400});
 const progress=await session.supabase.rpc('learning_progress_view',{p_student:student,p_class:null});
 if(progress.error||!progress.data)return new Response(null,{status:503});
 const result=await parentAssessment(student,session.user.id,progress.data,{date,phase});
 return new Response(null,{status:result?.family?.closed?204:503});
}
