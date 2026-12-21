const {test}=require('node:test'),assert=require('node:assert/strict');
const {fees,calendarRows,shiftMonth,homeworkSummary,homeworkLabel}=require('../../lib/family-board.ts');

test('family balances do not offset child credits or count provisional charges twice',()=>{
 const totals=fees([{invoices:[{amount:140000,balance:40000}],provisional:[{amount:'80000',unknown:0}]},
   {invoices:[{amount:'90000',balance:'-20000'}],provisional:[{amount:null,unknown:2}]}]);
 assert.deepEqual(totals,{charged:230000,paid:210000,credit:20000,due:40000,estimate:80000,unknown:2});
});
test('keep simultaneous sibling lessons and shift months across year boundaries',()=>{
 const shared={date:'2026-12-01',start:'07:30',id:'A'};
 const rows=calendarRows([{name:'A',lessons:[{...shared,start:'19:30'},shared]},{name:'B',lessons:[shared]}]);
 assert.deepEqual(rows.map(r=>r.student),['A','B','A']);
 assert.equal(shiftMonth('2026-12',1),'2027-01');
 assert.equal(shiftMonth('2027-01',-1),'2026-12');
});
test('only unfinished confirmed homework gets alerts, including recent overdue work',()=>{
 const now=Date.parse('2026-12-21T08:00:00Z');
 const batch=(key,states,due=now+3600000)=>({key,start:now-1000,due,tasks:states.map(state=>({state}))});
 const summary=homeworkSummary([batch('active',['done','exempt','missing','unknown','pending','retry']),
   batch('late',['missing'],now-1),batch('old',['missing'],now-31*86400000),
   {...batch('future',['retry']),start:now+30},batch('fixed',['done'])],now);
 assert.deepEqual(summary.reminders.map(x=>[x.batch,x.overdue,x.missed]),[['active',false,[3,6]],['late',true,[1]]]);
 assert.equal(summary.left,2);
 assert.equal(homeworkLabel(summary.left,summary.retry),'1 bài chưa nộp · 1 bài cần sửa');
 assert.equal(homeworkLabel(1,1),'1 bài cần sửa');
 assert.equal(homeworkLabel(1,0),'1 bài chưa nộp');
 assert.equal(summary.uncertain,true);
 assert.equal(homeworkSummary([batch('fixed',['done','exempt'])],now).reminders.length,0);
});

test('calendar weeks always begin Monday and cross dates in Vietnam correctly',()=>{
 const {weekOf}=require('../../lib/family-board.ts');
 assert.deepEqual(weekOf('2027-01-03'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 assert.equal(weekOf('2024-03-01')[3],'2024-02-29');
});
