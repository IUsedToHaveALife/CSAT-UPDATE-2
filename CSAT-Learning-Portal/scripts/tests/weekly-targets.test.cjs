const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
function load(file,mocks={},env={},globals={}) {
 const module={exports:{}};
 const {outputText}=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../..',file),'utf8'),
  {fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}});
 const run=vm.runInNewContext('(function(require,module,exports){'+outputText+'})',{URL,URLSearchParams,process:{env},AbortSignal,...globals});
 run(n=>Object.hasOwn(mocks,n)?mocks[n]:require(n),module,module.exports);
 return module.exports;
}

const topics=load('lib/learning-progress.ts',{'./learning-curriculum-20260922.json':require('../../lib/learning-curriculum-20260922.json')});
const weekly=load('lib/weekly-targets.ts',{'./learning-progress':topics});
const {weeklyDecision,lastSunday}=weekly;
test('Sunday 23:59 Vietnam, startup catch-up and year boundary',()=>{
 assert.equal(lastSunday(new Date('2026-12-20T16:58:59Z')),'2026-12-13');
 assert.equal(lastSunday(new Date('2026-12-20T16:59:00Z')),'2026-12-20');
 assert.equal(lastSunday(new Date('2026-12-25T19:00:00Z')),'2026-12-20');
 assert.equal(lastSunday(new Date('2027-01-01T00:00:00Z')),'2026-12-27');
});
const week='2026-12-20',topic={class_id:'class',published:true,ref:'A03',body:{target:800,taught:true}};
const tasks=[1,2,3,4,5].map(id=>({id,topics:['A03'],level:1000,date:week,category:id>2?'classwork':'homework'}));
const learner=(id,patch={},level='solid')=>({id,scores:{'class:A03':{level}},rows:tasks.map(t=>({problem_id:t.id,tags:t.topics,difficulty:t.level,day:week,solved:true,seconds:130,help:'solo',...patch}))});
const group=[learner('a'),learner('b'),learner('c')];
const decide=(people=group,work=tasks,goal=1)=>weeklyDecision(topic,week,work,people,3,goal);
test('class support, shared goals, equal student votes and time',()=>{
 const ok=decide();
 assert.equal(ok.status,'ready');assert.equal(ok.facts.goal,false);
 assert.equal(decide(group,tasks,2).facts.goal,true);
 assert.equal(ok.facts.classwork,3);assert.equal(ok.facts.homework,2);
 assert.equal(decide([learner('a')]).status,'hold');
 assert.equal(decide([learner('a'),learner('b',{seconds:3000}),learner('c',{seconds:3000})]).status,'hold');
 assert.equal(decide([learner('a'),learner('b'),learner('c',{seconds:3000})]).status,'ready');
 assert.equal(decide(group.map(x=>learner(x.id,{},'growing'))).status,'hold');
 assert.equal(decide(group.map(x=>learner(x.id,{help:'solution'}))).status,'hold');
 assert.match(decide(group.map(x=>learner(x.id,{solved:false}))).reason,/ôn lại/);
});
test('never raise on stale, duplicate or unrelated work, missing week, untaught or ceiling',()=>{
 for(const work of [[],[tasks[0],tasks[0],tasks[0]],tasks.map(x=>({...x,date:'2026-11-01'})),tasks.map(x=>({...x,topics:['B03']}))]){
   assert.equal(decide(group,work).status,'hold');
 }
 assert.equal(decide(group.map(x=>learner(x.id,{day:'2026-12-13'}))).status,'hold');
 for(const body of [{target:2000,taught:true},{target:800,taught:false}]){
   assert.equal(weeklyDecision({...topic,body},week,tasks,group,3,3).status,'hold');
 }
});
test('Gemini only confirms or vetoes aggregate suggestions, fails closed',async()=>{
 for(const answer of ['practice','hold','exam','invented','error']){
  const decision=decide();
  const decisions={A03:decision,A04:{status:'hold'}};
  let sent;
  const fetch=async(url,options)=>{
    sent=JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);
    if(answer==='error')throw Error();
    return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({A03:answer})}]}}]})};
  };
  const {reviewWeekly}=load('lib/weekly-targets-server.ts',{'server-only':{},'./supabase/service':{},'./csat-oj-server':{},
    './oj-grants-server':{},'./oj-grants':{},'./oj-mastery':{},'./assessment-shadow':{},'./topic-targets-server':{},
    './weekly-targets':weekly},{CSAT_WEEKLY_GEMINI_ENABLED:'true',GEMINI_API_KEY:'test',GEMINI_MODEL:'demo'},{fetch});
  await reviewWeekly(decisions);
  assert.deepEqual(Object.keys(sent),['A03']);
  assert.equal(JSON.stringify(sent.A03),JSON.stringify(decision.facts));
  assert.equal(decisions.A03.status,answer==='practice'?'ready':'hold');
  assert.equal(decisions.A04.status,'hold');
 }
});
