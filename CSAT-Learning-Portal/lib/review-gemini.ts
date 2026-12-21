import 'server-only';
import { z } from 'zod';
import { reviewPrompt, type ReviewEvidence } from '@/lib/review-knowledge';

const line = z.string().trim().max(240).refine(s=>!/@|https?:|(?:\d[ .+-]*){8}/i.test(s));
const output = z.object({summary_done:line,summary_blocker:line,summary_next:line,general_assessment:z.string().trim().max(720).refine(s=>!/@|https?:|(?:\d[ .+-]*){8}/i.test(s)).optional()}).strict()
  .refine(lines=>Object.values(lines).some(Boolean));

export async function geminiDraft(evidence:ReviewEvidence) {
  const key=process.env.GEMINI_API_KEY?.trim(),model=process.env.GEMINI_MODEL?.trim();
  if(!evidence.facts.length || process.env.CSAT_REVIEW_GEMINI_ENABLED!=='true' || !key || !model
    || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(model)) return {note:'Chưa bật Gemini cho nhận xét.'};
  try {
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({
        contents:[{role:'user',parts:[{text:reviewPrompt(evidence)}]}],
        generationConfig:{temperature:0.15,maxOutputTokens:4096,responseMimeType:'application/json',
          responseSchema:{type:'OBJECT',required:Object.keys(output.shape),
            properties:Object.fromEntries(Object.keys(output.shape).map(k=>[k,{type:'STRING'}]))}},
      }),
    });
    if(!response.ok) return {note:response.status===429?'Gemini đang giới hạn lượt gọi.':
      response.status===404?'Mô hình Gemini chưa khả dụng.':
      [400,401,403].includes(response.status)?'Kiểm tra cấu hình Gemini.':'Gemini tạm thời không phản hồi.'};
    const result=(await response.json()).candidates?.[0];
    if(result?.finishReason!=='STOP')return {note:'Bản nháp Gemini chưa hoàn chỉnh.'};
    const parts:{text?:string;thought?:boolean}[]=result.content.parts;
    const text=parts.filter(x=>!x.thought).map(x=>x.text??'').join('');
    return {summary:output.parse(JSON.parse(text))};
  } catch(error){
    return {note:error instanceof Error && error.name==='TimeoutError'?'Gemini phản hồi quá chậm.':'Chưa nhận được bản nháp hợp lệ.'};
  }
}
