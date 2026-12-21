const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {as,id,value}=require('./accounting.test.cjs');
const {ready,queue}=require('./oj-links.test.cjs');
const {isolatedPostgres,native}=require('./isolated-postgres.cjs');
test('PostgreSQL: concurrent OJ links cannot claim one account twice; duplicate request is idempotent',native,()=>isolatedPostgres(async connect=>{
  const a=await connect();await ready(a);const b=await connect();await as(b);
  const duplicate=await Promise.all([queue(a,'student',10,0,{profile_id:7},100),queue(b,'student',10,0,{profile_id:7},100)]);
  assert.deepEqual(duplicate[0],duplicate[1]);
  await a.exec('reset role');assert.equal(await value(a,'select count(*)::int from oj_link_outbox'),1);await as(a);
  // Existing pending claim belongs to student 10. A second student cannot acquire it.
  await assert.rejects(()=>queue(b,'student',11,0,{profile_id:7},101),{code:'23505'});
  // Separate profiles racing to reserve a new organization: exactly one transaction wins.
  await a.exec('reset role');await a.query("insert into classes(class_id,tutor_id,name,start_date,end_date,csat_fee_per_session) select $1,tutor_id,'Other class',start_date,end_date,csat_fee_per_session from classes where class_id=$2",[id(31),id(30)]);await as(a);
  const race=await Promise.allSettled([queue(a,'class',30,0,{organization_id:3},102),queue(b,'class',31,0,{organization_id:3},103)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);assert.equal(race.find(r=>r.status==='rejected').reason.code,'23505');
}));
test('PostgreSQL: concurrent OJ session groups write one coherent set per revision',native,()=>isolatedPostgres(async connect=>{
 const {portalDB}=require('./portal-upgrade-helper.cjs');
 const a=await portalDB('20261109_38',await connect(),{skipLegacyOJ:true});
 await a.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
 const dir=path.join(__dirname,'../migrations');
 for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.sql')&&n>='20261109_39'&&n<'20261220_47').sort())await a.exec(fs.readFileSync(path.join(dir,name),'utf8'));
 const b=await connect();await as(a);await as(b,'tutor');
 const save=(db,n)=>value(db,'select oj_save_session_groups($1,$2,0,$3)',[id(41),[n],JSON.stringify([{contest_id:n,category:'homework'}])]);
 const race=await Promise.allSettled([save(a,1),save(b,2)]);
 assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(race.find(r=>r.status==='rejected').reason.code,'40001');
 const winner=race.findIndex(r=>r.status==='fulfilled')+1;
 const row=(await value(a,'select oj_grants_workspace($1)',[id(30)])).sessions.find(s=>s.session_id===id(41));
 assert.equal(row.revision,1);assert.deepEqual(row.contest_ids,[winner]);assert.deepEqual(row.contest_groups,[{contest_id:winner,category:'homework'}]);
}));
