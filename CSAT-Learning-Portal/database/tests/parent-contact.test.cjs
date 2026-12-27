const {test}=require('node:test');
const assert=require('node:assert/strict');
const {localPortalDB,as,value,id}=require('./portal-upgrade-helper.cjs');
test('Family contact follows siblings, never transfers the old contact and can be cleared',async()=>{
 const db=await localPortalDB();
 try{
 await db.exec("reset role"); await db.query("insert into students(student_id,name) values($1,'C')",[id(12)]); await as(db);
 const save=(pid,link,rev)=>value(db,"select admin_save_family_contact($1,'A','0912345678',$2,true,$3,'verified',$4)",[pid,[id(10),id(11)],rev,link]);
 const url='https://www.facebook.com/example';
 const pid=await save(null,url,null);
 const links=async()=> (await db.query('select parent_link from students where student_id=any($1) order by student_id',[[id(10),id(11)]])).rows.map(x=>x.parent_link);
 assert.deepEqual(await links(),[url,url]);
 await assert.rejects(save(pid,'invalid',1));
 await save(pid,'',1);
 assert.deepEqual(await links(),[null,null]);
 await save(pid,url,2);
 await assert.rejects(save(pid,'',2),{code:'40001'});
 const next=await value(db,"select admin_save_family_contact(null,'B','0987654321',$1,true,null,'verified','https://zalo.me/test')",[[id(12)]]);
 await value(db,"select admin_move_child($1,$2,$3,3,1,'verified')",[id(11),pid,next]);
 assert.deepEqual(await links(),[url,'https://zalo.me/test']);
 } finally {await db.close()}
});
