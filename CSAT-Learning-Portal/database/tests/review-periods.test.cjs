const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value,parent}=require('./portal-upgrade-helper.cjs');

test('47: preserve monthly reviews and reminders, validate period/summary and project published rows only',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 try{
  await as(db,'tutor');
  const monthly=await value(db,"select save_student_review($1,$2,$3,null,'2026-06','','Legacy','','','published','[]')",[id(701),id(10),id(30)]);
  await db.exec('reset role');
  await db.exec(fs.readFileSync(path.join(__dirname,'../migrations/20261220_47_review_periods.sql'),'utf8'));
  await as(db,'tutor');
  const queue=()=>value(db,"select learning_month_queue('2026-06')");
  const before=await queue();
  assert.equal(before.find(x=>x.student_id===id(10)).review_id,monthly.review_id);
  const save=(key,period,date,session=null,status='published',summary=['Done','Difficulty','Next'],version=null)=>
   value(db,"select save_student_review($1,$2,$3,$4,$5,'','','','',$6,'[]',$7,$8,$9,$10,$11,$12)",
    [id(key),id(10),id(30),version,date.slice(0,7),status,period,date,session,...summary]);
  const draft=await save(702,'day','2026-06-01',null,'draft',['Private draft','','']);
  await assert.rejects(()=>save(702,'day','2026-06-01',null,'published',['Partial','',''],draft.updated_at),{code:'23514'});
  await assert.rejects(()=>save(702,'day','2026-06-01'),{code:'40001'});
  await assert.rejects(()=>save(703,'week','2026-06-02'),{code:'23514'});
  await save(703,'week','2026-06-01');
  await assert.rejects(()=>save(704,'week','2026-06-01'),{code:'23505'});
  await assert.rejects(()=>save(705,'session','2026-06-02',id(42)),{code:'23514'});
  const saved=await save(705,'session','2026-06-02',id(41));
  assert.deepEqual(await save(705,'session','2026-06-02',id(41)),saved);
  assert.deepEqual(await queue(),before);
  await as(db);
  await value(db,"select admin_review_followup('correction',$1,$2,'Clarification')",[id(705),id(706)]);
  await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);
  await db.exec('reset role');
  await db.query("insert into classes(class_id,tutor_id,name,status) values($1,$2,'Class B','active')",[id(31),id(21)]);
  await db.query("insert into student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_status,summary_done,summary_blocker,summary_next) values($1,$2,$3,$4,'2026-06','published','Other class','B','C'),($5,$2,$6,$4,'2026-07','draft','Former tutor draft','','')",[id(707),id(10),id(21),id(31),id(708),id(20)]);
  await parent(db);
  await value(db,"select claim_parent_phone('0912345678')");
  const read=(page)=>value(db,"select parent_portal($1,'2026-06',$2)",[id(10),page]);
  const data=await read(0);
  assert.equal(data.reviewCount,4);
  assert.equal(data.reviews.find(r=>r.review_id===id(701)).general_assessment,'Legacy');
  assert.equal(data.reviews.find(r=>r.review_id===id(705)).review_period,'session');
  assert.deepEqual(data.reviewSummaries.map(x=>x.class_name),['Class A','Class B']);
  assert.deepEqual(data.reviewSummaries[0].corrections,['Clarification']);
  assert.deepEqual((await read(1)).reviewSummaries,data.reviewSummaries);
  assert.equal(Date.parse(data.recentActivity.end)-Date.parse(data.recentActivity.start),13*86400000);
  assert.doesNotMatch(JSON.stringify(data),/Private draft|Former tutor draft/);
  await assert.rejects(()=>value(db,'select csat_internal.parent_review_overview($1)',[id(10)]),{code:'42501'});
 }finally{await db.close();}
});
