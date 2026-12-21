const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tests,check,models}=require('./review_benchmark.cjs');
const {generator}=require('./review_quality.cjs');
test('frozen monthly suite separates primary, extra, and repeat cases',()=>{
 assert.equal(Object.keys(models).length,3);
 assert.equal(tests.length,36);
 assert.equal(new Set(tests.map(r=>r.id)).size,36);
 assert.equal(tests.filter(r=>!r.seed&&r.id.startsWith('E')).length,8);
 for(const row of tests.filter(r=>r.seed)){
  const original=tests.find(r=>r.id===row.id.split('-')[0]);
  assert.deepEqual({...row,seed:undefined,id:original.id},{...original,seed:undefined});
 }
});
test('automatic review flags incomplete, unchanged or unsafe results, never gives credit for no draft',()=>{
 const input=tests.find(r=>r.id==='E02');
 assert.deepEqual(check({...input,text:input.notes}),['Trả lại nguyên văn']);
 assert.deepEqual(check({...input,text:input.notes.replace('Chưa rõ','Chưa biết')}),[]);
 assert.ok(check({...input,text:'Con có mặt 3/4 buổi.'}).length);
 assert.ok(check({...input,code:'unsafe'}).length);
 assert.ok(check({id:'L04',text:'Con làm đúng tất cả.'}).length);
 assert.deepEqual(check({id:'L04',code:'conflict'}),[]);
 assert.deepEqual(check({id:'L05',code:'insufficient'}),[]);
});
test('monthly engine sends only 17 of 32 main cases to private inference; repeated inputs reuse identical prompts',async t=>{
 const {monthReview}=await generator();
 const prev=process.env.CSAT_LOCAL_REVIEW_KEY;
 process.env.CSAT_LOCAL_REVIEW_KEY='synthetic-test';
 t.after(()=>{if(prev===undefined)delete process.env.CSAT_LOCAL_REVIEW_KEY;else process.env.CSAT_LOCAL_REVIEW_KEY=prev;});
 const prompts=new Map();
 let current;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.equal(url,'http://127.0.0.1:53668/month-model');
   assert.equal(options.redirect,'error');
   prompts.set(current.id,options.body);
   return Response.json({text:current.action==='suggest'?'1':current.notes});
 });
 for(current of tests){
   const res=await monthReview(current.action,current.notes,current.context);
   if(current.seed)assert.equal(prompts.get(current.id),prompts.get(current.id.split('-')[0]));
   if(!prompts.has(current.id)&&res.code)assert.ok(['conflict','insufficient'].includes(res.code));
 }
 assert.equal(prompts.size,21);
 assert.equal(tests.filter(r=>prompts.has(r.id)&&!r.seed&&r.action==='suggest').length,8);
 assert.equal(tests.filter(r=>prompts.has(r.id)&&!r.seed&&r.action!=='suggest').length,9);
});
