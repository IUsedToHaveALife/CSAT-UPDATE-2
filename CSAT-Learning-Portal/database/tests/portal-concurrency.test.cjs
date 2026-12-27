const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {randomUUID}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {Client}=require('pg'),{as,id,value}=require('./accounting.test.cjs');
const {portalDB,parent}=require('./portal-upgrade-helper.cjs');
const {close,verifyFixtureRosters}=require('./accounting.test.cjs');
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
test('PostgreSQL: Google claims, tutor receipts, grant completion race and reset restore', {timeout:120000,skip:process.platform!=='win32'},async()=>{
 const runtime=fs.mkdtempSync(path.join(os.tmpdir(),'csat-oj-pg-')),dataDir=path.join(runtime,'data');
 assert(path.resolve(runtime).startsWith(path.resolve(os.tmpdir())+path.sep));
 const binaries=await import('@embedded-postgres/windows-x64'),native=path.join(runtime,'native');
 fs.cpSync(path.resolve(path.dirname(binaries.postgres),'..'),native,{recursive:true});
 const bin=path.join(native,'bin'),passwordFile=path.join(runtime,'password');
 const config={host:'127.0.0.1',port:await port(),user:'postgres',password:randomUUID(),database:'postgres'};
 fs.writeFileSync(passwordFile,config.password);const clients=[];let started=false,activeDataDir=dataDir;
 const connect=async()=>{const c=new Client(config);await c.connect();clients.push(c);c.exec=s=>c.query(s);return c;};
 try{
  execFileSync(path.join(bin,'initdb.exe'),['-D',dataDir,'-U',config.user,'--pwfile='+passwordFile,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{windowsHide:true,stdio:'pipe'});
  execFileSync(path.join(bin,'pg_ctl.exe'),['-D',dataDir,'-l',path.join(runtime,'server.log'),'-o','-h 127.0.0.1 -p '+config.port,'-w','-t','30','start'],{windowsHide:true,stdio:'ignore',timeout:40000});started=true;
  const a=await connect();a.close=async()=>{};await portalDB('20261105_34',a);const b=await connect();
  await value(a,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);
  await parent(a,80);await parent(b,81);
  const claims=await Promise.all([value(a,"select claim_parent_phone('+84912345678')"),value(b,"select claim_parent_phone('0084912345678')")]);
  assert.equal(claims.filter(x=>x.state==='active').length,1);assert.equal(claims.filter(x=>x.code==='PHONE_ALREADY_LINKED').length,1);
  await as(a);await verifyFixtureRosters(a);await close(a);
  const payment=(await value(a,'select payment_accounts()')).find(p=>p.billing_period==='New');assert(payment);
  await as(a,'tutor');await as(b,'tutor');
  const receipts=await Promise.allSettled([value(a,'select tutor_record_receipt($1,$2,$3)',[payment.payment_id,id(501),payment.balance]),value(b,'select tutor_record_receipt($1,$2,$3)',[payment.payment_id,id(502),payment.balance])]);
  assert.equal(receipts.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(receipts.find(r=>r.status==='rejected').reason.code,'40001');
  await as(a);await as(b);
  for(const [db,student,req]of [[a,10,601],[b,11,602]])await value(db,'select oj_begin_exchange($1,$2,$3,0,$4,$5)',[id(student),id(900),id(req),'a'.repeat(64),'Fixture']);
  for(const db of [a,b]){await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);await db.exec('set role service_role');}
  const finishes=await Promise.allSettled([value(a,"select oj_finish_exchange($1,7,1,1,'fixture')",[id(601)]),value(b,"select oj_finish_exchange($1,7,1,1,'fixture')",[id(602)])]);
  assert.equal(finishes.filter(r=>r.status==='fulfilled').length,1);assert.equal(finishes.find(r=>r.status==='rejected').reason.code,'23505');
  await a.exec('reset role');await b.exec('reset role');
  const {inspect,reset}=require('../../scripts/portal-reset.cjs'),before=await inspect(a);
  const stop=()=>execFileSync(path.join(bin,'pg_ctl.exe'),['-D',activeDataDir,'-m','fast','-w','-t','30','stop'],{windowsHide:true,stdio:'ignore',timeout:40000});
  const start=()=>execFileSync(path.join(bin,'pg_ctl.exe'),['-D',activeDataDir,'-l',path.join(runtime,'restart.log'),'-o','-h 127.0.0.1 -p '+config.port,'-w','-t','30','start'],{windowsHide:true,stdio:'ignore',timeout:40000});
  await Promise.all(clients.splice(0).map(c=>c.end()));stop();started=false;
  const backup=path.join(runtime,'backup');fs.cpSync(dataDir,backup,{recursive:true});start();started=true;
  const live=await connect();await reset(live,before.token);
  assert.equal(await value(live,'select count(*)::int from students'),0);assert.equal(await value(live,'select count(*)::int from tutors'),2);
  await Promise.all(clients.splice(0).map(c=>c.end()));stop();started=false;
  activeDataDir=path.join(runtime,'restored');fs.cpSync(backup,activeDataDir,{recursive:true});start();started=true;
  const restored=await connect(),afterRestore=await inspect(restored);assert.equal(afterRestore.token,before.token);
  // New outbox trigger also serializes under real concurrent registrations/workers.
  for(const name of ['20261106_35_account_removal.sql','20261107_36_registration_notifications.sql','20261107_37_email_templates_receipts.sql'])await restored.exec(fs.readFileSync(path.join(__dirname,'../migrations',name),'utf8'));
  const worker=await connect();
  for(const db of [restored,worker]){await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);await db.exec('set role service_role');}
  const registration=randomUUID(),payload={schema_version:2,role:'parent',name:'Synthetic Parent',phone:'0912345678',email:'receipt@example.test',level:'thcs',course:'A',goal:'beginner',background:'none',school_year:'8',message:'Synthetic only',source_path:'/enroll',consent:true};
  const submissions=await Promise.all([restored,worker].map(db=>value(db,'select submit_registration($1,$2,$3)',[registration,JSON.stringify(payload),'a'.repeat(64)])));
  assert.deepEqual(submissions,[registration,registration]);
  const deliveries=await Promise.all([restored,worker].map(db=>value(db,'select claim_consultation_email($1,$2)',[registration,'CSAT <sender@example.test>'])));
  assert.equal(deliveries.filter(Boolean).length,1);
  await restored.exec('reset role');assert.equal(await value(restored,'select count(*)::int from consultation_email_outbox where request_id=$1',[registration]),1);
  assert.equal(await value(restored,'select count(*)::int from registration_receipt_outbox where request_id=$1',[registration]),1);
  await restored.exec('set role service_role');
  const templates=JSON.stringify(require('../../content/emails/templates.json'));
  const receiptClaims=await Promise.all([restored,worker].map(db=>value(db,"select claim_registration_email($1,'receipt',$2,$3,'csattutor@gmail.com')",[registration,'CSAT <sender@example.test>',templates])));
  assert.equal(receiptClaims.filter(Boolean).length,1);
  await value(restored,'select submit_registration($1,$2,$3)',[randomUUID(),JSON.stringify({...payload,phone:'0912345679'}),'b'.repeat(64)]);
  // Per-address advisory lock serializes different requests and different source/phone budgets.
  await Promise.all([restored,worker].map((db,index)=>value(db,'select submit_registration($1,$2,$3)',[randomUUID(),JSON.stringify({...payload,phone:'091234568'+index}),String(index+1).repeat(64)])));
  await restored.exec('reset role');assert.equal(await value(restored,'select count(*)::int from registration_receipt_outbox'),3);assert.equal(await value(restored,'select count(*)::int from consultation_requests'),4);
  // Upgrade a synthetic populated database; verify new tutor operations under real contention.
  await restored.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  for(const name of fs.readdirSync(path.join(__dirname,'../migrations')).filter(n=>n.endsWith('.sql')&&n>='20261109_38'&&n<'20270107_81').sort())await restored.exec(fs.readFileSync(path.join(__dirname,'../migrations',name),'utf8'));
  // A new submission waits on the same source lock as an admin block and observes its commit.
  await restored.exec('set role service_role');
  await restored.query("select set_config('request.headers',$1,false)",[JSON.stringify({'x-csat-verified-source':'1'})]);
  const verifiedId=randomUUID(),source='f'.repeat(64);
  await value(restored,'select submit_registration($1,$2,$3)',[verifiedId,JSON.stringify({...payload,phone:'0912345690'}),source]);
  await as(restored);await restored.exec('begin');
  await value(restored,"select admin_registration_source($1,'block',24)",[verifiedId]);
  const queued=value(worker,'select submit_registration($1,$2,$3)',[randomUUID(),JSON.stringify({...payload,phone:'0912345691'}),source]).then(()=>null,e=>e.code);
  await restored.exec('commit');assert.equal(await queued,'P0450');
  await as(restored,'tutor');await as(worker,'tutor');
  const studentArgs=[id(30),{name:'Concurrent new fixture',parent_name:'Parent concurrent',parent_number:'0912345600'},100000,id(800)];
  const added=await Promise.all([restored,worker].map(db=>value(db,'select tutor_create_class_student($1,$2,$3,$4)',studentArgs)));
  assert.deepEqual(added[0],added[1]);assert.equal(await value(restored,'select count(*)::int from students where student_id=$1',[added[0].student_id]),1);
  const contested=await Promise.allSettled([restored,worker].map((db,i)=>value(db,'select tutor_create_class_student($1,$2,0,$3)',[id(30),{name:'Competing fixture '+i,parent_name:'Parent conflict',parent_number:'0912345601'},id(801+i)])));
  assert.equal(contested.filter(r=>r.status==='fulfilled').length,1);assert.equal(contested.find(r=>r.status==='rejected').reason.code,'23505');
  await restored.exec('reset role');
  await restored.exec(fs.readFileSync(path.join(__dirname,'../migrations/20270107_81_admin_only_enrollment.sql'),'utf8'));
  await assert.rejects(value(worker,'select tutor_create_class_student($1,$2,$3,$4)',studentArgs),{code:'42883'});
  await as(restored);await restored.exec('begin');await restored.query('select pg_advisory_xact_lock(20260908,1)');
  const pending=value(worker,"select manage_class('extend',$1,$2,$3)",[id(30),{start_date:'2027-01-01',end_date:'2027-01-31',schedule_configs:[{dayOfWeek:1,start_time:'18:00',end_time:'19:00'}]},id(803)]).then(result=>({result}),error=>({error}));
  await value(restored,"select manage_class('change_tutor',$1,$2,$3)",[id(30),{new_tutor_id:id(21)},id(804)]);await restored.exec('commit');
  assert.equal((await pending).error.code,'42501','Queued renewal rechecks assignment after admin changes tutor');
 }finally{
  for(const c of clients)await c.end();
  if(started)execFileSync(path.join(bin,'pg_ctl.exe'),['-D',activeDataDir,'-m','fast','-w','-t','30','stop'],{windowsHide:true,stdio:'ignore',timeout:40000});
  assert.equal(path.dirname(path.resolve(runtime)),path.resolve(os.tmpdir()));
  fs.rmSync(runtime,{recursive:true,force:true,maxRetries:3});
 }
});
