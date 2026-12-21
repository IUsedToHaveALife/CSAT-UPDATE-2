import { after, NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { createAdminClient } from '@/lib/supabase/service';
import { verifyTurnstile } from '@/lib/turnstile';
import { intakeSchema } from '@/lib/intake';
import { sendConsultationEmail } from '@/lib/consultation-email';
export const runtime='nodejs';
export const maxDuration=60;
function reply(body:object,status=200){return NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});}
async function boundedJson(request:Request){
 if(Number(request.headers.get('content-length'))>16000)throw new Error('large');
 const reader=request.body?.getReader();if(!reader)throw new Error('invalid');
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>16000){await reader.cancel();throw new Error('large');}chunks.push(chunk.value);}}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function POST(request:Request){
 const origin=request.headers.get('origin');
 const expected=process.env.APP_ORIGIN||new URL(request.url).origin;
 if(!origin||origin!==expected||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Nguồn yêu cầu không hợp lệ.'},403);
 if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply({error:'Dữ liệu không hợp lệ.'},415);
 let raw:unknown;try{raw=await boundedJson(request);}catch(e){return reply({error:'Dữ liệu không hợp lệ hoặc vượt giới hạn.'},e instanceof Error&&e.message==='large'?413:422);}
 const parsed=intakeSchema.safeParse(raw);if(!parsed.success)return reply({error:'Vui lòng kiểm tra tên, số điện thoại, email và các mục bắt buộc.',fields:parsed.error.issues.map(i=>i.path[0])},422);
 const input=parsed.data;
 if(process.env.CONSULTATIONS_ENABLED!=='true'||!process.env.CONSULTATIONS_HASH_KEY)return reply({error:'Form tư vấn đang được chuẩn bị. Vui lòng liên hệ Facebook CSAT Tutor hoặc thử lại sau.'},503);
 const verification = await verifyTurnstile(request.headers.get('X-CSAT-Turnstile') ?? undefined, 'consultation_submit');
 if (!verification.ok) return reply({error:verification.error}, verification.status);
 // Vercel overwrites x-vercel-forwarded-for. Ignore client-supplied forwarding headers elsewhere.
 const ip=process.env.VERCEL==='1'?request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim():'';
 const verifiedSource=!!ip && isIP(ip)!==0 && !ip.includes('%');
 const source=verifiedSource?ip:process.env.VERCEL==='1'?'unknown':'local';
 const sourceHash=createHmac('sha256',process.env.CONSULTATIONS_HASH_KEY).update(source).digest('hex');
 const {request_id,website,...data}=input;void website;
 try{
  const db=createAdminClient();
  const submission=db.rpc('submit_registration',{p_id:request_id,p_data:data,p_source_hash:sourceHash});
  if (verifiedSource) submission.setHeader('x-csat-verified-source','1');
  const result=await submission.abortSignal(AbortSignal.timeout(7000));
  if(result.error?.code==='P0450'){
   const seconds=Number(result.error.details);
   if(!Number.isSafeInteger(seconds)||seconds<1||seconds>604800)return reply({error:'Tạm thời chưa thể gửi đơn. Vui lòng thử lại sau.'},429);
   const minutes=Math.ceil(seconds/60);
   return NextResponse.json({error:`Tạm thời chưa thể gửi đơn. Bạn có thể thử lại sau ${minutes<60?minutes+' phút':Math.ceil(minutes/60)+' giờ'}.`},
    {status:429,headers:{'Cache-Control':'no-store','Retry-After':String(seconds)}});
  }
  if(result.error){if(result.error.code==='P0429')return reply({error:'Bạn đã gửi nhiều yêu cầu gần đây. Vui lòng thử lại sau một giờ.'},429);if(result.error.code==='23505')return reply({error:'Mã yêu cầu đã được dùng cho nội dung khác. Vui lòng tải lại trang.'},409);return reply({error:'Chưa lưu được yêu cầu. Thông tin vẫn được giữ để bạn thử lại.'},503);}
  if(result.data!==request_id)return reply({error:'Chưa xác nhận được việc lưu đơn. Vui lòng thử lại với thông tin hiện tại.'},503);
  // The durable outbox was committed with the registration. Email failure must
  // never turn a saved application into a failed submission or require resubmission.
  const deadline=Date.now()+50000;
  try{after(async()=>{
   try{await sendConsultationEmail(request_id,deadline);}
   catch{console.error('registration_email_processing_failed');}
  });}catch{console.error('registration_email_scheduling_failed');}
  return reply({ok:true,request_id},201);
 }catch{return reply({error:'Chưa lưu được yêu cầu. Vui lòng thử lại.'},503);}
}
