const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value}=require('./portal-upgrade-helper.cjs');
const migration=fs.readFileSync(path.join(__dirname,'../migrations/20261107_36_registration_notifications.sql'),'utf8');
const data=(phone='0912345678')=>({schema_version:2,role:'parent',name:'Synthetic <Parent>',phone,email:'reply@example.test',level:'primary',course:'K',goal:'beginner',background:'none',school_year:'5',message:'Synthetic only',source_path:'/enroll',consent:true});
async function service(db){await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);await db.exec('set role service_role');}
const submit=(db,n,d=data())=>value(db,'select submit_registration($1,$2,$3)',[id(n),JSON.stringify(d),'a'.repeat(64)]);
const claim=(db,n)=>value(db,'select claim_consultation_email($1,$2)',[id(n),'CSAT <sender@example.test>']);

test('migration 36 preserves existing registrations/outbox/history and only queues new v2 registrations once',async()=>{
 const db=await portalDB('20261106_35');try{
  await service(db);await submit(db,800);await submit(db,802,data('0987654321'));await db.exec('reset role');
  const before=await value(db,'select jsonb_agg(to_jsonb(r) order by request_id) from consultation_requests r');
  const money=await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p');
  // An old accepted message must not gain recipients or lose provider evidence.
  await db.query("insert into consultation_email_outbox(request_id,payload,status,provider_id) values($1,$2,'accepted','legacy-provider')",[id(800),JSON.stringify({to:['csattutor@gmail.com'],subject:'legacy',text:'Synthetic legacy'})]);
  const old=await value(db,'select to_jsonb(o) from consultation_email_outbox o');
  await db.query('insert into consultation_email_outbox(request_id,payload) values($1,$2)',[id(802),JSON.stringify({to:['csattutor@gmail.com'],subject:'legacy queued',text:'Synthetic legacy'})]);
  await db.exec(migration);
  assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(r) order by request_id) from consultation_requests r'),before);
  assert.deepEqual(await value(db,"select to_jsonb(o)-'registration_notification' from consultation_email_outbox o where request_id=$1",[id(800)]),old);
  await service(db);await submit(db,801);await submit(db,801);await submit(db,800);
  await assert.rejects(()=>submit(db,801,{...data(),message:'changed'}),{code:'23505'});
  assert.equal(await value(db,'select count(*)::int from pending_consultation_emails(20)'),1);
  assert.equal(await value(db,'select pending_consultation_emails(20)'),id(801));
  await db.exec('reset role');assert.equal(await value(db,'select count(*)::int from consultation_email_outbox'),3);
  const payload=await value(db,'select payload from consultation_email_outbox where request_id=$1',[id(801)]);
  assert.deepEqual(payload.to,['csattutor@gmail.com','canhthotho2007@gmail.com','phantranthiennhan1310@gmail.com']);
  assert.equal(payload.reply_to,'reply@example.test');assert.match(payload.text,/Tiểu học/);assert.match(payload.text,/K — Học riêng/);assert.match(payload.text,/Chưa học lập trình/);assert.match(payload.text,/Synthetic <Parent>/);assert.match(payload.text,/https:\/\/portal.csatoj.vn\/admin\/consultations/);
  assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p'),money);
  await assert.rejects(()=>db.exec(migration),/already applied/);await db.exec('rollback');
 }finally{await db.close();}
});

test('new queue remains server-only, cannot accept arbitrary recipients and rolls back with failed transactions',async()=>{
 const db=await portalDB('20261107_36');try{
  for(const role of ['anon','authenticated']){
   await db.exec('reset role;set role '+role);
   await assert.rejects(()=>value(db,'select pending_consultation_emails(20)'),{code:'42501'});
   await assert.rejects(()=>submit(db,810),{code:'42501'});
  }
  await as(db,'tutor');assert.equal(await value(db,'select count(*)::int from consultation_email_outbox'),0);
  await service(db);await assert.rejects(()=>value(db,'select pending_consultation_emails(21)'),{code:'22023'});
  await assert.rejects(()=>submit(db,810,{...data(),to:['attacker@example.test']}),{code:'22023'});
  await assert.rejects(()=>value(db,"select submit_consultation($1,'{}',$2,'{}')",[id(810),'a'.repeat(64)]),{code:'42501'});
  await db.exec('begin');await submit(db,810);await db.exec('rollback');await db.exec('reset role');
  assert.equal(await value(db,'select count(*)::int from consultation_requests'),0);assert.equal(await value(db,'select count(*)::int from consultation_email_outbox'),0);
  await service(db);await submit(db,811,{...data(),email:''});await db.exec('reset role');
  assert.equal(await value(db,"select payload ? 'reply_to' from consultation_email_outbox"),false);
 }finally{await db.close();}
});

test('queued notifications survive lost responses and leases; late ambiguous mail goes to manual review',async()=>{
 const db=await portalDB('20261107_36');try{
  await service(db);await submit(db,820);
  assert.deepEqual(await value(db,'select pending_consultation_emails(20)'),id(820));
  const job=await claim(db,820);assert.ok(job.lease_id);assert.equal(await claim(db,820),null);
  await db.exec('reset role');await db.query("update consultation_email_outbox set lease_until=now()-interval '1 second' where request_id=$1",[id(820)]);
  await service(db);const retry=await claim(db,820);assert.deepEqual(retry.payload,job.payload);
  assert.equal(await value(db,'select finish_consultation_email($1,$2,$3,null)',[id(820),job.lease_id,'stale-provider']),false);
  assert.equal(await value(db,"select finish_consultation_email($1,$2,null,'transport_uncertain')",[id(820),retry.lease_id]),true);
  assert.equal(await claim(db,820),null);
  await db.exec('reset role');await db.query("update consultation_email_outbox set next_attempt_at=now()-interval '1 second',first_attempt_at=now()-interval '24 hours' where request_id=$1",[id(820)]);
  await service(db);assert.equal(await claim(db,820),null);await db.exec('reset role');
  assert.equal(await value(db,'select status from consultation_email_outbox'),'manual_review');
  await service(db);await submit(db,821,{...data('0987654321')});const accepted=await claim(db,821);
  assert.equal(await value(db,'select finish_consultation_email($1,$2,$3,null)',[id(821),accepted.lease_id,'provider-fixture']),true);
  assert.equal(await claim(db,821),null);assert.equal(await value(db,'select count(*)::int from pending_consultation_emails(20)'),0);
 }finally{await db.close();}
});
