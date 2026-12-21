// Exercise the QA save handler in a disposable directory, without editing the running profile.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
const root=fs.realpathSync('../CSAT-Learning-Portal'),read=p=>JSON.parse(fs.readFileSync(p)),write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v));
const source=path.resolve('.local/companion',read('.local/csat-qa.json').instance);
const dir=fs.mkdtempSync(path.resolve('.local/isolated-trials-'));
for(const name of ['exams.json','review.json'])fs.copyFileSync(path.join(source,name),path.join(dir,name));
const id=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const app=require('./exams.cjs').configure(dir,root,id,read,write);
const {forecast}=require(path.join(root,'lib/exam-forecast.ts'));
const current=app.get();
const original=current.settings.goals[0];
const review=read(path.join(dir,'review.json'));
const entry=review.exams.find(x=>x.ref===original.ref);
const topics=Object.fromEntries(Object.entries(entry.priors).map(([c,probability])=>['C:'+c,{probability}]));
const spec={published:true,ref:original.ref,revision:1,class_id:'C',body:{...entry.target,format:'specialized',total:10}};
const prog={entries:spec.body.parts.map(p=>({kind:'topic',ref:p.code,class_id:'C',published:true,body:{target:p.target,taught:true}}))};
app.save(input,(status,data)=>{
 assert.equal(status,200);
 const next=app.get(),g=data.goals[0],steps=next.teaching[0].steps;
 assert.equal(steps.length,2);
 assert.equal(g.note,original.note);
 const f=forecast(spec,g,prog,topics,[],review.date);
 assert.equal(f.score,5.22);
 assert(!JSON.stringify(f).includes('Đánh dấu giá trị'));
 assert.deepEqual(f.goal.trials.map(t=>t.score),[6,4,4.9]);
 process.stdout.write(JSON.stringify(next));
});
