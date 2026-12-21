const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
function load(file,mocks={},env={}) {
 const module={exports:{}};
 const {outputText}=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../..',file),'utf8'),
  {fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}});
 const run=vm.runInNewContext('(function(require,module,exports){'+outputText+'})',{URL,URLSearchParams,process:{env}});
 run(n=>Object.hasOwn(mocks,n)?mocks[n]:require(n),module,module.exports);
 return module.exports;
}
const calendar=load('lib/calendar.ts');
const topics=load('lib/learning-progress.ts',{'./learning-curriculum-20260922.json':require('../../lib/learning-curriculum-20260922.json')});
const engine=load('lib/oj-mastery.ts',{'./calendar':calendar,'./learning-progress':topics});
const {renderToStaticMarkup}=require('react-dom/server');
const {ParentProgress,ParentInsights}=load('components/learning/ParentProgress.tsx',{'@/lib/learning-progress':topics,'@/lib/calendar':calendar});
test('parent knowledge shows all eight groups, one row per published topic, and only current tutor verdicts',()=>{
 const entries=Object.keys(topics.subjects).map(ref=>({kind:'topic',ref,class_id:'a',class_name:'Lớp mẫu',
  published:true,revision:2,body:{taught:ref!=='A02',target:1200}}));
 const review={...entries.find(t=>t.ref==='A01'),kind:'assessment',body:{topic_revision:2,level:'growing',reason:'Luyện thêm vòng lặp.'}};
 const assessment={items:[],source:'rules',topics:{'a:A01':{level:'solid',count:8,solved:7,advanced:3,passed:2}}};
 const render=record=>renderToStaticMarkup(ParentProgress({entries:[...entries,record],assessment}));
 const html=render(review);
 assert.equal(html.match(/class="topic-group"/g).length,8);
 assert.equal(html.match(/class="topic-item"/g).length,44);
 assert.doesNotMatch(html,/Kiến thức khác/);
 assert.match(html,/Đang củng cố.*Gia sư điều chỉnh.*Luyện thêm vòng lặp.*Đánh giá tự động · Đã vững.*Đúng 7\/8 bài.*Đúng 2\/3 bài nâng cao/);
 assert.match(html,/Chưa học/);
 assert.match(html,/Chưa đủ dữ liệu/);
 for(const record of [{...review,published:false},{...review,class_id:'b'},{...review,body:{...review.body,topic_revision:1}}]){
  const automatic=render(record);
  assert.doesNotMatch(automatic,/Luyện thêm vòng lặp|Gia sư điều chỉnh/);
  assert.match(automatic,/level-solid.*Đã vững/);
 }
});
test('parent insight labels distinguish model selection, rules, sample data and missing evidence',()=>{
 const items=[{code:'persist',title:'Con kiên trì sửa bài',detail:'Minh chứng'}];
 for(const [source,label] of [['rules','Theo quy tắc'],['gemini','AI chọn nhận xét'],['sample','AI chọn sẵn · Hồ sơ mẫu']]){
  const html=renderToStaticMarkup(ParentInsights({assessment:{source,items}}));
  assert.equal(html.includes(label),source!=='rules');assert.match(html,/Con kiên trì sửa bài.*Minh chứng/);
 }
 const empty=renderToStaticMarkup(ParentInsights({}));
 assert.match(empty,/Chưa có đủ dữ liệu/);assert.doesNotMatch(empty,/AI chọn/);
});
const rows=Array.from({length:5},(_,i)=>({problem_id:i+1,day:'2026-12-20',tags:['A01'],difficulty:1500,solved:true,help:'solo',seconds:300,wrong:0}));
const assess=items=>engine.assess(items,'A01',1200,'2026-12-20');
test('mastery uses five distinct problems, overlapping 28-day windows, help and verified timing',()=>{
 assert.equal(Object.keys(topics.subjects).length,44);
 assert.equal(assess(rows.slice(1)).level,null);
 assert.equal(assess(rows).level,'master');
 assert.equal(assess(rows).score,100);
 assert.equal(assess(rows.map(r=>({...r,seconds:null,help:null}))).timed,0);
 assert.notEqual(assess(rows.map(r=>({...r,help:'tutor'}))).level,'master');
 const merged=assess([...rows,{...rows[0],day:'2026-11-01',solved:false}]);
 assert.equal(merged.previous,1);assert.equal(merged.recent,5);assert.equal(merged.solved,5);
 assert.throws(()=>assess([...rows,rows[1]]));
 assert.throws(()=>assess([{...rows[0],day:'2026-10-01'}]));
 assert.equal(engine.masteryPayload.safeParse({complete:false,profile_id:12,from_date:'2026-10-26',until_date:'2026-12-20',problems:rows}).success,false);
});
test('mastery route is opt-in, rechecks membership, withholds results on revoked grants',async()=>{
 const uuid='20000000-0000-4000-8000-000000000012',url='http://localhost/api/learning/progress?student_id='+uuid+'&class_id='+uuid+'&topic=A01';
 const mapping={instance_id:uuid,grant_revision:2,profile_id:4,revision:1};
 let calls=0,changed=false,revoked=false,invalidations=0;
 const env={};
 const db={rpc:async name=>{
  if(name==='oj_invalidate_account'){invalidations++;return {};}
  if(name==='oj_account_context')return {data:{mapping}};
  return {data:{entries:changed&&calls?[ ]:[{kind:'topic',ref:'A01',published:true,body:{taught:true,target:1200}}]}};
 }};
 class OJError extends Error {constructor(code,status=503){super(code);this.code=code;this.status=status;}}
 const route=load('app/api/learning/progress/route.ts',{
  'next/server':{NextResponse:Response},'@/lib/business-api':{businessSession:async()=>({user:{id:uuid},supabase:db})},
  '@/lib/learning-progress':topics,'@/lib/calendar':{getVietnamDate:d=>d.getTime()>Date.now()-86400000?'2026-12-20':'2026-10-26'},
  '@/lib/csat-oj-server':{OJError,ojConfig:()=>({instance:uuid})},'@/lib/oj-grants':{ojContext:{parse:v=>v}},
  '@/lib/supabase/service':{createAdminClient:()=>db},'@/lib/oj-mastery':engine,
  '@/lib/oj-grants-server':{grantErrorResponse:e=>Response.json({code:e.code},{status:e.status}),
    grantRequest:async(path,schema,options)=>{
     calls++;assert.ok(path.startsWith('accounts/4/mastery/'));assert.equal(options.revision,2);
     if(revoked)throw new OJError('grant_revoked',403);
     return {data:schema.parse({profile_id:4,complete:true,from_date:'2026-10-26',until_date:'2026-12-20',problems:rows})};
    }}
 },env);
 const get=()=>route.GET(new Request(url));
 assert.equal((await get()).status,503);assert.equal(calls,0);
 env.CSAT_OJ_MASTERY_ENABLED='true';
 assert.equal((await (await get()).json()).level,'master');
 changed=true;calls=0;assert.equal((await get()).status,409);
 changed=false;revoked=true;assert.equal((await get()).status,403);assert.equal(invalidations,1);
});

const publishedTopic={kind:'topic',class_id:'group-A',ref:'A01',published:true,body:{taught:true,target:1200}};
const progress={entries:[publishedTopic,{...publishedTopic,class_id:'group-B',body:{taught:true,target:1800}},
 {...publishedTopic,ref:'A02',published:false},{...publishedTopic,ref:'A03',body:{taught:false,target:1200}}],next_lesson:null};
test('automatic family levels use the published target for each class and count advanced solutions',()=>{
 const scores=engine.buildTopicScores(rows,progress,'2026-12-20');
 assert.deepEqual(Object.keys(scores),['group-A:A01','group-B:A01']);
 assert.equal(scores['group-A:A01'].advanced,5);assert.equal(scores['group-A:A01'].passed,5);
 assert.equal(scores['group-A:A01'].level,'master');assert.equal(scores['group-B:A01'].level,'growing');
 assert.equal(scores['group-B:A01'].advanced,0);assert.equal(scores['group-B:A01'].passed,0);
 assert.equal(engine.buildTopicScores(rows.slice(0,4),progress,'2026-12-20')['group-A:A01'].level,null);
 const ceiling=engine.assess(rows.map(r=>({...r,difficulty:2000})),'A01',2000,'2026-12-20');
 assert.equal(ceiling.advanced,5);assert.equal(ceiling.passed,5);
});

test('family assessment requires a complete live grant and rechecks both scopes across OJ and label ranking',async()=>{
 const uid=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const today=calendar.getVietnamDate(),stamp=new Date().toISOString();
 const full={mapping:{student_id:uid(10),instance_id:uid(7),profile_id:42,grant_id:33,revision:18,grant_revision:2,username:'fixture',state:'active'},
   access:{state:'active',student_id:uid(10)},roster:[],roster_complete:false,contest_ids:[],contest_revision:null};
 const choices=[{code:'fixture',title:'Mẫu',detail:'Kiểm thử'}];
 const opening={problem_id:9,tags:['A01'],difficulty:1200,opened:stamp};
 const env={};let fetches=0,ranks=0,mode='',lastInvalidation,args;
 class OJError extends Error {constructor(code){super(code);this.code=code;}}
 const db={rpc:async(name,params)=>{
  if(name==='oj_invalidate_account'){lastInvalidation=params;return {};}
  if(name==='learning_progress_view')return {data:mode==='unpublished'&&ranks?{...progress,entries:[]}:progress};
  assert.equal(name,'oj_account_context');assert.equal(params.p_actor,uid(80));
  if(mode==='denied'||mode==='after-read'&&fetches||mode==='after-rank'&&ranks)return {error:{code:'42501'}};
  if(mode==='other')return {data:{...full,access:{state:'active',student_id:uid(11)}}};
  if(mode==='unlinked')return {data:{...full,mapping:null}};
  if(mode==='relinked'&&ranks)return {data:{...full,mapping:{...full.mapping,revision:19}}};
  return {data:full};
 }};
 const {parentAssessment}=load('lib/parent-assessment.ts',{
  'server-only':{},'@/lib/calendar':calendar,'@/lib/supabase/server':{createClient:async()=>db},
  '@/lib/supabase/service':{createAdminClient:()=>db},'@/lib/csat-oj-server':{OJError,ojConfig:()=>({instance:uid(7)})},
  '@/lib/oj-grants':load('lib/oj-grants.ts'),'@/lib/oj-mastery':engine,
  '@/lib/oj-grants-server':{grantRequest:async(path,schema,options)=>{
   fetches++;assert.equal(options.revision,2);
   if(mode==='revoked')throw new OJError('grant_revoked');
   const query=new URL('https://fixture.test/'+path).searchParams;
   return {as_of:stamp,data:schema.parse({profile_id:mode==='wrong-profile'?43:42,complete:mode!=='partial',
    from_date:query.get('from_date'),until_date:query.get('until_date'),
    openings:mode==='empty'?[]:[opening],problems:mode==='empty'?[]:rows.map(r=>({...r,day:today,last_attempt:stamp,returned:true}))})};
  }},
  '@/lib/student-model':load('lib/student-model.ts'),'@/lib/learning-insights':{candidates:(...input)=>{args=input;return choices;}},
  '@/lib/insight-ranker':{rankInsights:async input=>{ranks++;assert.equal(input,choices);return {items:input,source:'gemini'};}},
 },env);
 const read=async flag=>{mode=flag;fetches=0;ranks=0;return parentAssessment(uid(10),uid(80),progress);};
 assert.equal(await read(''),undefined);assert.equal(fetches,0);
 env.CSAT_OJ_MASTERY_ENABLED='true';
 const result=await read('');
 assert.equal(result.source,'gemini');assert.equal(result.asOf,stamp);assert.equal(result.topics['group-A:A01'].level,'master');
 assert.equal(args[0][0].returned,true);assert.equal(args[1].A01,1800);assert.equal(args[1].A02,undefined);assert.equal(args[4][0].problem_id,9);
 assert.doesNotMatch(JSON.stringify(result),/last_attempt|opened|problem_id|profile_id|username/);
 for(const flag of ['denied','other','unlinked']){
  assert.equal(await read(flag),undefined);assert.equal(fetches,0);
 }
 for(const flag of ['revoked','empty','partial','wrong-profile','after-read']){
  assert.equal(await read(flag),undefined);assert.equal(fetches,1);assert.equal(ranks,0);
 }
 assert.equal(lastInvalidation.p_revision,18);
 for(const flag of ['after-rank','unpublished','relinked']){
  assert.equal(await read(flag),undefined);assert.equal(ranks,1);
 }
});
test('50 mark is an optional 20-point factor and an override only applies to its published class, target and revision',()=>{
 const items=rows.map((r,i)=>({...r,day:i===0?'2026-12-10':r.day}));
 const calc=mark=>engine.assess(items,'A01',1200,'2026-12-20',mark);
 assert.deepEqual([undefined,0,50,80,100].map(mark=>calc(mark).score),[100,80,90,96,100]);
 assert.equal(calc(0).level,'solid');
 assert.equal(engine.assess(items.slice(1),'A01',1200,'2026-12-20',100).score,null);
 const topic={kind:'topic',ref:'A01',class_id:'c',published:true,revision:5,body:{target:1200,taught:true}};
 const review={kind:'assessment',ref:'A01',class_id:'c',published:true,body:{mark:0,level:'help',topic_revision:5}};
 const goal={class_id:'c',kind:'exam',body:{parts:[{code:'A01',target:1200,points:2},{code:'A01',target:1500,points:3},
   {code:'A01',requires:['A02'],target:1200,points:3},{code:'',target:800,points:2}]}};
 const score=r=>engine.estimateExam(items,{entries:[topic,r]},goal,'2026-12-20');
 assert.equal(engine.buildTopicScores(items,{entries:[topic,review]},'2026-12-20')['c:A01'].score,80);
 assert.equal(score(review).credited,3);assert.equal(score(review).unknown,5);
 assert.equal(score(review).requirements,4);assert.equal(score(review).mastered,1);
 assert.deepEqual(Array.from(score(review).checks,c=>c.status),['practice','ready','unknown','unknown']);
 for(const r of [{...review,published:false},{...review,class_id:'other'},{...review,body:{...review.body,topic_revision:4}}]){
  assert.equal(score(r).credited,5);
  assert.equal(engine.buildTopicScores(items,{entries:[topic,r]},'2026-12-20')['c:A01'].score,100);
 }
 assert.equal(engine.estimateExam([],{entries:[topic]},goal,'2026-12-20').credited,null);
});
test('50 exam shows partial evidence, weighted specialized cutoff, no guessed other score, and one focus in the last week',()=>{
 const entry={kind:'exam',published:true,class_id:'c',ref:'exam',body:{format:'specialized',school:'Trường thử',exam:'Chuyên Tin',year:2027,
  due:calendar.getVietnamDate(),cutoff:36,weight:2,other:23,credited:3,unknown:4,total:10,requirements:3,mastered:1,
  parts:[{code:'A01',points:3,target:1200,name:'Bài một'},{code:'A02',points:3,target:1200,name:'Bài hai'},{code:'A03',points:4,target:1500,name:'Bài ba'}],
  checks:[{status:'ready',weak:[],effort:0},{status:'practice',weak:['A02'],effort:1},{status:'unknown',weak:['A03'],effort:2}]}};
 const show=()=>renderToStaticMarkup(ParentProgress({entries:[entry]}));
 const html=show();
 assert.match(html,/3 điểm cần luyện.*1\/3 yêu cầu.*33%/);
 assert.match(html,/Cần 6.5 điểm Tin.*Tổng tham khảo 3 × 2 \+ 23 = 29.*Còn cách mốc 7 điểm/);
 const focus=html.split('<ol')[1].split('</ol>')[0];assert.match(focus,/Bài hai/);assert.doesNotMatch(focus,/Bài ba/);
 delete entry.body.other;
 assert.match(show(),/Chưa có điểm môn khác/);assert.doesNotMatch(show(),/Tổng tham khảo/);
});
