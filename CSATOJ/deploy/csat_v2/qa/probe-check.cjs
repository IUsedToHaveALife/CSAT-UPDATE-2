// Pass only the synthetic secondary account's mastery.problems, never a student's export.
const assert=require('node:assert/strict');
const {breakdown,diagnose}=require('../../../../CSAT-Learning-Portal/lib/exam-depth.ts');
const rows=JSON.parse(require('node:fs').readFileSync('.local/group-probe.json','utf8').replace(/^\uFEFF/,''));
const body={format:'specialized',source:'Đề giả lập CSAT',version:'Mẫu 01',
 parts:['A03','A04','A05'].map((code,i)=>({code,target:800,points:[3,4,3][i]}))};
const baseline=[.5,.5,.5];
const observed=breakdown(body,rows,baseline);
assert.equal(diagnose(rows).grouped,3);
assert.deepEqual(observed.map(p=>p.stages.reduce((n,s)=>n+s.observed[0].earned,0)),[100,30,60]);
assert.deepEqual(observed.map(p=>p.estimate),[1.5,2,1.5]);
// Controlled hypothetical input, not stored. Unknown assistance must not boost forecasts.
const solo=breakdown(body,rows.map(r=>({...r,help:'solo'})),baseline);
assert.deepEqual(solo.map(p=>Number(p.estimate.toFixed(2))),[1.8,1.84,1.56]);
console.log('PASS 100/30/60, no automatic solo credit, independent fixture 1.80/1.84/1.56');
