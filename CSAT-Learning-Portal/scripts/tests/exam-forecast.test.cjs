const {test}=require('node:test'),assert=require('node:assert/strict');
const {weekly,forecast,readiness}=require('../../lib/exam-forecast.ts');
const {coach}=require('../../lib/exam-coach.ts');
const {examSettings}=require('../../lib/exam-settings.ts');
const topic=(ref)=>({kind:'topic',ref,class_id:'C',published:true,body:{target:800,taught:true}});
const progress={entries:[topic('A03'),topic('A04')]};
const topics={'C:A03':{probability:.85},'C:A04':{probability:.50}};
const spec={published:true,class_id:'C',ref:'s',revision:1,body:{format:'specialized',total:10,
 parts:[{code:'A03',requires:['A04'],points:10,target:800}]}};
const goal={ref:'s',revision:1,due:'2027-02-02',minutes:120,format:'specialized',cutoff:35,weight:2,other:23,trials:[]};
const go=(settings={},rows=[],e=spec,t=topics)=>forecast(e,{...goal,...settings},progress,t,rows,'2026-12-20');
test('Prerequisites, coefficient and ceiling at fractional required marks',()=>{
 const f=go();assert.equal(f.score,5);assert.equal(f.total,33);assert.equal(f.gap,1);
 assert.equal(go({weight:3,other:25}).target,3.34);
 assert.equal(go({other:null}).gap,null);
 assert.equal(go({other:37}).target,0);
 assert.equal(go({revision:2}),undefined);
 assert.equal(go({},[],{...spec,published:false}),undefined);
 assert.equal(go({},[],{...spec,class_id:'D'}).score,null);
 assert.equal(go({},[],spec,{}).score,null);
 assert.equal(go({due:'2026-12-19'}).score,null);
});
test('Six readiness labels and boundaries',()=>{
 assert.deepEqual([-.5,0,1,2.5,3,null].map(g=>readiness(g,10)),['Vượt mức','Đạt mức','Tiệm cận','Cần nỗ lực thêm','Còn khoảng cách lớn','Chưa đủ dữ liệu']);
});
test('At most three recent comparable timed trials and no future data',()=>{
 const trial={date:'2026-12-19',score:10,minutes:120,comparable:true};
 const trials=[trial,{...trial,date:'2026-12-18'},{...trial,date:'2026-12-17'},
 {...trial,score:0,date:'2026-12-16'},{...trial,date:'2026-12-21',score:0},{...trial,score:0,minutes:121},{...trial,score:0,comparable:false}];
 assert.equal(go({trials}).score,6.5);
 assert.equal(go({trials:[{...trial,date:'2026-10-01'}]}).score,5);
 assert.equal(go({trials},[],spec,{}).score,null);
});
test('Verified time requires three distinct independent solves at the matching level',()=>{
 const rows=[1,2,3].map(problem_id=>({problem_id,day:'2026-12-10',tags:['A03','A04'],difficulty:800,seconds:9000,solved:true,help:'solo'}));
 assert.equal(go({},rows).score,4);
 for(const patch of [{help:'hint'},{seconds:3},{problem_id:1},{difficulty:1200},{tags:['A03']},{solved:false}]){
  assert.equal(go({},[...rows.slice(0,2),{...rows[2],...patch}]).duration,null);
 }
});
test('HSG rubric uses the selected award, with no admission coefficient',()=>{
 const f=go({format:'competition',levels:[17,14,11,8],award:2},[],{...spec,body:{format:'competition',total:20,parts:[{...spec.body.parts[0],points:20}]}});
 assert.equal(f.target,11);assert.equal(f.score,10);assert.equal(f.total,null);assert.equal(f.gap,1);
});
test('Isolated weekly series uses Monday boundaries and one point per week',()=>{
 const history=['2026-12-11','2026-12-13','2026-12-14','2026-12-22'].map(date=>({date,forecasts:[{key:'A',score:8}]}));
 assert.deepEqual(weekly(history,'A',{date:'2026-12-20',score:7}).map(p=>p.date),['2026-12-13','2026-12-20']);
 assert.equal(weekly(history,'B',{date:'2026-12-20',score:7}).length,1);
});
test('Validate rubrics and sample bounds',()=>{
 const g={...goal,visible:true,note:'',year:2026,source:'Demo',ref:crypto.randomUUID()};
 const {weight,other,cutoff,...rest}=g;
 const h={...rest,ref:crypto.randomUUID(),format:'competition',award:2,levels:[17,14,11,8]};
 const ok=(patch)=>examSettings.safeParse({student:crypto.randomUUID(),room:crypto.randomUUID(),version:1,goals:[g,{...h,...patch}]}).success;
 assert.ok(ok({}));assert.ok(!ok({levels:[17,14,14,8]}));assert.ok(!ok({levels:[21,14,11,8]}));assert.ok(!ok({award:4}));assert.ok(!ok({other:23}));
});
test('Gemini sees aggregates only and cannot write arbitrary commentary or change scores',async t=>{
 process.env.CSAT_EXAM_GEMINI_KEY='qa';process.env.CSAT_EXAM_GEMINI_MODEL='local-test';
 const f=go({note:'PRIVATE',source:'PRIVATE'});let sent='',result='99';
 t.mock.method(global,'fetch',async (_,options)=>{sent=options.body;return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:result}]}}]})}});
 assert.equal((await coach(f,{})).ai,false);assert.ok(sent&&!sent.includes('PRIVATE'));
 result='1';assert.equal((await coach(f,{})).ai,true);assert.equal(f.score,5);
 assert.equal((await coach(go({other:null}),{})).ai,false);
});

test('a new class target keeps the paper band and never borrows the higher probability',()=>{
 const changed={entries:[topic('A03'),{...topic('A04'),body:{target:1200,taught:true}}]};
 const run=map=>forecast(spec,goal,changed,topics,[],'2026-12-20',[],map).score;
 assert.equal(run(new Map()),null);
 assert.equal(run(new Map([['C:A04:800',.7]])),7);
 assert.equal(run(new Map([['D:A04:800',.7]])),null);
});
