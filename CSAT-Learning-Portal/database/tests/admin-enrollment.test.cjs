const {test}=require('node:test');
const assert=require('node:assert/strict');
const {localPortalDB,as,id,value}=require('./portal-upgrade-helper.cjs');

test('81 only admins create students and enroll them',async()=>{
 const db=await localPortalDB();
 try {
  const sql=(q,...args)=>value(db,'select '+q,args);
  await as(db);
  const create=()=>sql('admin_save_student(null,$1,null)',{name:'Fixture student',family:{mode:'later'}});
  const {student_id}=await create();
  const enroll=()=>sql("manage_class('enroll',$1,$2,$3)",id(30),{student_id,tuition_fee_per_session:100000,reason:'Enrollment test'},id(830));
  await as(db,'tutor');
  assert.equal(await sql("to_regprocedure('public.tutor_create_class_student(uuid,jsonb,numeric,uuid)')"),null);
  await assert.rejects(create(),{code:'42501'});
  await assert.rejects(enroll(),{code:'42501'});
  await as(db);
  const count=()=>sql('count(*)::int from class_students where student_id=$1 and class_id=$2',student_id,id(30));
  assert.equal(await count(),0);
  await enroll();
  assert.equal(await count(),1);
 } finally {await db.close()}
});
