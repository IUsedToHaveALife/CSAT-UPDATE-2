const {test}=require('node:test');
const assert=require('node:assert/strict');
const {portalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');
const fs=require('node:fs'),path=require('node:path');

test('65 · two weeks, draft/manual protection, automatic return and parent scope',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 try{
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  const dir=path.join(__dirname,'../migrations');
  for(const f of fs.readdirSync(dir).filter(n=>n>='20261109_39'&&n<='20261223_66_z'&&n.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
  const call=(student=null,action='read',v=0,payload=null)=>value(db,'select tutor_publication($1,$2,$3,$4,$5)',[id(30),student?id(student):null,action,v,JSON.stringify(payload)]);
  const service=async()=>db.exec(`reset role;select set_config('request.jwt.claims','{"role":"service_role"}',false);set role service_role`);
  const job=(day,run=null)=>value(db,'select oj_weekly_targets($1,$2,$3)',[id(30),day,JSON.stringify(run)]);
  const ctx=day=>value(db,'select oj_weekly_targets($1,$2,null)',[id(30),day]);
  const ready={status:'ready',reason:'Đủ điều kiện',achievements:{[id(10)]:'solid'}};
  const run=async(day,decision=ready)=>{
    await service();
    const context=await ctx(day);
    assert.ok(context);
    await job(day,{context,decisions:{A03:decision,A04:ready}});
    assert.equal(await ctx(day),null);
  };
  await as(db,'tutor');
  await assert.rejects(ctx('2026-01-04'),{code:'42501'});
  const edit=async(ref,revision,target,origin,send=true)=>{
    const v=(await call()).version;
    await call(null,'draft',v,[{kind:'topic',ref,revision,origin,published:true,body:{taught:true,target}}]);
    if(send)await call(null,'publish',v+1);
  };
  await edit('A03',0,800,'auto');
  await edit('A04',0,1000,'manual');
  await run('2026-01-04');
  await as(db,'tutor');
  assert.deepEqual((await call()).manual,['A04']);
  assert.equal((await call()).entries[0].body.target,800);
  await run('2026-01-11');
  await as(db,'tutor');
  const first=(await call()).entries;
  assert.equal(first.find(t=>t.ref==='A03').body.target,1000);
  assert.equal(first.find(t=>t.ref==='A04').revision,1);
  assert.equal((await call(11)).entries.find(t=>t.ref==='A03').raised.achievement,null);
  await as(db);
  await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);
  await parent(db);await value(db,"select claim_parent_phone('0912345678')");
  const visible=await value(db,'select learning_progress_view($1,null)',[id(10)]);
  assert.equal(visible.entries.find(t=>t.ref==='A03').raised.achievement,'solid');
  await service();
  const stale=await ctx('2026-01-18');
  await as(db,'tutor');
  await edit('A04',1,1000,'auto');
  await edit('A03',2,1500,'manual',false);
  await service();
  await assert.rejects(job('2026-01-18',{context:stale,decisions:{}}),{code:'40001'});
  await run('2026-01-18');
  await run('2026-01-25');
  await as(db,'tutor');
  assert.deepEqual((await call()).manual,[]);
  const last=(await call()).entries;
  assert.equal(last.find(t=>t.ref==='A03').body.target,1000);
  assert.equal(last.find(t=>t.ref==='A04').body.target,1200);
  assert.equal((await call()).changes[0].body.target,1500);
 }finally{await db.close()}
});
