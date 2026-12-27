const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value}=require('./portal-upgrade-helper.cjs');
const templates=require('../../content/emails/templates.json');
const migration=fs.readFileSync(path.join(__dirname,'../migrations/20261107_37_email_templates_receipts.sql'),'utf8');
const config={origin:'https://portal.example.test',sender:'CSAT <sender@example.test>',reply_to:'csattutor@gmail.com',templates};
const data=(n=0)=>({schema_version:2,role:'parent',name:'Synthetic <Parent> {{details}}',phone:'091234'+String(5000+n),email:'parent@example.test',level:'thcs',course:'B',goal:'beginner',background:'none',school_year:'8',message:'Synthetic <script>alert(1)</script>',source_path:'/enroll',consent:true});
async function service(db){await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);await db.exec('set role service_role');}
const submit=(db,n,d=data())=>value(db,'select submit_registration($1,$2,$3)',[id(n),JSON.stringify(d),String(n).padStart(64,'0')]);
const claim=(db,n,kind='receipt',copy=templates)=>value(db,'select claim_registration_email($1,$2,$3,$4,$5)',[id(n),kind,config.sender,JSON.stringify(copy),config.reply_to]);
const email=(db,action,d={})=>value(db,'select review_email_work($1,$2)',[action,JSON.stringify(d)]);
async function monthly(db,date='2026-11-28 08:00'){
 await db.exec('reset role');
 const def=await value(db,"select pg_get_functiondef('review_email_work(text,jsonb)'::regprocedure)");
 await db.exec(def.replace(/local_now timestamp:=[^;]+;/,"local_now timestamp:='"+date+"'::timestamp;"));
 await db.exec("update parent_portal_settings set email_enabled=true,admin_emails=ARRAY['admin@example.test'];update tutors set email='tutor@example.test';insert into class_tutor_history(class_id,effective_from,tutor_id,source,reason) select class_id,'2026-01-01',tutor_id,'change','Synthetic assignment' from classes;update classes set end_date='2027-12-31'");
 await service(db);
}
test('45 blocks new applications by verified source, preserves retries and keeps both mail payloads private',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 const source='a'.repeat(64), other='b'.repeat(64);
 const register=(n,hash=source)=>value(db,'select submit_registration($1,$2,$3)',[id(n),JSON.stringify(data(n)),hash]);
 const control=(n,action,hours=null,until=null)=>value(db,'select admin_registration_source($1,$2,$3,$4)',[id(n),action,hours,until]);
 try {
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  const dir=path.join(__dirname,'../migrations');
  for(const file of fs.readdirSync(dir).filter(name=>name>='20261109_39' && name<'20261130_45').sort())
   await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));
  await service(db);await register(970);
  await db.exec('reset role');await db.exec(fs.readFileSync(path.join(dir,'20261130_45_registration_source_blocks.sql'),'utf8'));
  await service(db);await register(971,other);
  await value(db,"select set_config('request.headers',$1,false)",[JSON.stringify({'x-csat-verified-source':'1','x-csat-sender-ip':'2001:db8::12'})]);
  await register(972);await register(973);
  for(const kind of ['staff','receipt']) assert.doesNotMatch(JSON.stringify((await claim(db,972,kind)).payload),/2001:db8|IP người gửi/);
  for(const role of ['anon','service_role']){
   await db.exec('reset role;set role '+role);await assert.rejects(control(972,'block',24),{code:'42501'});
  }
  for(const role of ['tutor','parent']){
   await as(db,role);for(const action of ['status','block','unblock'])await assert.rejects(control(972,action,24),{code:'42501'});
  }
  await as(db);
  for(const n of [970,971]){assert.deepEqual(await control(n,'status'),{available:false});await assert.rejects(control(n,'block',24),{code:'22023'});}
  await assert.rejects(control(972,'block',2),{code:'22023'});
  const blocked=await control(972,'block',24);
  assert.ok(Math.abs(Date.parse(blocked.until)-Date.now()-86400000)<5000);
  assert.deepEqual(await control(973,'status'),blocked);
  await assert.rejects(control(973,'block',168),{code:'40001'});
  await service(db);assert.equal(await register(972),id(972));
  await assert.rejects(register(974),e=>e.code==='P0450' && Number(e.detail)>86390);
  await register(975,other);
  await db.exec('reset role');
  for(const table of ['consultation_requests','consultation_email_outbox','registration_receipt_outbox'])
   assert.equal(await value(db,'select count(*)::int from '+table+' where request_id=$1',[id(974)]),0);
  await as(db);assert.equal((await control(973,'unblock',null,blocked.until)).until,null);
  await service(db);await register(974);await as(db);
  const week=await control(972,'block',168);assert.ok(Math.abs(Date.parse(week.until)-Date.now()-604800000)<5000);
  await assert.rejects(control(973,'unblock',null,blocked.until),{code:'40001'});
  await db.exec("reset role;update csat_internal.registration_source_blocks set blocked_until=now()-interval '1 second'");
  await as(db);assert.equal((await control(973,'status')).until,null);
  await service(db);await register(976);
 } finally {await db.close();}
});

test('37 preserves old mail/data/settings; queues staff and short receipt atomically for new applications only',async()=>{
 const db=await portalDB('20261107_36');try{
  await service(db);await submit(db,900);const old=await value(db,'select claim_consultation_email($1,$2)',[id(900),config.sender]);
  await value(db,"select finish_consultation_email($1,$2,'old-provider',null)",[id(900),old.lease_id]);await db.exec('reset role');
  const before=await value(db,'select to_jsonb(o) from consultation_email_outbox o');
  const money=await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p');
  await db.exec(migration);
  assert.deepEqual(await value(db,"select to_jsonb(o)-'use_reviewed_template' from consultation_email_outbox o"),before);
  assert.equal(await value(db,'select count(*)::int from registration_receipt_outbox'),0);
  assert.equal(await value(db,'select email_enabled from parent_portal_settings'),false);
  await service(db);await submit(db,901);await submit(db,901);await submit(db,902,{...data(1),email:''});
  await db.exec('begin');await submit(db,903,data(2));await db.exec('rollback');
  assert.deepEqual(await value(db,'select array_agg(pending_registration_receipts) from pending_registration_receipts(20)'),[id(901)]);
  const staff=await claim(db,901,'staff'),receipt=await claim(db,901);
  assert.deepEqual(staff.payload.to,['csattutor@gmail.com','canhthotho2007@gmail.com','phantranthiennhan1310@gmail.com']);
  assert.equal(staff.payload.reply_to,data().email);assert.match(staff.payload.html,/&lt;script&gt;/);assert.doesNotMatch(staff.payload.html,/<script>/);
  assert.match(staff.payload.html,/&lt;Parent&gt; \{\{details\}\}/); // one-pass variable interpolation
  assert.deepEqual(receipt.payload.to,['parent@example.test']);assert.equal(receipt.payload.reply_to,'csattutor@gmail.com');
  assert.match(receipt.payload.text,/lập trình thi đấu cùng CSAT Tutor/);assert.match(receipt.payload.html,/images\/csat-mark.png/);
  assert.match(receipt.payload.html,/<td align="center" bgcolor="#ffffff"[^>]*><img/);
  assert.doesNotMatch(receipt.payload.text,/Synthetic|091234|<script>|DEMO|Mã đơn/);
  await db.exec('reset role');assert.equal(await value(db,'select count(*)::int from registration_receipt_outbox'),1);
  assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p'),money);
  await assert.rejects(()=>db.exec(migration),/already applied/);await db.exec('rollback');
 }finally{await db.close();}
});

test('37 receipt roles, per-address budget, leases, frozen retry, stale finish, reconciliation and age protection',async()=>{
 const db=await portalDB('20261107_37');try{
  for(const role of ['anon','authenticated']){await db.exec('reset role;set role '+role);await assert.rejects(()=>claim(db,910),{code:'42501'});await assert.rejects(()=>value(db,'select pending_registration_receipts(20)'),{code:'42501'});}
  await as(db,'tutor');assert.equal(await value(db,'select count(*)::int from registration_receipt_outbox'),0);
  await service(db);for(let i=0;i<4;i++)await submit(db,910+i,data(i));
  await db.exec('reset role');assert.equal(await value(db,'select count(*)::int from consultation_requests'),4);assert.equal(await value(db,'select count(*)::int from registration_receipt_outbox'),3);
  await service(db);await assert.rejects(()=>claim(db,910,'other'),{code:'22023'});await assert.rejects(()=>value(db,'select pending_registration_receipts(21)'),{code:'22023'});
  const first=await claim(db,910);assert.ok(first.lease_id);assert.equal(await claim(db,910),null);
  await db.exec('reset role');await db.query("update registration_receipt_outbox set lease_until=now()-interval '1 second' where request_id=$1",[id(910)]);
  await service(db);assert.equal(await claim(db,910),null); // a crashed 3-minute lease still waits five minutes
  await db.exec('reset role');await db.query("update registration_receipt_outbox set lease_until=now()-interval '3 minutes',next_attempt_at=now()-interval '1 second' where request_id=$1",[id(910)]);
  await service(db);const retry=await claim(db,910,'receipt',{...templates,registration_receipt:{...templates.registration_receipt,title:'Changed title'}});
  assert.deepEqual(retry.payload,first.payload);assert.notEqual(retry.lease_id,first.lease_id);
  assert.equal(await value(db,"select finish_registration_receipt($1,$2,'stale',null)",[id(910),first.lease_id]),false);
  assert.equal(await value(db,"select finish_registration_receipt($1,$2,null,'transport_uncertain')",[id(910),retry.lease_id]),true);
  assert.equal(await claim(db,910),null);await as(db);
  await value(db,"select reconcile_email('receipt',$1,'handled_elsewhere','Synthetic manual resolution')",[id(910)]);
  await service(db);assert.equal(await claim(db,910),null);
  const accepted=await claim(db,911);await value(db,"select finish_registration_receipt($1,$2,'provider-fixture',null)",[id(911),accepted.lease_id]);assert.equal(await claim(db,911),null);
  const uncertain=await claim(db,912);await db.exec('reset role');await db.query("update registration_receipt_outbox set lease_until=now()-interval '3 minutes',first_attempt_at=now()-interval '24 hours',next_attempt_at=now()-interval '1 second' where request_id=$1",[id(912)]);
  await service(db);assert.equal(await claim(db,912),null);await db.exec('reset role');assert.equal(await value(db,'select status from registration_receipt_outbox where request_id=$1',[id(912)]),'manual_review');assert.ok(uncertain);
  await service(db);await submit(db,914,{...data(4),email:'student@example.test',role:'student'});const student=await claim(db,914);assert.match(student.payload.subject,/của bạn/);assert.doesNotMatch(student.payload.text,/Quý Phụ huynh/);
  await submit(db,915,{...data(5),email:'old@example.test'});await db.exec('reset role');await db.query("update consultation_requests set created_at=now()-interval '8 days' where request_id=$1",[id(915)]);await service(db);assert.equal(await claim(db,915),null);
 }finally{await db.close();}
});

test('37 monthly reminders include assigned classes without missing reviews, honor Vietnam schedule, freeze retry and retain legacy runs',async()=>{
 const db=await portalDB('20261107_37');try{
  await monthly(db,'2026-11-28 07:59');assert.equal((await email(db,'prepare',config)).outside_schedule,true);
  await monthly(db);const payments=await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p');
  assert.equal((await email(db,'prepare',config)).prepared,true);assert.equal((await email(db,'prepare',config)).existing,true);
  const first=await email(db,'claim');assert.equal(first.kind,'tutor');assert.equal(first.targets.length,1);
  assert.match(first.payload.text,/điểm danh/);assert.match(first.payload.text,/Quản trị viên phụ trách đối chiếu học phí/);
  for(const part of [first.payload.text,first.payload.html]) assert.doesNotMatch(part,/thu học phí|thu trùng|Ghi nhận khoản thu đúng thực tế/i);
  assert.match(first.payload.text,/Class A/);assert.match(first.payload.html,/images\/csat-mark.png/);
  await email(db,'finish',{outbox_id:first.outbox_id,lease_id:first.lease_id,status:'failed',error_code:'transport_uncertain'});
  await db.exec('reset role');await db.query("update review_email_outbox set next_attempt_at=now() where outbox_id=$1",[first.outbox_id]);await service(db);
  const retry=await email(db,'claim');assert.deepEqual(retry.payload,first.payload);
  assert.equal((await email(db,'finish',{outbox_id:first.outbox_id,lease_id:first.lease_id,status:'accepted'})).updated,false);
  await email(db,'finish',{outbox_id:retry.outbox_id,lease_id:retry.lease_id,status:'accepted',provider_id:'fixture'});await email(db,'admin');
  const digest=await email(db,'claim');assert.equal(digest.kind,'admin');assert.match(digest.payload.html,/Tổng hợp cuối tháng/);
  await db.exec('reset role');assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p'),payments);
  // A worker crash must be reclaimable even though the previous lease is sending.
  await db.query("update review_email_outbox set lease_until=now()-interval '1 second' where outbox_id=$1",[digest.outbox_id]);await service(db);assert.equal(await email(db,'claim'),null);
  await db.exec('reset role');await db.query("update review_email_outbox set lease_until=now()-interval '3 minutes',next_attempt_at=now()-interval '1 second' where outbox_id=$1",[digest.outbox_id]);await service(db);const reclaimed=await email(db,'claim');assert.equal(reclaimed.outbox_id,digest.outbox_id);assert.notEqual(reclaimed.lease_id,digest.lease_id);assert.deepEqual(reclaimed.payload,digest.payload);
 }finally{await db.close();}
});

test('37 manual monthly preview covers class assignment/email changes and prevents obsolete recipients',async()=>{
 const db=await portalDB('20261107_37');try{
  await monthly(db);await as(db,'tutor');await assert.rejects(()=>email(db,'preview',{month:'2026-11'}),{code:'42501'});
  await as(db);const preview=await email(db,'preview',{month:'2026-11'});assert.equal(preview.tutor_classes.length,1);assert.equal(preview.queue.length,0);
  await db.exec('reset role');await db.exec("update tutors set email='changed@example.test'");await as(db);
  await assert.rejects(()=>email(db,'prepare_manual',{...config,month:'2026-11',token:preview.token,request_id:id(950)}),{code:'40001'});
  const fresh=await email(db,'preview',{month:'2026-11'});await email(db,'prepare_manual',{...config,month:'2026-11',token:fresh.token,request_id:id(950)});
  await db.exec('reset role');await db.exec("update tutors set status='inactive'");await service(db);assert.equal(await email(db,'claim'),null);
  await db.exec('reset role');assert.equal(await value(db,"select error_code from review_email_outbox where kind='tutor'"),'assignment_changed');
  await db.exec("update review_email_runs set created_at=now()-interval '8 days'");await service(db);await email(db,'admin');const digest=await email(db,'claim');assert.equal(digest.kind,'admin');assert.match(digest.payload.text,/danh sách lập lúc/);
  await db.exec('reset role');await db.exec("update review_email_outbox set status='queued',first_attempt_at=null,created_at=now()-interval '8 days' where kind='admin'");await service(db);assert.equal(await email(db,'claim'),null);
  await db.exec('reset role');assert.equal(await value(db,"select error_code from review_email_outbox where kind='admin'"),'stale_unattempted');
 }finally{await db.close();}
});

test('37 preserves legacy monthly payloads and settings, rejects bad templates atomically, and handles month rollover',async()=>{
 const db=await portalDB('20261107_36');try{
  await db.exec('reset role');
  await db.exec("insert into review_email_runs(month,snapshot,sender,origin,admin_emails) values('2026-10','[]','old@example.test','https://old.example.test',ARRAY['admin@example.test']);insert into review_email_outbox(month,kind,recipient_key,recipient,payload,status,provider_id) values('2026-10','admin','admin@example.test','admin@example.test','{\"subject\":\"Old subject\",\"text\":\"Old immutable payload\"}','accepted','old-provider')");
  const run=await value(db,'select to_jsonb(r) from review_email_runs r'),outbox=await value(db,'select to_jsonb(o) from review_email_outbox o');
  await db.exec(migration);assert.deepEqual(await value(db,"select to_jsonb(r)-'templates' from review_email_runs r"),run);assert.deepEqual(await value(db,'select to_jsonb(o) from review_email_outbox o'),outbox);
  await assert.rejects(()=>value(db,"select csat_internal.render_portal_email($1,'{}')",[JSON.stringify({...templates.registration_receipt,subject:null})]),{code:'22023'});
  await service(db);await submit(db,960);const bad={...templates,registration_receipt:{...templates.registration_receipt,paragraphs:[{invalid:'paragraph'}]}};
  await assert.rejects(()=>claim(db,960,'receipt',bad),{code:'22023'});await db.exec('reset role');assert.equal(await value(db,'select attempts from registration_receipt_outbox'),0);assert.equal(await value(db,'select status from registration_receipt_outbox'),'queued');
  await monthly(db);await email(db,'prepare',config);await monthly(db,'2026-12-10 08:00');assert.equal(await email(db,'claim'),null);
  await db.exec('reset role');assert.equal(await value(db,"select error_code from review_email_outbox where kind='tutor'"),'stale_unattempted');
 }finally{await db.close();}
});
