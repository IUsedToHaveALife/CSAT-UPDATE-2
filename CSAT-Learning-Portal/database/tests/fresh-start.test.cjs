const {test}=require('node:test'),assert=require('node:assert/strict');
const {portalDB,as,id,value}=require('./portal-upgrade-helper.cjs');
const {preview,cleanPortal,freezeWrites,unfreezeWrites}=require('../../scripts/portal-fresh-start.cjs');
async function fixture(db){
 await db.exec('reset role');
 await db.exec('create table auth.identities(id uuid primary key,user_id uuid references auth.users); create schema storage; create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));');
 await db.query('insert into auth.identities values($1,$2)',[id(890),id(1)]);
 await db.query("insert into tutors(tutor_id,auth_uid,name) values($1,$2,'Admin fixture')",[id(22),id(1)]);
 const paths=[id(22)+'/'+id(891)+'.webp',id(20)+'/'+id(892)+'.webp'];
 for(const [index,tid] of [22,20].entries()){
  await db.query("insert into tutor_avatar_assets(path,tutor_id,state) values($1,$2,'attached')",[paths[index],id(tid)]);
  await db.query("insert into tutor_public_profiles(tutor_id,avatar_path,introduction) values($1,$2,'Preserved fixture') on conflict(tutor_id) do update set avatar_path=excluded.avatar_path",[id(tid),paths[index]]);
  await db.query("insert into storage.objects values('tutor-avatars',$1)",[paths[index]]);
 }
 await db.query("update parent_portal_settings set email_enabled=true,admin_emails=array['fixture@example.test']");
 return paths;
}
async function verifyClean(db,before){
 const result=await cleanPortal(db,before);
 assert.deepEqual(result.protectedRows,before.protectedRows);
 assert.equal(await value(db,'select count(*)::int from tutors'),1);
 assert.equal(await value(db,'select auth_uid from tutors'),id(1));
 assert.equal(await value(db,'select count(*)::int from auth.users'),3);
 assert.equal(await value(db,'select count(*)::int from storage.objects'),2);
 assert.equal(await value(db,'select count(*)::int from students'),0);
 assert.equal(await value(db,'select count(*)::int from business_audit_events'),0);
 assert.equal(await value(db,'select email_enabled from parent_portal_settings'),true);
 assert.equal(await value(db,'select count(*)::int from learning_templates'),4);
}
test('fresh start rejects stale previews/unknown tables and preserves admin profile, avatar, settings and curriculum byte-for-byte',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});try{
  await fixture(db);const before=await preview(db,id(1));
  await db.exec('create table public.unclassified_fixture(id int)');
  await assert.rejects(()=>cleanPortal(db,before),/unclassified_tables/);
  await db.exec('drop table public.unclassified_fixture');
  await db.query("insert into announcements(title,content) values('Fixture','Changed')");
  await assert.rejects(()=>cleanPortal(db,before),/preview_changed/);
  assert.equal(await value(db,'select count(*)::int from tutors'),3);
  await db.exec("create function public.fail_fresh_fixture() returns trigger language plpgsql as $$begin raise exception 'injected_failure';end$$; create trigger fail_fresh_fixture before delete on public.tutors for each row execute function public.fail_fresh_fixture()");
  const failingPreview=await preview(db,id(1));
  await assert.rejects(()=>cleanPortal(db,failingPreview),/injected_failure/);
  assert.equal(await value(db,'select count(*)::int from students'),2);
  assert.deepEqual((await preview(db,id(1))).protectedRows,failingPreview.protectedRows);
  await db.exec('drop trigger fail_fresh_fixture on public.tutors;drop function public.fail_fresh_fixture()');
  await verifyClean(db,await preview(db,id(1)));
 }finally{await db.close();}
});
test('PostgreSQL 17: full chain, corrected invoice concurrent receipts and atomic fresh start', {timeout:120000,skip:process.platform!=='win32'},async()=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
 const {randomUUID}=require('node:crypto'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
 const runtime=fs.mkdtempSync(path.join(os.tmpdir(),'csat-fresh-pg-'));
 assert.ok(path.resolve(runtime).startsWith(path.resolve(os.tmpdir())+path.sep));
 const binaries=await import('@embedded-postgres/windows-x64');
 const native=path.join(runtime,'native'),data=path.join(runtime,'data'),pw=path.join(runtime,'password');
 fs.cpSync(path.resolve(path.dirname(binaries.postgres),'..'),native,{recursive:true});
 const bin=path.join(native,'bin'),password=randomUUID();fs.writeFileSync(pw,password);
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const clients=[];let started=false;
 const connect=async()=>{const c=new Client({host:'127.0.0.1',port,user:'postgres',password,database:'postgres'});await c.connect();clients.push(c);c.exec=s=>c.query(s);c.close=async()=>{};return c;};
 try{
  execFileSync(path.join(bin,'initdb.exe'),['-D',data,'-U','postgres','--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{windowsHide:true,stdio:'pipe'});
  execFileSync(path.join(bin,'pg_ctl.exe'),['-D',data,'-l',path.join(runtime,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port}`,'-w','-t','30','start'],{windowsHide:true,stdio:'ignore',timeout:40000});started=true;
  const a=await connect();await portalDB('20261109_38',a,{skipLegacyOJ:true});const b=await connect();
  const {verifyFixtureRosters,close}=require('./accounting.test.cjs');
  await verifyFixtureRosters(a);await close(a);
  const item=await value(a,'select item_id from billing_items where attendance_id=$1',[id(52)]);
  const p=await value(a,"select preview_billing_adjustment($1,'attended',100000)",[item]);
  const adjusted=await value(a,"select apply_billing_adjustment($1,'attended',100000,'Fixture correction',$2,$3)",[item,p.previewToken,id(850)]);
  await as(a,'tutor');await as(b,'tutor');
  const sql='select tutor_record_receipt($1,$2,100000)';
  const results=await Promise.allSettled([value(a,sql,[adjusted.payment_id,id(851)]),value(b,sql,[adjusted.payment_id,id(852)])]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(results.find(x=>x.status==='rejected').reason.code,'40001');
  await as(a);assert.equal(await value(a,'select count(*)::int from payment_events where payment_id=$1',[adjusted.payment_id]),1);
  await assert.rejects(()=>value(a,"select preview_billing_adjustment($1,'attended','NaN')",[item]),{code:'22023'});
  await fixture(a);await verifyClean(a,await preview(a,id(1)));
  await a.exec('create role supabase_auth_admin;grant usage on schema auth to supabase_auth_admin;grant select,delete on auth.users to supabase_auth_admin;alter table public.tutors add constraint fixture_auth_fk foreign key(auth_uid) references auth.users(id) on delete cascade');
  const grants=(await a.query("select nspname,case when grantee=0 then 'PUBLIC' else pg_get_userbyid(grantee) end grantee,privilege_type,is_grantable from pg_namespace,aclexplode(coalesce(nspacl,acldefault('n',nspowner))) where nspname='public'")).rows;
  const state=await preview(a,id(1));await a.exec('begin');await freezeWrites(a,id(1),state.keepPaths);await a.exec('commit');
  await assert.rejects(()=>a.query('delete from auth.users where id=$1',[id(1)]),{code:'42501'});
  await assert.rejects(()=>a.query('insert into auth.users(id) values($1)',[id(899)]),{code:'55000'});
  await b.exec('reset role;set session authorization supabase_auth_admin');
  await b.query('delete from auth.users where id=$1',[id(2)]);
  await b.exec('reset session authorization');
  await a.exec('create role fresh_api;grant authenticated to fresh_api');await b.exec('reset role;set session authorization fresh_api;set role authenticated');
  await assert.rejects(()=>value(b,'select public.is_admin()'),{code:'42501'});
  await b.exec('reset session authorization');await a.exec('begin');await unfreezeWrites(a,grants);await a.exec('commit');await as(b);
  assert.equal(await value(b,'select public.is_admin()'),true);
  // Continue from the exact fresh-start state through curriculum retirement/composition.
  for(const name of ['20261109_39_retire_curriculum_v1.sql','20261109_40_class_curriculum_composition.sql'])await a.exec(fs.readFileSync(path.join(__dirname,'../migrations',name),'utf8'));
  const composed=await value(a,'select create_class_with_learning($1,$2)',[{name:'Native composed fixture',program_code:'ABC',tutor_id:id(22),csat_fee_per_session:0,start_date:'2026-01-01',end_date:'2026-12-31',students:[],sessions:[]},id(880)]);
  const snapshot=await value(a,"select published->'source_snapshot' from learning_records where class_id=$1",[composed.class_id]);
  assert.equal(snapshot.stages.flatMap(s=>s.lessons).length,43);
  assert.equal(await value(a,'select count(*)::int from learning_templates'),2);
 }finally{
  await Promise.allSettled(clients.map(c=>c.end()));
  if(started)execFileSync(path.join(bin,'pg_ctl.exe'),['-D',data,'-m','fast','-w','-t','30','stop'],{windowsHide:true,stdio:'ignore',timeout:40000});
  // Only the verified task-specific fixture directory is disposable.
  if(!path.resolve(runtime).startsWith(path.resolve(os.tmpdir())+path.sep))throw Error('unsafe_fixture_path');
  fs.rmSync(runtime,{recursive:true,force:true});
 }
});
