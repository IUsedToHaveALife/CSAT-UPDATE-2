const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {portalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');
const {close,report,verifyFixtureRosters}=require('./accounting.test.cjs');
async function ready(existing) {
 const db=await portalDB('20261109_38',existing,{skipLegacyOJ:true});
 await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
 const dir=path.join(__dirname,'../migrations');
 for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')&&n>='20261109_39'&&(n<'20261220' || n.startsWith('20261220_48'))).sort())
  await db.exec(fs.readFileSync(path.join(dir,name),'utf8'));
 await as(db);return db;
}
const run=(db,action,data,n)=>value(db,'select manage_class($1,$2,$3,$4)',[action,id(30),data,id(n)]);
const pay=(db,pid,amount,balance,n,ref='TX-'+n)=>value(db,'select record_tutor_payout($1,$2,$3,$4,$5,$6)',[pid,id(20),amount,balance,ref,id(n)]);
test('48 batch schedule edits roll back on conflicts and preserve rights, cancellation data and free slots', async()=>{
 const db=await ready(); try{
  const dates=await value(db,"select jsonb_agg((greatest((now() at time zone 'Asia/Ho_Chi_Minh')::date,date '2026-12-31')+day)::text order by day) from generate_series(1,5,2) day");
  const sessions=dates.map(date=>({date,start_time:'18:00',end_time:'19:00'}));
  const conflict={date:sessions[2].date,start_time:'19:00',end_time:'20:00'};
  await run(db,'extend',{start_date:dates[0],end_date:dates[2],sessions:[...sessions,conflict]},700);
  const ids=await value(db,"select jsonb_agg(session_id order by date) from sessions where date>='2027-01-01' and start_time='18:00'");
  assert.equal(ids.length,3);
  const batch={session_ids:ids,start_time:'19:00',end_time:'20:00',planned_content:'Thực hành'};
  await assert.rejects(()=>run(db,'edit_sessions',batch,701),{code:'23505'});
  assert.equal(await value(db,"select count(*)::int from sessions where date>='2027-01-01' and start_time='18:00' and planned_content is null"),3);
  for(const sid of [id(40),id(41)])await assert.rejects(()=>run(db,'edit_sessions',{session_ids:[ids[0],sid],planned_content:'Không lưu'},702),{code:'23514'});
  await as(db,'tutor');
  await assert.rejects(()=>run(db,'edit_sessions',batch,703),{code:'42501'});
  const cancel=await value(db,"select session_id from sessions where date=$1 and start_time='19:00'",[dates[2]]);
  const payload={session_ids:[cancel],reason:'Đổi tiết'};
  await run(db,'cancel_sessions',payload,704);await run(db,'cancel_sessions',payload,704);
  assert.equal(await value(db,"select cancellation_reason='Đổi tiết' and cancelled_by=$1 and cancelled_at is not null from sessions where session_id=$2",[id(2),cancel]),true);
  await as(db);assert.equal((await run(db,'edit_sessions',batch,705)).affected_sessions,3);
  assert.equal(await value(db,"select count(*)::int from sessions where planned_content='Thực hành' and start_time='19:00' and charge_unexcused"),3);
 }finally{await db.close();}
});

test('48 absence policy preserves old and closed fees, charges new unexcused absences, adjusts and reverses',async()=>{
 const db=await ready();try{
  const mark=(sid,reason)=>value(db,'select take_attendance_safe($1,$2)',[id(sid),JSON.stringify([{student_id:id(10),status:'absent',absence_reason:reason}])]);
  await verifyFixtureRosters(db);
  await assert.rejects(()=>mark(40,'unexcused'),{code:'23514'});
  await assert.rejects(()=>mark(42,'invalid'),{code:'22023'});
  await mark(42,'unexcused');assert.equal((await report(db)).totalStudentTuition,100000);
  // Simulate a completed session created after adoption without relying on the host clock.
  await db.exec("reset role;update sessions set absence_policy_from='2026-06-02' where date='2026-06-03'");await as(db);
  for(const reason of ['excused','unknown','unexcused']){
   await mark(42,reason);const snap=await report(db);
   const row=snap.sessions.find(s=>s.session_id===id(42)).attendance[0];
   assert.equal(row.status,'absent');assert.equal(row.absence_reason,reason);
   assert.equal(row.amount,reason==='unexcused'?100000:0);
   assert.equal(snap.totalTutorSalary,reason==='unexcused'?140000:70000);
  }
  await mark(42,undefined);
  await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);
  await parent(db);await value(db,"select claim_parent_phone('0912345678')");
  const readParent=()=>value(db,"select parent_portal($1,'2026-06',0)",[id(10)]);
  const data=await readParent(),missed=data.attendance.find(row=>row.session_id===id(42));
  assert.equal(missed.absence_reason,'unexcused');assert.equal(missed.tuition_amount,100000);
  assert.equal(data.provisional[0].amount,200000);
  assert.doesNotMatch(JSON.stringify(data),/planned_content|cancellation_reason/);
  await as(db,'tutor');
  assert.equal((await value(db,"select tutor_month_summary('2026-06-02','2026-06-03')")).tuition,200000);
  assert.equal((await value(db,'select session_attendance_roster($1)',[id(42)])).attendance[0].absence_reason,'unexcused');
  await as(db);await close(db);
  const history=()=>value(db,"select billing_report(null,null,'New')");
  const result=await history();assert.equal(result.payments[0].amount,200000);
  const item=result.sessions.find(s=>s.session_id===id(42)).attendance[0].item_id;
  const adjust=async(reverse,reason,n)=>{
   const args=[item,'absent',100000,reverse,reason];
   const preview=await value(db,'select preview_billing_adjustment($1,$2,$3,$4,$5)',args);
   return value(db,'select apply_billing_adjustment($1,$2,$3,$4,$5,$6,$7,$8)',[item,'absent',100000,'Xác minh lại',preview.previewToken,id(n),reverse,reason]);
  };
  const a=await adjust(null,'excused',806);assert.equal(a.tuition_delta,-100000);assert.equal(a.net_delta,-70000);
  assert.equal((await history()).totalStudentTuition,100000);
  await parent(db);const corrected=(await readParent()).attendance.find(row=>row.session_id===id(42));
  assert.equal(corrected.absence_reason,'excused');assert.equal(corrected.tuition_amount,0);
  await as(db);
  const b=await adjust(a.adjustment_id,null,807);assert.equal(b.tuition_delta,100000);
  assert.equal((await history()).totalStudentTuition,200000);
 }finally{await db.close();}
});

test('48 payouts use the closed balance, enforce request and receipt uniqueness and separate privileges',async()=>{
 const db=await ready();try{
  await verifyFixtureRosters(db);const pid=(await close(db)).period_id;
  const legacy=await value(db,"select period_id from billing_periods where label='Legacy'");
  await assert.rejects(()=>pay(db,legacy,100,70000,711),{code:'22023'});
  await assert.rejects(()=>pay(db,pid,'NaN',70000,712),{code:'22023'});
  const first=await pay(db,pid,20000,70000,713);
  assert.equal(first.balance,50000);assert.deepEqual(await pay(db,pid,20000,70000,713),first);
  await assert.rejects(()=>pay(db,pid,20000,50000,714,'TX-713'),{code:'23505'});
  await assert.rejects(()=>pay(db,pid,50001,50000,715),{code:'23514'});
  const race=await Promise.allSettled([pay(db,pid,30000,50000,716),pay(db,pid,30000,50000,717)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);assert.equal(race.find(r=>r.status==='rejected').reason.code,'40001');
  assert.equal((await value(db,"select billing_report(null,null,'New')")).payouts.length,2);
  await as(db,'tutor');await assert.rejects(()=>pay(db,pid,100,20000,718),{code:'42501'});
  await parent(db);await assert.rejects(()=>pay(db,pid,100,20000,719),{code:'42501'});
  await assert.rejects(()=>db.query('select * from csat_internal.tutor_payouts'),{code:'42501'});
 }finally{await db.close();}
});
const {isolatedPostgres,native}=require('./isolated-postgres.cjs');
test('48 PostgreSQL: two simultaneous payouts cannot spend the same remaining balance',native,()=>isolatedPostgres(async connect=>{
 const a=await ready(await connect()),b=await connect();await as(b);await verifyFixtureRosters(a);
 const pid=(await close(a)).period_id;
 const race=await Promise.allSettled([pay(a,pid,45000,70000,751),pay(b,pid,45000,70000,752)]);
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(race.find(r=>r.status==='rejected').reason.code,'40001');
 const duplicate=await Promise.all([pay(a,pid,25000,25000,753),pay(b,pid,25000,25000,753)]);
 assert.deepEqual(duplicate[0],duplicate[1]);assert.equal(duplicate[0].balance,0);
 const r=await value(a,"select billing_report(null,null,'New')");
 assert.equal(r.payouts.length,2);assert.equal(r.payouts.reduce((total,p)=>total+p.amount,0),70000);
}));
test('48 account removal preserves closed sessions, historical payout receipts and other students',async()=>{
 const db=await ready();try{
  await verifyFixtureRosters(db);
  const pid=(await close(db)).period_id;
  await pay(db,pid,20000,70000,780);
  await value(db,"select admin_start_account_removal('student',$1,'hard',$2,1)",[id(11),id(781)]);
  await value(db,"select admin_start_account_removal('tutor',$1,'hard',$2,null)",[id(20),id(782)]);
  const history=await value(db,"select billing_report(null,null,'New')");
  assert.equal(history.totalTutorSalary,70000);
  assert.equal(history.sessions[0].tutor_id,null);
  assert.equal(history.payouts[0].amount,20000);assert.equal(history.payouts[0].tutor_id,null);
  assert.equal(history.payments[0].student_id,id(10));
  await assert.rejects(()=>pay(db,pid,10000,50000,783),{code:'22023'});
 }finally{await db.close();}
});

test('52 payout dates and notes preserve old receipts and request identity',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});try{
  const dir=path.join(__dirname,'../migrations');
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')&&n>='20261109_39'&&n<'20261220_52').sort())await db.exec(fs.readFileSync(path.join(dir,name),'utf8'));
  await as(db);await verifyFixtureRosters(db);const pid=(await close(db)).period_id;
  const first=await pay(db,pid,20000,70000,821);
  await db.exec('reset role');await db.exec(fs.readFileSync(path.join(dir,'20261220_52_payout_details.sql'),'utf8'));await as(db);
  assert.deepEqual(await pay(db,pid,20000,70000,821),first);
  const record=(date,note,n=822)=>value(db,'select record_tutor_payout($1,$2,$3,$4,$5,$6,$7,$8)',[pid,id(20),30000,50000,'TX-822',id(n),date,note]);
  for(const [date,note] of [['9999-12-31','x'],['2024-01-01','x'.repeat(161)],[null,'x']])
   await assert.rejects(()=>record(date,note),{code:'22023'});
  const second=await record('2024-02-29',' Phiếu chi ');assert.equal(second.balance,20000);
  assert.deepEqual(await record('2024-02-29','Phiếu chi'),second);
  await assert.rejects(()=>record('2024-02-28','Phiếu chi'));
  await assert.rejects(()=>record('2024-02-29','Khác'));
  const {payouts}=await value(db,"select billing_report(null,null,'New')");
  assert.equal(payouts.length,2);
  const old=payouts.find(p=>p.payout_id===first.payout_id),current=payouts.find(p=>p.payout_id===second.payout_id);
  assert.equal(old.paid_on,null);assert.equal(old.note,null);
  assert.equal(current.paid_on,'2024-02-29');assert.equal(current.note,'Phiếu chi');
  await as(db,'tutor');await assert.rejects(()=>record('2024-02-29','Phiếu chi'),{code:'42501'});
 }finally{await db.close();}
});
