const {test}=require('node:test');
const assert=require('node:assert/strict');
const {localPortalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');

test('Phụ huynh xem theo mã lớp, kể cả hai lớp cùng tên',async()=>{
 const db=await localPortalDB();
 try{
   await as(db);
   await value(db,"select admin_save_parent(null,'A','0912345678',$1,true,null)",[id(10)]);
   await parent(db);
   await value(db,"select claim_parent_phone('0912345678')");
   const read=(student,room)=>value(db,"select parent_class_portal($1,$2,'2026-06',0)",[id(student),id(room)]);
   await assert.rejects(read(11,30),{code:'42501'});
   await assert.rejects(read(10,31),{code:'42501'});
   await db.exec('reset role');
   await db.query("insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session) values($1,$2,'Class A','2026-01-01','2026-12-31',30000)",[id(31),id(21)]);
   await db.query("insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,'2026-01-01','baseline','Mẫu')",[id(31),id(21)]);
   await db.query("insert into class_students(class_id,student_id,tuition_fee_per_session,status) values($1,$2,120000,'active')",[id(31),id(10)]);
   await parent(db);
   const first=await read(10,30),second=await read(10,31);
   assert.equal(first.roomOptions.length,2);
   assert.equal(first.roomOptions[0].name,first.roomOptions[1].name);
   assert.ok(first.attendance.length);
   assert.equal(first.tutors[0].name,'Tutor A');
   assert.equal(second.tutors[0].name,'Tutor B');
   assert.deepEqual(second.attendance,[]);
   assert.equal(second.reviewCount,0);
   assert.deepEqual(second.tuition.provisional,[]);
   assert.deepEqual(second.tuition.invoices,[]);
   assert.deepEqual(second.tuition.events,[]);
 }finally{await db.close()}
});
