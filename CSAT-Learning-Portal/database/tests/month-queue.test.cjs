const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value}=require('./portal-upgrade-helper.cjs');

test('monthly class queue tracks separate draft approvals and refuses a competing draft',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 try {
  await db.exec('reset role');
  await db.exec(fs.readFileSync(path.join(__dirname,'../migrations/20261220_47_review_periods.sql'),'utf8'));
  await as(db,'tutor');
  const statuses=async()=> (await value(db,"select learning_month_queue('2026-06')"))
    .filter(row=>row.class_id===id(30)).map(row=>row.status);
  const save=(number,student,version=null,status='draft')=>value(db,
    "select save_student_review($1,$2,$3,$4,'2026-06','',$5,'','',$6,'[]','month',null,null,'','','')",
    [id(number),id(student),id(30),version,'Nội dung thử '+student,status]);
  assert.deepEqual(await statuses(),['missing','missing']);
  const a=await save(721,10);
  const b=await save(722,11);
  await assert.rejects(()=>save(723,10),{code:'23505'});
  assert.deepEqual(await statuses(),['draft','draft']);
  await save(721,10,a.updated_at,'published');
  assert.deepEqual(await statuses(),['published','draft']);
  await save(722,11,b.updated_at,'published');
  assert.deepEqual(await statuses(),['published','published']);
 }finally{await db.close();}
});
