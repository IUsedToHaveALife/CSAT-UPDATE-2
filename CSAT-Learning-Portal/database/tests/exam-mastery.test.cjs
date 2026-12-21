const {test}=require('node:test'),assert=require('node:assert/strict');
const {portalDB,parent,as,id,value}=require('./portal-upgrade-helper.cjs');
const fs=require('node:fs'),path=require('node:path');
test('50 retains old exam versions, validates tutor mark and all prerequisites, ignores client scores and unpublished marks',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 const save=(kind,ref,rev,pub,body)=>value(db,'select record_learning_progress($1,$2,$3,$4,$5,$6,$7)',
  [id(30),kind==='topic'?null:id(10),kind,ref,rev,pub,JSON.stringify(body)]);
 const read=async cid=>(await value(db,'select learning_progress_view($1,$2)',[id(10),cid])).entries;
 const topic={target:1200,taught:true},mark={topic_revision:1,level:'solid',reason:'Làm được bài chuẩn'};
 const legacy={school:'Trường mẫu',exam:'Thi chuyên',year:2027,version:'1',source:'Đề mẫu',note:'Ôn mảng',parts:[{code:'A01',target:1200,points:2}]};
 const exam={...legacy,format:'specialized',due:'2027-04-01',cutoff:36,weight:2,other:23,benchmark:'Mẫu',rules:'Đề 2027',credited:999,
  parts:[...legacy.parts,{code:'A01',requires:['A02'],target:1200,points:3},{code:'A02',target:1500,points:3},{code:'',target:800,points:2}]};
 const migrate=async name=>db.exec(fs.readFileSync(path.join(__dirname,'../migrations',name),'utf8'));
 try{
  await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
  for(const name of fs.readdirSync(path.join(__dirname,'../migrations')).filter(n=>n>='20261109_39'&&n<'20261220_46'&&n.endsWith('.sql')).sort())await migrate(name);
  await migrate('20261220_49_learning_progress.sql');
  await as(db);await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);
  await save('topic','A01',0,true,topic);await save('assessment','A01',0,true,mark);
  await save('exam',id(81),0,true,legacy);
  await db.exec('reset role');await migrate('20261220_50_exam_mastery.sql');await as(db,'tutor');
  await save('exam',id(81),1,true,legacy);
  await save('topic','A02',0,true,topic);
  await assert.rejects(()=>save('topic','A02',1,true,{...topic,position:100}),{code:'22023'});
  assert.equal(await save('topic','A01',1,true,{...topic,position:2}),1);
  assert.equal(await save('topic','A02',1,true,{...topic,position:1}),1);
  const positions=(await read(id(30))).filter(t=>t.kind==='topic');
  assert.deepEqual(positions.map(t=>t.ref),['A02','A01']);
  assert.equal(positions[0].body.position,1);
  for(const bad of [{mark:49},{mark:'0'},{mark:null},{mark:0,reason:' '}]){
   await assert.rejects(()=>save('assessment','A02',0,true,{...mark,level:null,...bad}),{code:'22023'});
  }
  await save('assessment','A02',0,false,{...mark,level:null,mark:0});
  await save('exam',id(82),0,true,exam);
  await parent(db);await value(db,"select claim_parent_phone('0912345678')");
  await assert.rejects(()=>save('exam',id(82),1,true,exam),{code:'42501'});
  const first=await read(null);
  assert.equal(first.filter(t=>t.kind==='assessment').length,1);
  const one=first.find(t=>t.ref===id(82)).body;
  assert.equal(one.credited,2);assert.equal(one.total,10);assert.equal(one.unknown,8);
  await as(db,'tutor');await save('assessment','A02',1,true,{...mark,mark:80,level:'growing'});
  await save('exam',id(82),1,true,{...exam,other:24});
  const second=await read(id(30)),two=second.find(t=>t.ref===id(82)).body;
  assert.equal(two.credited,2);assert.equal(two.unknown,5);assert.equal(two.mastered,1);assert.equal(two.requirements,4);
  assert.deepEqual(two.checks.map(x=>x.status),['ready','practice','unknown','unknown']);
  assert.deepEqual(second.find(t=>t.ref==='A02'&&t.kind==='assessment').history.map(h=>h.mark),[80,0]);
  for(const invalid of [{format:'competition'},{rules:''},{weight:0},{parts:[{...legacy.parts[0],requires:['A01']}]}])
   await assert.rejects(()=>save('exam',id(83),0,true,{...exam,...invalid}),{code:'22023'});
  await assert.rejects(()=>save('exam',id(82),2,true,{...exam,cutoff:39}),{code:'22023'});
  await save('assessment','A02',2,true,{...mark,mark:100});await save('exam',id(82),2,true,exam);
  await parent(db);const final=(await read(null)).find(t=>t.ref===id(82));
  assert.equal(final.body.credited,5);assert.equal(final.history.length,1);
  const library=(action,ref=null)=>value(db,'select learning_exam_library($1,$2,$3,$4)',[id(30),id(10),action,ref]);
  await assert.rejects(()=>library('list'),{code:'42501'});
  await as(db,'tutor');
  await assert.rejects(()=>library('global',id(82)),{code:'42501'});
  const template=(await library('share',id(82))).items[0];
  for(const key of ['note','other','due','credited','checks','unknown','mastered'])assert.equal(template.body[key],undefined);
  const linked={...exam,library_id:template.id};
  await assert.rejects(()=>save('exam',id(89),0,true,{...linked,weight:3}),{code:'22023'});
  await save('exam',id(89),0,true,linked);
  await parent(db);assert((await read(null)).some(t=>t.ref===id(89)));
  await as(db,'tutor');await library('retire',template.id);
  await assert.rejects(()=>save('exam',id(89),1,true,linked),{code:'22023'});
  await parent(db);assert(!(await read(null)).some(t=>t.ref===id(89)));
 }finally{await db.close();}
});
