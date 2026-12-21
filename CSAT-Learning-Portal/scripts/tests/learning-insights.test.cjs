const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');

function load(file,mocks,env={},fetch=()=>{throw Error('no external requests');}){
 const module={exports:{}};
 const src=fs.readFileSync(path.join(__dirname,'../../lib',file+'.ts'),'utf8');
 const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const run=vm.runInNewContext('(function(require,module,exports){'+outputText+'})',{process:{env},fetch,AbortSignal});
 run(name=>{assert.ok(Object.hasOwn(mocks,name),name);return mocks[name];},module,module.exports);
 return module.exports;
}
const engine=load('learning-insights',{'./learning-progress':{difficulties:[800,1000,1200,1500,1800,2000]}});
const today='2026-12-20',asOf=today+'T12:00:00+07:00';
const date=age=>new Date(Date.parse(today)-86400000*age).toISOString().slice(0,10);
const rows=(n,solved=n,age=1,extra={})=>Array.from({length:n},(_,i)=>({
 problem_id:i+1,day:date(age),difficulty:1200,tags:['A01'],solved:i<solved,wrong:0,seconds:null,help:null,...extra,
}));
const opened='2026-12-12T19:00:00+07:00',switched='2026-12-12T19:03:00+07:00';
const openings=Array.from({length:5},(_,i)=>({
 problem_id:i+1000,tags:['A01'],difficulty:1500,opened,switched,seconds:180,destination_difficulty:800,returned:i>=3,
}));
const suggest=(data,metadata=[],targets={})=>engine.candidates(data,targets,today,asOf,metadata);
const codes=list=>Array.from(list,item=>item.code);
const tags=(...args)=>codes(suggest(...args));
const varied=rows(8,8,1,{difficulty:800,help:'solo',wrong:2});
const many=suggest(varied,openings);
const mockEnv={GEMINI_API_KEY:'fixture-key',GEMINI_MODEL:'fixture-model'};
function ranker(reply,env=mockEnv){
 const calls=[];
 const {rankInsights}=load('insight-ranker',{'server-only':{},'./learning-insights':engine},env,async (url,init)=>{
  calls.push({url,init});
  return reply();
 });
 return {rankInsights,calls};
}
const answer=(codes,finishReason='STOP')=>Response.json({candidates:[{finishReason,content:{parts:[
 {thought:true,text:'not returned'},{text:JSON.stringify({codes,title:'ignore generated prose'})}
]}}]});

test('minimum samples, 28-day dates, all score levels and equal weighting at shared difficulty',()=>{
 assert.deepEqual(tags(rows(4)),[]);
 assert.deepEqual(tags(rows(8,8,56)),[]);
 assert.deepEqual(tags(rows(5,0,27)),['review']);
 assert.deepEqual(tags(rows(5,2)),['practice']);
 assert.deepEqual(tags(rows(10,7)),['burst','good']);
 assert.deepEqual(tags(rows(10,9)),['burst','first','excellent']);
 assert.deepEqual(tags([...rows(5),...rows(5,0,28)]),['progress','first','excellent']);
 assert.deepEqual(tags([...rows(5,0),...rows(5,5,55)]),['drop','review']);
 assert.deepEqual(tags([...rows(5,3),...rows(5,3,30)]),['flat','practice']);
 assert.ok(!tags([...rows(5),...rows(5,0,30,{difficulty:1500})]).includes('progress'));
 const mix=[...rows(8),...rows(3,0,2,{difficulty:1000}).map(r=>({...r,problem_id:r.problem_id+10})),
  ...rows(2,0,30),...rows(9,9,30,{difficulty:1000}).map(r=>({...r,problem_id:r.problem_id+10}))];
 assert.equal(suggest(mix)[0].detail,'Ở cùng độ khó, con đạt 40% so với 60% của 4 tuần trước.');
 assert.equal(suggest([...rows(8,5),...rows(8,0,35)])[0].detail,'Tỉ lệ đúng ở cùng độ khó từ 0% lên 62% so với 4 tuần trước.');
 assert.throws(()=>suggest([...rows(5),...rows(1)]),/trùng/);
});
test('difficulty, resilience, frequency, independence, help and precedence match the GDG rubric',()=>{
 const advanced={difficulty:1500};
 assert.deepEqual(tags(rows(5,1,1,advanced)),['hard','review']);
 assert.deepEqual(tags(rows(5,4,1,advanced)),['challenge','good']);
 assert.deepEqual(tags(rows(5,2,1,advanced)),['try','practice']);
 assert.deepEqual(tags(rows(5,2,1,{...advanced,tags:['A01','B01']}),[],{A01:800,B01:1500}),['practice']);
 assert.deepEqual(tags(rows(5,3,1,{returned:true,wrong:2,help:'tutor'})),['return','support','practice']);
 assert.deepEqual(tags(varied),['persist','burst','solo','basic','excellent']);
 assert.deepEqual(tags(rows(5,5,1,{help:'hint'})),['first','hint','excellent']);
 assert.deepEqual(tags([...rows(8,0),...rows(5,0,30)]),['flat','more','review']);
 assert.deepEqual(tags(rows(12,0).map((r,i)=>({...r,day:date(i)}))),['review']);
 assert.deepEqual(tags(rows(12,0).map((r,i)=>({...r,day:date(i*2)}))),['regular','review']);
});
test('switch requires distinct openings, a lower destination, less than five minutes and seven full days without return',()=>{
 assert.deepEqual(tags([],openings),['switch']);
 assert.equal(suggest([],openings)[0].detail,'Con dừng 3/5 bài trên mức mục tiêu sau chưa đầy 5 phút và chưa quay lại sau 7 ngày.');
 for(const patch of [{seconds:300},{seconds:0},{switched:'2026-12-13T12:00:01+07:00'},{returned:true},
   {destination_difficulty:1500},{destination_difficulty:null},{opened:'2026-11-22T16:59:59Z'}])
  assert.deepEqual(tags([],openings.map((r,i)=>i===0?{...r,...patch}:r)),[]);
 assert.deepEqual(tags([],openings.map(r=>({...r,opened:'2026-11-22T17:00:00Z',switched:'2026-12-13T12:00:00+07:00'}))),['switch']);
 assert.deepEqual(tags(rows(1,1,30,{problem_id:1000}),openings),[]);
 assert.deepEqual(tags(rows(1,0,1,{problem_id:1000,last_attempt:asOf}),openings),[]);
 assert.deepEqual(tags([],openings.slice(0,4).concat(openings[0])),[]);
 assert.deepEqual(codes(many),['switch','persist','burst','solo','excellent']);
 assert.ok(!tags(rows(5,0,1,{difficulty:1500}),openings).includes('hard'));
});

test('ranking is optional and preserves the overall result when the first three codes only describe habits',async()=>{
 for(const env of [{},{GEMINI_API_KEY:'fixture'},{GEMINI_MODEL:'fixture'},{...mockEnv,GEMINI_MODEL:'../bad'}]){
  const {rankInsights,calls}=ranker(()=>answer(['burst','solo','excellent']),env);
  const fallback=await rankInsights(suggest(varied));
  assert.equal(fallback.source,'rules');assert.deepEqual(codes(fallback.items),['persist','burst','excellent']);
  assert.deepEqual(codes((await rankInsights(many)).items),['switch','persist','burst']);
  assert.equal(calls.length,0);
 }
 const {rankInsights,calls}=ranker(()=>answer(['burst','solo','excellent']));
 await rankInsights(many.slice(0,3));
 await rankInsights(many.map(item=>({...item,detail:'Do not send arbitrary user input'})));
 assert.equal(calls.length,0);
});
test('Gemini can only rank three existing codes, must keep switch and cannot supply text or receive learner data',async()=>{
 const {rankInsights,calls}=ranker(()=>answer(['excellent','switch','solo']));
 const ranked=await rankInsights(many);
 assert.equal(ranked.source,'gemini');assert.deepEqual(codes(ranked.items),['excellent','switch','solo']);
 assert.equal(ranked.items[0],many.at(-1));
 assert.equal((await rankInsights(suggest(varied,openings))).source,'gemini');
 assert.equal(calls.length,1);
 const {url,init}=calls[0];assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/fixture-model:generateContent');
 assert.equal(init.headers['x-goog-api-key'],'fixture-key');assert.equal(init.redirect,'error');
 assert.doesNotMatch(init.body,/problem_id|A01|last_attempt|opened|2026-|fixture-key/);
 const sent=JSON.parse(JSON.parse(init.body).contents[0].parts[0].text);
 assert.deepEqual(Object.keys(sent),codes(many));
 assert.deepEqual(sent.switch,[many[0].title,many[0].detail]);
});
test('invalid, incomplete, duplicate, invented or unreachable selections use rules without poisoning the cache',async()=>{
 for(const fail of [()=>answer(['switch','solo','made-up']),()=>answer(['switch','solo','solo']),
    ()=>answer(['switch','solo']),()=>answer(['solo','persist','excellent']),()=>answer(['switch','solo','excellent'],'MAX_TOKENS'),
    ()=>new Response('bad'),()=>new Response(null,{status:429}),()=>{throw Error('mock timeout');}]){
  let retry=false;
  const {rankInsights,calls}=ranker(()=>retry?answer(['switch','solo','excellent']):fail());
  const first=await rankInsights(many);
  assert.equal(first.source,'rules');assert.deepEqual(codes(first.items),['switch','persist','burst']);
  retry=true;assert.equal((await rankInsights(many)).source,'gemini');assert.equal(calls.length,2);
 }
});
test('ranking cache evicts older aggregate fingerprints',async()=>{
 const {rankInsights,calls}=ranker(()=>answer(['switch','solo','excellent']));
 await rankInsights(many);
 for(let n=9;n<=136;n++)await rankInsights(suggest(rows(n,n,1,{difficulty:800,help:'solo',wrong:2}),openings.map(o=>({...o,problem_id:o.problem_id+500}))));
 await rankInsights(many);
 assert.equal(calls.length,130);
});

test('model aggregates require explicit opt-in and never include personal or per-task evidence',async()=>{
 const report={sufficient:true,n:29,theta:.82,se:.391,improved:true,topics:[{code:'A01',label:'strong'}],problems:[{id:'Private'}],greater:.99};
 for(const enabled of [false,true]){
  const {rankInsights,calls}=ranker(()=>answer(['excellent','switch','solo']),{...mockEnv,CSAT_MODEL_RANKING_ENABLED:String(enabled)});
  await rankInsights(many,report);
  const sent=JSON.parse(JSON.parse(calls[0].init.body).contents[0].parts[0].text);
  assert.equal(Boolean(sent.model_v2),enabled);
  if(enabled)assert.deepEqual(sent.model_v2,{observations:29,theta:.82,se:.39,improved:true,strong:1,weak:0});
  assert.doesNotMatch(calls[0].init.body,/Private|A01|greater|problems/);
 }
});

test('a cold server reuses a stored selection and rechecks candidate codes',async()=>{
 const saved=new Map();
 const store=async(key,codes)=>{if(codes)saved.set(key,codes);return saved.get(key);};
 const selected=['excellent','switch','solo'];
 const first=ranker(()=>answer(selected));
 assert.deepEqual(codes((await first.rankInsights(many,undefined,store)).items),selected);
 assert.equal(first.calls.length,1);assert.equal(saved.size,1);
 const fresh=ranker(()=>{throw Error('unexpected network')});
 assert.deepEqual(codes((await fresh.rankInsights(many,undefined,store)).items),selected);
 assert.equal(fresh.calls.length,0);
 const bad=ranker(()=>answer(selected));
 await bad.rankInsights(many,undefined,async()=>['invented','solo','switch']);
 assert.equal(bad.calls.length,1);
});
test('shadow selects up to one per group, preserves switch, rejects a repeated group from AI',async()=>{
 const input=engine.performanceInsights(Array(10).fill({p:.4,residual:.25,solved:true,weight:1}),{theta:0,n:30,se:.4},undefined,many);
 const groups=items=>Array.from(items,i=>engine.insightGroup(i.code));
 const good=ranker(()=>answer(['switch','solo','above']));
 const a=await good.rankInsights(input,undefined,undefined,true);
 assert.equal(a.source,'gemini');assert.deepEqual(codes(a.items),['above','solo','switch']);
 const bad=ranker(()=>answer(['switch','try','solo']));
 const b=await bad.rankInsights(input,undefined,undefined,true);
 assert.equal(b.source,'rules');assert.deepEqual(groups(b.items),[0,1,2]);
 const less=await good.rankInsights(input.filter(i=>i.code!=='switch'),undefined,undefined,true);
 assert.deepEqual(groups(less.items),[0,1]);
});
