import 'server-only';
import { createAdminClient } from '@/lib/supabase/service';
import templates from '@/content/emails/templates.json';
type MailKind='staff'|'receipt';
function mailConfiguration(kind:MailKind) {
 const enabled=kind==='staff'?process.env.CONSULTATIONS_EMAIL_ENABLED:process.env.CONSULTATIONS_RECEIPT_ENABLED;
 if(process.env.VERCEL_ENV!=='production'||enabled!=='true')return 'disabled';
 const sender=process.env.CSAT_EMAIL_FROM;
 if(!sender||sender.length>254||/[\r\n]/.test(sender)||!process.env.RESEND_API_KEY)return 'unconfigured';
 return null;
}
async function sendRegistrationMail(requestId:string,kind:MailKind,deadline:number) {
 // Explicit release switches: local and Vercel previews can never send real email.
 const configuration=mailConfiguration(kind);if(configuration)return {state:configuration};
 const sender=process.env.CSAT_EMAIL_FROM!,key=process.env.RESEND_API_KEY!;
 if(Date.now()+18000>deadline)return {state:'deferred'};
 const db=createAdminClient();
 const claim=await db.rpc('claim_registration_email',{p_id:requestId,p_kind:kind,p_sender:sender,p_templates:templates,p_reply_to:'csattutor@gmail.com'}).abortSignal(AbortSignal.timeout(3000));
 if(claim.error)throw new Error('Email claim failed');
 if(!claim.data)return {state:'not_claimed'};
 const job=claim.data as {lease_id:string;payload:Record<string,unknown>};
 let provider:string|null=null,error:string|null=null;
 try{
  const idempotencyKey=kind==='staff'?`csat-consultation-${requestId}`:`csat-registration-receipt-${requestId}`;
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},body:JSON.stringify(job.payload),signal:AbortSignal.timeout(10000)});
  const body=await response.json().catch(()=>null);
  if(response.ok&&typeof body?.id==='string'&&body.id.trim())provider=body.id;
  else error=response.ok?'provider_invalid_response':`provider_http_${response.status}`;
 }catch{error='transport_uncertain';}
 const finished=await db.rpc(kind==='staff'?'finish_consultation_email':'finish_registration_receipt',{p_id:requestId,p_lease:job.lease_id,p_provider:provider,p_error:error}).abortSignal(AbortSignal.timeout(4000));
 if(finished.error||!finished.data)throw new Error('Email result persistence failed');
 return {state:provider?'accepted':'failed'};
}

export async function sendConsultationEmail(requestId:string,deadline=Date.now()+50000) {
 // A staff delivery failure must not prevent the independent receipt attempt.
 let staff:{state:string}|undefined,staffError:unknown;
 try{staff=await sendRegistrationMail(requestId,'staff',deadline);}catch(error){staffError=error;}
 if(mailConfiguration('receipt')===null)await new Promise(resolve=>setTimeout(resolve,600));
 const receipt=await sendRegistrationMail(requestId,'receipt',deadline);
 if(staffError)throw staffError;
 return {...staff!,receipt_state:receipt.state};
}

export async function processConsultationEmails(deadline=Date.now()+50000) {
 const kinds=(['staff','receipt'] as const).filter(kind=>mailConfiguration(kind)===null);
 if(!kinds.length)return {state:mailConfiguration('staff')};
 const queues:Partial<Record<MailKind,string[]>>={};
 for(const kind of kinds){
  const result=await createAdminClient().rpc(kind==='staff'?'pending_consultation_emails':'pending_registration_receipts',{p_limit:20}).abortSignal(AbortSignal.timeout(3000));
  if(result.error||!Array.isArray(result.data))throw new Error('Email queue unavailable');
  queues[kind]=result.data as string[];
 }
 const counts={accepted:0,failed:0,not_claimed:0,deferred:0};
 // Interleave both queues so a staff backlog cannot starve parent receipts.
 const jobs=Array.from({length:20},(_,index)=>kinds.flatMap(kind=>queues[kind]?.[index]?[{kind,id:queues[kind]![index]}]:[])).flat();
 for(const {id,kind} of jobs){
  if(Date.now()+18000>deadline){counts.deferred++;break;}
  try{
   const sent=await sendRegistrationMail(id,kind,deadline);
   if(sent.state in counts)counts[sent.state as keyof typeof counts]++;
  }catch{counts.failed++;}
  // Keep sequential sends below the provider's default per-second request rate.
  await new Promise(resolve=>setTimeout(resolve,600));
 }
 return {state:'processed',...counts};
}
