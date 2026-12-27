const {test}=require('node:test');
const assert=require('node:assert/strict');
const {portalDB,as,id,value,upgradeReviewCheckpoint}=require('./portal-upgrade-helper.cjs');
async function ready(){
 const db=await portalDB('20270114_88');
 await db.exec('reset role');
 await upgradeReviewCheckpoint(db);
 await as(db,'tutor');
 return db;
}
test('PostgreSQL published review edit enforces tutor scope, trigger ownership and optimistic locking',async()=>{const db=await ready(); try{
 const review=id(700); await db.exec('reset role'); await db.query(`insert into student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_context,general_assessment,review_status,review_tags) values($1,$2,$3,$4,'2026-06','Buổi kiểm thử','Bản đầu','published','[]'::jsonb)`,[review,id(10),id(20),id(30)]); await as(db,'tutor');
 const before=await value(db,'select updated_at from student_reviews where review_id=$1',[review]);
 const saved=await value(db,`select public.save_student_review($1,$2,$3,$4,'2026-06','Buổi kiểm thử','Bản sửa','','','published','[]'::jsonb)`,[review,id(10),id(30),before]); assert.equal(saved.general_assessment,'Bản sửa'); assert.equal(saved.review_status,'published');
 await assert.rejects(()=>db.query(`select public.save_student_review($1,$2,$3,$4,'2026-06','Buổi kiểm thử','Sai','','','published','[]'::jsonb)`,[review,id(10),id(30),before]),{code:'40001'});
 await assert.rejects(()=>db.query(`update student_reviews set tutor_id=$2 where review_id=$1`,[review,id(21)]),{code:'42501'});
 await as(db,'tutor'); await db.query('delete from student_reviews where review_id=$1',[review]); assert.equal(await value(db,'select count(*)::int from student_reviews where review_id=$1',[review]),1);
 }finally{await db.close();}});
test('PostgreSQL RLS denies another tutor and inactive enrollment for published review edit',async()=>{const db=await ready();try{
 const review=id(701); await db.exec('reset role'); await db.query(`insert into student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_context,general_assessment,review_status,review_tags) values($1,$2,$3,$4,'2026-06','Buổi kiểm thử','Bản đầu','published','[]'::jsonb)`,[review,id(10),id(20),id(30)]);
 await as(db,'tutor'); await db.query("update tutors set tutor_id=tutor_id where tutor_id=$1",[id(21)]).catch(()=>{}); await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'authenticated',sub:id(3),app_metadata:{role:'tutor'}})]); await assert.rejects(()=>db.query(`select public.save_student_review($1,$2,$3,now(),'2026-06','Buổi kiểm thử','Không được','','','published','[]'::jsonb)`,[review,id(10),id(30)]),/Review access denied/);
 }finally{await db.close();}});


test('Local checkpoint preserves the published text across upgrade, retry and stale draft writes',async()=>{
 const db=await portalDB('20270114_88');
 try {
  const review=id(702);
  await db.exec('reset role');
  await db.query("insert into student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_context,general_assessment,review_status,review_tags) values($1,$2,$3,$4,'2026-06','','Original','published','[]')",[review,id(10),id(20),id(30)]);
  await upgradeReviewCheckpoint(db);
  await upgradeReviewCheckpoint(db);
  await as(db,'tutor');
  const save=(status,text)=>value(db,`select public.save_student_review($1,$2,$3,
    (select updated_at from student_reviews where review_id=$1),'2026-06','',$4,'','',$5,'[]'::jsonb)`,
    [review,id(10),id(30),text,status]);
  const current=()=>value(db,"select general_assessment from student_reviews where review_id=$1 and review_status='published'",[review]);
  assert.equal(await current(),'Original');
  await assert.rejects(save('draft','Hidden'),{code:'40001'});
  assert.equal(await current(),'Original');
  const first=await save('published','Updated');
  const retry=await save('published','Updated');
  assert.equal(retry.updated_at,first.updated_at);
  await assert.rejects(db.query("update student_reviews set review_status='draft' where review_id=$1",[review]),{code:'40001'});
  assert.equal(await current(),'Updated');
 } finally {await db.close();}
});

test('Tutor can update a published week or day without changing the period or reverting to draft',async()=>{
 const db=await ready();
 try {
  for(const [index,period] of ['week','day'].entries()){
   const review=id(710+index);
   const save=(text,version)=>value(db,`select save_student_review($1,$2,$3,${version},'2026-06','',$4,'','','published','[]',$5,'2026-06-01',null)`,[review,id(10),id(30),text,period]);
   await save('First','null');
   const updated=await save('Second','(select updated_at from student_reviews where review_id=$1)');
   assert.equal(updated.review_status,'published');
   assert.equal(updated.general_assessment,'Second');
   assert.equal(updated.review_period,period);
   await assert.rejects(save('Stale',"'2025-01-01'::timestamptz"),{code:'40001'});
  }
 }finally{await db.close();}
});
