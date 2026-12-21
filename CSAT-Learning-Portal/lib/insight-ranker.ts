import 'server-only';
import type { ModelReport } from './student-model';
import { isGeneratedInsight, insightGroup, type Insight } from './learning-insights';

type Ranking = { items: Insight[]; source: 'gemini' | 'rules' };
const priority = new Set(['switch', 'progress', 'drop', 'flat', 'hard']);
const cache = new Map<string, { codes: string[]; expires: number }>();
const capacity = 128;
const ttl = 60 * 60 * 1000;

function selected(codes: unknown, choices: Map<string, Insight>): Insight[] | null {
  if (!Array.isArray(codes) || codes.length !== 3 || new Set(codes).size !== 3 ||
      !codes.every(code => typeof code === 'string' && choices.has(code)) ||
      (choices.has('switch') && !codes.includes('switch'))) return null;
  return codes.map(code => choices.get(code)!);
}

export async function rankInsights(choices: Insight[], report?: ModelReport, store?: (key:string,codes?:string[])=>Promise<unknown>,grouped=false): Promise<Ranking> {
  const items = grouped ? [0,1,2].flatMap(group=>choices.filter(c=>insightGroup(c.code)===group).slice(0,1)) : choices.slice(0,3);
  const fallback: Ranking = {items, source: 'rules'};
  if (choices.length <= 3 || (grouped&&items.length<3)) return fallback;
  if (!grouped&&!items.some(item => priority.has(item.code))) items[2] = choices[choices.length - 1];

  const key = process.env.GEMINI_API_KEY?.trim(), model = process.env.GEMINI_MODEL?.trim();
  if (!model || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(model) || !choices.every(isGeneratedInsight)) return fallback;
  const byCode = new Map(choices.map(item => [item.code, item]));
  if (byCode.size !== choices.length) return fallback;
  const options=Object.fromEntries(choices.map(({code,title,detail})=>[code,[title,detail]]));
  // Never include peer data, task names, tags, timestamps, identities or the submission trace.
  const aggregate=report?.sufficient&&process.env.CSAT_MODEL_RANKING_ENABLED==='true'?
    {observations:report.n,theta:Number(report.theta?.toFixed(2)),se:Number(report.se?.toFixed(2)),
     improved:report.improved,strong:report.topics.filter(t=>t.label==='strong').length,
     weak:report.topics.filter(t=>t.label==='weak').length}:null;
  const payload=JSON.stringify(grouped?{choices:options,groups:choices.map(c=>[c.code,insightGroup(c.code)])}:aggregate?{choices:options,model_v2:aggregate}:options);
  const fingerprint = model + ':' + payload;
  const validate=(codes:unknown)=>{
    const list=selected(codes,byCode);
    if(!list||!grouped)return list;
    if(new Set(list.map(c=>insightGroup(c.code))).size!==3)return null;
    return list.sort((a,b)=>insightGroup(a.code)-insightGroup(b.code));
  };
  const cached = cache.get(fingerprint);
  if (cached && cached.expires > Date.now()) {
    const hit = validate(cached.codes);
    if (hit) return {items: hit, source: 'gemini'};
  }
  if(store){
    const saved=validate(await store(fingerprint).catch(()=>null));
    if(saved)return {items:saved,source:'gemini'};
  }
  if(!key)return fallback;
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
      headers: {'Content-Type': 'application/json', 'x-goog-api-key': key},
      body: JSON.stringify({
        systemInstruction: {parts: [{text: 'Chọn đúng 3 mã khác nhau từ dữ liệu. Ưu tiên thay đổi, sự kiên trì và một hướng cải thiện. Giữ mã switch nếu có. Nếu có groups, chọn đúng một mã từ mỗi nhóm.'}]},
        contents: [{role: 'user', parts: [{text: payload}]}],
        generationConfig: {
          temperature: 0, maxOutputTokens: 4096, responseMimeType: 'application/json',
          responseSchema: {type: 'OBJECT', required: ['codes'], properties: {
            codes: {type: 'ARRAY', minItems: 3, maxItems: 3, items: {type: 'STRING', enum: [...byCode.keys()]}},
          }},
        },
      }),
    });
    if (!response.ok) return fallback;
    const result = (await response.json()).candidates?.[0];
    if (!result || (result.finishReason && result.finishReason !== 'STOP')) return fallback;
    const parts: {thought?: boolean; text?: string}[] = result.content.parts;
    const text = parts.filter(part => !part.thought).map(part => part.text ?? '').join('');
    let ranked = validate(JSON.parse(text).codes);
    if (!ranked) return fallback;
    if(store){
      const confirmed=validate(await store(fingerprint,ranked.map(item=>item.code)).catch(()=>null));
      if(confirmed)ranked=confirmed;
    }
    // Only model-selected codes are cached. Failures retry on the next request.
    if (cache.size >= capacity) cache.delete(cache.keys().next().value!);
    cache.set(fingerprint, {codes: ranked.map(item => item.code), expires: Date.now() + ttl});
    return {items: ranked, source: 'gemini'};
  } catch {
    return fallback;
  }
}
