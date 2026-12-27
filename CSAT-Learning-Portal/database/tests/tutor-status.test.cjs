const test=require('node:test');
const assert=require('node:assert/strict');
const {localPortalDB,as,id,value}=require('./portal-upgrade-helper.cjs');
test('Inactive tutors retain history, archive is rejected and explicit hard removal still works',async()=>{
 const db=await localPortalDB('20270102_76');
 try {
  const history=()=>value(db,'select count(*) from class_tutor_history');
  const before=await history();
  await db.query("update tutors set is_deleted=true,status='inactive' where tutor_id=$1",[id(21)]);
  await db.exec(require('node:fs').readFileSync(__dirname+'/../migrations/20270103_77_tutor_no_archive.sql','utf8'));
  assert.equal(await history(),before);
  assert.equal(await value(db,'select status from tutors where not is_deleted and tutor_id=$1',[id(21)]),'inactive');
  await assert.rejects(db.query('update tutors set is_deleted=true where tutor_id=$1',[id(20)]),{code:'23514'});
  await as(db,'admin');
  const remove=mode=>db.query("select admin_start_account_removal('tutor',$1,$2,$3,null)",[id(21),mode,id(988)]);
  await assert.rejects(remove('archive'),{code:'22023'});
  await remove('hard');
  await db.exec('reset role');
  assert.equal(await value(db,'select count(*)::int from tutors where tutor_id=$1',[id(21)]),0);
 } finally {await db.close();}
});
