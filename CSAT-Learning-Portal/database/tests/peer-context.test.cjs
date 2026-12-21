const {test}=require('node:test');
const assert=require('node:assert/strict');
const {portalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');
const fs=require('node:fs'),path=require('node:path');

test('66 · scoped peer context, grade, tenure, confidence, paired growth and privacy',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 try{
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  const dir=path.join(__dirname,'../migrations');
  for(const f of fs.readdirSync(dir).filter(n=>n>='20261109_39'&&n<='20261224_67_z'&&n.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
  const service=async()=>db.exec(`reset role;select set_config('request.jwt.claims','{"role":"service_role"}',false);set role service_role`);
  const date=await value(db,"select to_char(date_trunc('week',now() at time zone 'Asia/Ho_Chi_Minh')::date-1,'YYYY-MM-DD')");
  const start=await value(db,"select to_char($1::date-interval '8 months','YYYY-MM')",[date]);
  const profile=(change=null,n=10)=>value(db,'select peer_profile($1,$2,$3)',[id(n),id(30),change===null?null:JSON.stringify(change)]);
  const report=(cl=30,n=10)=>value(db,'select peer_report($1,$2)',[id(n),cl?id(cl):null]);
  const context=(cl=30,n=10)=>value(db,'select learning_context($1,$2)',[id(n),cl?id(cl):null]);
  const settings=(v=null,levels=null)=>value(db,'select path_benchmarks($1,$2)',[v,levels&&JSON.stringify(levels)]);
  const batch=(v=null)=>value(db,'select oj_peer_batch($1,$2,$3)',[date,id(500),v?JSON.stringify(v):null]);
  await as(db);
  await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);
  await parent(db);await value(db,"select claim_parent_phone('0912345678')");
  await assert.rejects(settings(),{code:'42501'});
  await assert.rejects(context(null,11),{code:'42501'});
  await assert.rejects(profile(),{code:'42501'});
  await assert.rejects(report(null,11),{code:'42501'});
  await assert.rejects(batch(),{code:'42501'});
  await as(db,'tutor');
  await assert.rejects(profile(null,91),{code:'42501'});
  const setting={action:'save',grade:9,started:start,version:0};
  await assert.rejects(profile({...setting,grade:13}),{code:'22023'});
  await assert.rejects(profile({...setting,started:'2999-01'}),{code:'22023'});
  assert.equal((await profile(setting)).grade,9);
  await assert.rejects(profile(setting),{code:'40001'});
  assert.equal(await report(),null);
  await db.exec('reset role');
  for(const n of [10,...Array.from({length:10},(_,i)=>100+i)]){
   if(n!==10){
    await db.query("insert into students(student_id,name) values($1,'Peer')",[id(n)]);
    await db.query('insert into class_students(class_id,student_id,tuition_fee_per_session) values($1,$2,100000)',[id(30),id(n)]);
    await db.query("insert into csat_internal.peer_profile select $1,grade,school_year,started,1,actor,now() from csat_internal.peer_profile where student_id=$2",[id(n),id(10)]);
   }
   await db.query("insert into student_oj_accounts(student_id,instance_id,profile_id,grant_id,grant_revision,username,state) values($1,$2,$3,$3,1,'sample','active')",[id(n),id(500),n]);
  }
  await service();
  const jobs=await batch();
  assert.equal(jobs.length,11);
  const save=(job,theta)=>batch({...job,theta,se:.3,n:20});
  await assert.rejects(batch({...jobs[0],theta:0,se:.51,n:20}),{code:'23514'});
  for(const job of jobs.slice(0,10))await save(job,job.profile===10?1:0);
  await as(db,'tutor');
  assert.equal(await report(),null);
  assert.deepEqual((await context()).peer,{tier:2,week:date,label:'above'});
  await service();await save(jobs[10],0);
  assert.equal((await batch()).length,0);
  await parent(db);
  assert.equal((await context(null)).peer.tier,1);
  assert.equal((await context(null)).standard,1200);
  const result=await report(null);
  assert.deepEqual(result,{label:'outstanding',week:date,grade:9,months:8});
  await as(db,'tutor');
  assert.deepEqual(await report(),result);
  await profile({...setting,grade:8,version:1});assert.equal(await report(),null);
  assert.equal((await context()).peer.tier,2);
  await assert.rejects(settings(),{code:'42501'});
  await profile({...setting,started:date.slice(0,7),version:2});assert.equal(await report(),null);
  assert.equal((await context()).peer,null);
  await profile({...setting,version:3});
  await db.exec("reset role;insert into csat_internal.peer_score select student_id,week_end-28,instance_id,profile_id,grant_id,grant_revision,mapping_revision,0,se,n from csat_internal.peer_score");
  await as(db,'tutor');assert.equal((await report()).label,'progress');
  await db.exec("reset role;update csat_internal.peer_score set theta=0");
  await as(db,'tutor');assert.equal((await report()).label,'similar');
  await db.exec("reset role;update csat_internal.peer_score set theta=-2 where profile_id=10");
  await as(db,'tutor');assert.equal((await report()).label,'support');
  await db.exec("reset role;update csat_internal.peer_score set theta=.4 where profile_id=10");
  await as(db,'tutor');assert.equal((await report()).label,'strong');
  await db.exec("reset role;update student_oj_accounts set revision=revision+1 where profile_id=109");
  await as(db,'tutor');assert.equal(await report(),null);
  assert.equal((await context()).peer.label,'near');
  await db.exec("reset role;delete from csat_internal.peer_score where profile_id>=105;update csat_internal.peer_score set theta=-1 where profile_id=10");
  assert.deepEqual(await value(db,'select jsonb_build_array(csat_internal.peer_weight(0,0),csat_internal.peer_weight(0,2),csat_internal.peer_weight(1,0),csat_internal.peer_weight(1,2),csat_internal.peer_weight(1,4),csat_internal.peer_weight(2,0),csat_internal.peer_weight(0,5))'),[1,.9,.8,.7,.5,0,0]);
  await as(db,'tutor');
  assert.deepEqual((await context()).peer,{tier:2,week:date,label:'practice'});
  // Two peers of weight 1 must outweigh three peers of weight 0.5.
  await db.exec(`reset role;
    update csat_internal.peer_score set theta=case when profile_id between 102 and 104 then 2 when profile_id=10 then 1 else 0 end;
    update csat_internal.peer_profile set grade=8,started=started-interval '4 months'
      where student_id in (select student_id from csat_internal.peer_score where profile_id between 102 and 104)`);
  await as(db,'tutor');assert.equal((await context()).peer.label,'above');
  await db.exec(`reset role;update csat_internal.peer_profile set started=started-interval '1 month'
    where student_id in (select student_id from csat_internal.peer_score where profile_id=104)`);
  await as(db,'tutor');assert.equal((await context()).peer,null);
  await db.exec('reset role;delete from csat_internal.peer_score where profile_id=104');
  await as(db,'tutor');
  assert.equal((await context()).peer,null);
  assert.equal((await context()).standard,1200);
  await as(db);
  const {revision,levels}=await settings();
  levels[2][3]=1800;
  await assert.rejects(settings(revision,levels),{code:'22023'});
  levels[2][3]=1000;
  const changed=await settings(revision,levels);
  await assert.rejects(settings(revision,levels),{code:'40001'});
  await parent(db);
  assert.equal((await context(null)).standard,1000);
  await as(db);levels[2][3]=null;
  await settings(changed.revision,levels);
  await as(db,'tutor');assert.equal((await context()).standard,null);
  for(const [months,expected] of [[0,800],[2,800],[3,1000],[5,1000],[6,null],[11,null],[12,1200],[17,1200],[18,1500],[23,1500],[24,1800]]){
   await db.exec('reset role');
   await db.query("update csat_internal.peer_profile set started=date_trunc('month',now() at time zone 'Asia/Ho_Chi_Minh')-make_interval(months=>$1) where student_id=$2",[months,id(10)]);
   await as(db,'tutor');assert.equal((await context()).standard,expected);
  }
  await db.exec('reset role');
  await db.query("update csat_internal.peer_profile set school_year=school_year-1 where student_id=$1",[id(10)]);
  await as(db,'tutor');assert.equal(await context(),null);
  await profile({action:'clear',version:4});assert.equal(await context(),null);assert.equal((await profile()).grade,null);
 }finally{await db.close()}
});
