import { NextResponse } from 'next/server';
import { z } from 'zod';
import { businessSession, businessError } from '@/lib/business-api';
import { difficulties } from '@/lib/learning-progress';

const schema=z.object({
 revision:z.number().int().positive(),
 levels:z.array(z.array(z.number().int().refine(n=>difficulties.includes(n)).nullable()).length(5)).length(6)
}).strict();
async function benchmarks(request?:Request){
 const session=await businessSession('admin',request);
 if(session.response)return session.response;
 const input=request?schema.safeParse(await request.json().catch(()=>null)):null;
 if(input&&!input.success)return NextResponse.json({error:'Bảng mốc không hợp lệ.'},{status:422});
 const {data,error}=await session.supabase.rpc('path_benchmarks',{
  p_version:input?.data.revision??null,p_levels:input?.data.levels??null
 });
 if(error)return businessError(error);
 return NextResponse.json(data,{headers:{'Cache-Control':'private, no-store'}});
}
export function GET(){return benchmarks()}
export function POST(request:Request){return benchmarks(request)}
