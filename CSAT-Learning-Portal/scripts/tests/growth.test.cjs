const {test}=require('node:test');
const assert=require('node:assert/strict');
const {attendanceLabels}=require('../../lib/attendance-labels.ts');
const {progressLabels}=require('../../lib/growth.ts');
const {trajectory,monthlyDates,monthlyActivity,learningSignals,parentAlerts,practiceAlerts}=require('../../lib/growth.ts');
const today='2026-12-21',ms=Date.parse(today),day=86400000;
const date=n=>new Date(ms-n*day).toISOString().slice(0,10);
const attempt=(age,id=1)=>({official:true,status:'available',problem_id:id,score:10,max_score:10,submitted_at:date(age)+'T02:00:00Z'});
const rows=(age,n,correct=n,help=0,difficulty=800)=>Array.from({length:n},(_,i)=>({
 problem_id:i+1,day:date(age+i%4),difficulty,solved:i<correct,tags:['A01'],wrong:i>=correct?2:0,help:i<help?'hint':'solo',seconds:120}));
const result=r=>learningSignals(today,r,[],[],{A01:'Vòng lặp'},false);
const goal=(marks=[4,5,6])=>({date:today,max:10,target:6,score:5.47,days:159,expired:false,weights:[],
 goal:{minutes:150,trials:marks.map((score,i)=>({score,date:date(18-i*7),comparable:true,minutes:150}))}});

test('Điểm danh bỏ buổi hủy, lịch sắp tới và không suy diễn khi thiếu dữ liệu',()=>{
 const row=(age,status,session_status='completed',absence_reason=null)=>({date:date(age),start_time:'18:00',status,session_status,absence_reason});
 const present=row(1,'attended'),missed=row(2,'absent'),unknown=row(0,null);
 const skip=[row(3,'absent','cancelled'),row(-1,null,'scheduled')];
 const labels=(...rows)=>attendanceLabels([...rows,...skip]).map(l=>l.text);
 assert.deepEqual(labels(unknown),[]);
 assert.deepEqual(labels(present,unknown),[]);
 assert.deepEqual(labels(row(3,'attended'),present),['Đi học đầy đủ']);
 assert.deepEqual(labels(missed,present),['Đã đi học lại sau buổi vắng']);
 assert.deepEqual(labels(missed,present,unknown),[]);
 assert.deepEqual(labels(missed,row(1,'absent','completed','unexcused')),['Vắng 2 buổi liên tiếp','Có buổi vắng không phép']);
 assert.deepEqual(labels(row(3,'absent','completed','excused')),['Nghỉ có phép']);
});
test('Nhãn tiến bộ cần dữ liệu tương đương, cùng lớp và cùng chủ đề',()=>{
 const topic={room:'A',code:'A01',solid:true};
 const topics=room=>[{topics:[{...topic,room,solid:false}]},{topics:[topic]}];
 const data={matched:[60,70],months:[{total:4,done:1,days:2},{total:5,done:2,days:4}]};
 assert.deepEqual(progressLabels(undefined,undefined,[]),[]);
 assert.deepEqual(progressLabels(topics('A'),data,[]).map(l=>l.text),[
   'Nắm vững thêm kiến thức','Tỉ lệ giải đúng tăng ở cùng độ khó','Tỉ lệ hoàn thành bài tập tăng']);
 assert.ok(!progressLabels(topics('B'),undefined,[]).some(l=>l.text.includes('thêm')));
 assert.deepEqual(progressLabels(undefined,{matched:null,months:[null,null]},[]),[]);
});
test('Chỉ gắn nhãn thi thử với ba mốc đủ mới, liên tiếp và tương đương',()=>{
 const exam=goal();
 assert.match(progressLabels(undefined,undefined,[exam])[0].text,/Điểm tăng liên tiếp/);
 assert.equal(progressLabels(undefined,undefined,[goal([6,5,4])])[0].tone,'watch');
 for(const f of [goal([4,5]),{...exam,expired:true},{...exam,weights:[{similarity:.45}]},{...exam,date:date(-20)}])
   assert.deepEqual(progressLabels(undefined,undefined,[f]),[]);
});

test('Đối chiếu tháng theo ngày Việt Nam, có năm nhuận và đổi năm',()=>{
 assert.equal(monthlyDates('2024-03-31')[0].end,'2024-02-29');
 assert.equal(monthlyDates('2027-01-02')[0].end,'2026-12-02');
 const at=Date.parse('2026-11-30T17:00:00Z');
 const work=[{start:at,due:at+day,tasks:[{state:'done',completed:at},{state:'retry'},{state:'pending'},{state:'exempt'}]}];
 const activity=monthlyActivity(today,[{...attempt(1),submitted_at:new Date(at).toISOString()},attempt(1),{...attempt(1,2),status:'pending'}],work,'2026-11-02');
 assert.equal(activity[0],null);
 assert.deepEqual(activity[1],{start:'2026-12-01',tried:1,days:2,solved:1,done:1,total:2});
});
test('Không dùng bài nộp muộn để nâng kết quả tháng trước',()=>{
 const [previous]=monthlyActivity(today,[],[{start:ms-33*day,due:ms-32*day,tasks:[{state:'done',completed:ms}]}],'2026-11-01');
 assert.equal(previous.done,0);assert.equal(previous.total,1);
});
test('Không so sánh khi mẫu nhỏ, chỉ một ngày, đang chấm hoặc lệch độ khó',()=>{
 const before=rows(30,10);
 for(const after of [rows(1,7),rows(1,10,1,0,1000),rows(1,10,1).map(r=>({...r,pending:true})),rows(1,10,1).map(r=>({...r,day:today}))]){
   assert.equal(result([...before,...after]).matched,null);
 }
});
test('Cảnh báo kết quả giảm trên bài tương đương, ẩn tăng trợ giúp trước khi duyệt',()=>{
 const {alerts,sensitive,matched}=result([...rows(30,10,9,1),...rows(1,10,4,6)]);
 assert.deepEqual(matched,[90,40]);assert.deepEqual(alerts.map(a=>a.kind),['results','topic']);
 assert.equal(sensitive[0].kind,'support');
 const warnings=sensitive.map(w=>({...w,id:'today',reason:'private'}));
 assert.deepEqual(parentAlerts(alerts,warnings,['old']),alerts);
 assert.deepEqual(parentAlerts(alerts,warnings,['today']),[...alerts,...sensitive]);
 assert.deepEqual(parentAlerts(alerts,warnings),alerts);
});
test('Thời gian làm tăng kèm điểm giảm cần gia sư xác nhận',()=>{
 const current=rows(1,10,6).map(r=>({...r,seconds:200}));
 assert.equal(result([...rows(30,10),...current]).sensitive[0].kind,'pace');
 assert.equal(result([...rows(30,10,6),...current]).sensitive.length,0);
});
test('Ngày luyện giảm, lỡ hạn, sát hạn và kỳ nghỉ',()=>{
 const attempts=[24,23,22,21,16,15,14,8,7,2].map(n=>attempt(n));
 const work=[1,7].map(n=>({start:ms-(n+2)*day,due:ms-n*day,tasks:[{state:'missing'},{state:'exempt'}]}));
 assert.deepEqual(practiceAlerts(today,work,attempts,false).map(a=>a.kind),['activity','deadline']);
 assert.equal(practiceAlerts(today,work,attempts,true).length,0);
 const onTime=work.map(w=>({...w,tasks:[{state:'done',first:w.due-1000,completed:w.due}]}));
 assert.equal(practiceAlerts(today,onTime,[],false)[0].kind,'rush');
});
test('Tách mốc đã chạm ở thi thử khỏi dự báo còn thiếu điểm',()=>{
 const t=trajectory(goal(),[]);
 assert.equal(t.gap,.53);assert.equal(t.needed,.03);assert.equal(t.observedGap,0);
 assert.equal(t.weeks,null);assert.equal(t.risk,false);assert.equal(t.status,'Thi thử đã chạm mốc');
});
test('Đối chiếu hạn theo tốc độ thận trọng và tính lại sau khi đổi kết quả',()=>{
 const slow={...goal([3,4,4.25]),days:14};
 assert.equal(trajectory(slow,[]).risk,true);
 const fresh=trajectory({...slow,...{goal:goal([3,4,5]).goal}},[]);
 assert.equal(fresh.weeks,1);assert.equal(fresh.risk,false);
 assert.equal(trajectory(goal([4,5,4.2]),[]).risk,true);
});
test('Ưu tiên chuỗi dự báo tuần đủ dài trên cùng phiên bản',()=>{
 const t=trajectory({...goal(),score:5.5},[4,5,5.5].map((score,i)=>({date:date(14-i*7),score})));
 assert.equal(t.source,'dự báo tuần');assert.equal(t.rate,.5);assert.equal(t.weeks,1);
});
test('Không ngoại suy khi thiếu điểm, đề quá khác, quá cũ, ngày trùng hay hết hạn',()=>{
 const f=goal();
 for(const g of [{...f,score:null},{...f,target:null},{...f,expired:true},{...f,weights:[{similarity:.1}]},
  {...f,date:'2027-01-21'},{...f,goal:{...f.goal,trials:f.goal.trials.map(x=>({...x,date:today}))}}]){
  assert.equal(trajectory(g,[]).rate,null);
 }
 assert.equal(trajectory({...f,target:11},[]).risk,true);
 assert.equal(trajectory({...f,days:0},[]).risk,true);
 assert.equal(trajectory({...f,score:6},[]).status,'Đã chạm mốc dự kiến');
});

test('So chuyên cần theo lớp, tách nghỉ có phép và học bù',()=>{
 const lessons=present=>Array.from({length:4},(_,i)=>({room:'A',id:String(i),status:i<present?'attended':'absent'}));
 const periods=[{lessons:lessons(1)},{lessons:lessons(2)}];
 const marked=lessons(2).map((r,i)=>({...r,session_id:r.id,session_status:'completed',date:date(i),start_time:'15:00'}));
 const labels=attendanceLabels(marked,periods,['2','3']).map(l=>l.text);
 assert.ok(labels.includes('Đã học bù đủ các buổi nghỉ'));
 assert.ok(labels.includes('Chuyên cần hơn cùng kỳ tháng trước'));
 assert.equal(attendanceLabels(marked,periods,['2']).some(l=>l.text.includes('học bù đủ')),false);
 periods[0].lessons[0].status=null;
 assert.equal(attendanceLabels(marked,periods).some(l=>l.text.includes('Chuyên cần')),false);
});
test('Hạn chưa tới, bài chờ chấm và miễn không làm giảm kết quả tháng',()=>{
 const batch={start:ms-day,due:ms+100,tasks:[{state:'missing'}]};
 const due={...batch,due:ms-100,tasks:[{state:'pending'},{state:'exempt'},{state:'done',completed:ms-200},{state:'done',completed:ms}]};
 const m=monthlyActivity(today,[],[batch,due],date(55),ms)[1];
 assert.equal(m.total,2);assert.equal(m.done,1);
});
test('Gộp điểm tăng và nguy cơ chậm khi cùng chuỗi, nhận ra phần mất điểm ở cả hai đề',()=>{
 const {repeatedLoss}=require('../../lib/exam-trials.ts');
 const f={...goal([4,4.1,4.2]),target:9,days:90};
 const label=progressLabels(undefined,undefined,[f])[0];
 assert.match(label.text,/cần tăng tốc/);assert.equal(label.tone,'watch');
 const trials=[1,2].map(i=>({date:date(i),comparable:true,paper:{groups:[{result:'wrong',topic:'A03',points:1},{result:'pass',topic:'A04',points:2}]}}));
 const weights=trials.map(t=>({date:t.date,similarity:.9}));
 assert.equal(repeatedLoss(trials,weights,6,5.5,10),'A03');
 assert.equal(repeatedLoss(trials,weights,6,4,10),undefined);
 trials[1].paper.groups[0].result='unknown';
 assert.equal(repeatedLoss(trials,weights,6,5.5,10),undefined);
});
