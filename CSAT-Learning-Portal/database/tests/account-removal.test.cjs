const {test}=require('node:test');
const assert=require('node:assert/strict');
const {portalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');
const {verifyFixtureRosters}=require('./accounting.test.cjs');
const last='20261106_35';
const start=(db,kind,entity,mode,request,revision=null)=>value(db,'select admin_start_account_removal($1,$2,$3,$4,$5)',[kind,id(entity),mode,id(request),revision]);
async function service(db){await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);await db.exec('set role service_role');}
async function removeAuth(db,uid){await db.exec('reset role');await db.query('delete from auth.sessions where user_id=$1',[uid]);await db.query('delete from auth.users where id=$1',[uid]);}

test('parent complete removal releases phone, denies pending identity and preserves the student',async()=>{
 const db=await portalDB(last);try{
  const pid=await value(db,"select admin_save_parent(null,'Parent fixture','0912345678',$1,true,null)",[id(10)]);
  await parent(db);await value(db,"select claim_parent_phone('0912345678')");await as(db);
  const revision=await value(db,'select revision from parent_accounts where parent_id=$1',[pid]);
  const args=['parent',pid,'hard',id(901),revision];
  const op=await value(db,'select admin_start_account_removal($1,$2,$3,$4,$5)',args);
  assert.equal(op.state,'pending');assert.deepEqual(op.authTargets,[{uid:id(80),role:'parent',action:'delete'}]);
  assert.deepEqual(await value(db,'select admin_start_account_removal($1,$2,$3,$4,$5)',args),op);
  assert.equal(await value(db,'select count(*)::int from parent_accounts where parent_id=$1',[pid]),0);
  assert.equal(await value(db,'select parent_number from students where student_id=$1',[id(10)]),null);
  assert.equal(await value(db,'select count(*)::int from session_attendance where student_id=$1',[id(10)]),3);
  await parent(db);await assert.rejects(()=>value(db,"select claim_parent_phone('0912345678')"),{code:'42501'});
  await service(db);await assert.rejects(()=>value(db,'select finish_account_removal($1)',[id(901)]),{code:'23514'});
  await removeAuth(db,id(80));await service(db);assert.equal((await value(db,'select finish_account_removal($1)',[id(901)])).state,'complete');
  await as(db);await value(db,"select admin_save_parent(null,'New parent fixture','0912345678',$1,true,null)",[id(10)]);
  await parent(db,81);assert.equal((await value(db,"select claim_parent_phone('0912345678')")).state,'active');
 }finally{await db.close();}
});

test('student archive preserves accounting and past roster, removes parent and excludes future enrollment',async()=>{
 const db=await portalDB(last);try{
  await value(db,"select admin_save_parent(null,'Parent fixture','0912345678',$1,true,null)",[id(10)]);
  await parent(db);await value(db,"select claim_parent_phone('0912345678')");await as(db);
  const before=await value(db,"select jsonb_agg(to_jsonb(p) order by payment_id) from payments p");
  const revision=await value(db,'select revision from students where student_id=$1',[id(10)]);
  const op=await start(db,'student',10,'archive',902,revision);
  assert.equal(op.authTargets[0].uid,id(80));
  assert.equal(await value(db,'select is_deleted from students where student_id=$1',[id(10)]),true);
  assert.deepEqual(await value(db,"select jsonb_agg(to_jsonb(p) order by payment_id) from payments p"),before);
  assert.equal(await value(db,'select count(*)::int from parent_student_links where student_id=$1',[id(10)]),0);
  await assert.rejects(()=>value(db,'select admin_save_student($1,$2,$3)',[id(10),JSON.stringify({is_deleted:false}),revision]),{code:'40001'});
  await assert.rejects(()=>value(db,'select manage_class($1,$2,$3,$4)',['enroll',id(30),JSON.stringify({student_id:id(10),tuition_fee_per_session:100000}),id(990)]),{code:'22023'});
  await db.exec('reset role');
  await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot,csat_fee_snapshot) values($1,$2,(now() at time zone 'Asia/Ho_Chi_Minh')::date+1,'18:00','19:00','scheduled',$3,30000)",[id(49),id(30),id(20)]);
  assert.equal(await value(db,'select count(*)::int from csat_internal.session_roster($1) where student_id=$2',[id(49),id(10)]),0);
  assert.equal(await value(db,'select count(*)::int from csat_internal.session_roster($1) where student_id=$2',[id(41),id(10)]),1);
 }finally{await db.close();}
});

test('hard student removal purges closed private finance and leaves other student documents and shared totals consistent',async()=>{
 const db=await portalDB(last);try{
  await verifyFixtureRosters(db);
  await value(db,'select take_attendance_safe($1,$2)',[id(41),JSON.stringify([{student_id:id(10),status:'attended'},{student_id:id(11),status:'attended'}])]);
  const preview=await value(db,"select billing_report('2026-06-02','2026-06-03',null)");
  await value(db,"select close_billing_period('2026-06-02','2026-06-03','Removal fixture',$1,$2)",[preview.previewToken,id(903)]);
  const other=await value(db,'select to_jsonb(p) from payments p where student_id=$1 and billing_period=$2',[id(11),'Removal fixture']);
  const beforeSessions=await value(db,'select count(*)::int from sessions');
  const op=await start(db,'student',10,'hard',904,1);
  assert.equal(op.mode,'hard');
  assert.equal(await value(db,'select count(*)::int from students where student_id=$1',[id(10)]),0);
  assert.equal(await value(db,'select count(*)::int from session_attendance where student_id=$1',[id(10)]),0);
  assert.equal(await value(db,'select count(*)::int from payments where student_id=$1',[id(10)]),0);
  assert.equal(await value(db,'select count(*)::int from sessions'),beforeSessions);
  assert.deepEqual(await value(db,'select to_jsonb(p) from payments p where student_id=$1 and billing_period=$2',[id(11),'Removal fixture']),other);
  const report=await value(db,'select billing_report(null,null,$1)',['Removal fixture']);
  assert.equal(report.totalStudentTuition,100000);assert.equal(report.totalCsatRevenue,30000);assert.equal(report.totalTutorSalary,70000);
  assert.equal(await value(db,'select tuition::int from billing_sessions where session_id=$1',[id(41)]),100000);
  assert.equal(await value(db,'select count(*)::int from session_roster_verifications where $1=any(student_ids)',[id(10)]),0);
  await db.exec('reset role');await assert.rejects(()=>db.query('delete from payments where payment_id=$1',[other.payment_id]),{code:'23514'});
  await service(db);assert.equal((await value(db,'select finish_account_removal($1)',[id(904)])).state,'complete');
 }finally{await db.close();}
});

test('tutor hard removal keeps shared past lessons and finance, cancels future lessons and cannot resurrect old assignments',async()=>{
 const db=await portalDB(last);try{
  await verifyFixtureRosters(db);const preview=await value(db,"select billing_report('2026-06-02','2026-06-03',null)");
  await value(db,"select close_billing_period('2026-06-02','2026-06-03','Tutor removal fixture',$1,$2)",[preview.previewToken,id(905)]);
  const before=await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p');
  await db.exec('reset role');
  await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot,csat_fee_snapshot) values($1,$2,(now() at time zone 'Asia/Ho_Chi_Minh')::date+1,'18:00','19:00','scheduled',$3,30000)",[id(49),id(30),id(20)]);
  await as(db);const op=await start(db,'tutor',20,'hard',906);
  assert.deepEqual(op.authTargets,[{uid:id(2),role:'tutor',action:'delete'}]);
  assert.equal(await value(db,'select count(*)::int from tutors where tutor_id=$1',[id(20)]),0);
  assert.equal(await value(db,'select tutor_id from class_current_state where class_id=$1',[id(30)]),null);
  assert.equal(await value(db,'select status from sessions where session_id=$1',[id(49)]),'cancelled');
  assert.equal(await value(db,'select status from sessions where session_id=$1',[id(41)]),'completed');
  assert.equal(await value(db,'select tutor_id_snapshot from sessions where session_id=$1',[id(41)]),null);
  assert.equal(await value(db,'select tutor_name from billing_sessions where session_id=$1',[id(41)]),'Gia sư đã xóa');
  assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p'),before);
  await removeAuth(db,id(2));await service(db);assert.equal((await value(db,'select finish_account_removal($1)',[id(906)])).state,'complete');
 }finally{await db.close();}
});

test('removal rejects stale revisions, non-admin actors, request reuse and role promotion at Auth deletion',async()=>{
 const db=await portalDB(last);try{
  await as(db,'tutor');await assert.rejects(()=>start(db,'student',10,'hard',907,1),{code:'42501'});
  await as(db);await assert.rejects(()=>start(db,'student',10,'hard',907,999),{code:'40001'});
  const op=await start(db,'tutor',21,'hard',908);
  await assert.rejects(()=>start(db,'student',10,'hard',908,1),{code:'23505'});
  await db.exec('reset role');await db.query("update auth.users set raw_app_meta_data=$1 where id=$2",[JSON.stringify({role:'admin'}),id(3)]);
  await assert.rejects(()=>db.query('delete from auth.users where id=$1',[id(3)]),{code:'42501'});
  assert.equal(await value(db,'select count(*)::int from auth.users where id=$1',[id(3)]),1);
  await as(db);assert.equal((await value(db,'select account_removal_operation($1)',[op.requestId])).state,'pending');
  await assert.rejects(()=>value(db,'select finish_account_removal($1)',[op.requestId]),{code:'42501'});
 }finally{await db.close();}
});

test('private learning/review corrections, legacy OJ and settled adjustments are purged without changing shared documents',async()=>{
 const db=await portalDB(last);try{
  await verifyFixtureRosters(db);
  const preview=await value(db,"select billing_report('2026-06-02','2026-06-03',null)");
  await value(db,"select close_billing_period('2026-06-02','2026-06-03','Private history fixture',$1,$2)",[preview.previewToken,id(910)]);
  const payment=await value(db,'select payment_id from payments where student_id=$1 and billing_period=$2',[id(10),'Private history fixture']);
  await value(db,'select record_payment_event($1,$2,100000)',[payment,id(911)]);
  const item=await value(db,'select item_id from billing_items where attendance_id=$1',[id(51)]);
  const change=await value(db,"select preview_billing_adjustment($1,'absent',100000)",[item]);
  await value(db,"select apply_billing_adjustment($1,'absent',100000,'Fixture adjustment',$2,$3)",[item,change.previewToken,id(912)]);
  await db.exec('reset role');
  await db.query("insert into student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_status) values($1,$2,$3,$4,'2026-06','published')",[id(913),id(10),id(20),id(30)]);
  await db.query("insert into review_corrections(correction_id,review_id,message,actor_id) values($1,$2,'Fixture correction',$3)",[id(914),id(913),id(1)]);
  const body={goal:'Student draft',focus_tags:[]};
  await db.query("insert into learning_records(record_id,class_id,kind,student_id,draft) values($1,$2,'student',$3,$4)",[id(915),id(30),id(10),JSON.stringify(body)]);
  await db.query("insert into learning_history(record_id,revision,body,was_published,actor_id) values($1,1,$2,false,$3)",[id(915),JSON.stringify(body),id(2)]);
  await db.query("insert into student_oj_accounts(student_id,instance_id,profile_id,grant_id,grant_revision,username,state) values($1,$2,100,101,1,'fixture_student','active')",[id(10),id(916)]);
  await db.query("insert into oj_links(kind,portal_id,instance_id,revision,state,payload) values('student',$1,$2,1,'revoked','{}')",[id(10),id(916)]);
  await as(db);await start(db,'student',10,'hard',917,1);
  await db.exec('reset role');
  for(const [table,field,removed] of [['review_corrections','review_id',id(913)],['learning_history','record_id',id(915)],['learning_records','record_id',id(915)],['payment_events','payment_id',payment],['billing_adjustments','payment_id',payment],['student_oj_accounts','student_id',id(10)],['oj_links','portal_id',id(10)]])
   assert.equal(await value(db,`select count(*)::int from ${table} where ${field}=$1`,[removed]),0,table);
  assert.equal(await value(db,'select count(*)::int from students where student_id=$1',[id(11)]),1);
 }finally{await db.close();}
});

test('tutor archive ban is durable, and hard deletion preserves shared reviews and author UUID snapshots',async()=>{
 const db=await portalDB(last);try{
  await db.exec('reset role');
  await db.query("insert into student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_status) values($1,$2,$3,$4,'2026-06','published')",[id(920),id(10),id(20),id(30)]);
  await db.query("insert into review_corrections(correction_id,review_id,message,actor_id) values($1,$2,'Fixture correction',$3)",[id(921),id(920),id(2)]);
  await as(db);const archived=await start(db,'tutor',20,'archive',922);
  assert.equal(archived.authTargets[0].action,'ban');
  assert.equal(await value(db,'select status from tutors where tutor_id=$1',[id(20)]),'inactive');
  await db.exec('reset role');await db.query("update auth.users set banned_until=now()+interval '100 years' where id=$1",[id(2)]);
  await service(db);assert.equal((await value(db,'select finish_account_removal($1)',[id(922)])).state,'complete');
  await as(db);await start(db,'tutor',20,'hard',923);
  assert.equal(await value(db,'select tutor_id from student_reviews where review_id=$1',[id(920)]),null);
  assert.equal(await value(db,'select actor_id from review_corrections where correction_id=$1',[id(921)]),id(2));
  await removeAuth(db,id(2));
  assert.equal(await value(db,'select count(*)::int from review_corrections where correction_id=$1',[id(921)]),1);
 }finally{await db.close();}
});

test('legacy parent Auth and provisioning are removed only for the selected household',async()=>{
 const db=await portalDB(last);try{
  const pid=await value(db,"select admin_save_parent(null,'Legacy parent fixture','0912345678',$1,true,null)",[id(10)]);
  await parent(db);await value(db,"select claim_parent_phone('0912345678')");await db.exec('reset role');
  await db.query("insert into auth.users(id,raw_app_meta_data) values($1,'{\"role\":\"parent\"}')",[id(82)]);
  await db.query('update parent_accounts set auth_uid=$1,legacy_auth_uid=$1 where parent_id=$2',[id(82),pid]);
  await db.query("insert into csat_internal.parent_auth_provisioning(parent_id,auth_uid,state) values($1,$2,'linked')",[pid,id(82)]);
  await as(db);const revision=await value(db,'select revision from parent_accounts where parent_id=$1',[pid]);
  const op=await value(db,'select admin_start_account_removal($1,$2,$3,$4,$5)',['parent',pid,'hard',id(930),revision]);
  assert.deepEqual(op.authTargets.map(t=>t.uid).sort(),[id(80),id(82)].sort());
  for(const target of op.authTargets)await removeAuth(db,target.uid);
  await service(db);assert.equal((await value(db,'select finish_account_removal($1)',[id(930)])).state,'complete');
  await db.exec('reset role');assert.equal(await value(db,'select count(*)::int from csat_internal.parent_auth_provisioning where parent_id=$1',[pid]),0);
  assert.equal(await value(db,'select count(*)::int from auth.users where id=$1',[id(1)]),1);
 }finally{await db.close();}
});

test('completed shared lessons can close after explicit tutor or final-student removal; unknown snapshots still block closing',async()=>{
 const db=await portalDB(last);try{
  await verifyFixtureRosters(db);
  for(const role of ['authenticated','service_role'])assert.equal(await value(db,'select has_table_privilege($1,$2,$3)',[role,'public.sessions','UPDATE']),false);
  await start(db,'tutor',20,'hard',934);
  let preview=await value(db,"select billing_report('2026-06-02','2026-06-02',null)");
  assert.equal(preview.sessions[0].tutor_name,'Gia sư đã xóa');
  await value(db,"select close_billing_period('2026-06-02','2026-06-02','Removed tutor close',$1,$2)",[preview.previewToken,id(935)]);
  await start(db,'student',10,'hard',936,1);
  preview=await value(db,"select billing_report('2026-06-03','2026-06-03',null)");
  assert.equal(preview.sessions[0].tuition,0);
  await value(db,"select close_billing_period('2026-06-03','2026-06-03','Removed final student close',$1,$2)",[preview.previewToken,id(937)]);
  assert.equal(await value(db,'select count(*)::int from billing_sessions where session_id=$1',[id(42)]),1);
  assert.equal(await value(db,'select tuition::int from billing_sessions where session_id=$1',[id(42)]),0);
 }finally{await db.close();}
 const unknown=await portalDB(last);try{
  await verifyFixtureRosters(unknown);await unknown.exec('reset role');
  await unknown.query('update sessions set tutor_id_snapshot=null where session_id=$1',[id(41)]);await as(unknown);
  let preview=await value(unknown,"select billing_report('2026-06-02','2026-06-02',null)");
  await assert.rejects(()=>value(unknown,"select close_billing_period('2026-06-02','2026-06-02','Unknown tutor blocked',$1,$2)",[preview.previewToken,id(938)]),{code:'22023'});
  await unknown.exec('reset role');await unknown.query('delete from session_attendance where session_id=$1',[id(42)]);await as(unknown);
  preview=await value(unknown,"select billing_report('2026-06-03','2026-06-03',null)");
  await assert.rejects(()=>value(unknown,"select close_billing_period('2026-06-03','2026-06-03','Unknown roster blocked',$1,$2)",[preview.previewToken,id(939)]),{code:'22023'});
 }finally{await unknown.close();}
});

test('hard removal marks verified and enrollment rosters even when no attendance row was created',async()=>{
 const db=await portalDB(last);try{
  await verifyFixtureRosters(db);await db.exec('reset role');
  await db.query('delete from session_attendance where session_id=$1',[id(42)]);
  await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot,csat_fee_snapshot) values($1,$2,(now() at time zone 'Asia/Ho_Chi_Minh')::date-1,'08:00','09:00','completed',$3,30000)",[id(943),id(30),id(20)]);
  await db.query("insert into class_enrollments(class_id,student_id,joined_on,left_on,source,actor_id) values($1,$2,(now() at time zone 'Asia/Ho_Chi_Minh')::date-2,(now() at time zone 'Asia/Ho_Chi_Minh')::date-1,'enrollment',$3)",[id(30),id(10),id(1)]);
  await as(db);await start(db,'student',10,'hard',944,1);
  assert.equal(await value(db,'select attendance_removed from sessions where session_id=$1',[id(42)]),true);
  assert.equal(await value(db,'select attendance_removed from sessions where session_id=$1',[id(943)]),true);
  const preview=await value(db,"select billing_report('2026-06-03','2026-06-03',null)");
  await value(db,"select close_billing_period('2026-06-03','2026-06-03','Verified no attendance purge',$1,$2)",[preview.previewToken,id(945)]);
  assert.equal(await value(db,'select tuition::int from billing_sessions where session_id=$1',[id(42)]),0);
 }finally{await db.close();}
});

test('migration 35 fails atomically when an expected historical definition differs',async()=>{
 const db=await portalDB('20261105_34');try{
  await db.exec('reset role');
  const definition=await value(db,"select pg_get_functiondef('csat_internal.billing_snapshot(date,date,text,uuid)'::regprocedure)");
  await db.exec(definition.replace('Không còn liên kết gia sư','Unexpected snapshot fixture'));
  const fs=require('node:fs'),path=require('node:path');
  await assert.rejects(()=>db.exec(fs.readFileSync(path.join(__dirname,'../migrations/20261106_35_account_removal.sql'),'utf8')),/Unexpected billing snapshot/);
  await db.exec('rollback');
  assert.equal(await value(db,"select to_regclass('csat_internal.account_removal_operations')::text"),null);
  assert.equal(await value(db,"select count(*)::int from csat_internal.schema_migrations where version='20261106_35'"),0);
 }finally{await db.close();}
});

test('PostgreSQL 17: removal serializes claims, transfers, enrollment and duplicate admin requests', {timeout:120000,skip:process.platform!=='win32'},async()=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
 const {randomUUID}=require('node:crypto'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
 const runtime=fs.mkdtempSync(path.join(os.tmpdir(),'csat-removal-pg-'));
 assert.ok(path.resolve(runtime).startsWith(path.resolve(os.tmpdir())+path.sep));
 const binaries=await import('@embedded-postgres/windows-x64');
 const native=path.join(runtime,'native'),data=path.join(runtime,'data'),pw=path.join(runtime,'password');
 fs.cpSync(path.resolve(path.dirname(binaries.postgres),'..'),native,{recursive:true});
 const bin=path.join(native,'bin'),password=randomUUID();fs.writeFileSync(pw,password);
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const connections=[];let started=false;
 const connect=async()=>{const c=new Client({host:'127.0.0.1',port,user:'postgres',password,database:'postgres'});await c.connect();connections.push(c);c.exec=sql=>c.query(sql);c.close=async()=>{};return c;};
 try{
  execFileSync(path.join(bin,'initdb.exe'),['-D',data,'-U','postgres','--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{windowsHide:true,stdio:'pipe'});
  execFileSync(path.join(bin,'pg_ctl.exe'),['-D',data,'-l',path.join(runtime,'postgres.log'),'-o','-h 127.0.0.1 -p '+port,'-w','-t','30','start'],{windowsHide:true,stdio:'ignore',timeout:40000});started=true;
  const a=await connect();await portalDB(last,a);
  await value(a,"select admin_save_parent(null,'Parent A','0912345678',$1,true,null)",[id(10)]);
  const other=await value(a,"select admin_save_parent(null,'Parent B','0987654321',$1,true,null)",[id(11)]);
  await parent(a);await value(a,"select claim_parent_phone('0912345678')");await as(a);
  const revision=await value(a,'select revision from students where student_id=$1',[id(10)]);
  const b=await connect(),c=await connect(),d=await connect(),e=await connect();await parent(b);await as(c);await as(d);await as(e);
  await a.exec('begin');const op=await start(a,'student',10,'archive',940,revision);await a.exec('reset role');
  const claim=value(b,"select claim_parent_phone('0987654321')").then(v=>({value:v}),e=>({error:e.code}));
  const duplicate=start(c,'student',10,'archive',941,revision).then(v=>({value:v}),e=>({error:e.code}));
  const enroll=value(d,'select manage_class($1,$2,$3,$4)',['enroll',id(30),JSON.stringify({student_id:id(10),tuition_fee_per_session:100000}),id(942)]).then(v=>({value:v}),e=>({error:e.code}));
  const transfer=value(e,'select admin_transfer_parent($1,$2,0,$3,false)',[other,id(80),'Concurrent fixture transfer']).then(v=>({value:v}),e=>({error:e.code}));
  // Confirm all contenders entered PostgreSQL before releasing the serialized transaction.
  for(let i=0;i<100;i++){
   await a.exec('select pg_stat_clear_snapshot()');
   if(await value(a,"select count(*)::int from pg_stat_activity where wait_event='advisory' and pid<>pg_backend_pid()")>=4)break;
   await new Promise(r=>setTimeout(r,10));
  }
  assert.equal(await value(a,"select count(*)::int from pg_stat_activity where wait_event='advisory' and pid<>pg_backend_pid()"),4);
  await a.exec('commit');
  assert.equal((await claim).error,'42501');assert.deepEqual((await duplicate).value,op);assert.equal((await enroll).error,'22023');
  assert.equal((await transfer).error,'22023');
  assert.equal(await value(a,'select count(*)::int from parent_identity_links where parent_id=$1',[other]),0);
  await a.exec('reset role');assert.equal(await value(a,'select count(*)::int from csat_internal.account_removal_operations where entity_id=$1',[id(10)]),1);
 }finally{
  if(connections[0])await connections[0].exec('rollback').catch(()=>{});
  for(const c of connections)await c.end().catch(()=>{});
  if(started)execFileSync(path.join(bin,'pg_ctl.exe'),['-D',data,'-m','fast','-w','-t','30','stop'],{windowsHide:true,stdio:'ignore',timeout:40000});
  const resolved=path.resolve(runtime);assert.ok(resolved.startsWith(path.resolve(os.tmpdir())+path.sep));fs.rmSync(resolved,{recursive:true,force:true});
 }
});
