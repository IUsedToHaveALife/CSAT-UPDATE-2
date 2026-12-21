const {test}=require('node:test');
const assert=require('node:assert/strict');
const {portalDB,as,id,value}=require('./portal-upgrade-helper.cjs');
const {close,verifyFixtureRosters}=require('./accounting.test.cjs');
const profile={major:'Fixture',university:'',achievements:'',introduction:'Fixture',avatar_action:'keep'};
test('38: stale roles and banned tutors cannot save profiles; admin remains authorised',async()=>{
 const db=await portalDB('20261109_38');try{
  await as(db,'tutor');await value(db,'select save_tutor_profile($1,0,$2)',[id(20),profile]);
  for(const change of ["raw_app_meta_data='{}'","raw_app_meta_data='{\"role\":\"tutor\"}',banned_until=now()+interval '1 day'"]){
   await db.exec('reset role');await db.query(`update auth.users set ${change} where id=$1`,[id(2)]);await as(db,'tutor');
   await assert.rejects(()=>value(db,'select save_tutor_profile($1,1,$2)',[id(20),profile]),{code:'42501'});
   assert.equal(await value(db,'select count(*)::int from tutor_public_profiles where tutor_id=$1',[id(20)]),0);
  }
  await as(db);assert.equal((await value(db,'select save_tutor_profile($1,1,$2)',[id(20),profile])).revision,2);
  assert.equal(await value(db,"select has_table_privilege('service_role','tutor_avatar_assets','TRUNCATE')"),false);
 }finally{await db.close();}
});
test('38: published reviews require corrections, with scoped tutor anonymisation and student hard removal intact',async()=>{
 const db=await portalDB('20261109_38');try{
  await db.query("insert into student_reviews(review_id,student_id,class_id,tutor_id,month_year,general_assessment,review_status) values($1,$2,$3,$4,'2026-06','Fixture','published')",[id(800),id(10),id(30),id(20)]);
  await assert.rejects(()=>db.query("update student_reviews set general_assessment='Changed' where review_id=$1",[id(800)]),{code:'42501'});
  await assert.rejects(()=>db.query('delete from student_reviews where review_id=$1',[id(800)]),{code:'42501'});
  await value(db,"select admin_review_followup('correction',$1,$2,'Fixture correction')",[id(800),id(801)]);
  await value(db,"select admin_start_account_removal('tutor',$1,'hard',$2,null)",[id(20),id(802)]);
  assert.equal(await value(db,'select tutor_id from student_reviews where review_id=$1',[id(800)]),null);
  await value(db,"select admin_start_account_removal('student',$1,'hard',$2,1)",[id(10),id(803)]);
  assert.equal(await value(db,'select count(*)::int from student_reviews where review_id=$1',[id(800)]),0);
 }finally{await db.close();}
});
test('38: adjustment-created debt is visible/collectible by current tutor with replay, stale-balance and reassignment checks',async()=>{
 const db=await portalDB('20261109_38');try{
  await verifyFixtureRosters(db);await close(db);
  const item=await value(db,'select item_id from billing_items where attendance_id=$1',[id(52)]);
  const preview=await value(db,"select preview_billing_adjustment($1,'attended',100000)",[item]);
  const adjustment=await value(db,"select apply_billing_adjustment($1,'attended',100000,'Fixture correction',$2,$3)",[item,preview.previewToken,id(810)]);
  const pid=adjustment.payment_id;
  await as(db,'tutor');assert.ok((await value(db,'select tutor_payment_accounts()')).some(x=>x.payment_id===pid));
  const args=[pid,id(811),100000],first=await value(db,'select tutor_record_receipt($1,$2,$3)',args);
  assert.equal(Number(first.balance),0);assert.deepEqual(await value(db,'select tutor_record_receipt($1,$2,$3)',args),first);
  await assert.rejects(()=>value(db,'select tutor_record_receipt($1,$2,100000)',[pid,id(812)]),{code:'40001'});
  await assert.rejects(()=>value(db,'select tutor_record_receipt($1,$2,0)',[pid,id(813)]),{code:'22023'});
  await assert.rejects(()=>value(db,'select tutor_record_receipt($1,$2,1)',[id(61),id(814)]),{code:'42501'});
  await as(db);await value(db,"select manage_class('change_tutor',$1,$2,$3)",[id(30),{new_tutor_id:id(21)},id(815)]);
  await as(db,'tutor');await assert.rejects(()=>value(db,'select tutor_record_receipt($1,$2,$3)',args),{code:'42501'});
 }finally{await db.close();}
});
test('38: non-finite money rejected at RPC and table boundaries; valid zero fees retained',async()=>{
 const db=await portalDB('20261109_38');try{
  for(const fee of ['NaN','Infinity','-Infinity']){
   await assert.rejects(()=>value(db,"select manage_class('update_student_fee',$1,$2,$3)",[id(30),{student_id:id(10),new_fee:fee},id(820)]),{code:'22023'});
  }
  await value(db,"select manage_class('update_student_fee',$1,$2,$3)",[id(30),{student_id:id(10),new_fee:0},id(821)]);
  await verifyFixtureRosters(db);await close(db);
  const item=await value(db,'select item_id from billing_items limit 1');
  await assert.rejects(()=>value(db,"select preview_billing_adjustment($1,'attended','NaN')",[item]),{code:'22023'});
  await assert.rejects(()=>value(db,"select record_payment_event($1,$2,'NaN')",[id(61),id(822)]),{code:'22023'});
  await db.exec('reset role');await assert.rejects(()=>db.query("update classes set csat_fee_per_session='NaN' where class_id=$1",[id(30)]),{code:'23514'});
 }finally{await db.close();}
});
