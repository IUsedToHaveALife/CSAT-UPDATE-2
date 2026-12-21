import 'server-only';
import { z } from 'zod';
import { difficulties,subjects } from './learning-progress';

const topic=z.string().refine(s=>Object.hasOwn(subjects,s));
const parts=z.array(z.object({name:z.string().trim().min(1).max(80),
 code:z.union([z.literal(''),topic]),target:z.number().int().refine(n=>difficulties.includes(n)),
 requires:z.array(topic).max(8),points:z.number().positive().lt(1000).multipleOf(.01)}).strict()
 .refine(p=>!p.requires.includes(p.code)&&new Set(p.requires).size===p.requires.length&&(!!p.code||!p.requires.length)))
 .min(1).max(30).refine(rows=>new Set(rows.map(p=>p.name)).size===rows.length);
const input=z.discriminatedUnion('action',[
 z.object({action:z.literal('parts'),text:z.string().trim().min(20).max(20000)}).strict(),
 z.object({action:z.literal('search'),text:z.string().trim().min(4).max(220)}).strict(),
 z.object({action:z.literal('comment'),total:z.number().positive(),credited:z.number().nonnegative().nullable(),unknown:z.number().nonnegative(),
   focus:z.array(topic).max(12)}).strict().refine(v=>(v.credited??0)+v.unknown<=v.total+.00001)
]);
export async function examDraft(raw:unknown){
 const parsed=input.safeParse(raw);
 const key=process.env.GEMINI_API_KEY?.trim(),model=process.env.GEMINI_MODEL?.trim();
 if(!parsed.success)return {error:'Kiểm tra dữ liệu đề thi và nội dung yêu cầu.'};
 if(!key||!model||!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(model)||process.env.CSAT_EXAM_AI_ENABLED!=='true')
  return {error:'Chưa bật Gemini cho mục tiêu thi. Có thể nhập thủ công hoặc tra cứu kho.'};
 const v=parsed.data;
 const prompt=v.action==='parts'?
  'Tách thang điểm đã nêu rõ thành mảng JSON các phần độc lập {name,points,code,requires,target}. Không cộng cả bài và phần con. Không suy điểm từ tỉ lệ test. Nếu thiếu điểm trả []. code là mã chính hoặc chuỗi rỗng, requires là mảng mã khác bắt buộc. target thuộc '+JSON.stringify(difficulties)+'. Mã môn '+JSON.stringify(subjects):
  v.action==='search'?'Tìm nguồn đề thi, đáp án hoặc điểm chuẩn công khai. Ưu tiên cơ quan tổ chức.':
  'Trả JSON {note} bằng tiếng Việt, ngắn gọn cho phụ huynh. Nêu phần cần luyện, tránh mọi con số và dự báo trúng tuyển. Chỉ dùng các dữ kiện kèm theo.';
 try{
  const resp=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
   method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),
   headers:{'Content-Type':'application/json','x-goog-api-key':key},
   body:JSON.stringify({systemInstruction:{parts:[{text:prompt}]},
    contents:[{role:'user',parts:[{text:JSON.stringify(v.action==='comment'?{...v,focus:v.focus.map(c=>subjects[c])}:v.text)}]}],
    ...(v.action==='search'?{tools:[{google_search:{}}]}:{}),
    generationConfig:{temperature:0,maxOutputTokens:8192,...(v.action==='search'?{}:{responseMimeType:'application/json'})}})
  });
  if(!resp.ok)throw Error();
  const r=(await resp.json()).candidates?.[0];
  if(r?.finishReason!=='STOP')throw Error();
  if(v.action==='search'){
   const links=z.array(z.object({web:z.object({title:z.string().max(300),uri:z.url({protocol:/^https$/})})})).parse(r.groundingMetadata.groundingChunks);
   if(!links.length)throw Error();
   return {links:links.slice(0,10).map(l=>l.web)};
  }
  const text=r.content.parts.filter((p:{thought?:boolean})=>!p.thought).map((p:{text:string})=>p.text).join('');
  if(v.action==='parts')return {parts:parts.parse(JSON.parse(text))};
  return z.object({note:z.string().trim().min(1).max(800).refine(s=>!/[0-9%]|trúng tuyển|đỗ|đậu|chắc chắn|xác suất|https?:/i.test(s))}).strict().parse(JSON.parse(text));
 }catch{return {error:'Không có bản nháp hợp lệ. Hãy kiểm tra nguồn hoặc nhập trực tiếp.'};}
}
