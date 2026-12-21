// Replay only the frozen Minh Anh fixture. No writes to the actual student or trial settings.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {forecast}=require('../../../../CSAT-Learning-Portal/lib/exam-forecast.ts');
const {trialAnalysis,paperScore,trialPaper}=require('../../../../CSAT-Learning-Portal/lib/exam-trials.ts');
const {papers,templates,labels}=require('./trial-bank.cjs');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const root='.local/companion/'+read('.local/csat-qa.json').instance+'/';
const g=read(root+'exams.json').goals[0],review=read(root+'review.json'),view=review.exams.find(e=>e.ref===g.ref);
const date='2026-12-21',priors=view.priors;
const spec={published:true,ref:g.ref,revision:g.revision,class_id:'C',body:{...view.target,format:'specialized',total:10}};
const prog={entries:view.target.parts.map(p=>({kind:'topic',ref:p.code,class_id:'C',published:true,body:{target:p.target,taught:true}}))};
const topics=Object.fromEntries(Object.entries(priors).map(([k,probability])=>['C:'+k,{probability}]));
function simulate(trials){
 const f=forecast(spec,{...g,trials:[...g.trials,...trials]},prog,topics,[],date);
 return {score:f.score,weights:f.weights,gap:f.gap,level:f.level,total:f.total};
}
const trials=templates.map((tpl,i)=>{
 const paper=trialPaper.parse(tpl);
 for(const s of paper.groups)if(s.stage<=papers[i][3][s.task-1][2])s.result='pass';
 return {paper,date:['2026-12-19','2026-12-20'][i],score:paperScore(paper,10),minutes:120,comparable:true};
});
const steps=trialAnalysis(trials,date,priors);
const runs=[0,1,2].map(n=>{
 const subset=trials.slice(0,n);
 const before=simulate(subset.map(t=>({...t,paper:undefined})));
 const after=simulate(subset);
 assert.equal(before.score,[5.47,5.42,5.38][n]);
 assert.equal(simulate(subset.map(t=>({...t,comparable:false}))).score,5.47);
 console.log(n,before.score,after.score,after.gap,after.weights.map(w=>w.weight),steps[n-1]?.suggestions.map(s=>s.skill));
 return {before,after};
});
assert.deepEqual(trials.map(t=>t.score),[4,4.9]);
const data={labels,runs,steps,trials,links:papers.map(p=>p[1]),priors};
fs.writeFileSync('outputs/minh-anh-doi-chieu.json',JSON.stringify(data,null,2));
const html=__dirname+'/compare-trials.html';
if(fs.existsSync(html))fs.writeFileSync('outputs/minh-anh-doi-chieu.html',fs.readFileSync(html,'utf8').replace('/*DATA*/',JSON.stringify(data).replaceAll('<','\\u003c')));
