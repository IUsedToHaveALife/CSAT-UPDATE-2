const {test}=require('node:test'),assert=require('node:assert/strict');
const {facts,evaluate,chooseLabels,parentCard}=require('../../lib/contest-feedback.ts');
const now=Date.parse('2026-12-20T12:00:00Z'),day=86400000;
let seq=0;
function contest(n=10,opts={},skill={}){
 return {key:'x',name:'Thử',id:++seq,category:'classwork',room:'r',date:'2026-12-19',
   start:now-4*day,due:now-day,away:false,pending:false,threshold:60,hidden:[],
   tasks:Array.from({length:10},(_,i)=>({id:i,level:800,topics:['A03'],max:100,tries:1,score:i<n?100:0,
    correct:+(i<n),wrong:+(i>=n),first:now-4*day+1000,finished:i<n?now-3*day:undefined,seconds:100,
    median:200,faster:.95,rate:.2,solo:'solo',opened:true,returned:true,...skill})),...opts};
}
const samples=new Map();
function add(ids,c,past=[]){
 past=past.map((x,i)=>{
   const shift=(i+1)*day;
   return {...x,start:x.start-shift,due:x.due-shift,tasks:x.tasks.map(t=>({...t,
     first:t.first==null?undefined:t.first-shift,finished:t.finished==null?undefined:t.finished-shift}))};
 });
 for(const id of ids)samples.set(id,{c,past})}
const ranked=(rank=1,extra={})=>contest(10,{rank,cohort:'same',classSize:10,average:65,...extra});
add([1,4,7,8,9,11,13,14,15,21,23,25,26,28,34,35],ranked(),[ranked(2),ranked(2)]);
add([7],ranked(),[ranked(5)]);
add([2],ranked(2));add([3,5],ranked(4,{average:98}));add([6],contest(3,{rank:9,classSize:10,average:60}));
add([10,51,58],contest(),[4,5,6,7].map(n=>contest(n)));
add([12],contest(10,{}, {faster:.76}));const earlier=contest(10,{},{seconds:135});earlier.tasks.forEach(t=>t.id+=10);add([16],contest(),[earlier]);
add([17],contest(10,{},{median:50,faster:0}));const slow=contest();slow.tasks[0].seconds=1500;add([18],slow);
const skip=contest(7);skip.tasks[0].level=1500;skip.tasks[0].seconds=1500;
skip.tasks.slice(-3).forEach(t=>{t.tries=0;t.first=undefined});add([19,38],skip);
add([20],contest(5,{},{first:now-day-1000}));add([22],contest(8));add([24,27,30],contest(4));
add([29,33],contest(8,{},{level:1200}));add([31,32],contest(10,{},{tries:6,wrong:5}));
const bonus=contest();bonus.tasks[0].optional=true;add([36],bonus);
add([37],contest(0,{},{tries:0}));add([39],contest(6,{},{solo:'tutor'}));
const extra=contest(7);extra.tasks.slice(-3).forEach(t=>{t.tries=0;t.level=1500});add([40],extra);
const hw={category:'homework'},home=()=>contest(10,hw);
add([41,42,43,45],home(),[home(),home()]);add([44],{...bonus,...hw});
add([46,47],contest(0,{...hw,due:now+1000},{tries:0,first:undefined}));
add([48],contest(0,hw,{tries:0,first:undefined}));add([49],contest(5,{...hw,due:now+day}));
const late=()=>contest(8,hw,{first:now-day-100,finished:now-day-50});add([50],late(),[late(),late()]);
add([52],contest(6),[contest(5)]);add([53,59],contest(),[contest(),contest()]);
add([54],contest(9,{prediction:70}));add([55],contest(7,{prediction:70}));
add([56,57],contest(2,{prediction:70}),[contest(5),contest(8)]);add([60],contest(3),[contest(4),contest(5)]);
add([61,62,63],contest(9));
const part=contest(8);part.tasks[9].score=50;add([64],part);
const fixed=contest(8);fixed.tasks[0].wrong=1;fixed.tasks[0].tries=2;add([65],fixed);
add([66,71],contest(9),[contest(8),contest(7)]);
const mixed=contest(9);mixed.tasks[0].level=1200;add([67],mixed);
add([68],contest(8,hw));
add([69],contest(10,hw,{finished:now-1000}));
add([70],contest(),[skipOne()]);
function skipOne(){const c=contest(8);c.tasks[9].tries=0;return c}
const days=home();days.tasks[1].first=now-3*day;add([72],days);
const priorEasy=contest(9,{start:now-8*day,due:now-5*day},{b:-1});priorEasy.tasks.forEach(t=>t.id+=100);
add([73],contest(9,{},{b:0}),[priorEasy]);
for(let i=1;i<=73;i++)test('Linked contest label '+i,()=>{
 const {c,past}=samples.get(i);
 const f=facts(c,now),a=evaluate(f,past.map(x=>facts(x,now)),now);
 const candidate=a.out.find(t=>t.id===i);
 assert.ok(candidate?.proof);
 assert.ok(!chooseLabels({...c,hidden:[i]},a.out,i).some(x=>x.id===i));
 assert.equal(chooseLabels({...c,approved:i},a.out)[0].id,i);
 const result=parentCard(f,a,12345);assert.ok(result.labels.length<=3&&!result.ai);
 for(const flag of ['pending','away'])assert.equal(evaluate(facts({...c,[flag]:true},now),[],now).out.length,0);
});
test('No ranking, time, comparison or projection with missing or incomparable evidence',()=>{
 const base=contest(5,{rank:1,classSize:1},{seconds:null,median:null,faster:null,rate:null});
 const prior=contest(1,{room:'another'});
 const r=evaluate(facts(base,now),[facts(prior,now)],now);
 assert.equal(r.previous.length,0);assert.ok(!r.out.some(x=>x.id<=20||(x.id>=51&&x.id<=60)||[66,70,71].includes(x.id)));
});
test('Overdue, optional and pending homework are distinct',()=>{
 const c=contest(0,{...hw,due:now+1000},{tries:0,first:undefined});c.tasks[0].optional=true;
 const f=facts(c,now);assert.equal(f.left.length,9);
 assert.ok(!evaluate(f,[],now).out.some(x=>x.id===48));
 assert.ok(evaluate(facts(c,now+1500),[],now+1500).out.some(x=>x.id===48));
});
test('Prefer new labels within a lesson, but preserve tutor choices and deadlines',()=>{
 const c=contest(),seen=new Set([21,25]);
 const choices=[21,25,51,34,49,46].map(id=>({id,text:'label '+id,proof:'proof',attention:id===49||id===46}));
 const more=chooseLabels(c,choices.slice(0,4),21,seen);
 assert.deepEqual(more.map(t=>t.id),[51,34]);
 assert.equal(chooseLabels({...c,approved:25},choices,21,seen)[0].id,25);
 const selected=chooseLabels(c,choices,21,seen);assert.equal(selected[0].id,49);assert.ok(!selected.some(x=>x.id===46));
});

test('Điểm cao không đồng nghĩa nộp đủ, không lặp trạng thái nộp bài',()=>{
 const c=contest(9,hw);Object.assign(c.tasks.at(-1),{tries:0,max:10,wrong:0,first:undefined});
 const rated=(x)=>{const f=facts(x,now);return parentCard(f,evaluate(f,[],now))};
 const incomplete=rated(c);
 assert.ok(incomplete.points>=95);
 assert.ok(incomplete.labels.some(t=>t.id===48));
 assert.ok(!incomplete.labels.some(t=>[21,41,49,68].includes(t.id)));
 const retry=rated(contest(8,hw));
 assert.equal(retry.labels.filter(t=>[46,49,68].includes(t.id)).length,1);
 assert.equal(retry.labels[0].id,68);
 assert.equal(rated(contest(10,hw,{finished:now-10})).labels[0].id,69);
});
test('Bài cơ bản mở lại không được gọi là bài khó, không làm tròn qua mốc',()=>{
 const c=contest(9,{threshold:95});c.tasks[9].score=46;
 const f=facts(c,now),a=evaluate(f,[],now);
 assert.equal(parentCard(f,a).points,94.6);
 assert.equal(a.out.some(t=>t.id===23),false);
 assert.ok(a.out.some(t=>t.id===24));
 assert.doesNotMatch(a.out.find(t=>t.id===35).text,/khó/);
 const diff=evaluate(facts(ranked(1),now),[facts(ranked(6,{cohort:'other',start:now-5*day,due:now-2*day}),now)],now);
 assert.equal(diff.out.some(t=>t.id===7),false);
});
test('Không suy diễn đề khó hơn khi thiếu hiệu chuẩn hoặc làm lại bài cũ',()=>{
 const {c,past}=samples.get(73);
 for(const task of [{...c.tasks[0],b:null},{...c.tasks[0],id:100}]){
   const f=facts({...c,tasks:[task,...c.tasks.slice(1)]},now);
   assert.equal(evaluate(f,past.map(x=>facts(x,now)),now).out.some(t=>t.id===73),false);
 }
});

test('Mức tối thiểu áp dụng cho mọi nhóm, chỉ tính bài đúng và không đếm lượt nộp',()=>{
 for(const category of ['classwork','homework','other']){
   const c=contest(2,{category,minimum:2});
   c.tasks.reverse();
   const card=()=>{const f=facts(c,now);return parentCard(f,evaluate(f,[],now))};
   assert.equal(card().status,'Đã hoàn thành');
   assert.deepEqual(card().alerts,[]);
   c.minimum=3;
   assert.equal(card().status,'Chưa làm hết');
   for(const t of c.tasks){t.score=0;t.tries=4}
   assert.equal(card().status,'Cần sửa');
   for(const t of c.tasks)t.tries=0;
   assert.equal(card().status,'Chưa làm');
   c.pending=true;assert.equal(card().status,'Đang chấm');
   c.away=true;assert.equal(card().status,'Vắng mặt');
 }
});
