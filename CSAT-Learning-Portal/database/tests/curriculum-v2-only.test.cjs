const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value}=require('./portal-upgrade-helper.cjs');
const source=fs.readFileSync(path.join(__dirname,'../migrations/20261109_39_retire_curriculum_v1.sql'),'utf8');
test('39 retires only unreferenced V1; preserves V2, defaults, settings and immutable guard; A/B/AB/C use approved content',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});try{
  await db.exec('reset role');
  // Match the authorised fresh-start state, without deleting any shared people or money.
  await db.exec('truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  const before=(await db.query('select * from learning_templates where version=2 order by program')).rows;
  const defaults=await value(db,'select jsonb_agg(to_jsonb(d) order by program) from learning_defaults d');
  const settings=await value(db,'select to_jsonb(s) from parent_portal_settings s');
  await db.exec(source);
  assert.deepEqual((await db.query('select * from learning_templates order by program')).rows,before);
  for(const seed of require('../../lib/learning-curriculum-20260922.json'))assert.deepEqual(before.find(t=>t.program===seed.program).stages,seed.stages);
  assert.deepEqual(await value(db,'select jsonb_agg(to_jsonb(d) order by program) from learning_defaults d'),defaults);
  assert.deepEqual(await value(db,'select to_jsonb(s) from parent_portal_settings s'),settings);
  await assert.rejects(()=>db.query('delete from learning_templates where version=2'),{code:'23514'});
  await assert.rejects(()=>db.query("update learning_templates set title='Changed' where version=2"),{code:'23514'});
  await as(db);
  for(const [n,code,count] of [[900,'A',9],[901,'B',15],[902,'AB',24],[903,'C',19]]){
   const r=await value(db,'select create_class_with_learning($1,$2)',[{name:'V2 fixture '+code,program_code:code,tutor_id:id(20),csat_fee_per_session:0,start_date:'2026-01-01',end_date:'2026-12-31',students:[],sessions:[]},id(n)]);
   const body=await value(db,"select published from learning_records where class_id=$1 and kind='class'",[r.class_id]);
   const t=before.find(t=>t.template_id===body.template_id);assert.equal(t.version,2);
   const lessons=t.stages.filter(s=>s.part==='CD'||body.curriculum.parts.includes(s.part)).flatMap(s=>s.lessons);assert.equal(lessons.length,count);
  }
  await db.exec('reset role');await assert.rejects(()=>db.exec(source),/already applied/);await db.exec('rollback');
 }finally{await db.close();}
});
test('39 aborts atomically if even historical JSON still references V1',async()=>{
 const db=await portalDB('20261109_38');try{
  await db.exec('reset role');const tid=await value(db,"select template_id from learning_templates where program='basic' and version=1");
  const record=await value(db,"select record_id from learning_records where class_id=$1 and kind='class'",[id(30)]);
  await db.query("insert into learning_history(record_id,revision,body,was_published) values($1,10,$2,false)",[record,{template_id:tid}]);
  await assert.rejects(()=>db.exec(source),/V1 is still referenced/);await db.exec('rollback');
  assert.equal(await value(db,'select count(*)::int from learning_templates'),4);
  await assert.rejects(()=>db.query('delete from learning_templates where template_id=$1',[tid]),{code:'23514'});
 }finally{await db.close();}
});
