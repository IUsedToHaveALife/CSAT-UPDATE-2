const {test}=require('node:test'),assert=require('node:assert/strict');
const {studyReport}=require('../../lib/study-report.ts');
const now=Date.parse('2026-12-22T21:00:00+07:00');
function fixture(){
 const room={room:'a',name:'A',course:'A2',today:'2026-12-22',lessons:[]},contests=[];
 for(const month of ['11','12'])for(let i=0;i<4;i++){
   const date='2026-'+month+'-'+(11+i),due=Date.parse(date+'T10:00:00+07:00');
   room.lessons.push({id:date,date,present:true,everyone:true});
   contests.push({room:'a',sessionId:date,date,id:contests.length+1,category:'classwork',start:due-3600000,due,
    cohort:'1,2,3,4,5',rank:month==='11'?4:2,classSize:5,tasks:[{max:1,score:1,tries:1},{max:1,score:0,tries:0,optional:true}]});
 }
 return {room,contests,report:(partial=false)=>studyReport(room,contests,now,partial)};
}
test('Chỉ một lần mỗi contest, đủ độ phủ và cùng nhóm',()=>{
 const {contests,report}=fixture();
 contests.push(contests[6]);
 assert.equal(report().quick[0].code,'good');
 assert.match(report().changes[0],/4,0 lên 2,0/);
 assert(!JSON.stringify(report()).includes('1,2,3,4,5'));
 contests[4].rank=null;
 assert.match(report().numbers.at(-1).values[1],/3\/4/);
 contests[5].pending=true;
 assert.equal(report().changes.length,0);
 assert.equal(report(true).quick.length,0);
});
test('Đổi nhóm, đổi khóa, thiếu hạng, lớp một em',()=>{
 const {room,contests,report}=fixture();
 for(const c of contests.slice(4)){c.cohort='1,2,3,4,5,6';c.classSize=6}
 assert.match(report().changes[0],/tương đối/);
 room.course=null;assert.equal(report().changes.length,0);room.course='A2';
 for(const c of contests.slice(4))c.cohort='1,2,7,8,9,10';
 assert.equal(report().changes.length,0);
 for(const c of contests){c.cohort='1';c.rank=1;c.classSize=1}
 assert.equal(report().numbers.length,4);
});
test('Không cảnh báo từ một buổi, loại nghỉ học và giữ tối đa hai ý',()=>{
 const {room,contests,report}=fixture();
 room.lessons[4].distracted=true;
 assert.equal(report().quick[0].code,'good');
 room.lessons[5].distracted=true;
 assert.equal(report().quick[0].code,'focus');
 for(const c of contests.slice(4))c.tasks[0].score=0;
 assert.deepEqual(report().quick.map(x=>x.code),['low','focus']);
 room.lessons[6].present=room.lessons[7].present=false;
 assert.deepEqual(report().quick.map(x=>x.code),['absence','focus']);
 assert.match(report().changes[0],/Chuyên cần/);
});
test('BTVN đủ 4 đợt, đúng khung thời gian, loại bài phụ, không lặp trấn an',()=>{
 const {contests,report}=fixture();
 const hw=contests.slice(4).map(c=>({...c,category:'homework',start:c.due-3*86400000,tasks:[{max:1,score:1,tries:1,first:c.due-500}]}));
 contests.push(...hw);
 assert.deepEqual(report().quick.map(x=>x.code),['rush']);
 hw[0].tasks=[];hw[1].tasks=[];assert.equal(report().quick.length,0);
 hw[0].tasks=hw[1].tasks=[{max:1,score:0,tries:0}];
 assert.deepEqual(report().quick.map(x=>x.code),['missing']);
 hw[0].due=now+100;assert.equal(report().quick.length,0);
});

test('Hạng lớp nhỏ chỉ dùng khi được OJ cấp và đủ thành viên có mặt',()=>{
 const {room,contests,report}=fixture();
 for(const c of contests){c.cohort='1,2';c.studyRank=c.rank===4?2:1;delete c.rank;delete c.classSize}
 assert.match(report().changes[0],/2,0 lên 1,0/);
 room.lessons[4].everyone=room.lessons[5].everyone=false;
 assert.equal(report().changes.length,0);
});
test('Tháng ngắn và tháng đã kết thúc, không gộp buổi chờ chấm vào mẫu',()=>{
 const {room,contests,report}=fixture();
 room.today='2027-03-30';
 assert.deepEqual(report().windows,[['2027-02-01','2027-02-28'],['2027-03-01','2027-03-28']]);
 room.today='2027-02-28';
 assert.deepEqual(report().windows,[['2027-01-01','2027-01-31'],['2027-02-01','2027-02-28']]);
 room.today='2026-12-22';
 contests.push({...contests.at(-1),id:100,pending:true});
 assert.equal(report().quick.length,0);
});

const {examples,studyExample}=require('../../lib/study-examples.ts');
function example(i){
 const {room,contests,now}=studyExample(i);
 const current=contests.filter(c=>c.date.startsWith('2026-12'));
 const report=(partial=false)=>studyReport(room,contests,now,partial);
 return {room,current,report,codes:()=>report().quick.map(t=>t.code)};
}

test('Hồ sơ minh họa dùng cùng bộ quy tắc, có căn cứ và gợi ý riêng cho cả 26 nhãn',()=>{
 const expected=['independent','absence missing','low retry','rush','focus','first early',
   'first spread','independent','first early','good','','first spread','missing','partial',
   'gaps','blank','uneven','stuck','homeworkErrors','clustered','solution','hints','independent',
   'repaired','first','first leading','first early','first spread','first homeRepair','steady',
   'near','first','hints','tutor'];
 assert.equal(expected.length,examples.length);
 const labels=new Set();
 examples.forEach(([name],i)=>{
   const {quick,changes,directions}=example(i).report();
   assert.equal(quick.map(t=>t.code).join(' '),expected[i],name);
   assert.ok(quick.length<=2&&changes.length<=2);
   assert.equal(changes.length,directions.length);
   assert.ok(new Set(quick.map(t=>t.tone)).size<=1);
   for(const tag of quick){
     assert.ok(tag.title&&tag.tip&&/\d/.test(tag.proof));
     if(tag.tone==='watch')assert.doesNotMatch(tag.tip,/yên tâm|phát huy/);
     labels.add(tag.tag);
   }
 });
 assert.equal(labels.size,26);
});

test('Phân biệt chiều thay đổi của hạng, nộp sát hạn, tự giải, sửa lỗi và tỷ lệ giải đúng',()=>{
 for(const i of [0,5,6,22,23,24,28,31])assert.equal(example(i).report().directions.at(-1),true);
 for(const i of [1,2,3,11,17,18,32])assert.equal(example(i).report().directions.at(-1),false);
 for(const i of [7,8,9,10])assert.deepEqual(example(i).report().changes,[]);
 const {room,current,report}=example(31);
 assert.match(report().changes[0],/sát hạn/);
 for(const c of current.filter(c=>c.category==='homework'))c.tasks[0].tries=0;
 assert.doesNotMatch(report().changes.join(' '),/sát hạn/);
 room.course=null;
 assert.deepEqual(report().changes,[]);
});

test('Một buổi nhiều contest, ghi nhận trùng và bài chờ chấm không tạo đủ mẫu',()=>{
 const {room,current,report,codes}=example(17);
 const work=current.filter(c=>c.category==='classwork');
 for(const c of work.slice(3))c.sessionId=work[0].sessionId;
 assert.ok(!codes().includes('stuck'));
 room.lessons.at(-1).distracted=true;
 room.lessons.push(room.lessons.at(-1));
 assert.ok(!codes().includes('focus'));
 assert.deepEqual(report(true).quick,[]);
 const sample=example(13);
 for(const c of sample.current.filter(c=>c.category==='homework'))c.pending=true;
 assert.deepEqual(sample.codes(),[]);
});

test('Không suy cách làm khi thiếu ghi nhận, cần bốn buổi có độ phủ từ 75%',()=>{
 const {current,codes,report}=example(22);
 const tasks=current.filter(c=>c.category==='classwork').map(c=>c.tasks);
 for(const list of tasks)delete list[3].solo;
 for(const list of tasks.slice(0,2))delete list[2].solo;
 assert.ok(codes().includes('independent'));
 delete tasks[2][2].solo;
 assert.ok(!codes().includes('independent'));
 assert.deepEqual(report().changes,[]);
});

test('Cùng hạn chỉ là một đợt, thiếu mốc nộp không suy thời điểm làm bài',()=>{
 const sample=example(19);
 const hw=sample.current.filter(c=>c.category==='homework');
 for(const c of hw)c.due=hw[0].due;
 assert.ok(!sample.codes().includes('clustered'));
 for(const [i,tag] of [[3,'rush'],[19,'clustered'],[26,'early'],[27,'spread']]){
   const {current,codes}=example(i);
   for(const c of current.filter(c=>c.category==='homework')){
     delete c.tasks[0].finished;
     delete c.tasks[0].first;
   }
   assert.ok(!codes().includes(tag));
 }
});

test('Đạt số bài yêu cầu ở từng contest, không phạt bài còn lại và không bù chéo',()=>{
 const {current,report,codes}=example(13);
 for(const c of current)c.minimum=2;
 assert.ok(!codes().includes('partial'));
 assert.equal(report().numbers[3].values[1],'100%');
 for(const c of current.filter(c=>c.category==='classwork'))for(const task of c.tasks.slice(2)){task.score=0;task.tries=0}
 assert.equal(report().numbers[2].values[1],'100%');
});

test('Chỉ tính bài và ngày có lượt chấm chính thức thuộc đúng lớp',()=>{
 const {room,contests}=fixture();
 const submit=(c,d,score=1)=>({problem_id:42,contest_id:c,score,max_score:1,
   submitted_at:'2026-12-'+d+'T01:00:00Z',official:true,status:'available'});
 const other={...contests[4],id:90,room:'b'};
 for(const c of [...contests,other])c.tasks[0].id=42;
 const attempts=[submit(5,11,0),submit(5,11,0),submit(90,12),submit(null,13),{...submit(5,14),status:'pending'}];
 const metrics=(r)=>studyReport(r,[...contests,other],now,false,attempts).classMetrics.map(m=>m.values[1]);
 assert.deepEqual(metrics(room),['—','1','0/1']);
 assert.deepEqual(metrics({...room,room:'b'}),['—','1','1/1']);
 attempts.push(submit(5,15));
 assert.deepEqual(metrics(room),['—','2','1/1']);
});
