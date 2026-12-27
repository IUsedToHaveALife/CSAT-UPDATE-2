const {test}=require('node:test'),assert=require('node:assert/strict');
const {localPortalDB,as,id,value,parent}=require('./portal-upgrade-helper.cjs');
test('Course catalog, type, scope, permissions and rollover',async()=>{
 const db=await localPortalDB();
 try{
 await as(db);
 const call=(cid,action='read',input={})=>value(db,'select class_course($1,$2)',[cid,{action,...input}]);
 const create=(code,n)=>value(db,'select create_class_with_learning($1,$2)',[{name:'Course '+code,class_type:'Kèm riêng',program_code:code,tutor_id:id(20),csat_fee_per_session:0,start_date:'2026-01-01',end_date:'2027-12-31',students:[],sessions:[]},id(n)]);
 const catalog=code=>value(db,'select admin_program_catalog($1)',[code]);
 await assert.rejects(catalog('AB'),{code:'22023'});
 await as(db,'tutor');
 await assert.rejects(catalog('A1'),{code:'42501'});
 await parent(db);
 await assert.rejects(catalog('C'),{code:'42501'});
 await as(db);
 let n=700;
 for(const [code,count] of Object.entries({A1:25,A2:42,B:60,C:71,A1B:85,A2B:102,BC:131})){
  const sample=await catalog(code);
  assert.equal(sample.lessons.length,count);
  assert.equal(sample.version,1);
  assert.ok(sample.lessons.every(x=>x.classwork && x.homework));
  if(code==='A2B'){
   assert.deepEqual(sample.modules,['A2','B']);
   assert.equal(sample.lessons[41].number,42);
   assert.equal(sample.lessons[42].module,'B');
   assert.equal(sample.lessons[42].number,1);
  }
  const {class_id:cid}=await create(code,++n);
  assert.equal((await create(code,n)).class_id,cid);
  const row=await call(cid);
  assert.equal(row.count,count);assert.equal(row.type,'Kèm riêng');assert.equal(row.code,code);
  if(code==='A1'||code==='A2')assert.equal(row.topics.length,9);
  if(code==='A2B'){
   const stats=await value(db,'select course_progress($1,$2)',[cid,{action:'read'}]);
   assert.equal(stats.items.length,102);
   assert.equal(stats.items[42].module,'B');
   const promoted=await call(cid,'next',{code:'C',type:row.type,revision:row.revision,reason:'Học sinh chuyển sớm'});
   assert.equal(promoted.history[0].stats.percent,0);
   assert.equal(promoted.history[0].stats.n,102);
   assert.equal(promoted.count,71);
  }
  if(code!=='BC')continue;
  assert(!row.topics.includes('A01'));assert(row.topics.includes('D07'));
  const attrs={type:'Chủ lực',reason:'Đổi loại lớp'};
  const changed=await call(cid,'type',{revision:row.revision,...attrs});
  assert.equal(changed.id,row.id);assert.equal(changed.type,attrs.type);
  await as(db,'tutor');
  const scoped=await call(cid,'scope',{revision:changed.revision,topics:[...row.topics,'A03']});
  assert((await call(cid)).topics.includes('A03'));
  await assert.rejects(call(cid,'scope',{revision:changed.revision,topics:[]}),/vừa thay đổi/);
  await assert.rejects(call(cid,'scope',{revision:scoped.revision,topics:['Z99']}),/không hợp lệ/);
  const next={...attrs,revision:scoped.revision,code:'C'};
  await assert.rejects(call(cid,'next',next),/quản trị/);
  await as(db);
  const fresh=await call(cid,'next',next);
  assert.equal(await value(db,"select count(*)::int from learning_records where class_id=$1 and kind='class'",[cid]),0);
  assert.notEqual(fresh.id,row.id);assert.equal(fresh.history.length,1);
  assert(fresh.history[0].topics.includes('A03'));assert(!fresh.topics.includes('A03'));
  await parent(db);await assert.rejects(call(cid),/phụ trách/);
  await as(db);
 }
 const legacy=id(30);
 const before=await call(legacy);
 assert.equal(before.id,null);
 const cfg={type:'Thông thường',reason:'Xác nhận dữ liệu cũ',revision:before.revision,code:'B'};
 const preview=await call(legacy,'preview',cfg);
 assert.equal(preview.count,60);assert.equal((await call(legacy)).id,null);
 const active=await call(legacy,'configure',cfg);
 await value(db,"select admin_save_parent(null,'A','0912345678',$1,true,null)",[id(10)]);
 await as(db,'tutor');
 const input={student:id(10),topics:['A01'],revision:active.revision};
 await assert.rejects(call(legacy,'save_baseline',{...input,student:id(19)}),/không thuộc lớp/);
 await assert.rejects(call(legacy,'save_baseline',{...input,topics:['B01']}),/không hợp lệ/);
 const baseline=await call(legacy,'save_baseline',input);
 assert.deepEqual(baseline.selected,['A01']);assert.equal(baseline.options.length,9);
 await value(db,"select record_learning_progress($1,null,'topic','B01',0,true,$2)",[legacy,{target:800,taught:true}]);
 await value(db,"select record_learning_progress($1,$2,'assessment','B01',0,true,$3)",[legacy,id(10),{topic_revision:1,level:'solid',mark:80,reason:'Đã nắm nội dung kiểm tra'}]);
 const scope=await call(legacy,'scope',{topics:[...active.topics,'A03'],revision:baseline.revision});
 const fixed=await call(legacy,'configure',{...cfg,code:'BC',revision:scope.revision});
 assert(fixed.topics.includes('A03'));assert(fixed.topics.includes('D07'));
 await as(db);
 const end=await call(legacy,'next',{...cfg,code:'C',revision:fixed.revision});
 assert.deepEqual(end.history[0].taught,['B01']);
 await parent(db);await value(db,"select claim_parent_phone('0912345678')");
 const family=await value(db,'select parent_courses($1)',[id(10)]);
 assert.equal(family.length,2);assert.equal(family[1].marks.B01,'solid');assert.equal(family[0].marks,null);
 assert.deepEqual(family[1].baseline,['A01']);assert.deepEqual(family[1].taught,['B01']);
 await assert.rejects(value(db,'select parent_courses($1)',[id(11)]),/quyền xem/);
 await as(db);
 await assert.rejects(value(db,"select admin_learning_settings('default','{}')"),{code:'22023'});
 await assert.rejects(value(db,"select admin_create_learning_template('basic','x','x','[]')"),{code:'42501'});
 await assert.rejects(create('ABC',++n),/hợp lệ/);
 }finally{await db.close()}
});
