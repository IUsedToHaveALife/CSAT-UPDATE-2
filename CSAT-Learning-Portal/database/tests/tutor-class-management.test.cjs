const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {portalDB,as,id,value,parent}=require('./portal-upgrade-helper.cjs');
async function ready(existing, last='99999999_99'){
 const db=await portalDB('20261109_38',existing,{skipLegacyOJ:true});
 await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
 for(const name of fs.readdirSync(path.join(__dirname,'../migrations')).filter(n=>n.endsWith('.sql')&&n>='20261109_39'&&n.slice(0,11)<=last).sort())await db.exec(fs.readFileSync(path.join(__dirname,'../migrations',name),'utf8'));
 await as(db);return db;
}
const student={name:'New fixture student',parent_name:'Fixture parent',parent_number:'0912345678'};
const create=(db,n=901,data=student,fee=100000,cid=id(30))=>value(db,'select tutor_create_class_student($1,$2,$3,$4)',[cid,data,fee,id(n)]);
const extend=(db,n=920,cid=id(30),extra={})=>value(db,"select manage_class('extend',$1,$2,$3)",[cid,{start_date:'2027-01-01',end_date:'2027-01-31',schedule_configs:[{dayOfWeek:1,start_time:'18:00',end_time:'19:00'}],...extra},id(n)]);

test('Before 81: 42 creates a student/contact/enrollment atomically, retries once and exposes no global roster',async()=>{
 const db=await ready(undefined,'20270106_80');try{
  await value(db,'select admin_save_student(null,$1,null)',[{name:'Unrelated fixture student'}]);
  await as(db,'tutor');const before=await value(db,'select count(*)::int from students');
  const result=await create(db);assert.deepEqual(await create(db),result);
  assert.equal(await value(db,'select count(*)::int from students'),before+1);
  assert.equal(await value(db,'select count(*)::int from class_students where class_id=$1 and student_id=$2',[id(30),result.student_id]),1);
  assert.equal(Number(await value(db,'select tuition_fee_per_session from class_students_current where class_id=$1 and student_id=$2',[id(30),result.student_id])),100000);
  assert.equal(await value(db,"select count(*)::int from students where name='Unrelated fixture student'"),0);
  await assert.rejects(()=>create(db,901,{...student,name:'Different payload'}),{code:'23505'});
  await assert.rejects(()=>create(db,902,{...student,name:'Duplicate parent'}),{code:'23505'});
  assert.equal(await value(db,'select count(*)::int from students'),before+1,'Parent conflict rolls back the new profile');
  for(const data of [{...student,student_id:id(10)},{...student,status:'Đã nghỉ'},{name:'x'}, {...student,is_deleted:false}])await assert.rejects(()=>create(db,903,data),{code:'22023'});
  for(const fee of ['NaN','Infinity','-Infinity',-1,0.001,100000000])await assert.rejects(()=>create(db,904,{name:'Invalid fee'},fee),{code:'22023'});
  await assert.rejects(()=>value(db,'select admin_save_student($1,$2,1)',[id(10),{name:'Forbidden update'}]),{code:'42501'});
  await assert.rejects(()=>value(db,'select csat_internal.save_student_profile(null,$1,null)',[{name:'Bypass'}]),{code:'42501'});
  await assert.rejects(()=>db.query("insert into students(name) values('Direct write')"),{code:'42501'});
  await as(db);assert.equal(await value(db,'select count(*)::int from parent_student_links where student_id=$1',[result.student_id]),1);
  assert.ok(await value(db,"select count(*)::int from business_audit_events where entity_table='students' and actor_id=$1",[id(2)]));
  const stored=await value(db,'select to_jsonb(s) from students s where student_id=$1',[result.student_id]);
  const updated=await value(db,'select admin_save_student($1,$2,$3)',[result.student_id,{name:'Admin edit preserved'},stored.revision]);assert.equal(updated.name,'Admin edit preserved');
 }finally{await db.close();}
});

test('Before 81: 42 denies foreign, inactive, banned and reassigned tutors including replay; parent/admin cannot use tutor creation',async()=>{
 const db=await ready(undefined,'20270106_80');try{
  const foreign=await value(db,'select create_class_with_learning($1,$2)',[{name:'Other tutor class',program_code:'A2',class_type:'Kèm riêng',tutor_id:id(21),csat_fee_per_session:0,start_date:'2026-01-01',end_date:'2027-12-31',students:[],sessions:[]},id(910)]);
  await assert.rejects(()=>create(db),{code:'42501'});
  await as(db,'tutor');await assert.rejects(()=>create(db,911,student,0,foreign.class_id),{code:'42501'});
  await assert.rejects(()=>extend(db,912,foreign.class_id),{code:'42501'});
  await assert.rejects(()=>value(db,"select class_course($1,jsonb_build_object('action','configure','code','A1','revision',1,'type','Thông thường','reason','Fixture reason'))",[foreign.class_id]),{code:'42501'});
  await create(db);await extend(db);
  await as(db);await value(db,"select manage_class('change_tutor',$1,$2,$3)",[id(30),{new_tutor_id:id(21)},id(913)]);
  await as(db,'tutor');await assert.rejects(()=>create(db),{code:'42501'});await assert.rejects(()=>extend(db),{code:'42501'});
  await assert.rejects(()=>value(db,"select class_course($1,jsonb_build_object('action','configure','code','A1','revision',1,'type','Thông thường','reason','Fixture reason'))",[id(30)]),{code:'42501'});
  await parent(db);await assert.rejects(()=>create(db),{code:'42501'});
  await db.exec('reset role');await db.query('update auth.users set banned_until=now()+interval \'1 day\' where id=$1',[id(2)]);await as(db,'tutor');
  await assert.rejects(()=>create(db),{code:'42501'});
 }finally{await db.close();}
});

test('42 renewal preserves snapshots and rolls back conflicts; classification retains revision and separate E',async()=>{
 const db=await ready();try{
  const before=await value(db,'select jsonb_agg(to_jsonb(s) order by session_id) from sessions s');
  await as(db,'tutor');const result=await extend(db);assert.deepEqual(await extend(db),result);
  assert.equal(result.affected_sessions,4);assert.equal(await value(db,'select end_date::text from classes where class_id=$1',[id(30)]),'2027-01-31');
  await assert.rejects(()=>extend(db,921),{code:'23505'});
  await assert.rejects(()=>extend(db,922,id(30),{end_date:'2028-01-31'}),{code:'22023'});
  await assert.rejects(()=>extend(db,923,id(30),{schedule_configs:[]}),{code:'22023'});
  const set=()=>value(db,"select class_course($1,$2)",[id(30),{action:'configure',revision:1,code:'A1B',type:'Chủ lực',reason:'Fixture classification'}]);
  await assert.rejects(value(db,"select admin_set_class_program($1,'ABC',1,'Legacy classification')",[id(30)]),{code:'42501'});
  for(const action of ['enroll','update_student_fee','update_csat_fee','change_tutor','rename_class','set_status'])await assert.rejects(()=>value(db,'select manage_class($1,$2,$3,$4)',[action,id(30),{},id(925)]),{code:'42501'});
  await as(db);assert.deepEqual(await value(db,"select jsonb_agg(to_jsonb(s) order by session_id) from sessions s where date<'2027-01-01'"),before);
  assert.equal((await set()).revision,2);await assert.rejects(set,{code:'40001'});
  assert.equal(await value(db,"select count(*)::int from class_program_history where class_id=$1 and actor_id=$2 and new_code='A1B'",[id(30),id(1)]),1);
  const k=await value(db,'select create_class_with_learning($1,$2)',[{name:'Sourced K',program_code:'A2',class_type:'Kèm riêng',tutor_id:id(20),csat_fee_per_session:0,start_date:'2026-01-01',end_date:'2027-12-31',students:[],sessions:[]},id(930)]);
  await assert.rejects(()=>value(db,"select class_course($1,jsonb_build_object('action','configure','code','E','revision',1,'type','Chủ lực','reason','Keep E separate'))",[k.class_id]),{code:'22023'});
 }finally{await db.close();}
});
test('63 tutors can save lesson notes only, Portal course editing retired', async () => {
 const db=await ready();
 try {
  const body={goal:'',focus_tags:[],next_step:'',stage_index:null,title:'Test',content:'Notes',continuation:'',program:null,format:null,template_id:null};
  const save=(kind,student,session,draft=body,revision=0)=>value(db,
   'select save_learning_record($1,$2,$3,$4,$5,$6,false)',[id(30),kind,student,session,revision,draft]);
  await as(db,'tutor');
  for (const args of [['class',null,null],['student',id(10),null],['session',null,id(41),{...body,program:'basic'}],
    ['session',null,id(41),{...body,curriculum:{}}],['session',null,id(99)]])
   await assert.rejects(()=>save(...args),{code:'42501'});
  const saved=await save('session',null,id(41));
  assert.equal(saved.draft.content,'Notes');
  await assert.rejects(()=>save('session',null,id(41)),{code:'40001'});
  await as(db);
  assert.equal((await save('student',id(10),null,{...body,goal:'Goal'})).draft.goal,'Goal');
  await assert.rejects(save('class',null,null,{...body,program:'custom',format:'group'}),{code:'22023'});
 } finally {await db.close();}
});
module.exports={ready,create,extend};
