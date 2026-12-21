const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(name,mocks={}){
 const src=fs.readFileSync(path.join(__dirname,'../../lib/'+name+'.ts'),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const mod={exports:{}};
 Function('module','exports','require',js)(mod,mod.exports,k=>Object.hasOwn(mocks,k)?mocks[k]:require(k));
 return mod.exports;
}
const progress=load('learning-progress',{'./learning-curriculum-20260922.json':require('../../lib/learning-curriculum-20260922.json')});
const insights=load('learning-insights',{'./learning-progress':progress});
const mastery=load('oj-mastery',{'./learning-progress':progress,'./calendar':load('calendar')});
const model=load('student-model');
const {targetScale,evaluateShadow}=load('assessment-shadow',{'./oj-mastery':mastery,'./learning-insights':insights,'./student-model':model});
const today='2026-12-20',asOf=today+'T12:00:00Z';
const topic={kind:'topic',ref:'A03',class_id:'c',published:true,revision:2,body:{target:800,taught:true}};
const view={entries:[topic]};
function sample(n=24,help=null){
 const rows=Array.from({length:n},(_,i)=>({problem_id:i+1,day:today,difficulty:800,tags:['A03'],wrong:i%2,solved:i%2===0,help,seconds:null}));
 const data={version:2,asOf,tasks:rows.map((r,i)=>({id:'p'+r.problem_id,max:1,tags:r.tags,difficulty:0,
  submissions:[{at:today+'T10:00:'+String(i).padStart(2,'0')+'Z',score:+r.solved,verdict:r.solved?'AC':'WA'}]}))};
 return {rows,data};
}
const run=({rows,data},v=view,prev)=>evaluateShadow(data,rows,[],v,{A03:800},today,asOf,prev);
test('only trusted target bands with five calibrated tasks, no extrapolation',()=>{
 const map=targetScale(new Map([[800,[.2,.2,-1,0,.1]],[1200,[1,2]],[2000,[3,2,1,2,4,3]]]));
 assert.equal(map.get(800),.1);assert.equal(map.get(2000),2.5);assert.equal(map.get(1200),undefined);
 assert.equal(targetScale(new Map([[800,Array(5).fill(1)],[1000,Array(5).fill(-1)]])).size,0);
 const noBand=run(sample(),{entries:[{...topic,body:{target:1500,taught:true}}]});
 assert.equal(noBand.topics['c:A03'].probability,undefined);
});
test('low information, missing calibration or extensive assistance keeps old results',()=>{
 assert.equal(run(sample(15)),undefined);
 assert.equal(run(sample(24,'solution')),undefined);
 const few=sample();for(const t of few.data.tasks.slice(8))delete t.difficulty;
 assert.equal(run(few),undefined);
 const full=run(sample()),hint=run(sample(24,'hint'));
 assert.ok(full.current.se<hint.current.se);
 assert.ok(full.topics['c:A03'].probability>0);
 assert.equal(full.recent,24);
});
test('one problem across two periods uses help at the first best, never the later attempt',()=>{
 const pair=sample();
 const first=pair.data.tasks[0].submissions[0];
 pair.data.tasks[0].submissions.unshift({...first,at:'2026-11-10T10:00:00Z'});
 pair.rows.push({...pair.rows[0],day:'2026-11-10',help:'solution'});
 const a=run(pair);pair.rows[0].help='tutor';
 assert.equal(a.current.theta,run(pair).current.theta);assert.equal(a.recent,23);
 pair.rows.at(-1).help='solo';assert.notEqual(a.current.theta,run(pair).current.theta);
});
test('original score unchanged and new mastery checks target and unaided evidence',()=>{
 const rows=sample(8,'solo').rows.map(r=>({...r,solved:true,difficulty:1200,wrong:0}));
 const score=p=>mastery.buildTopicScores(rows,view,today,p===undefined?undefined:new Map([['c:A03',p]]))['c:A03'];
 assert.equal(score().level,'master');
 assert.equal(score(.69).level,'growing');assert.equal(score(.7).level,'solid');
 assert.equal(score(.849).level,'solid');assert.equal(score(.85).level,'master');
 rows.forEach(r=>{r.help='hint';});assert.equal(score(.99).level,'solid');
 const other={...topic,class_id:'d',body:{target:1200,taught:true}};
 const assessment={...topic,kind:'assessment',body:{level:'help',topic_revision:2,mark:0}};
 const scores=run(sample(),{entries:[topic,other,assessment]}).topics;
 assert.ok(scores['c:A03'].score<scores['d:A03'].score);
 assert.equal(mastery.publishedReview({entries:[assessment]},topic).body.level,'help');
 assert.equal(mastery.publishedReview({entries:[assessment]},other),undefined);
});
test('history is strictly scoped to the link revision and exact date, including after restart',async t=>{
 const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'csat-history-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const open=()=>load('assessment-history',{'server-only':{}}).localHistory;
 const h=await open()(root,['A',1],'2026-11-22'),saved=run(sample()).current;
 await h.save(saved);
 assert.deepEqual((await open()(root,['A',1],today)).previous,saved);
 assert.equal((await open()(root,['A',2],today)).previous,undefined);
 assert.equal((await open()(root,['A',1],'2026-12-21')).previous,undefined);
});
const observations=(p,r)=>Array.from({length:10},()=>({p,residual:r,weight:1,solved:r>0}));
const snap={theta:0,se:.25,n:72};
function tags(r,delta,p=.5,se=.25){
 return insights.performanceInsights(observations(p,r),snap,delta==null?undefined:{...snap,theta:-delta,se},[]).map(x=>x.code);
}
test('two reliable snapshots required for trends, disjoint intervals for clear progress',()=>{
 assert.deepEqual(tags(0),['expected']);assert.deepEqual(tags(0,1,.5,.51),['expected']);
 assert.ok(tags(0,1).includes('gain'));assert.ok(tags(0,.2).includes('rising'));
 assert.ok(tags(0,.19).includes('steady'));assert.ok(tags(-.08,-.2).includes('decline'));
 assert.ok(!tags(.1,-.3).includes('decline'));
});
test('expectation, challenge and foundations thresholds',()=>{
 assert.ok(tags(.15).includes('above'));assert.ok(tags(-.15).includes('below'));
 assert.ok(tags(.21,null,.4).includes('challenge'));assert.ok(tags(.21,null,.4).includes('try'));
 assert.ok(tags(-.21,null,.75).includes('foundation'));assert.ok(tags(.1,null,.8).includes('ready'));
});
test('blind switching needs individual difficulty for both problems',()=>{
 const openings=Array.from({length:5},(_,i)=>({problem_id:i+1,tags:[],difficulty:800,opened:'2026-12-08T00:00:00Z',switched:'2026-12-08T00:01:00Z',seconds:60,destination_difficulty:800}));
 const codes=dest=>insights.candidates([],{},today,asOf,openings,(_,to)=>to?dest:.4).map(c=>c.code);
 assert.deepEqual(codes(.41),['switch']);assert.deepEqual(codes(.4),[]);assert.deepEqual(codes(undefined),[]);
});

test('Điểm và dự báo tốt nhưng thiếu bài ở mức mục tiêu',()=>{
 const easy=sample(8,'solo').rows.map(r=>({...r,solved:true,difficulty:800,wrong:0}));
 const progress={entries:[{...topic,body:{target:1200,taught:true}}]};
 const score=()=>mastery.buildTopicScores(easy,progress,today,new Map([['c:A03',.95]]))['c:A03'];
 assert.equal(score().needsTarget,true);
 easy[0].difficulty=easy[1].difficulty=1200;
 assert.equal(score().level,'solid');assert.equal(score().needsTarget,undefined);
});

test('weekly peers store only the unchanged v2 estimate and verified identifiers',async()=>{
 const mocks={'server-only':{},'./weekly-targets':load('weekly-targets',{'./learning-progress':progress}),
   './csat-oj-server':{ojConfig:()=>({instance:'local'})},'./oj-mastery':mastery,'./assessment-shadow':{evaluateShadow}};
 const job={student:'demo',profile:8,grant:9,revision:2,mapping:1,version:3};
 const input=sample(),expected=run(input).current;
 const writes=[];
 const db={rpc:async(name,payload)=>{
   assert.equal(name,'oj_peer_batch');
   if(!payload.p_measure)return {data:[job]};
   writes.push(payload.p_measure);
   return {data:true};
 }};
 const fetch=async()=>({as_of:asOf,data:{profile_id:8,from_date:'2026-10-26',until_date:today,problems:input.rows,model_v2:input.data}});
 const make=grantRequest=>load('peer-snapshots',{...mocks,'./supabase/service':{createAdminClient:()=>db},'./oj-grants-server':{grantRequest}});
 assert.deepEqual(await make(fetch).collectPeers(today),{saved:1,failed:0});
 assert.deepEqual(writes,[{...job,...expected}]);
 for(const patch of [{profile_id:9},{from_date:'2026-10-27'},{until_date:'2026-12-19'}]){
   const invalid=await fetch();Object.assign(invalid.data,patch);
   assert.equal((await make(async()=>invalid).collectPeers(today)).failed,1);
 }
 const weak=sample(4);input.rows=weak.rows;input.data=weak.data;
 assert.equal((await make(fetch).collectPeers(today)).saved,0);
 assert.equal(writes.length,1);
});
