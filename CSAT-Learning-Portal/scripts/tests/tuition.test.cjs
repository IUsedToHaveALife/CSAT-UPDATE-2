const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tuitionMessages,feeState,feePeriod}=require('../../lib/tuition.ts');
const {fees}=require('../../lib/family-board.ts');
function account(student_id,balance,today='2026-12-21',due='2026-12-24'){
 return {student_id,name:'Con '+student_id,tuition:{today,events:[],
   invoices:[{payment_id:student_id,period:'Học kỳ',month:'2026-12',class_name:'Tin',amount:100000,balance,due,issued:'2026-12-16T10:00:00Z'}],
   provisional:[{month:'2026-12',amount:95000,unknown:1}]}};
}
test('Tách khoản dư, thiếu, tiền tạm tính, không chuyển dư giữa các con',()=>{
 const a=account('A',50000),b=account('B',-30000);
 assert.deepEqual(fees([a,b].map(x=>feePeriod(x,''))),{charged:200000,paid:180000,due:50000,credit:30000,estimate:190000,unknown:2});
 const next=feePeriod(a,'2027-01');
 assert.equal(next.older,50000);
 assert.equal(next.invoices.length,0);
 assert.equal(feePeriod(b,'2027-01').older,0);
});
test('Cùng hạn chỉ một thông báo, không thay đổi khi tải lại hay đảo thứ tự',()=>{
 const a=account('A',50000),b=account('B',100000);
 b.tuition.invoices[0].issued='2026-12-22T11:00:00Z';
 b.tuition.today=a.tuition.today='2026-12-22';
 const events=tuitionMessages([a,b]);
 assert.equal(events.length,1);
 assert.match(events[0].title,/150.000/);
 assert.equal(events[0].id,tuitionMessages([b,a])[0].id);
 assert.match(events[0].detail,/Con A.*Con B/);
});
test('Nhắc trước ba ngày, đến hạn, quá hạn và ngừng nhắc khi đủ tiền',()=>{
 const event=(d,v=90000,due='2026-12-24')=>tuitionMessages([account('A',v,'2026-12-'+d,due)])[0];
 assert.match(event(20).title,/Đã chốt/);
 assert.match(event(21).title,/Sắp đến hạn/);
 assert.equal(event(21).id,event(23).id);
 assert.match(event(24).title,/Đến hạn hôm nay/);
 assert.match(event(25).title,/Quá hạn/);
 assert.equal(event(25).id,event(26).id);
 assert.equal(event(25,0),undefined);
 assert.equal(event(25,-10000),undefined);
 assert.doesNotMatch(event(25,10000,null).title,/hạn/);
});
test('Không nhắc tạm tính, khoản đã thu và thông báo cũ',()=>{
 const a=account('A',0,'2027-02-01');
 assert.equal(tuitionMessages([a]).length,0);
 a.tuition.events.push({id:'1',payment_id:'A',at:'2027-01-31T18:20:00Z',amount:100000,kind:'receipt'});
 assert.match(tuitionMessages([a])[0].title,/Đã nhận/);
 a.tuition.invoices=[];
 assert.equal(tuitionMessages([a]).length,0);
});
test('Điểm danh, miễn, nghỉ, chờ đơn giá',()=>{
 assert.equal(feeState({status:null}),'Chờ điểm danh');
 assert.equal(feeState({status:'attended',amount:null}),'Chờ đơn giá');
 assert.match(feeState({status:'attended',fee:0,amount:0}),/miễn phí/);
 for(const billable of [true,false])assert.match(feeState({status:'absent',absence:'unexcused',billable}),billable?/tính phí theo lớp/:/không thu/);
});
