const fs=require('fs'),assert=require('assert/strict');
const {forecast}=require('../../../../CSAT-Learning-Portal/lib/exam-forecast.ts');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const root='.local/companion/'+read('.local/csat-qa.json').instance+'/';
const g=read(root+'exams.json').goals[0],review=read(root+'review.json'),groups=review.exams[0].depth.groups;
const parts=groups.map(x=>({code:x.topic,target:800,points:x.stages.reduce((a,b)=>a+b.points,0)}));
const spec={published:true,ref:g.ref,revision:g.revision,class_id:'C',body:{format:'specialized',total:10,parts}};
const prog={entries:parts.map(p=>({kind:'topic',ref:p.code,published:true,class_id:'C',body:{target:800,taught:true}}))};
const topics=Object.fromEntries(groups.map(x=>['C:'+x.topic,{probability:x.stages[0].p}]));
const {papers}=require('./trial-bank.cjs');
const score=trials=>forecast(spec,{...g,trials},prog,topics,[],review.date);
let f=score(g.trials);assert.equal(f.score,5.47);
const runs=[[],[]];
for(const [i,[,,max,tasks]] of papers.entries()){
 assert.equal(tasks.reduce((n,t)=>n+t[1],0),120);
 const pts=tasks.reduce((n,t)=>n+t.slice(3).reduce((a,s)=>a+s[0],0),0);assert(Math.abs(pts-max)<.001);
 const points=tasks.reduce((n,t)=>n+t.slice(3,3+t[2]).reduce((a,s)=>a+s[0],0),0);
 const trial={date:['2026-12-19','2026-12-20'][i],minutes:120,comparable:true,score:points*10/max};
 runs[0].push(trial);runs[1].push({...trial,comparable:false});
 console.log(points,score([...g.trials,...runs[0]]).score,score([...g.trials,...runs[1]]).score);
}
const data={papers,base:f.base,prior:f.score,target:f.target,trials:g.trials};
fs.writeFileSync('outputs/de-thi-minh-anh.json',JSON.stringify(data,null,2));
fs.writeFileSync('outputs/de-thi-minh-anh.html',fs.readFileSync(__dirname+'/real-papers.html','utf8').replace('/*DATA*/',JSON.stringify(data)));
