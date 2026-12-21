const {test}=require('node:test'),assert=require('node:assert/strict');
const {forecast}=require('../../lib/exam-forecast.ts');
const {calibrate}=require('../../lib/exam-validation.ts');
const codes=['A03','A04','A05'];
const progress={entries:codes.map(ref=>({kind:'topic',ref,class_id:'C',published:true,body:{target:800,taught:true}}))};
const topics=Object.fromEntries(codes.map(code=>['C:'+code,{probability:.5}]));
const spec={published:true,class_id:'C',ref:'s',revision:1,body:{school:'Test',version:'Mẫu 01',source:'Đề giả lập CSAT',format:'specialized',total:10,
 parts:codes.map((code,i)=>({code,points:[3,4,3][i],target:800}))}};
const goal={ref:'s',revision:1,due:'2027-02-02',minutes:120,format:'specialized',cutoff:35,weight:2,other:23,trials:[]};
const go=(rows=[],patch={},t=topics)=>forecast(spec,{...goal,...patch},progress,t,rows,'2026-12-20');
const row={problem_id:1,day:'2026-12-19',tags:['A04'],difficulty:800,solved:false,wrong:1,help:'solo',
 exam:{code:'examqa2',errors:['WA'],groups:[30,30,40].map((possible,i)=>({possible,batch:i+1,earned:i?0:30,verdict:i?'WA':'AC'}))}};
test('A single independent partial uses group points, preserving old estimates without a match',()=>{
 assert.equal(go().score,5);
 const f=go([row,row]);assert.equal(f.score,4.84);
 assert.equal(f.depth.groups[1].stages[0].p,.6);
 assert.equal(f.depth.groups[1].stages[1].p,.4);
 assert.equal(f.depth.diagnosis.grouped,1);
 for(const patch of [{help:'tutor'},{help:null},{day:'2026-12-21'},{exam:{...row.exam,code:'wrong'}},{exam:{...row.exam,groups:row.exam.groups.slice(1)}}]){
   assert.equal(go([{...row,...patch}]).score,5);
 }
 assert.equal(go([],{},{}).depth.scenarios.length,0);
 assert.equal(go([],{due:'2026-12-18'}).depth,undefined);
});
test('Time budget, dependencies, deterministic simulations and missing common subjects',()=>{
 for(const minutes of [1,13,60,120,150]){
   const d=go([row],{minutes,other:null}).depth;
   assert.deepEqual(d.scenarios,go([row],{minutes,other:null}).depth.scenarios);
   assert.ok(d.scenarios.every(x=>x.score>=0&&x.score<=10&&x.need===null));
   for(const [list,max] of [[d.study,d.budget],[d.timing,minutes-d.review]]){
     assert.ok(list.every((x,i)=>x.end<=max&&(!x.j||list.slice(0,i).some(y=>y.i===x.i&&y.j===x.j-1))));
   }
 }
});
test('Calibration requires distinct verified outcomes and an independent later year beating the baseline',()=>{
 const f=go(),rows=[];
 for(const year of [2023,2024])for(let i=0;i<5;i++)for(let j=0;j<30;j++)
  rows.push({candidate:String(rows.length),gap:[2,.75,0,-.75,-2][i],passed:j<i*7,verified:true,date:year+'-04-01',resultDate:year+'-07-01'});
 const data={school:'Test',version:'Mẫu 01',source:'simulated unit test',model:'groups-v1',rows};
 const report=calibrate(data,f);assert.ok(report.brier<report.baseline);
 for(const patch of [{school:'other'},{rows:rows.slice(0,100)},{rows:[...rows,rows[0]]},
  {rows:rows.map(r=>({...r,verified:false}))},{rows:rows.map(r=>({...r,passed:true}))},
  {rows:rows.map(r=>({...r,resultDate:'2028-01-01'}))}])assert.equal(calibrate({...data,...patch},f),undefined);
});

test('A custom rubric binds the exact school, format and version and rejects invalid group weights',()=>{
 const {examBank,breakdown}=require('../../lib/exam-depth.ts');
 const template={school:'Another',format:'specialized',source:'Past papers',version:'A'};
 const stages=[{name:'test',limit:'n=1',weight:100,hours:2,minutes:8,level:'Cơ bản'}];
 const task={topic:'A04',target:800,points:10,name:'Demo',cost:'O(n)',method:'Loop',codes:['ex1','ex2'],stages};
 const library=examBank.parse([{...template,tasks:[task]}]);
 const body={...template,parts:[{code:'A04',points:10,target:800}]};
 assert.equal(breakdown(body,[],[.6],library)[0].estimate,6);
 assert.equal(breakdown({...body,school:'B'},[],[.6],library),undefined);
 assert.equal(breakdown(body,[],[.6],[...library,...library]),undefined);
 stages[0].weight=91;
 assert.equal(examBank.safeParse([{...template,tasks:[task]}]).success,false);
});
