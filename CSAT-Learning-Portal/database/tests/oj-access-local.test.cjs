const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {portalDB,id,as}=require('./portal-upgrade-helper.cjs');
const {access}=require('../../scripts/local/oj-access.cjs');

test('OJ local • kiểm tra phân công, ghi danh, khóa, phân quyền và thử lại',async t=>{
 const db=await portalDB('20261109_38',undefined,{skipLegacyOJ:true});
 t.after(()=>db.close());
 await db.exec('reset role;truncate learning_history,csat_internal.curriculum_migration_snapshots,learning_records');
 const dir=path.join(__dirname,'../migrations');
 for(const f of fs.readdirSync(dir).filter(n=>n>='20261109_39'&&n.endsWith('.sql')).sort())
   await db.exec(fs.readFileSync(path.join(dir,f),'utf8'));
 await as(db,'tutor');
 await assert.rejects(db.query('select * from csat_internal.oj_bindings'),/permission denied/);
 await db.exec("reset role;update classes set start_date=current_date-3,end_date=current_date+10");
 const instance=id(999),actor=id(1),a=access(db,{instance},'https://127.0.0.1:19766');
 let revision=0,online=true,received;
 t.mock.method(global,'fetch',async(url,{body})=>{
   if(!online)throw Error('offline test');
   const data=JSON.parse(body);
   let reply;
   if(data.op==='status')reply={revision};
   if(data.op==='preview')reply={account:{id:Number(data.label),label:data.label,issue:''}};
   if(data.op==='sync'){
     assert.equal(data.revision,revision);received=data;
     reply={revision:++revision,warnings:[],history:[],result:Object.fromEntries(data.rows.map(r=>[r.owner,{
       id:r.id,label:String(r.id),issue:r.active?'':'inactive',grant:{id:r.id,revision:1}}]))};
   }
   return {ok:true,json:async()=>({data:reply,instance_id:instance,api_version:'csat-portal-v2'})};
 });
 await a.init(actor);
 const admin=(op,extra={})=>a.admin({op,...extra},actor);
 async function link(n,target){
   return admin('bind',{owner:id(n),id:target,label:String(target),issue:'',version:(await admin('read')).version,reason:'Thử'});
 }
 await link(30,1);await link(20,1);await link(21,2);await link(10,3);
 await assert.rejects(link(11,1),/hồ sơ khác/);
 const has=n=>received.edges.some(([o,p])=>o===id(30)&&p===id(n))&&received.rows.some(r=>r.owner===id(n)&&r.active);
 assert.ok(has(20)&&has(10)&&!has(21));
 await db.query("insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,current_date+1,'change','QA')",[id(30),id(21)]);
 await a.tick(true);
 assert.ok(has(20)&&!has(21));
 await db.query("insert into class_tutor_history(class_id,tutor_id,effective_from,source,reason) values($1,$2,current_date,'change','Bàn giao')",[id(30),id(21)]);
 await a.tick();
 assert.ok(!has(20)&&has(21));
 await db.query('update tutors set is_deleted=true where tutor_id=$1',[id(21)]);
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
 assert.equal((await db.query('select * from student_oj_accounts')).rows.length,0);
 online=true;
 await a.tick();
 assert.ok(!received.rows.some(r=>r.owner===id(10)));
 assert.ok(!(await admin('read')).pending);
});
