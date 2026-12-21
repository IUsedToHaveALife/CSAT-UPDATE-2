const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value,parent}=require('./portal-upgrade-helper.cjs');
const migration=n=>fs.readFileSync(path.join(__dirname,'../migrations',n),'utf8');
async function ready(){const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');for(const name of ['20261109_39_retire_curriculum_v1.sql','20261109_40_class_curriculum_composition.sql','20261109_41_separate_e_curriculum.sql'])await db.exec(migration(name));await as(db);return db;}
const create=(db,code,n,extra={})=>value(db,'select create_class_with_learning($1,$2)',[{name:'Composition fixture '+code,program_code:code,tutor_id:id(20),csat_fee_per_session:0,start_date:'2026-01-01',end_date:'2026-12-31',students:[],sessions:[],...extra},id(n)]);
const record=(db,cid)=>value(db,"select to_jsonb(r) from learning_records r where class_id=$1 and kind='class'",[cid]);
test('40 combines A/B/C V2 in source order without altering source templates; E stays separate; K allows selected or own content',async()=>{
 const db=await ready();try{
  const before=await value(db,'select jsonb_agg(to_jsonb(t) order by program) from learning_templates t');
  for(const [code,n,count] of [['AC',910,28],['BC',911,34],['ABC',912,43]]){
   const c=await create(db,code,n),r=await record(db,c.class_id);assert.ok(r.published);
   assert.equal(r.published.template_id,null);assert.equal(r.published.source_snapshot.stages.flatMap(s=>s.lessons).length,count);
   assert.ok(r.published.source_snapshot.sources.every(s=>s.version===2));
   assert.deepEqual(await create(db,code,n),c);
  }
  const k=await create(db,'K',913,{source_parts:['C','A']}),kr=await record(db,k.class_id);
  await assert.rejects(()=>value(db,"select admin_set_class_program($1,'E',1,'Fixture classification')",[k.class_id]),{code:'22023'});
  assert.deepEqual(kr.published.source_parts,['A','C']);assert.equal(kr.published.source_snapshot.stages.flatMap(s=>s.lessons).length,28);
  const own=await create(db,'K',914),ownRecord=await record(db,own.class_id);assert.equal(ownRecord.draft.source_snapshot,undefined);assert.equal(ownRecord.published,null);
  assert.equal(await value(db,"select admin_set_class_program($1,'E',1,'Fixture classification')",[own.class_id]),2);
  const e=await create(db,'E',915),er=await record(db,e.class_id);assert.ok(er.published);assert.equal(er.published.source_snapshot,undefined);
  await assert.rejects(()=>create(db,'E',916,{source_parts:['C']}),{code:'22023'});
  await assert.rejects(()=>create(db,'PREVOI',917),{code:'22023'});
  await assert.rejects(()=>create(db,'K',918,{source_parts:['E']}),{code:'22023'});
  assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(t) order by program) from learning_templates t'),before);
 }finally{await db.close();}
});
test('40 retains pinned snapshots, denies forged/foreign sources and stale revision; parents receive published composition only',async()=>{
 const db=await ready();try{
  const c=await create(db,'K',920,{source_parts:['A','C'],students:[{student_id:id(10),tuition_fee_per_session:0}]}),r=await record(db,c.class_id);
  await as(db,'tutor');
  const forged={...r.draft,goal:'Draft only',source_snapshot:{...r.draft.source_snapshot,stages:[]}};
  const save=(body,revision,publish=false)=>value(db,"select save_learning_record($1,'class',null,null,$2,$3,$4)",[c.class_id,revision,body,publish]);
  const updated=await save(forged,r.revision);assert.deepEqual(updated.draft.source_snapshot,r.draft.source_snapshot);assert.notEqual(updated.published.goal,'Draft only');
  await assert.rejects(()=>save(r.draft,r.revision,true),{code:'40001'});
  await assert.rejects(()=>save({...r.draft,source_parts:['A','A']},updated.revision),{code:'22023'});
  await assert.rejects(()=>save({...r.draft,source_parts:['E']},updated.revision),{code:'22023'});
  await as(db);await value(db,"select admin_save_parent(null,'Fixture parent','0912345678',$1,true,null)",[id(10)]);await parent(db);await value(db,"select claim_parent_phone('0912345678')");
  const portal=await value(db,'select parent_portal()'),plan=portal.plans.find(p=>p.class_id===c.class_id);
  assert.deepEqual(plan.template,r.published.source_snapshot);assert.equal(plan.body.goal,r.published.goal);
  await assert.rejects(()=>save(r.draft,updated.revision),{code:'42501'});
 }finally{await db.close();}
});
