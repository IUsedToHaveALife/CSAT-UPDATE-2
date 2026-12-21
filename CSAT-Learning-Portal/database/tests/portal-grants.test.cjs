const {test}=require('node:test'),assert=require('node:assert/strict');
const {portalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');
async function service(db){await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);await db.exec('set role service_role');}
const begin=(db,student=10,req=100,rev=0,digest='a'.repeat(64))=>value(db,'select oj_begin_exchange($1,$2,$3,$4,$5,$6)',[id(student),id(900),id(req),rev,digest,'Fixture link']);
const finish=(db,req=100,profile=12)=>value(db,'select oj_finish_exchange($1,$2,7,1,$3)',[id(req),profile,'fixture_account']);
test('grant operations persist pending, enforce unique targets, protect completion and invalidate stale reads',async()=>{
 const db=await portalDB('20261031_32');try{
  const op=await begin(db);assert.equal(op.state,'pending');assert.deepEqual(await begin(db),op);
  await assert.rejects(()=>begin(db,10,100,0,'b'.repeat(64)),{code:'23505'});
  await assert.rejects(()=>finish(db),{code:'42501'});
  await service(db);await finish(db);await as(db);
  await begin(db,11,101);await service(db);await assert.rejects(()=>finish(db,101,12),{code:'23505'});
  await as(db);await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);await parent(db);await value(db,"select claim_parent_phone('0912345678')");
  await assert.rejects(()=>value(db,'select oj_account_context($1,null,$2)',[id(10),id(80)]),{code:'42501'});
  await service(db);const context=await value(db,'select oj_account_context($1,null,$2)',[id(10),id(80)]);assert.equal(context.mapping.profile_id,12);
  await assert.rejects(()=>value(db,'select oj_account_context($1,null,$2)',[id(11),id(80)]),{code:'42501'});
  await value(db,'select oj_invalidate_account($1,1)',[id(10)]);assert.equal((await value(db,'select oj_account_context($1,null,$2)',[id(10),id(80)])).mapping,null);
 }finally{await db.close();}
});
test('tutor receipts use current assignment, positive full balance, replay and shared ledger',async()=>{
 const db=await portalDB('20261031_32');try{
  // Verified historical roster/fees allow this fixture period to close.
  await as(db);const {close,verifyFixtureRosters}=require('./accounting.test.cjs');await verifyFixtureRosters(db);await close(db);
  const payments=await value(db,'select payment_accounts()');const p=payments.find(p=>p.billing_period==='New');assert.ok(p);
  await as(db,'tutor');assert.ok((await value(db,'select tutor_payment_accounts()')).some(x=>x.payment_id===p.payment_id));
  const args=[p.payment_id,id(501),Number(p.balance)];const first=await value(db,'select tutor_record_receipt($1,$2,$3)',args);assert.equal(Number(first.balance),0);
  assert.deepEqual(await value(db,'select tutor_record_receipt($1,$2,$3)',args),first);
  await assert.rejects(()=>value(db,'select tutor_record_receipt($1,$2,-1)',[p.payment_id,id(502)]),{code:'22023'});
  await as(db);await value(db,"select manage_class('change_tutor',$1,$2,$3)",[id(30),JSON.stringify({new_tutor_id:id(21)}),id(503)]);await as(db,'tutor');
  await assert.rejects(()=>value(db,'select tutor_record_receipt($1,$2,$3)',args),{code:'42501'});
 }finally{await db.close();}
});
test('reset clears operational data and preserves Auth/tutors/intake/templates atomically',async()=>{
 const db=await portalDB('20261031_32');try{
  await db.exec('reset role');
  await db.exec("create schema storage; create table storage.objects(id uuid primary key,name text); insert into storage.objects values(gen_random_uuid(),'fixture-avatar');");
  const avatar=id(20)+'/'+id(701)+'.webp';
  await db.query("insert into tutor_avatar_assets(path,tutor_id,state) values($1,$2,'attached')",[avatar,id(20)]);
  await db.query("insert into tutor_public_profiles(tutor_id,introduction,certificates,avatar_path) values($1,'Fixture intro','Certificate A',$2) on conflict(tutor_id) do update set certificates=excluded.certificates,avatar_path=excluded.avatar_path",[id(20),avatar]);
  await db.query("insert into consultation_requests(request_id,data,source_hash) values($1,'{}',$2)",[id(702),'a'.repeat(64)]);
  await db.query("insert into consultation_email_outbox(request_id,payload) values($1,'{}')",[id(702)]);
  await db.query("insert into email_reconciliations(consultation_id,outcome,note,actor_id) values($1,'checked','Fixture preserved',$2)",[id(702),id(1)]);
  const {inspect,reset}=require('../../scripts/portal-reset.cjs');const before=await inspect(db);assert.equal(before.unknown.length,0);
  await assert.rejects(()=>reset(db,'stale-token'),/Preview changed/);assert.equal(await value(db,'select count(*)::int from students'),2);
  const result=await reset(db,before.token);assert.ok(result.reset.every(t=>t.count===0));
  assert.equal(await value(db,'select count(*)::int from tutors'),2);assert.equal(await value(db,'select count(*)::int from auth.users'),3);
  assert.equal(await value(db,'select certificates from tutor_public_profiles where tutor_id=$1',[id(20)]),'Certificate A');
  assert.equal(await value(db,'select count(*)::int from storage.objects'),1);assert.equal(await value(db,'select count(*)::int from email_reconciliations'),1);
  assert.ok(await value(db,"select count(*)::int from business_audit_events where operation='RESET'"));
 }finally{await db.close();}
});

test('OJ groups preserve legacy IDs, share the session revision and limit access to authorized actors',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});try{
  const fs=require('node:fs'),path=require('node:path'),dir=path.join(__dirname,'../migrations');
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')&&n>='20261109_39'&&n<'20261220_46').sort())await db.exec(fs.readFileSync(path.join(dir,name),'utf8'));
  await as(db);
  const save=(ids,revision,groups)=>value(db,'select oj_save_session_groups($1,$2,$3,$4)',[id(41),ids,revision,JSON.stringify(groups)]);
  const legacy=(ids,revision)=>value(db,"select oj_save_local_mapping('session',$1,$2,$3)",[id(41),ids,revision]);
  const snapshot=async()=>(await value(db,'select oj_grants_workspace($1)',[id(30)])).sessions.find(s=>s.session_id===id(41));
  await legacy([1,2],0);
  await db.exec('reset role');
  await db.exec(fs.readFileSync(path.join(dir,'20261220_46_oj_contest_groups.sql'),'utf8'));
  await as(db,'tutor');
  const original=await snapshot();assert.deepEqual(original.contest_groups,[]);assert.deepEqual(original.contest_ids,[1,2]);
  const pairs=[{contest_id:1,category:'classwork'},{contest_id:2,category:'classwork'},{contest_id:1,category:'homework'},{contest_id:2,category:'other'}];
  await save([1,2],1,pairs);
  const tagged=await snapshot();assert.deepEqual(tagged.contest_groups,pairs);assert.equal(tagged.revision,2);
  await assert.rejects(()=>save([1],1,[]),{code:'40001'});
  for(const group of [[pairs[0],pairs[0]],[{contest_id:3,category:'other'}],[{contest_id:1,category:'x'}]]){
    await assert.rejects(()=>save([1],2,group),{code:'22023'});
  }
  await assert.rejects(()=>save(Array.from({length:21},(_,i)=>i+1),2,[]),{code:'22023'});
  assert.deepEqual(await snapshot(),tagged);
  await assert.rejects(()=>value(db,'select oj_practice_context($1,$2,$3)',[id(10),id(1),'2026-06-02']),{code:'42501'});
  await service(db);
  const context=await value(db,'select oj_account_context($1,$2,$3)',[id(10),id(41),id(2)]);
  assert.deepEqual(context.contest_groups,pairs);
  const practice=await value(db,'select oj_practice_context($1,$2,$3)',[id(10),id(2),'2026-06-02']);
  assert.equal(practice.lessons.length,2);assert.equal(practice.lessons[1].attended,true);assert.deepEqual(practice.lessons[1].contest_groups,pairs);
  await assert.rejects(()=>value(db,'select oj_practice_context($1,$2,$3)',[id(10),id(3),'2026-06-02']),{code:'42501'});
  await as(db,'tutor');
  await save([1,2],2,pairs.filter(p=>p.category!=='homework'));
  await legacy([1,3],3);assert.deepEqual((await snapshot()).contest_groups,[pairs[0]]);
  await legacy([1,2,3],4);assert.deepEqual((await snapshot()).contest_groups,[pairs[0]]);
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'authenticated',sub:id(3),app_metadata:{role:'tutor'}})]);
  await assert.rejects(()=>save([1],5,[]),{code:'42501'});

  // Same student in two classes. Family can see both classes while each tutor only gets their own slots.
  await db.exec('reset role');
  await db.query("insert into classes(class_id,tutor_id,name,status) values($1,$2,'Second group','active')",[id(31),id(21)]);
  await db.query("insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,'2020-01-01','baseline','Fixture')",[id(31),id(21)]);
  await db.query("insert into class_students(class_id,student_id,tuition_fee_per_session) values($1,$2,90000)",[id(31),id(10)]);
  await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot) values($1,$2,'2026-06-04','18:00','19:00','completed',$3)",[id(43),id(31),id(21)]);
  await db.query("insert into session_attendance(attendance_id,session_id,student_id,status,tuition_fee_snapshot) values($1,$2,$3,'attended',90000)",[id(54),id(43),id(10)]);
  await as(db);
  await value(db,"select admin_save_parent(null,'Parent','0912345678',$1,true,null)",[id(10)]);
  await parent(db);assert.equal((await value(db,"select claim_parent_phone('0912345678')")).state,'active');
  await service(db);
  const periods=async(actor,student=10)=>(await value(db,'select oj_practice_context($1,$2,$3)',[id(student),id(actor),'2026-06-04'])).lessons;
  assert.equal((await periods(80)).length,4);assert.equal((await periods(2)).length,3);assert.equal((await periods(3)).length,1);
  await assert.rejects(()=>periods(80,11),{code:'42501'});
  await assert.rejects(()=>value(db,'select oj_account_context($1,$2,$3)',[id(10),id(43),id(2)]),{code:'42501'});
  await assert.rejects(()=>value(db,'select oj_account_context($1,$2,$3)',[id(11),id(40),id(1)]),{code:'42501'});
 }finally{await db.close();}
});

test('scoreboard roster restricts session, tutor and parent access without exposing OJ grants',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});try{
  const fs=require('node:fs'),path=require('node:path'),dir=path.join(__dirname,'../migrations');
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')&&n>='20261109_39'&&n<'20261220_52').sort())await db.exec(fs.readFileSync(path.join(dir,name),'utf8'));
  const read=()=>value(db,'select oj_session_roster($1)',[id(40)]);
  await as(db);
  await value(db,"select oj_save_local_mapping('session',$1,$2,0)",[id(40),[7]]);
  await begin(db);await service(db);await finish(db);
  await as(db,'tutor');
  const roster=await read();assert.equal(roster.revision,1);
  assert.deepEqual(roster.students,[{student_id:id(10),name:'Student A',connected:true,revision:1}]);
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'authenticated',sub:id(3),app_metadata:{role:'tutor'}})]);
  await assert.rejects(read,{code:'42501'});
  await parent(db);await assert.rejects(read,{code:'42501'});
  await db.exec('reset role;set role anon');await assert.rejects(read,{code:'42501'});
 }finally{await db.close();}
});

test('persistent insight selections and background score leases are service-only and reject stale replies',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 try{
  const fs=require('node:fs'),path=require('node:path'),dir=path.join(__dirname,'../migrations');
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')&&n>='20261109_39').sort())await db.exec(fs.readFileSync(path.join(dir,name),'utf8'));
  const claim=()=>value(db,'select oj_sync_claim($1)',[id(900)]);
  const store=(codes=null)=>value(db,'select oj_insight_selection($1,$2)',['e'.repeat(64),codes]);
  const result=lease=>value(db,"select oj_sync_finish($1,now(),'[{\"score\":0}]')",[lease]);
  await as(db);
  await value(db,"select oj_save_local_mapping('session',$1,$2,0)",[id(40),[7]]);
  await begin(db);await service(db);await finish(db);
  const [job]=await claim();
  assert.equal(job.context.profile,12);assert.deepEqual(job.context.ids,[7]);
  assert.deepEqual(await claim(),[]);
  assert.equal(await result(job.lease),true);
  const codes=['switch','solo','excellent'];
  assert.deepEqual(await store(codes),codes);
  assert.deepEqual(await store(['other','solo','excellent']),codes);
  await parent(db);
  await assert.rejects(claim,{code:'42501'});await assert.rejects(()=>store(),{code:'42501'});
  await assert.rejects(()=>result(job.lease),{code:'42501'});
  await as(db);await value(db,"select oj_save_local_mapping('session',$1,$2,1)",[id(40),[8]]);
  await service(db);assert.equal(await result(job.lease),false);
  assert.deepEqual(await store(),codes);
  const [second]=await claim();
  assert.notEqual(second.lease,job.lease);
  await value(db,'select oj_invalidate_account($1,1)',[id(10)]);
  assert.equal(await result(second.lease),false);
  assert.deepEqual(await claim(),[]);
 }finally{await db.close();}
});
