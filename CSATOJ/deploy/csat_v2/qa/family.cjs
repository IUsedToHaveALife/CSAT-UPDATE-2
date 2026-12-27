// Loopback only. Only the synthetic QA student has an authenticated adapter.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {randomUUID}=require('node:crypto');
const DAY=86400000;
const date=ms=>new Date(ms+7*3600000).toISOString().slice(0,10);
const read=(p,d)=>fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):d;
function write(file,value){
 const tmp=file+'.'+randomUUID();
 fs.writeFileSync(tmp,JSON.stringify(value),{mode:0o600});fs.renameSync(tmp,file);
}
function dueJobs(now,started,done){
 const local=new Date(now+7*3600000),minutes=local.getUTCHours()*60+local.getUTCMinutes();
 const jobs=[];
 for(let i=7;i>=0;i--){
   const d=date(now-i*DAY);
   if(d<started)continue;
   const phase=i>1||i===1&&minutes>=15?'review':i===1||minutes>=1320?'close':null;
   if(phase&&done[d]!==phase&&done[d]!=='review')jobs.push({date:d,phase});
 }
 return jobs;
}
function configure(local,root,cfg,id,parentCookie){
 const dir=path.join(local,'companion',cfg.instance);
 fs.mkdirSync(dir,{recursive:true});
 const settings=path.join(dir,'settings.json'),progress=path.join(dir,'worker.json');
 const secret=randomUUID(),staff=randomUUID();
 const day=date(Date.now()),start=Date.parse(day+'T00:00:00+07:00');
 if(!fs.existsSync(settings))write(settings,{version:1,student:id(10),room:id(30),flags:[],focus:'A03',review:[],rest:false,exam:false,decisions:[],
   batches:[{key:'500',contests:[500],start,due:start+(Date.now()-start<11*3600000?23:35)*3600000,optional:[],exempt:[],late:true}]});
 process.env.CSAT_COMPANION_DIR=dir;
 process.env.CSAT_COMPANION_WORKER=secret;
 const history=path.join(dir,'history.json'),reviewFile=path.join(dir,'history-review.json');
 if(!fs.existsSync(history))write(history,{version:1,student:id(10),room:id(30),items:{}});
 const exams=require('./exams.cjs').configure(dir,root,id,read,write);
 const catalog=read(path.join(root,'lib/companion-cards.json'),[]);
 const done=read(progress,{started:day,days:{}});
 const children=path.join(dir,'children');
 const jobs=[{settings,progress,done}];
 if(fs.existsSync(children)){
   for(const sid of fs.readdirSync(children)){
     if(!/^[a-f0-9-]{36}$/i.test(sid)||sid===read(settings).student)continue;
     const folder=path.join(children,sid);
     const child=path.join(folder,'settings.json'),worker=path.join(folder,'worker.json');
     if(read(child,{})?.student!==sid)continue;
     jobs.push({settings:child,progress:worker,done:read(worker,{started:day,days:{}})});
   }
 }
 write(progress,done);
 let running=false;
 async function tick(){
   if(running)return;
   running=true;
   for(const {settings,progress,done} of jobs)try{
     const student=read(settings).student;
     for(const job of dueJobs(Date.now(),done.started,done.days)){
       const response=await fetch(process.env.APP_ORIGIN+'/api/local/companion?'+new URLSearchParams({student,...job}),
         {headers:{'x-family-job':secret,cookie:parentCookie()},redirect:'manual',signal:AbortSignal.timeout(45000)});
       if(response.status!==204)throw Error('HTTP '+response.status);
       done.days[job.date]=job.phase;
       write(progress,done);console.log('Chốt thẻ',job.date,job.phase);
     }
   }catch(e){console.warn('Thử lại tác vụ đồng hành sau một phút',e.message)}
   running=false;
 }
 function serve(){
   const base='http://127.0.0.1:3118';
   const launcher=path.join(local,'gia-su-dong-hanh.html');
   fs.writeFileSync(launcher,'<!doctype html><meta charset=utf-8><title>Gia sư local</title><script>location.replace("'+base+'/#'+staff+'")</script>',{mode:0o600});
   fs.writeFileSync(path.join(local,'gia-su-muc-tieu.html'),fs.readFileSync(launcher,'utf8').replace('/#','/muc-tieu#'),{mode:0o600});
   fs.writeFileSync(path.join(local,'gia-su-cuoc-thi.html'),fs.readFileSync(launcher,'utf8').replace('/#','/cuoc-thi#'),{mode:0o600});
   const html=fs.readFileSync(path.join(__dirname,'family-staff.html'));
   http.createServer(async(req,res)=>{
     const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
     if(req.headers.host!=='127.0.0.1:3118'||req.headers.origin&&req.headers.origin!==base)return send(403,{});
     if((req.url==='/'||req.url==='/muc-tieu'||req.url==='/cuoc-thi')&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});res.end(req.url==='/'?html:fs.readFileSync(path.join(__dirname,req.url==='/cuoc-thi'?'history-staff.html':'exam-staff.html')));return}
     if(req.headers.authorization!=='Bearer '+staff||!['/controls','/exams','/history'].includes(req.url))return send(403,{});
     if(req.url==='/history'&&req.method==='GET')return send(200,{settings:read(history),review:read(reviewFile,[])});
     if(req.url==='/exams'&&req.method==='GET')return send(200,exams.get());
     if(req.method==='GET'){
       const config=read(settings),review=read(path.join(dir,'review.json'),{});
       delete config.makeups;
       config.decisions=config.decisions.filter(d=>catalog[d.id-1]?.length);
       config.flags=config.flags.filter(id=>catalog[id-1]?.length);
       delete review.absences;
       if(review.available)review.available=review.available.filter(c=>catalog[c.id-1]?.length);
       return send(200,{settings:config,review,done,catalog:catalog.map(r=>r.length?[r[3],r[4]]:null)});
     }
     if(req.method!=='POST'||req.headers.origin!==base)return send(403,{});
     try{
       let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>32000)return send(413,{})}
       const data=JSON.parse(raw);
       if(data.makeups!==undefined)throw Error();
       if(req.url==='/history'){
         const before=read(history),item=read(reviewFile,[]).find(x=>x.key===data.key);
         if(before.version!==data.version)return send(409,{});
         if(!item||typeof data.reason!=='string'||!data.reason.trim()||data.reason.length>300||typeof data.note!=='string'||data.note.length>350)throw Error();
         const valid=new Set(item.options.map(x=>x.id));
         if(!Array.isArray(data.hidden)||data.hidden.some(x=>!valid.has(x))||data.approved!=null&&(!valid.has(data.approved)||data.hidden.includes(data.approved)))throw Error();
         if(typeof data.wording!=='string'||data.wording.length>95||data.wording.trim()&&!data.approved)throw Error();
         if(data.threshold!=null&&(!Number.isInteger(data.threshold)||data.threshold<1||data.threshold>100))throw Error();
         const after=structuredClone(before);
         after.items[item.key]={wording:data.wording.trim(),note:data.note.trim(),hidden:data.hidden,approved:data.approved??undefined,threshold:data.threshold??undefined};
         after.version++;
         fs.appendFileSync(path.join(dir,'history-log.jsonl'),JSON.stringify({at:new Date().toISOString(),actor:'tutor-local',reason:data.reason,before,after})+'\n',{mode:0o600});
         write(history,after);return send(200,after);
       }
       if(req.url==='/exams')return exams.save(data,send);
       const before=read(settings),s=structuredClone(before);
       const review=read(path.join(dir,'review.json'),{});
       if(data.version!==s.version)return send(409,{});
       if(data.approvedWarnings!==undefined){
         const allowed=new Set((review.warnings||[]).map(w=>w.id));
         if(!Array.isArray(data.approvedWarnings)||data.approvedWarnings.some(id=>!allowed.has(id)))throw Error();
         if(data.approvedWarnings.length&&(review.date!==date(Date.now())||review.version!==s.version))return send(409,{});
         s.approvedWarnings=[...new Set(data.approvedWarnings)];
       }
       const msg=String(data.reason||'').trim();
       if(!msg||msg.length>300)throw Error();
       const allowed=new Set(review.topics||[]);
       if(!allowed.has(data.focus)||!Array.isArray(data.review)||data.review.some(x=>!allowed.has(x)))throw Error();
       s.focus=data.focus;s.review=data.review;s.exam=!!data.exam;s.rest=!!data.rest;
       s.next=Number(data.next)||null;
       const w=s.batches.find(b=>b.key===data.batch);
       if(!w||!Number.isSafeInteger(data.due)||data.due<=w.start)throw Error();
       w.due=data.due;w.late=!!data.late;
       const tasks=new Set(review.work?.find(v=>v.key===w.key)?.tasks.map(t=>t.id));
       for(const key of ['exempt','optional']){
         if(!Array.isArray(data[key])||data[key].some(v=>!tasks.has(v)))throw Error();
         w[key]=[...new Set(data[key])];
       }
       const n=data.id;
       if(n){
         if(!Number.isInteger(n)||n<1||!catalog[n-1]?.length||!['approve','pin','hide','clear'].includes(data.action))throw Error();
         if(!/^\d{4}-\d{2}-\d{2}$/.test(data.until)||data.until<date(Date.now()))throw Error();
         s.decisions=s.decisions.filter(d=>d.id!==n);
         s.flags=s.flags.filter(v=>v!==n);
         if(data.action!=='clear'){
           if([7,10,11,47,60].includes(n)&&data.action!=='hide')s.flags.push(n);
           const topic=[7,10,11,47,60].includes(n)?s.focus:'';
           s.decisions.push({id:n,topic,action:data.action,reason:msg,until:data.until,...([7,10].includes(n)?{next:s.next}:{})});
         }
       }
       s.version++;
       fs.appendFileSync(path.join(dir,'actions.jsonl'),JSON.stringify({at:new Date().toISOString(),actor:'tutor-local',decision:n,reason:msg,before,after:s})+'\n');
       write(settings,s);send(200,{version:s.version});
     }catch{send(422,{})}
   }).listen(3118,'127.0.0.1');
   // /api/local/companion is only registered for development fixtures.
   if(process.env.NODE_ENV==='development'){
     setInterval(tick,60000).unref();setTimeout(tick,3500).unref();
   }
 }
 // Load the latest batch choices on every report, with child-specific settings taking priority.
 function homeworkSettings(){
   const primary=read(settings);
   const byStudent=new Map([[primary.student,primary]]);
   for(const sid of fs.existsSync(children)?fs.readdirSync(children):[]){
     if(!/^[a-f0-9-]{36}$/i.test(sid))continue;
     const child=read(path.join(children,sid,'settings.json'));
     if(child?.student===sid)byStudent.set(sid,child);
   }
   return [...byStudent.values()];
 }
 return {serve,homeworkSettings};
}
module.exports={configure,dueJobs};

