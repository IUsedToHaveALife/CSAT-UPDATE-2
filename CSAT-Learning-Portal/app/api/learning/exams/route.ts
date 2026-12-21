import { businessSession } from '@/lib/business-api';
import { lookup } from '@/lib/exam-catalog';
import { examDraft } from '@/lib/exam-draft';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(request:Request){
 const auth=await businessSession('staff');
 if(auth.response)return auth.response;
 return json(lookup(new URL(request.url).searchParams));
}
export async function POST(request:Request){
 const auth=await businessSession('staff',request);
 if(auth.response)return auth.response;
 const raw=await request.text();
 if(raw.length>30000)return json({error:'Nội dung quá dài.'},413);
 let input;
 try{input=JSON.parse(raw);}catch{return json({},422);}
 const result=await examDraft(input);
 return json(result,'error' in result?422:200);
}
