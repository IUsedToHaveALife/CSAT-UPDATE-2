const {test}=require('node:test'),assert=require('node:assert/strict');
const {dueJobs}=require('./family.cjs');
const start='2026-12-20';
const time=t=>Date.parse(start+'T'+t+':00+07:00');
const run=(t,done={})=>dueJobs(t,start,done);
test('22:00 in Vietnam, retry after failures, no duplicate close',()=>{
 assert.deepEqual(run(time('21:59')),[]);
 assert.deepEqual(run(time('22:00')),[{date:start,phase:'close'}]);
 assert.deepEqual(run(time('22:01')),[{date:start,phase:'close'}]);
 assert.deepEqual(run(time('22:02'),{[start]:'close'}),[]);
});
test('00:15 revises preceding date, covers 22:01 and 23:59, no missing jobs after boot',()=>{
 const t=time('23:59')+16*60000;
 assert.deepEqual(run(t-1,{[start]:'close'}),[]);
 assert.deepEqual(run(t,{[start]:'close'}),[{date:start,phase:'review'}]);
 assert.deepEqual(run(t,{[start]:'review'}),[]);
 assert.deepEqual(run(t+86400000),[{date:start,phase:'review'},{date:'2026-12-21',phase:'review'}]);
});

test('worker stays signed in as the synthetic parent and renews an expired session',t=>{
 const {sessions}=require('./portal-sessions.cjs');
 const auth=sessions('', 'http://127.0.0.1:3126',{parent:{id:'fixture'}});
 const now=Date.now();
 t.mock.method(Date,'now',()=>now);
 const cookie=auth.parentCookie();
 assert.equal(auth.resolve({headers:{cookie}}).role,'parent');
 assert.equal(auth.parentCookie(),cookie);
 Date.now.mock.mockImplementation(()=>now+8*3600000);
 assert.notEqual(auth.parentCookie(),cookie);
 assert.equal(auth.resolve({headers:{cookie}}),undefined);
});
