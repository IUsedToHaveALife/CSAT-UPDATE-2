const {test}=require('node:test');
const assert=require('node:assert/strict');
const {localPortalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');
test('86 · weekly reference, concurrency, family scope and session isolation',async()=>{
 const db=await localPortalDB();
 const week=(rev=null,slots=null,room=30)=>value(db,'select class_week($1,$2,$3)',[id(room),rev,slots===null?null:JSON.stringify(slots)]);
 const directory=(rooms=[30,31])=>value(db,'select admin_class_weeks($1::uuid[])',[rooms.map(n=>id(n))]);
 const sessions=()=>value(db,'select jsonb_agg(s order by session_id) from sessions s');
 const slot={dayOfWeek:2,start_time:'18:00',end_time:'20:00'};
 try{
  const before=await sessions();
  await as(db,'tutor');
  await assert.rejects(directory(),{code:'42501'});
  assert.deepEqual(await week(),{slots:null,revision:0});
  await assert.rejects(week(0,[],31),{code:'42501'});
  for(const bad of [[slot,slot],[{...slot,end_time:'18:00'}],[{}],[{...slot,dayOfWeek:7}],[{...slot,extra:'x'}],Array(22).fill(slot)])
   await assert.rejects(week(0,bad),{code:'22023'});
  const sun={...slot,dayOfWeek:0};
  await week(0,[sun,slot]);
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claims',$1,false)",[
    JSON.stringify({role:'authenticated',sub:id(3),app_metadata:{role:'tutor'}})
  ]);
  await db.exec('set role authenticated');
  await assert.rejects(week(),{code:'42501'});
  await assert.rejects(week(1,[]),{code:'42501'});
  await as(db);
  assert.deepEqual(await week(),{slots:[slot,sun],revision:1});
  await assert.rejects(week(0,[]),{code:'40001'});
  await value(db,"select admin_save_parent(null,'A','0912345678',$1,true,null)",[id(10)]);
  assert.deepEqual(await directory(),{[id(30)]:[slot,sun]});
  assert.deepEqual(await directory([31]),{});
  await parent(db);
  await assert.rejects(directory(),{code:'42501'});
  await value(db,"select claim_parent_phone('0912345678')");
  const family=room=>value(db,"select parent_class_portal($1,$2,'2026-06',0)",[id(10),id(room)]);
  assert.deepEqual((await family(30)).fixedWeek,[slot,sun]);
  await assert.rejects(family(31),{code:'42501'});
  await assert.rejects(week(),{code:'42501'});
  await assert.rejects(week(1,[]),{code:'42501'});
  await as(db);
  assert.deepEqual(await week(1,[]),{slots:[],revision:2});
  assert.deepEqual(await directory(),{[id(30)]:[]});
  await db.exec('reset role');
  assert.deepEqual(await sessions(),before);
 }finally{await db.close()}
});
