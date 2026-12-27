const {test}=require('node:test');
const assert=require('node:assert/strict');
const {scopeHomework}=require('../local/student-admin.cjs');
const {directoryRow}=require('../../features/students/components/studentModel.ts');
const {result}=require('../../features/classes/components/teachingModel.ts');
const {rollup}=require('../local/reports.cjs'),{quality,defaults}=require('../local/quality.cjs');
function fixture(){
const d={day:'2026-12-25', classes:[{id:'c',lead:'new',status:'active',name:'sample',org:90}],list:[{id:'s',name:'Sample',profile:1,status:'Đang học'}],sessions:[],terms:[],attendance:[],enrollments:[{student:'s',room:'c',start:'2026-12-01'}],tutors:[{id:'old'},{id:'new'}],reviews:[{room:'c',student:'s',status:'published',month:'2026-12',period:'month',tutor:'new'}],history:[],judge:{users:[1],problems:{101:[1,2],102:[3,4]},attempts:[]},other:[],rules:{all:defaults},cases:{},overrides:{},jobs:[],payments:[],lessons:[],reminders:[]};
for (const [i,tutor] of ['old','new'].entries()){
 const day='2026-12-'+(19+i);
 d.sessions.push({id:i+1,day,room:'c',tutor,over:true,status:'completed',roster:['s'],links:[],groups:[{contest_id:101+i,category:'homework'}]});
 d.attendance.push({session:i+1,day,room:'c',student:'s',status:'attended'});
}
 return d;
}
const alerts=d=>quality(d,'2026-12',d.rules,{}).map(a=>a.type);
const report=d=>rollup(d,{log:[],accounts:[],lessons:[]},'2026-12');
test('Analysis reuses report periods, verified class keys, eligible counts and payment owners',async()=>{
 const d=fixture();
 d.attendance[1].status='absent';
 d.judge.attempts=[{user:1,day:'2026-12-20',contest:101,problem:1,result:'AC'}];
 const book={day:d.day,accounts:[{id:'a',owner:'s'}],lessons:[],log:[{account:'a',cash:true,date:d.day,delta:30.25}]};
 const r=await require('../local/reports.cjs').reports({month:'2026-12',compare:'2026-11'},book,{handle:async()=>d});
 assert.deepEqual(r.samples,{attended:1,marks:2,solved:1,required:4});
 assert.deepEqual([r.cut,r.priorCut,r.metrics.attendance,r.metrics.homework,r.priorSamples.marks],['2026-12-25','2026-11-30',50,25,0]);
 assert.deepEqual(r.pupils[0].roomIds,['c']);
 assert.equal(r.cash[0].ownerId,'s');
 assert.deepEqual([r.teachers[0].reviewPairs,r.teachers[0].reviewed,r.rooms[0].marks],[1,0,2]);
 assert.equal(r.metrics.flow,30.25);
});
test('Monthly pace uses the cut date and only open alerts, including after resolution',()=>{
 const d=fixture();
 assert.equal(report(d).rooms[0].due,null);
 d.rules.all={...defaults,target:4};
 const issue=quality(d,'2026-12',d.rules,{}).find(a=>a.type==='progress');
 const r=report(d);
 assert.deepEqual([r.rooms[0].target,r.rooms[0].due,r.rooms[0].sessions,r.metrics.behind],[4,3,2,1]);
 d.cases[issue.key]={status:'done',alert:issue};
 assert.equal(report(d).metrics.behind,0);
 d.rules.all={...defaults,target:3};
 assert.equal(report(d).rooms[0].due,2);
 assert.equal(report(d).metrics.behind,0);
});
test('Tutor counts use identifiers and include only open work. Debts group positive balances by period',()=>{
 const d=fixture();
 d.tutors.forEach(t=>t.name='Trùng tên');
 d.sessions[0].missing=true;
 const accounts=[['A',12.33],['A',50.1],['A',-100],['B',7.01],['C',0]].map(([period,balance])=>
  ({period,amount:100,balance,month:'2026-12'}));
 accounts.push({...accounts[0],salary:true},{...accounts[0],month:'2026-11'});
 const r=rollup(d,{accounts,log:[],lessons:[]},'2026-12');
 assert.deepEqual(r.receivables,[{period:'A',balance:62.43},{period:'B',balance:7.01}]);
 assert.equal(r.metrics.debt,69.44);
 assert.equal(r.metrics.busy,2);
 assert.deepEqual(r.teachers.filter(t=>t.alerts.some(a=>a.type==='attendance')).map(t=>t.id),['old']);
 assert.equal(r.teachers[0].alerts.find(a=>a.type==='attendance').session,1);
});
test('Reporting counts one pupil with separate evidence per class and excludes resolved alerts',()=>{
 const d=fixture();
 d.classes.push({...d.classes[0],id:'second',name:'Other'});
 d.rules.all={...defaults,minimum:2,target:8};
 d.rules.second={...d.rules.all,attendance:85};
 d.sessions.push(...d.sessions.map(s=>({...s,id:s.id+10,room:'second'})));
 d.attendance.push(...d.attendance.map(a=>({...a,session:a.session+10,room:'second'})));
 d.attendance[0].status=d.attendance[2].status='absent';
 const low=quality(d,'2026-12',d.rules,{}).filter(a=>a.type==='low');
 d.cases[low[0].key]={status:'watch',alert:low[0],due:'2026-12-23'};
 const r=report(d);
 assert.equal(r.metrics.attention,1);
 assert.equal(r.progressCount,2);
 const labels=r.pupils[0].alerts.filter(a=>a.type==='low');
 assert.deepEqual(labels.map(a=>[a.room,a.overdue,a.threshold.attendance,a.sessions.map(s=>s.id)]),
   [['c',true,70,[1,2]],['second',false,85,[11,12]]]);
 d.cases[low[0].key].status='done';
 assert.deepEqual(report(d).pupils[0].alerts.filter(a=>a.type==='low').map(a=>a.room),['second']);
});
function apply(d,exempt,optional=[],targets={}){
 const batches=[{contests:[101,102],exempt,optional}];
 scopeHomework(d.sessions,d.judge.problems,[{room:'c',student:'s',batches}],targets);
}
function solve(d,problem,user=1){
 d.judge.attempts.push({day:'2026-12-21',user,contest:problem<=2?101:102,problem,result:'AC'});
}
test('Teacher handoff credits a monthly publication only to its author',()=>{
 const d=fixture();
 const scores=()=>report(d).teachers.map(t=>t.review);
 assert.deepEqual(scores(),[0,100]);
 d.reviews[0].tutor='old';
 assert.deepEqual(scores(),[100,0]);
 d.reviews[0].status='draft';
 assert.deepEqual(scores(),[0,0]);
});
test('Exemptions and optional exercises affect only the assigned pupil and room across reports and classes',()=>{
 const d=fixture();
 d.list.push({...d.list[0],id:'second',profile:2});
 d.judge.users.push(2);
 d.sessions.forEach(s=>s.roster.push('second'));
 for(const user of [1,2]){solve(d,1,user);solve(d,3,user);}
 apply(d,[2],[4]);
 assert.equal(directoryRow(d,d.list[0]).ratio,'100%');
 assert.equal(directoryRow(d,d.list[1]).ratio,'50%');
 assert.equal(result(d,d.sessions[0],'s','homework'),'1/1');
 assert.equal(result(d,d.sessions[0],'second','homework'),'1/2');
 d.list.pop();
 assert.equal(report(d).metrics.homework,100);
 const other=fixture();
 other.sessions[0].room='other';
 apply(other,[2],[4],{'c:2:homework:102':1});
 assert.equal(result(other,other.sessions[0],'s','homework'),'0/2');
 assert.equal(result(other,other.sessions[1],'s','homework'),'0/2');
});
test('Exempt submissions cannot mask missing work and fully exempt pupils receive no score or missing-work alert',()=>{
 const d=fixture();
 solve(d,2);solve(d,4);
 apply(d,[2,4]);
 assert.ok(alerts(d).includes('noWork'));
 assert.equal(report(d).metrics.homework,0);
 const free=fixture();
 apply(free,[1,2,3,4]);
 assert.equal(report(free).metrics.homework,null);
 assert.equal(directoryRow(free,free.list[0]).ratio,'—');
 assert.equal(result(free,free.sessions[0],'s','homework'),'—');
 assert.ok(!alerts(free).includes('noWork'));
 d.judge=null;
 assert.equal(report(d).metrics.homework,null);
 assert.equal(directoryRow(d,d.list[0]).ratio,'—');
});
test('Support alerts ignore negation but preserve a later request',()=>{
 const d=fixture();
 for(const [summary,want] of [['Con không còn cần hỗ trợ.',false],['CHƯA CẦN ĐƯỢC HỖ TRỢ',false],
  ['Con không cần kèm thêm.',false],['Con cần hỗ trợ.',true],['Không cần phụ đạo, nhưng cần hỗ trợ bài 3.',true]]){
  d.reviews[0].summary=summary;
  assert.equal(alerts(d).includes('support'),want,summary);
 }
});

test('OJ results become available together after account sync succeeds',()=>{
 const d=fixture(), p=d.list[0];
 solve(d,1);
 for(const change of [{pending:true},{pending:false,issue:'inactive'},{issue:undefined,profile:9}]){
  Object.assign(p,change);
  const row=directoryRow(d,p);
  assert.equal(row.available,false);
  assert.equal(row.ratio,'—');
  assert.deepEqual(row.attempts,[]);
  assert.equal(result(d,d.sessions[0],'s','homework'),'—');
  assert.equal(report(d).pupils[0].homework,null);
  assert.equal(report(d).metrics.homework,null);
 }
 p.profile=1;
 assert.equal(directoryRow(d,p).ratio,'25%');
 assert.equal(result(d,d.sessions[0],'s','homework'),'1/2');
 assert.equal(report(d).pupils[0].homework,25);
 d.judge.attempts=[];
 p.pending=true;
 assert.ok(!alerts(d).includes('noWork'));
 p.pending=false;
 assert.ok(alerts(d).includes('noWork'));
});

test('Only a new request or an updated request reopens a resolved support case',()=>{
 const d=fixture();
 const current=()=>quality(d,'2026-12',d.rules,{}).find(a=>a.type==='support');
 const first=d.reviews[0];
 Object.assign(first,{id:'review1',summary:'Con cần hỗ trợ bài 1',revision:'2026-12-19T15:00:00Z'});
 const a=current();
 d.cases[a.key]={status:'done',alert:a,stamp:'2026-12-20T00:00:00Z'};
 const count=()=>report(d).metrics.support;
 assert.equal(count(),0);
 const next={...first,id:'review2',period:'day',summary:'Con đã làm tốt.'};
 d.reviews.push(next);
 assert.equal(count(),0);
 next.summary='Con cần hỗ trợ bài 2.';
 assert.equal(count(),1);
 d.cases[a.key].alert=current();
 d.reviews.reverse();
 assert.equal(count(),0);
 next.revision='2026-12-22T15:00:00Z';
 next.summary='Con cần hỗ trợ bài 3.';
 assert.equal(count(),1);
});

test('Previously resolved support requests stay closed until another publication',()=>{
 const d=fixture();
 Object.assign(d.reviews[0],{id:'first',summary:'Con cần hỗ trợ bài 1',revision:'2026-12-19T15:00:00Z'});
 const a=quality(d,'2026-12',d.rules,{}).find(a=>a.type==='support');
 const old=require('node:crypto').createHash('sha256')
   .update(JSON.stringify([a.key,a.detail,a.tutor])).digest('hex').slice(0,24);
 d.cases[a.key]={status:'done',alert:{...a,fingerprint:old},stamp:'2026-12-20T00:00:00Z'};
 assert.equal(report(d).metrics.support,0);
 d.reviews.push({...d.reviews[0],id:'second',period:'day',revision:'2026-12-21T15:00:00Z'});
 assert.equal(report(d).metrics.support,1);
});

test('Tuition filters distinguish partial payments, refunds, full payments and empty histories',()=>{
 const d=fixture();
 const state=()=>directoryRow(d,d.list[0]).fees;
 assert.equal(state(),'Chưa có dữ liệu');
 const bill={student:'s',room:'c',period:'2026-12',amount:100000,balance:100000,status:'unpaid'};
 d.payments.push(bill);
 assert.equal(state(),'Chưa nộp');
 bill.balance=60000;
 assert.equal(state(),'Đã nộp một phần');
 bill.balance=0;
 bill.status='paid';
 assert.equal(state(),'Đã nộp');
 bill.balance=-20000;
 assert.equal(state(),'Dư cần hoàn');
 d.payments.push({...bill,amount:100000,balance:100000,status:'unpaid'});
 assert.equal(state(),'Đã nộp một phần');
 assert.equal(directoryRow(d,d.list[0]).balance,100000);
});

test('Upcoming closure alerts use the effective date, ignore cancelled or failed plans and keep the class deadline',()=>{
 const d=fixture(), c=d.classes[0];
 const ending=()=>quality(d,'2026-12',d.rules,{}).filter(a=>a.type==='ending');
 c.finish='2027-03-25';
 assert.equal(ending().length,0);
 c.stop={day:'2026-12-27'};
 assert.equal(ending().length,1);
 assert.match(ending()[0].detail,/2026-12-27/);
 assert.equal(report(d).metrics.ending,1);
 c.stop.error='Blocked';
 assert.equal(ending().length,0);
 delete c.stop;
 assert.equal(ending().length,0);
 c.finish='2026-12-29';
 assert.equal(ending().length,1);
});

test('Quality scopes counts before type, restores reopened alerts and orders open cases by due date',()=>{
 const {qualityList,defaults:filters,dueText}=require('../../features/classes/components/qualityModel.ts');
 const d=fixture();
 d.list[0].name='Đức Anh';
 const alert=(key,extra={})=>({key,group:'teacher',type:'attendance',fingerprint:key,room:'c',tutor:'new',day:d.day,level:'Vừa',...extra});
 d.alerts=[alert('normal',{type:'homework'}),alert('high',{level:'Cao'}),alert('now'),alert('later'),alert('old'),
  alert('closed'),alert('away',{room:'else'}),alert('student',{group:'student',student:'s',type:'absence'})];
 for(const [id,due] of [['now',25],['old',23],['later',27],['closed',20]]){
  d.cases[id]={alert:d.alerts.find(a=>a.key===id),status:id==='closed'?'done':'watch',due:'2026-12-'+due,owner:'admin'};
 }
 d.cases.past={alert:alert('past',{day:'2026-11-01'}),status:'watch',due:d.day,owner:'new'};
 const list=f=>qualityList(d,{...filters,month:'2026-12',mode:'teacher',room:'c',...f});
 assert.deepEqual(list().counts,{teacher:5,student:1,watch:4});
 assert.deepEqual(list().rows.map(a=>a.key),['old','now','high','normal','later']);
 assert.equal(list({type:'homework'}).rows.length,1);
 assert.equal(list({type:'homework'}).scoped.length,5);
 assert.equal(list().matrix.get('c/old').counts.attendance,undefined);
 assert.equal(list().matrix.get('c/new').counts.attendance,4);
 assert.equal(list({mode:'student',term:'duc anh'}).rows.length,1);
 assert.deepEqual(list({mode:'watch',state:'due',owner:'new'}).rows.map(a=>a.key),['past']);
 assert.equal(list({mode:'watch',state:'done'}).rows.length,1);
 assert.equal(list({mode:'watch',state:''}).rows.length,5);
 assert.equal(dueText(d.cases.old,d.day),'Quá hạn 2 ngày');
 d.cases.closed.alert={...d.cases.closed.alert,fingerprint:'updated'};
 assert.equal(list().counts.teacher,6);
});
test('Quality carries the exact evidence and agrees with report totals after a decision',()=>{
 const d=fixture();
 d.reviews[0].summary='Cần hỗ trợ thêm';
 d.reviews[0].id='review-1';
 const live=()=>quality(d,'2026-12',d.rules,{});
 const support=live().find(x=>x.type==='support');
 assert.deepEqual(support.reviewIds,['review-1']);
 assert.deepEqual(live().find(x=>x.type==='noWork').evidence,[1,2]);
 const total=()=>report(d).teachers.reduce((n,t)=>n+t.alerts.length,0);
 assert.equal(total(),live().length);
 d.cases[support.key]={alert:support,status:'done',stamp:'2026-12-25T07:00:00Z'};
 assert.equal(total(),live().length-1);
 d.reviews[0].revision='2026-12-25T10:00:00Z';
 assert.equal(total(),live().length);
});
