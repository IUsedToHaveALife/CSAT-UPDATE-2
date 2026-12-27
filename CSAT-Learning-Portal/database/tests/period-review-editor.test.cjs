const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {localPortalDB,as,id,value}=require('./portal-upgrade-helper.cjs');

test('83 archives session reviews and corrections, restricts edits and retains publication state', async()=>{
 const db=await localPortalDB('20270108_82');
 try{
  await as(db,'tutor');
  const session=()=>value(db,"select save_student_review($1,$2,$3,null,'2026-06','','Old class','','','published','[]','session','2026-06-02',$4)",[id(705),id(10),id(30),id(41)]);
  await session();
  for(const [n,status] of [[701,'published'],[702,'draft']]){
   await value(db,"select save_student_review($1,$2,$3,null,$4,'','Initial','','',$5,'[]')",[id(n),id(10),id(30),n===701?'2026-06':'2026-05',status]);
  }
  await as(db);
  await value(db,"select admin_review_followup('correction',$1,$2,'Clarification')",[id(705),id(706)]);
  await db.exec('reset role');
  await db.exec(fs.readFileSync(__dirname+'/../migrations/20270109_83_period_reviews.sql','utf8'));
  const archived=await value(db,"select to_jsonb(x) from csat_internal.retired_session_reviews x where review_id=$1",[id(705)]);
  assert.equal(archived.original.general_assessment,'Old class');
  assert.equal(archived.corrections[0].message,'Clarification');
  assert.equal(await value(db,"select count(*)::int from student_reviews where review_period='session'"),0);
  const get=n=>value(db,'select to_jsonb(r) from student_reviews r where review_id=$1',[id(n)]);
  const edit=r=>value(db,"select admin_edit_period_review($1,$2,$3,ARRAY['Revised','','','','',''])",[id(10),r.review_id,r.updated_at]);
  await as(db,'tutor');
  await assert.rejects(session,{code:'23514'});
  await assert.rejects(edit(await get(701)),{code:'42501'});
  await assert.rejects(value(db,'select * from csat_internal.period_review_edits'),{code:'42501'});
  for(const n of [701,702]){
   await as(db);
   const old=await get(n);
   await edit(old);
   await assert.rejects(edit(old),{code:'40001'});
   await as(db,'tutor');
   const current=await get(n);
   assert.equal(current.review_status,old.review_status);
   assert.equal(current.tutor_id,old.tutor_id);
   assert.equal(current.general_assessment,'Revised');
  }
  await db.exec('reset role');
  assert.equal(await value(db,"select count(*)::int from csat_internal.period_review_edits where admin and previous->>0='Initial' and current_text->>0='Revised'"),2);
 }finally{await db.close();}
});
