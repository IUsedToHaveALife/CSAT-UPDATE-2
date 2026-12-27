const {test}=require('node:test');
const assert=require('node:assert/strict');
const {localPortalDB,id,as,value}=require('./portal-upgrade-helper.cjs');
const {access}=require('../../scripts/local/oj-access.cjs');

test('OJ local • kiểm tra phân công, ghi danh, khóa, phân quyền và thử lại',async t=>{
 const db=await localPortalDB();
 t.after(()=>db.close());
 await as(db,'tutor');
 await assert.rejects(db.query('select * from csat_internal.oj_bindings'),/permission denied/);
 await db.exec("reset role;set time zone 'Asia/Ho_Chi_Minh';update classes set start_date=current_date-3,end_date=current_date+10");
 const instance=id(999),actor=id(1),a=access(db,{instance},'https://127.0.0.1:19766');
 let revision=0,online=true,received;
 let differences=[["+",1,3,"members"],["+",1,1,"admins"]];
 t.mock.method(global,'fetch',async(url,{body})=>{
   if(!online)throw Error('offline test');
   const data=JSON.parse(body);
   let reply;
   if(data.op==='status')reply={revision};
   if(data.op==='inspect')reply={actual:[],issues:{},manual:[[1,55,'members']],changes:differences};
   if(data.op==='repair'){
     assert.equal(data.revision,revision);
     assert.deepEqual(data.expected,differences);
     assert.deepEqual(data.selected,[[1,3]]);
     reply={applied:[differences[0]]};
     differences=differences.slice(1);
   }
   if(data.op==='preview')reply={account:{id:Number(data.label),label:data.label,issue:''}};
   if(data.op==='batch')reply={accounts:data.labels.map(label=>({id:Number(label),label,issue:''}))};
   if(data.op==='create_org')reply={account:{id:42,label:data.label,issue:''}};
   if(data.op==='sync'){
     assert.equal(data.revision,revision);received=data;
     reply={revision:++revision,effective:[],warnings:[],history:[],result:Object.fromEntries(data.rows.map(r=>[r.owner,{
       id:r.id,label:String(r.id),issue:r.active?'':'inactive',grant:{id:r.id,revision:1}}]))};
   }
   return {ok:true,json:async()=>({data:reply,instance_id:instance,api_version:'csat-portal-v2'})};
 });
 await a.init(actor);
 const cold=await a.admin({op:'read'},actor);
 assert.equal(cold.pending,true);
 assert.equal(revision,0);
 assert.equal(cold.log.length,0);
 online=false;
 await a.tick();
 await a.tick();
 const retries=await db.query("select count(*)::int n from csat_internal.oj_access_log where event='retry'");
 assert.equal(retries.rows[0].n,1);
 online=true;
 await a.tick();
 const admin=(op,extra={})=>a.admin({op,...extra},actor);
 async function link(n,target){
   return admin('bind',{owner:id(n),id:target,label:String(target),issue:'',version:(await admin('read')).version,reason:'Thử'});
 }
 await link(30,1);await link(20,1);await link(21,2);await link(10,3);
 const audit=await admin('inspect');
 const request={version:audit.version,token:audit.token,selected:['1-3'],reason:'Bổ sung thành viên'};
 await assert.rejects(admin('repair',{...request,reason:' '}),/lý do/);
 await assert.rejects(admin('repair',{...request,selected:['1-55']}),/Chọn đúng/);
 await assert.rejects(admin('repair',{...request,selected:['1-3','1-3']}),/Chọn đúng/);
 await assert.rejects(admin('repair',{...request,classId:'unknown'}),/phạm vi/);
 // Even a valid pair from another organization must not slip into this class.
 differences.push(['-',2,55,'members']);
 const multi=await admin('inspect');
 await assert.rejects(admin('repair',{...request,token:multi.token,selected:['1-3','2-55'],classId:id(30)}),/Chọn đúng/);
 differences.pop();
 const repaired=await admin('repair',{...request,classId:id(30)});
 assert.deepEqual(repaired.applied,[['+',1,3,'members']]);
 assert.equal((await admin('inspect')).changes.length,1);
 await assert.rejects(admin('repair',request),/Quyền đã thay đổi/);
 const logs=(await admin('read')).log;
 assert.ok(logs.some(l=>l.event==='repair'&&l.actor===actor&&l.detail.reason===request.reason));
 assert.ok(logs.some(l=>l.event==='failed'&&l.detail.action==='repair'));
 await assert.rejects(link(11,1),/hồ sơ khác/);
 const params={kind:'student',entries:[{owner:id(11),label:'4'},{owner:id(10),label:'3'}],
   version:(await admin('read')).version,reason:'Kiểm tra lô'};
 const many=Array.from({length:100},()=>params.entries[0]);
 for(const entries of [[],[...many,many[0]]]) await assert.rejects(admin('checkBatch',{...params,entries}),/1–100/);
 assert.ok((await admin('checkBatch',{...params,entries:many})).results.every(x=>x.error==='Lặp mã hồ sơ'));
 assert.equal((await admin('checkBatch',{...params,entries:many.slice(0,1)})).results[0].error,'');
 const preview=await admin('checkBatch',params);
 assert.deepEqual(preview.results.map(x=>x.error),['','Đã liên kết đúng']);
 await assert.rejects(admin('applyBatch',{...params,token:'stale'}));
 const saved=await admin('applyBatch',{...params,token:preview.token});
 assert.equal(saved.rows.find(x=>x.owner===id(11)).id,4);
 await assert.rejects(admin('applyBatch',{...params,token:preview.token}));
 await admin('unlink',{owner:id(11),version:saved.version,reason:'Xong kiểm tra lô'});
 const has=n=>received.edges.some(([o,p])=>o===id(30)&&p===id(n))&&received.rows.some(r=>r.owner===id(n)&&r.active);
 assert.ok(has(20)&&has(10)&&!has(21));
 await db.query("insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,current_date+1,'change','QA')",[id(30),id(21)]);
 await a.tick(true);
 assert.ok(has(20)&&!has(21));
 await db.query("insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,current_date,'change','Bàn giao')",[id(30),id(21)]);
 await a.tick();
 assert.ok(!has(20)&&has(21));
 await db.query("update tutors set status='inactive' where tutor_id=$1",[id(21)]);
 await a.tick();
 assert.ok(!has(21));
 await db.query('update class_enrollments set left_on=current_date where student_id=$1',[id(10)]);
 await a.tick();
 assert.ok(!has(10));
 await db.exec("update classes set end_date=current_date-1");
 await a.tick();
 assert.equal(received.rows.find(r=>r.owner===id(30)).active,false);
 online=false;
 const response=await admin('unlink',{owner:id(10),reason:'Ngắt mạng',version:(await admin('read')).version});
 assert.ok(response.pending);
 assert.ok(response.log.some(x=>x.event==='retry'));
 await assert.rejects(admin('inspect'),/offline/);
 assert.equal((await db.query('select * from student_oj_accounts')).rows.length,0);
 online=true;
 await a.tick();
 assert.ok(!received.rows.some(r=>r.owner===id(10)));
 const recovered=await admin('read');
 assert.ok(!recovered.pending);
 assert.ok(recovered.log.some(x=>x.detail.state==='recovered'));
 await db.exec("update classes set end_date=current_date+10");
 await as(db);
 const date=(await db.query('select current_date::text d')).rows[0].d;
 const created=(await db.query("select create_class_with_learning($1,$2) as result",[JSON.stringify({
   name:'Lớp thử',program_code:'A1',program:'basic',class_type:'Thông thường',teaching_format:'group',
   start_date:date,end_date:date,tutor_id:id(20),csat_fee_per_session:30000,students:[],sessions:[{date,start_time:'06:00',end_time:'07:00'}]}),id(909)])).rows[0].result;
 const target=created.class_id;
 await a.schedule(target,{mode:'new',name:'Lớp thử',label:'qa-create'},actor,'Test');
 await a.tick(true);
 assert.equal((await admin('read')).rows.find(x=>x.owner===target).id,42);
 await assert.rejects(admin('transfer'),/không hợp lệ/);
 await assert.rejects(admin('cancelTransfer'),/không hợp lệ/);
 await db.exec('reset role');
 await require('../../scripts/local/class-settings.cjs').settings({db,as,value});
 const service=await require('../../scripts/local/student-admin.cjs').students({
   db,as,value,actor,access:a,save:async()=>{},excluded:new Set(),cfg:{instance}
 });
 const student=id(11);
 const source=(await service.snapshot()).enrollments.find(e=>e.room===id(30)&&e.student===student&&!e.finish).id;
 const v=await service.handle({op:'preview',input:{kind:'transfer',source,target,student,fee:100000,date,reason:'Chuyển lớp thử'}});
 await service.handle({op:'change',input:v.clean,confirm:v.token});
 await a.tick(true);
 assert.ok(received.edges.some(([o,p])=>o===target&&p===id(11)));
 assert.ok(!received.edges.some(([o,p])=>o===id(30)&&p===id(11)));
});
