const {test}=require('node:test');
const assert=require('node:assert/strict');
const {localPortalDB,as,value,id}=require('./portal-upgrade-helper.cjs');
test('Parent preference is reversible, blocks links and does not change study status',async()=>{
 const db=await localPortalDB();
 try {
  await as(db);
  const scalar=(sql,...args)=>value(db,'select '+sql,args);
  const student=id(10);
  const revision=()=>scalar('revision from students where student_id=$1',student);
  const status=()=>scalar('status from students where student_id=$1',student);
  const before=await status();
  const toggle=(rev,skip)=>scalar('admin_parent_preference($1,$2,$3)',student,rev,skip);
  const link=()=>scalar("admin_save_family(null,'Parent','0912345678',$1,true,null,'verified')",[student]);
  const rev=await revision();
  await toggle(rev,true);
  assert.equal(await status(),before);
  await assert.rejects(toggle(rev,false),{code:'40001'});
  await assert.rejects(link(),{code:'22023'});
  assert.ok(!(await scalar('parent_contact_candidates()')).some(r=>r.student_id===student));
  await toggle(await revision(),false);
  await link();
  await assert.rejects(toggle(await revision(),true),{code:'40001'});
  assert.equal(await status(),before);
 } finally {await db.close()}
});
