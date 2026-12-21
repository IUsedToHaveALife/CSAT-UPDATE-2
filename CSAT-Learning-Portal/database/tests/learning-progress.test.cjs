const { test } = require('node:test');
const assert = require('node:assert/strict');
const { portalDB, parent, as, id, value } = require('./portal-upgrade-helper.cjs');
const fs = require('node:fs');
const path = require('node:path');
const migration = fs.readFileSync(path.join(__dirname,'../migrations/20261220_49_learning_progress.sql'),'utf8');

test('progress scopes class, tutor, child, revision, publication, exam evidence and future schedule',async()=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 const save=(kind,ref,rev,show,body)=>value(db,'select record_learning_progress($1,$2,$3,$4,$5,$6,$7)',
   [id(30),kind==='topic'?null:id(10),kind,ref,rev,show,JSON.stringify(body)]);
 const read=(child=10,group=null)=>value(db,'select learning_progress_view($1,$2)',[id(child),group]);
 const topic={target:1200,taught:true}, mark={level:'solid',reason:'Tự viết được vòng lặp',topic_revision:1};
 const goal={school:'Trường thử nghiệm',exam:'Chuyên Tin',year:2027,version:'Đề A',source:'Đề minh họa',note:'Luyện điều kiện dừng',
   parts:[{code:'A01',target:1200,points:3},{code:'A02',target:1500,points:7}]};
 try {
   await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
   const dir=path.join(__dirname,'../migrations');
   for(const f of fs.readdirSync(dir).filter(n=>n>='20261109_39'&&n<'20261220_46'&&n.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
   await db.exec(migration);
   await db.query("update classes set end_date=current_date+90 where class_id=$1",[id(30)]);
   await db.query("insert into sessions(session_id,class_id,date,start_time,end_time,status) values($1,$2,current_date+1,'11:00','12:00','cancelled'),($3,$2,current_date+40,'10:00','11:00','scheduled')",[id(200),id(30),id(201)]);
   await db.query("insert into learning_records(class_id,kind,session_id,draft) values($1,'session',$2,$3)",[id(30),id(201),{title:'Nội bộ'}]);
   await as(db);await value(db,'select admin_save_parent(null,$1,$2,$3,true,null)',['Parent','0912345678',id(10)]);
   await as(db,'tutor');
   await assert.rejects(()=>db.query('select * from csat_internal.learning_progress'),{code:'42501'});
   await assert.rejects(()=>read(12,id(30)),{code:'42501'});
   assert.equal(await save('topic','A01',0,true,topic),1);
   await assert.rejects(()=>save('topic','A01',0,true,topic),{code:'40001'});
   await assert.rejects(()=>save('assessment','A01',0,true,{...mark,reason:' '}),{code:'22023'});
   await save('assessment','A01',0,false,mark);
   await save('exam',id(51),0,true,goal);
   await parent(db);await value(db,"select claim_parent_phone('0912345678')");
   await assert.rejects(()=>read(11),{code:'42501'});
   await assert.rejects(()=>read(10,id(30)),{code:'42501'});
   await assert.rejects(()=>save('topic','A01',1,false,topic),{code:'42501'});
   const first=await read();
   assert.equal(first.next_lesson.start_time,'10:00:00');assert.equal(first.next_lesson.title,null);
   assert.equal(first.entries.some(x=>x.kind==='assessment'),false);
   assert.equal(first.entries.find(x=>x.kind==='exam').body.credited,null);
   await as(db,'tutor');await save('assessment','A01',1,true,mark);
   assert.equal(await save('topic','A01',1,true,topic),1);
   await save('exam',id(51),1,true,goal);
   await assert.rejects(()=>save('exam',id(51),2,true,{...goal,year:2028}),{code:'22023'});
   assert.equal((await read(10,id(30))).entries.find(x=>x.kind==='assessment').history.length,2);
   await parent(db);const second=await read();
   const exam=second.entries.find(x=>x.kind==='exam');
   assert.equal(exam.body.credited,3);assert.equal(exam.body.unknown,7);assert.equal(exam.history.length,1);
   assert.equal(second.entries.find(x=>x.kind==='assessment').history,null);
   await as(db,'tutor');await save('topic','A01',1,false,topic);await save('exam',id(51),2,false,goal);
   await parent(db);assert.deepEqual((await read()).entries,[]);
   await as(db);await value(db,"select manage_class('change_tutor',$1,$2,$3)",[id(30),{new_tutor_id:id(21)},id(503)]);
   await as(db,'tutor');await assert.rejects(()=>read(10,id(30)),{code:'42501'});
 } finally {await db.close();}
});
