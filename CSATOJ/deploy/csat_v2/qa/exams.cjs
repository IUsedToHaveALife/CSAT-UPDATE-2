const fs=require('node:fs'),path=require('node:path');
const day=86400000;
const iso=ms=>new Date(ms+7*3600000).toISOString().slice(0,10);
const titles=['Thi vào lớp 10 chuyên Tin','Học sinh giỏi Tin học cấp tỉnh'];
const formats=['specialized','competition'];
async function seed(db,value,id){
 for(const [i,format] of formats.entries()){
   const points=i?[4,6,10]:[3,4,3];
   const body={format,school:i?'Tỉnh minh họa':'THPT chuyên minh họa',exam:titles[i],year:new Date().getFullYear()+1,
    source:'Đề giả lập CSAT',version:'Mẫu 01',note:'Dùng để minh họa cách đối chiếu điểm.',
    parts:['A03','A04','A05'].map((code,j)=>({code,target:800,points:points[j],name:['Cấu trúc rẽ nhánh','Vòng lặp','Mảng một chiều'][j]}))};
   await value(db,"select record_learning_progress($1,$2,'exam',$3,0,true,$4)",[id(30),id(10),id(70+i),body]);
 }
}
function audit(index){
 const valid=s=>{try{return ['http:','https:'].includes(new URL(s).protocol)}catch{return false}};
 const keys=new Set(),conflicts=new Set(),values=new Map();
 for(const r of index.scores){
  const key=[r.province,r.name,r.route,r.nv,r.year].join('|');
  if(keys.has(key)&&values.get(key)!==r.cutoff)conflicts.add(key);
  keys.add(key);values.set(key,r.cutoff);
 }
 return {asOf:index.as_of,records:index.records.length,hsg:index.records.filter(r=>r.exam.startsWith('HSG')).length,
   scores:index.scores.length,duplicates:index.records.length-new Set(index.records.map(r=>r.url)).size,
   conflicts:conflicts.size,invalid:index.records.filter(r=>!valid(r.url)||!r.title||!r.term).length+
     index.scores.filter(s=>!valid(s.url)||!Number.isFinite(s.cutoff)||!s.year).length};
}
function configure(dir,root,id,read,write){
 const {examSettings}=require(path.join(root,'lib/exam-settings.ts'));
 const file=path.join(dir,'exams.json'),catalog=audit(require(path.join(root,'lib/exam-index.json')));
 const now=Date.now(),base=(i,marks)=>({ref:id(70+i),revision:1,format:formats[i],source:'Bộ mốc minh họa CSAT',year:Number(iso(now).slice(0,4)),
   due:iso(now+(i?85:160)*day),minutes:i?150:120,visible:true,note:'',
   trials:marks.map((score,j)=>({date:iso(now-(17-j*7)*day),minutes:(i?142:110)+j,score,comparable:true}))});
 if(!fs.existsSync(file))write(file,examSettings.parse({version:1,student:id(10),room:id(30),goals:[
    {...base(0,[4.5,5.25,6]),weight:2,other:23,cutoff:35},
    {...base(1,[8,9.5,11]),levels:[17,14,11,8],award:2}]}));
 const {trialAnalysis,trialWeights,eligibleTrials}=require(path.join(root,'lib/exam-trials.ts'));
 const {templates,labels}=require('./trial-bank.cjs');
 function teaching(settings){
   const review=read(path.join(dir,'review.json'),{});
   const today=iso(Date.now());
   return settings.goals.map(g=>{
     const summary=review.exams?.find(r=>r.ref===g.ref);
     const rows=eligibleTrials(g.trials,today);
     return {ref:g.ref,steps:trialAnalysis(rows,today,summary?.priors??{}),
       weights:summary?.target?trialWeights(rows.filter(t=>t.comparable&&t.minutes<=g.minutes).slice(-3),summary.target,g.minutes):[]};
   });
 }
 function save(data,send){
   const before=read(file),reason=String(data.reason||'').trim();
   if(data.version!==before.version)return send(409,{});
   const after=examSettings.parse({...before,version:before.version+1,goals:data.goals});
   if(!reason||reason.length>300||after.goals.some((g,i)=>g.ref!==id(70+i)||g.revision!==1||
     g.year>Number(iso(Date.now()).slice(0,4))||g.trials.some(t=>t.date>iso(Date.now()))))return send(422,{});
   fs.appendFileSync(path.join(dir,'exam-log.jsonl'),JSON.stringify({at:new Date().toISOString(),actor:'tutor-local',reason,before,after})+'\n',{mode:0o600});
   write(file,after);return send(200,after);
 }
 return {get:()=>{
   const settings=read(file);
   return {settings,catalog,templates,labels,teaching:teaching(settings)};
 },save};
}
module.exports={seed,configure,audit};
