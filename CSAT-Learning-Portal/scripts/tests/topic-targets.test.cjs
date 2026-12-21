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

const topics=load('lib/learning-progress.ts',{'./learning-curriculum-20260922.json':require('../../lib/learning-curriculum-20260922.json')});
const {recommendTopics,targetLabels,targetHints}=load('lib/topic-targets.ts',{'./learning-progress':topics});
const {sampleTask}=load('lib/topic-examples.ts');
const task=(id,level,refs=['A03'])=>({id,level,topics:refs,name:'Bài '+id});
const run=(...levels)=>recommendTopics('AB',levels.map((v,i)=>task(i+1,v))).A03;
test('all programs have valid defaults, sample exercises and labels for all topics',()=>{
 for(const code of [...Object.keys(load('lib/class-programs.ts').CLASS_PROGRAMS),'','unknown']){
   const values=recommendTopics(code,[]);
   assert.equal(Object.keys(values).length,44);
   for(const [ref,v] of Object.entries(values)){
     assert.ok(topics.difficulties.includes(v.target));
     for(const level of topics.difficulties){
       assert.ok(targetLabels[level]&&targetHints[level]);
       assert.doesNotMatch(sampleTask(ref,level),/undefined/);
     }
   }
 }
 assert.equal(recommendTopics('PREVOI',[]).A03.target,2000);
 assert.equal(recommendTopics('AB',[]).B01.target,800);
 assert.equal(recommendTopics('C',[]).C01.target,1000);
 assert.equal(recommendTopics('ABC',[]).A05.target,1200);
});
test('sparse and invalid exercises keep program defaults',()=>{
 for(const list of [[],[800],[800,800],[0,900,1100,2200,NaN]])assert.equal(run(...list).target,1000);
});
test('lower median resists outliers and caps movement at one level',()=>{
 assert.equal(run(800,800,2000).target,800);
 assert.equal(run(2000,2000,2000).target,1200);
 assert.equal(run(800,1000,1500,2000).target,1000);
 assert.equal(run(1200,800,1000).target,1000);
 assert.equal(recommendTopics('PREVOI',[1,2,3].map(n=>task(n,800))).A03.target,1800);
});
test('repeated contests, conflicting metadata, unrelated topics and scores',()=>{
 const a=task(1,800,['A03','A04']);
 const tasks=[a,a,task(1,800,['A04','A03']),task(2,800),task(3,1500),task(3,800),task(4,800,['A08'])];
 const out=recommendTopics('AB',tasks);
 assert.equal(out.A03.count,2);
 assert.equal(out.A04.count,1);
 assert.equal(out.A03.target,1000);
 assert.equal(out.A03.examples[800],'Bài 1');
 assert.equal(out.A03.examples[1500],undefined);
 assert.deepEqual(recommendTopics('AB',tasks.map(t=>({...t,score:0,seconds:500}))),out);
});

async function scopeTest(mode){
 const id='20000000-0000-4000-8000-000000000010';
 const groups=[{contest_id:5,category:'homework'}];
 const sessions=[{session_id:id,date:'2020-01-01',contest_groups:groups}];
 const students=[{student_id:id,state:'active'}];
 let reads=0,calls=0;
 const db={
  from:()=>({select:()=>({eq:()=>({single:async()=>({data:{program_code:'AB'}})})})}),
  rpc:async()=>({data:{sessions:++reads>1&&mode==='unlinked'?[]:sessions,students}})
 };
 const ctx={access:{},mapping:{student_id:id,instance_id:id,profile_id:1,grant_id:3,grant_revision:1,revision:1,username:'test',state:'active'},
   contest_groups:groups,contest_ids:[5],contest_revision:1,roster_complete:true,roster:[{profile_id:1,revision:1,mapping_revision:1}]};
 const grantRequest=async()=>{
   calls++;
   if(mode==='offline')throw Error();
   const tasks=[1,2,3].map(problem_id=>({problem_id,name:'Test',status:mode==='hidden'?'withheld':'available',
      evidence:mode==='missing'?undefined:{topics:['A03'],level:1500}}));
   return {data:{account:{profile_id:mode==='wrong'?2:1},roster_complete:true,contests:[
     {contest:{contest_id:mode==='foreign'?9:5,start_time:mode==='future'?'2999-01-01':'2020-01-01'},problems:tasks}]}};
 };
 const {classSuggestions}=load('lib/topic-targets-server.ts',{
  'server-only':{},'./topic-targets':{recommendTopics},'./oj-grants':load('lib/oj-grants.ts'),
  './supabase/service':{createAdminClient:()=>({rpc:async()=>({data:ctx})})},
  './csat-oj-server':{ojConfig:()=>({instance:id})},'./oj-grants-server':{grantRequest}
 },{CSAT_OJ_DETAILS_ENABLED:'true'});
 const out=await classSuggestions(db,id,id);
 assert.equal(calls,1);
 return out.topics.A03;
}
test('authorized class exercises influence the target, inaccessible or missing metadata does not',async()=>{
 assert.equal((await scopeTest('normal')).target,1200);
 for(const mode of ['hidden','missing','offline','foreign','wrong','future','unlinked']){
   const result=await scopeTest(mode);
   assert.equal(result.target,1000,mode);
   assert.equal(result.count,0,mode);
   assert.deepEqual(Object.keys(result.examples),[],mode);
 }
});
