const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value,parent}=require('./portal-upgrade-helper.cjs');
async function ready(existing){
 const db=await portalDB('20261109_38',existing,{skipLegacyOJ:true});
 await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
 for(const name of fs.readdirSync(path.join(__dirname,'../migrations')).filter(n=>n.endsWith('.sql')&&n>='20261109_39').sort())await db.exec(fs.readFileSync(path.join(__dirname,'../migrations',name),'utf8'));
 await as(db);return db;
}
const detail=(db,n=10)=>value(db,'select student_detail($1)',[id(n)]);
async function verify(db){
 await db.exec('reset role');
 await db.query("update students set parent_name='Fixture parent',parent_number='0912345678',student_contact='contact fixture',notes='Private fixture note' where student_id=$1",[id(10)]);
 await db.query("insert into students(student_id,name) values($1,'Unrelated student')",[id(12)]);
 await db.query("insert into classes(class_id,tutor_id,name,status) values($1,$2,'Other class','active')",[id(31),id(21)]);
 await db.query("insert into class_students(class_id,student_id,tuition_fee_per_session) values($1,$2,90000),($1,$3,80000)",[id(31),id(10),id(12)]);
 await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status,tutor_id_snapshot) values($1,$2,'2026-06-04','18:00','19:00','completed',$3)",[id(43),id(31),id(21)]);
 await db.query("insert into session_attendance(attendance_id,session_id,student_id,status,tuition_fee_snapshot) values($1,$2,$3,'attended',90000)",[id(54),id(43),id(10)]);
 await db.query("insert into payments(payment_id,student_id,class_id,billing_period,amount) values($1,$2,$3,'Other class',90000)",[id(62),id(10),id(31)]);
 await db.query("insert into student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_status,general_assessment) values($1,$2,$3,$4,'2026-06','draft','Other tutor draft')",[id(70),id(10),id(21),id(31)]);
 await as(db);
 assert.ok(await value(db,'select exists(select from class_students_current where tuition_fee_per_session is not null)'));
 assert.ok(await value(db,'select exists(select from attendance_current where tuition_fee_snapshot is not null)'));
 const before=await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p');
 const admin=await detail(db),accounts=await value(db,'select payment_accounts($1)',[id(10)]);
 assert.equal(admin.payments.length,accounts.length);
 for(const p of admin.payments){const old=accounts.find(x=>x.payment_id===p.payment_id);for(const key of ['amount','balance','adjustment_amount'])assert.equal(Number(p[key]),Number(old[key]));}
 await as(db,'tutor');
 const own=await detail(db);
 const roster=await value(db,'select session_attendance_roster($1)',[id(40)]);
 assert.doesNotMatch(JSON.stringify(roster),/tuition|fee|amount/i);
 assert.equal(await value(db,'select count(*)::int from class_students_current where tuition_fee_per_session is not null'),0);
 assert.equal(await value(db,'select count(*)::int from attendance_current where tuition_fee_snapshot is not null'),0);
 assert.deepEqual(own.payments,[]);
 assert.equal(own.enrolledClasses.length,1);
 assert.equal(own.student.parent_number,'0912345678');
 assert.doesNotMatch(JSON.stringify(own),/Private fixture note|Other class|Other tutor draft|tuition|balance/);
 assert.deepEqual(await value(db,'select tutor_payment_accounts()'),[],'Unverified legacy invoices remain private');
 for(const q of ['select tutor_record_receipt(null,null,1)',
   'select tuition_fee_per_session from class_students','select tuition_fee_snapshot from session_attendance',
   'select csat_internal.student_detail(null)']) await assert.rejects(value(db,q),{code:'42501'});
 assert.equal(await value(db,'select current_student_fee($1,$2)',[id(30),id(10)]),null);
 assert.doesNotMatch(JSON.stringify(await value(db,"select tutor_month_summary('2026-06-01','2026-06-30')")),/tuition|csat/);
 assert.doesNotMatch(JSON.stringify(await value(db,"select tutor_billing_history('Other class')")),/tuition|fee|csat|amount|balance/i);
 assert.equal(admin.student.parent_number,'0912345678');assert.equal(admin.student.notes,'Private fixture note');
 assert.ok(admin.attendance.some(a=>a.sessions.classes.name==='Other class'));
 assert.equal(admin.reviews[0].general_assessment,'Other tutor draft');
 assert.equal(admin.enrolledClasses.length,2);
 assert.ok(!JSON.stringify(admin).includes('Unrelated student'));
 await assert.rejects(()=>detail(db,12),{code:'42501'});await assert.rejects(()=>detail(db,999),{code:'42501'});
 await assert.rejects(()=>value(db,'select payment_accounts()'),{code:'42501'});
 await assert.rejects(()=>value(db,'select admin_save_student($1,$2,1)',[id(10),{name:'Forbidden'}]),{code:'42501'});
 assert.equal(await value(db,'select count(*)::int from payments'),0,'Table RLS remains unchanged');
 assert.equal(await value(db,'select count(*)::int from students where student_id=$1',[id(12)]),0);
 await parent(db);await assert.rejects(()=>detail(db),{code:'42501'});
 await db.exec('reset role;set role anon');await assert.rejects(()=>detail(db),{code:'42501'});
 await db.exec('reset role');
 await assert.rejects(db.query('update students set is_deleted=true where student_id=$1',[id(10)]),{code:'23514'});
 for(const [change,target] of [["update class_students set status='dropped' where class_id=$1",30], ["update classes set status='archived' where class_id=$1",30]]){
  await db.query(change,[id(target)]);
  await as(db,'tutor');await assert.rejects(()=>detail(db),{code:'42501'});
  assert.equal(await value(db,'select count(*)::int from students where student_id=$1',[id(10)]),0);
  await db.exec("reset role;update class_students set status='active' where class_id='"+id(30)+"';update classes set status='active' where class_id='"+id(30)+"'");
 }
 await db.query('update auth.users set banned_until=now()+interval \'1 day\' where id=$1',[id(2)]);
 await as(db,'tutor');await assert.rejects(()=>detail(db),{code:'42501'});
 await db.exec('reset role');await db.query('update auth.users set banned_until=null where id=$1',[id(2)]);
 await as(db);await value(db,"select manage_class('change_tutor',$1,$2,$3)",[id(30),{new_tutor_id:id(21)},id(950)]);
 await as(db,'tutor');await assert.rejects(()=>detail(db),{code:'42501'});
 await as(db);assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(p) order by payment_id) from payments p'),before,'Reads and permission checks never modify finance');
}
test('82 admin retains history while tutors see only assigned classes and no tuition',async()=>{const db=await ready();try{await verify(db);}finally{await db.close();}});
module.exports={ready,verify};

test('PostgreSQL 17: migration 82 isolates tuition and preserves admin finance', {timeout:120000,skip:process.platform!=='win32'},async()=>{
 const os=require('node:os'),net=require('node:net'),{randomUUID}=require('node:crypto'),{execFileSync}=require('node:child_process'),{Client}=require('pg');
 const runtime=fs.mkdtempSync(path.join(os.tmpdir(),'csat-student-pg-'));
 assert.ok(path.resolve(runtime).startsWith(path.resolve(os.tmpdir())+path.sep));
 const binaries=await import('@embedded-postgres/windows-x64'),native=path.join(runtime,'native'),data=path.join(runtime,'data'),pw=path.join(runtime,'password');
 fs.cpSync(path.resolve(path.dirname(binaries.postgres),'..'),native,{recursive:true});
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const config={host:'127.0.0.1',port,user:'postgres',password:randomUUID(),database:'postgres'},bin=path.join(native,'bin');
 fs.writeFileSync(pw,config.password);let started=false,db;
 try{
  execFileSync(path.join(bin,'initdb.exe'),['-D',data,'-U',config.user,'--pwfile='+pw,'--auth=scram-sha-256','--encoding=UTF8','--locale=C'],{windowsHide:true,stdio:'pipe'});
  execFileSync(path.join(bin,'pg_ctl.exe'),['-D',data,'-l',path.join(runtime,'server.log'),'-o','-h 127.0.0.1 -p '+port,'-w','-t','30','start'],{windowsHide:true,stdio:'ignore',timeout:40000});started=true;
  db=new Client(config);await db.connect();db.exec=sql=>db.query(sql);db.close=async()=>{};
  await ready(db);await verify(db);
 }finally{
  if(db)await db.end();
  if(started)execFileSync(path.join(bin,'pg_ctl.exe'),['-D',data,'-m','fast','-w','-t','30','stop'],{windowsHide:true,stdio:'ignore',timeout:40000});
  if(!path.resolve(runtime).startsWith(path.resolve(os.tmpdir())+path.sep))throw Error('Unsafe fixture cleanup');
  fs.rmSync(runtime,{recursive:true,force:true});
 }
});
