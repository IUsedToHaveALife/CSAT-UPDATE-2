const {test}=require('node:test'),assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path');
function load(name,mocks={},env={},fetch=()=>{throw Error('Network disabled');}){
 const mod={exports:{}};
 const src=fs.readFileSync(path.resolve(__dirname,'../../lib/'+name+'.ts'),'utf8');
 const code=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 Function('module','exports','require','process','fetch',code)(mod,mod.exports,id=>Object.hasOwn(mocks,id)?mocks[id]:require(id),{env},fetch);
 return mod.exports;
}
const engine=load('student-model');
const fixture=require('../../public/examples/du-lieu-danh-gia-v2.json');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const sample=(change={})=>({...fixture,tasks:[{...fixture.tasks[0],...change}]});
test('PDF 1–5: ties retain first maximum, verdict must match and gap strictly below one minute',()=>{
 const p=fixture.tasks[0],s=p.submissions;
 const report=engine.studentModel(sample({submissions:[...s,{...s[2],at:'2026-11-23T07:11:00Z'}].reverse()}));
 const first=report.problems[0];
 assert.deepEqual(first.milestones,[1,3]);assert.equal(first.firstBest,3);
 assert.deepEqual(first.gaps,[30,470,60]);
 assert.deepEqual(first.metrics,{attempts:4,burst:.25,afterBest:1,seconds:600});
 assert.equal(engine.studentModel(sample({opened:undefined})).problems[0].metrics.seconds,null);
});
test('PDF 6–17, 32: empirical prior, difficulty bounds, smoothed subtasks, P003 and simultaneous Elo updates',()=>{
 const r=engine.studentModel(sample()),p=r.problems[0],b=p.calibration.posterior;
 close(b.k,7);close(b.alpha,10.8);close(b.beta,16.2);close(b.p,.4);
 close(engine.betaEstimate(.4,.001,20,8).k,10);
 assert.equal(engine.betaEstimate(.4,0,20,8),null);
 close(p.calibration.subtasks[0],13/22);
 close(p.prediction.expected,31.002551887);close(p.prediction.p,engine.logistic(-.8));
 close(r.theta,.85+.4*(.4-p.prediction.p));
 close(p.prediction.nextDifficulty,1.65-.15*p.prediction.residual);
 close(r.topics[0].offset,.1*p.prediction.residual);
 const cal=engine.studentModel(sample({difficulty:undefined,reference:{abilities:Array(10).fill(0),full:0,meanFraction:0}})).problems[0].calibration;
 close(cal.b,Math.log(19));close(cal.se,1/Math.sqrt(10*.05*.95));
});
test('PDF 18–30: information, ties, significance thresholds, previous period and privacy',()=>{
 const r=engine.studentModel(fixture);
 assert.equal(r.sufficient,true);assert.equal(r.improved,true);assert.equal(r.better,true);
 close(r.se,1/Math.sqrt(r.problems.reduce((s,t)=>s+t.prediction.p*(1-t.prediction.p),0)));
 close(r.ci[0],r.theta-1.96*r.se);close(engine.probability(1.96),.9750021);
 const tied=engine.studentModel({...fixture,group:[r.theta-1,r.theta,r.theta+1]});
 close(tied.percentile,50);
 const single=engine.studentModel(sample());
 assert.equal(single.sufficient,false);assert.equal(single.better,null);assert.equal(single.improved,null);
 assert.equal(single.percentile,null);assert.equal(single.topics[0].label,null);
 const ranks=single.problems[0].ranks[0];assert.equal(ranks.percentile,50);assert.equal(ranks.ratio,1);
 const small=engine.studentModel(sample({process:[{metric:'attempts',best:40,values:[3,4,5,6],fallback:[0]}]})).problems[0];
 assert.equal(small.ranks[0].ratio,null);assert.equal(small.ranks[0].percentile,null);
 const reduced=engine.familyModel(fixture,fixture.asOf,new Set(['A05']));
 assert.equal(reduced.topics.length,1);assert.equal(reduced.problems.length,0);assert.equal(reduced.better,null);
 assert.doesNotMatch(JSON.stringify(reduced),/verdict|abilities|P003|submissions/);
 assert.equal(engine.familyModel(fixture,'2026-12-20T10:00:00Z',new Set()),undefined);
});
test('PDF 26–31: missing calibration and labels exactly at boundaries',()=>{
 const insufficient=engine.studentModel(sample({difficulty:undefined,reference:{abilities:Array(9).fill(1),full:5,meanFraction:.6}}));
 assert.equal(insufficient.n,0);assert.equal(insufficient.theta,null);assert.equal(insufficient.se,null);
 assert.deepEqual([24,25,50,80].map(engine.difficultyLabel),['easy','medium','hard','very_hard']);
 assert.deepEqual([-.15,0,.15].map(engine.residualLabel),['below_expected','as_expected','above_expected']);
 for(const invalid of [sample({max:10}),sample({tags:['A01','A01']}),sample({opened:fixture.asOf}),
  sample({process:[{metric:'attempts',best:41,values:[]}]}),{...fixture,tasks:[fixture.tasks[0],fixture.tasks[0]]}]){
  assert.throws(()=>engine.studentModel(invalid));
 }
});
test('exam search: scoped lookup, pagination, no exam cutoffs for HSG',()=>{
 const {lookup}=load('exam-catalog',{'./exam-index.json':require('../../lib/exam-index.json')});
 const all=lookup(new URLSearchParams());
 assert.equal(all.total,1145);assert.equal(all.scores.length,92);assert.equal(all.records.length,10);
 assert.equal(all.provinces.length,34);
 const h=lookup(new URLSearchParams({q:'Ha Noi',exam:'HSG THCS'}));
 assert.equal(h.scores.length,0);assert(h.records.length>0);assert(h.records.every(r=>r.exam==='HSG THCS'));
});
test('exam AI rejects extra data, invented tags and admissions guarantees, retains checked draft only',async()=>{
 let calls=0,answer;
 const {examDraft}=load('exam-draft',{'server-only':{},'./learning-progress':{subjects:{A05:'Mảng'},difficulties:[1200]}},
  {CSAT_EXAM_AI_ENABLED:'true',GEMINI_MODEL:'mock',GEMINI_API_KEY:'fake'},async()=>{
   calls++;return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(answer)}]}}]});
  });
 const input={action:'comment',total:10,unknown:0,credited:8,focus:['A05']};
 assert.ok((await examDraft({...input,name:'Private'})).error);assert.equal(calls,0);
 answer={note:'Chắc chắn đỗ'};assert.ok((await examDraft(input)).error);
 answer={note:'Con nên luyện thêm cách duyệt mảng.'};assert.deepEqual(await examDraft(input),answer);
 const text={action:'parts',text:'Bài tập xét mảng một chiều, hai điểm.'};
 answer=[{name:'Mảng',code:'A99',target:1200,points:2,requires:[]}];assert.ok((await examDraft(text)).error);
 answer[0].code='A05';assert.deepEqual((await examDraft(text)).parts,answer);
});

test('invalid, delayed or out-of-period model input cannot hide the normal learning report',()=>{
 const codes=new Set(['A05']);
 assert.equal(engine.familyModel(fixture,fixture.asOf,codes,Date.parse('2026-12-01T00:00:00Z')),undefined);
 assert.equal(engine.familyModel({...fixture,tasks:[]},fixture.asOf,codes),undefined);
 const noData=engine.studentModel({...fixture,tasks:fixture.tasks.slice(0,8)});
 assert.equal(noData.sufficient,false);assert.equal(noData.improved,null);
 const even=fixture.tasks.map(t=>({...t,tags:['A05'],difficulty:0,reference:undefined,process:undefined,
  submissions:t.submissions.map(s=>({...s,score:50}))}));
 const result=engine.studentModel({...fixture,initial:0,tasks:even.slice(0,16)});
 assert.equal(result.se,.5);assert.equal(result.sufficient,true);
 assert.equal(result.topics[0].delta,0);assert.equal(result.topics[0].label,null);
});
