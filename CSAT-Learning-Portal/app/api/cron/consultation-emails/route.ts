import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { processConsultationEmails } from '@/lib/consultation-email';

export const runtime='nodejs';
export const maxDuration=60;

export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 const received=Buffer.from(request.headers.get('authorization')||'');
 const expected=Buffer.from('Bearer '+(secret||''));
 const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
 if(!secret||received.length!==expected.length||!timingSafeEqual(received,expected))return reply({error:'Không có quyền truy cập.'},401);
 try{return reply(await processConsultationEmails());}
 catch{return reply({error:'Chưa xử lý được hàng đợi email. Kiểm tra cấu hình và thử lại.'},503);}
}
