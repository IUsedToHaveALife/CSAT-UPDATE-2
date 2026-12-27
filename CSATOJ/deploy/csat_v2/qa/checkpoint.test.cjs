const {test}=require('node:test');
const assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'../../../../CSAT-Learning-Portal');
const {localPortalDB,as,id,value,parent}=require(root+'/database/tests/portal-upgrade-helper.cjs');
const {PGlite}=require(root+'/database/tests/node_modules/@electric-sql/pglite');
const {needsCheckpoint,snapshot}=require('./checkpoint.cjs');
const {access}=require(root+'/scripts/local/oj-access.cjs');
const fs=require('node:fs');
const path=require('node:path');

test('Only writes checkpoint tutor publications, benchmarks and reviews',()=>{
 for(const action of ['copy','draft','publish','read','preview'])
  assert.equal(needsCheckpoint('tutor_publication',{p_action:action}),!['read','preview'].includes(action));
 assert.ok(needsCheckpoint('record_learning_progress',{}));
 assert.ok(needsCheckpoint('tutor_record_receipt',{}));
 assert.ok(!needsCheckpoint('tutor_payment_accounts',{}));
 assert.ok(needsCheckpoint('path_benchmarks',{p_levels:[]}));
 assert.ok(!needsCheckpoint('path_benchmarks',{p_levels:null}));
 assert.ok(!needsCheckpoint('parent_class_portal',{}));
 assert.ok(needsCheckpoint('reconcile_email',{p_kind:'review'}));
 assert.ok(!needsCheckpoint('reconcile_email',{p_kind:'consultation'}));
 assert.ok(!needsCheckpoint('review_email_work',{p_action:'preview'}));
});

test('Each successful write survives restart before another action can mask a missed checkpoint',async()=>{
 let db=await localPortalDB();
 async function restart(method,input={}){
  assert.ok(needsCheckpoint(method,input),method);
  const loadDataDir=await snapshot(db);
  await db.close();
  db=new PGlite({loadDataDir});
  await db.exec('reset role');
 }
 try {
  await db.exec("reset role; insert into review_email_runs(month,snapshot,sender,origin,admin_emails) values('2026-12','[]','qa@example.org','https://example.org','{}')");
  await db.query("insert into review_email_outbox(outbox_id,month,kind,recipient_key,recipient,payload,status) values($1,'2026-12','tutor','sample','tutor@example.org','{}','failed')",[id(887)]);
  const reconcile=()=>value(db,"select reconcile_email('review',$1,'provider_confirmed','Đã đối chiếu')",[id(887)]);
  await as(db,'tutor');
  await assert.rejects(reconcile,{code:'42501'});
  await as(db);
  await reconcile();
  await restart('reconcile_email',{p_kind:'review'});
  assert.equal(await value(db,"select outcome from email_reconciliations where review_outbox_id=$1",[id(887)]),'provider_confirmed');
  assert.equal(await value(db,"select status from review_email_outbox where outbox_id=$1",[id(887)]),'failed');
  await as(db);
  await value(db,"select admin_save_parent(null,'A','0912345678',$1,true,null)",[id(10)]);
  await parent(db);
  await value(db,"select claim_parent_phone('0912345678')");
  await as(db,'tutor');
  await value(db,"select save_student_review($1,$2,$3,null,'2026-06','','Initial','','','published','[]','month',null,null,'','','')",[id(701),id(10),id(30)]);
  await as(db);
  await value(db,"select admin_review_followup('correction',$1,$2,'Clarification')",[id(701),id(706)]);
  await restart('admin_review_followup');
  assert.equal(await value(db,'select count(*)::int from review_corrections'),1);
  await parent(db);
  await value(db,'select parent_mark_read($1)',[['a'.repeat(64)]]);
  await restart('parent_mark_read');
  assert.equal(await value(db,'select count(*)::int from csat_internal.family_read'),1);
  const topic={kind:'topic',ref:'A03',revision:0,published:true,body:{target:800,taught:true,position:1}};
  async function publication(action,version,payload=null){
   await as(db,'tutor');
   return value(db,'select tutor_publication($1,null,$2,$3,$4)',[id(30),action,version,JSON.stringify(payload)]);
  }
  await publication('draft',0,[topic]);
  await restart('tutor_publication',{p_action:'draft'});
  await publication('publish',1);
  await restart('tutor_publication',{p_action:'publish'});
  assert.deepEqual((await publication('read',0)).entries.map(x=>x.ref),['A03']);
 } finally {await db.close();}
});

test('Resume keeps the full OJ history and appends newer signed events exactly once',async()=>{
 let db=await localPortalDB();
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'oj-resume-'));
 const file=path.join(dir,'access.json');
 const manager=()=>access(db,{instance:id(900),manage:'fixture'},'https://127.0.0.1:19766',file);
 try{
  await db.exec("reset role; insert into csat_internal.oj_access_log(event,detail) select 'sync','{}' from generate_series(1,301)");
  const original=manager();
  await original.record(id(1),'sync',{index:302});
  const loadDataDir=await snapshot(db);
  await original.record(id(1),'sync',{index:303});
  await db.close();
  db=new PGlite({loadDataDir});
  const restored=manager();
  await restored.init(id(1),true);
  await restored.init(id(1),true);
  await restored.record(id(1),'sync',{index:304});
  const rows=(await db.query('select seq::int,detail from csat_internal.oj_access_log order by seq')).rows;
  assert.equal(rows.length,304);
  assert.deepEqual(rows.map(r=>r.seq),Array.from({length:304},(_,i)=>i+1));
  assert.deepEqual(rows.slice(-3).map(r=>r.detail.index),[302,303,304]);
  fs.writeFileSync(file,'{}');
  await assert.rejects(manager().init(id(1),true));
  assert.equal(await value(db,'select count(*)::int from csat_internal.oj_access_log'),304);
 }finally{
  await db.close();
  fs.rmSync(file,{force:true});
  fs.rmdirSync(dir);
 }
});
