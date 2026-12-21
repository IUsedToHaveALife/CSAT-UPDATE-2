const {test}=require('node:test'),assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../../lib/companion.ts'),'utf8');
const catalog=require('../../lib/companion-cards.json'),mod={exports:{}};
Function('exports','require',ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText)(mod.exports,()=>catalog);
const {eligible,pickCards,taskState,day,vnDay}=mod.exports;
const now=Date.parse('2026-12-20T22:00:00+07:00'),date=vnDay(now),ago=d=>vnDay(now-d*day);
let seq=0;
const row=(d=1,extra={})=>({day:ago(d),problem_id:++seq,tags:['A03'],difficulty:800,wrong:0,solved:true,help:'solo',seconds:600,last_attempt:new Date(now-d*day).toISOString(),...extra});
const many=(n,d=1,extra={})=>Array.from({length:n},()=>row(d,extra));
const topic=(level='growing',extra={})=>({A03:{level,revision:1,taughtAt:now-14*day,target:800,name:'Rẽ nhánh',count:12,...extra}});
const defaults={now,settings:{rest:false,exam:false,flags:[],decisions:[],focus:'A03',review:['A03'],next:now+day},codes:[],topics:topic(),work:[],rows:[]};
const pack=(state,due=now+day,more={})=>({key:'a',start:now-5*day,due,late:true,tasks:[1,2,3].map(id=>({id,state,completed:now-1000,...more}))});
const approve=(id,action='approve')=>({...defaults.settings,flags:[id],decisions:[{id,action,next:now+day,reason:'Đã kiểm tra',until:date}]});
const input=(options={})=>({...defaults,...options});
const cards=options=>eligible(input(options));
const cases=new Map();
const add=(id,options)=>cases.set(id,options);
add(1,{work:[pack('missing')]});add(2,{work:[pack('missing',now-day)]});
add(3,{work:[pack('retry')]});add(4,{work:[pack('done')]});add(5,{work:[pack('done',now-day)]});
add(6,{work:[1,2,3].map(i=>pack('done',now-day*i,{first:now-day*i-10000}))});
for(const id of [8,9])add(id,{settings:approve(id),makeups:[{id:'lesson',date:ago(1),done:id===9}]});
for(const id of [7,10,11])add(id,{settings:approve(id)});
add(12,{rows:[row()],topics:topic('solid'),prior:topic('help')});
add(13,{rows:many(8)});add(14,{rows:Array.from({length:12},(_,i)=>row(i*2))});
add(15,{work:[pack('missing')],rows:[7,8,9,10].map(i=>row(i))});
add(16,{rows:[row(0),row(1),row(10)]});add(17,{rows:[1,2,3].map(i=>row(i,{independent:true}))});
add(18,{rows:[...many(10,30),...many(10),...many(5,1,{solved:false})]});
const speed=(old,sec,extra=[],recent={},past={})=>({rows:[...many(5,30,{seconds:old,...past}),...many(5,1,{seconds:sec,...recent}),...extra]});
add(19,speed(600,480));add(20,speed(600,480,many(2,1,{solved:false})));
add(21,speed(500,600,many(2,30,{solved:false})));add(22,speed(500,650));add(23,speed(500,750));
add(24,{codes:['switch']});add(25,{rows:many(3,2,{wrong:2})});add(26,{rows:many(3,2,{returned:true})});
add(27,{rows:many(2,1,{wrong:3,solved:false})});add(28,{rows:many(3,1,{partial:true,solved:false})});
add(29,{rows:many(5)});add(30,{rows:many(3,1,{rapid:2})});
for(const [i,help] of ['solo','hint','solution','tutor'].entries())add(i+31,{rows:many(5,1,{help})});
add(35,{rows:[...many(8),...many(8,29,{help:'hint'})]});
add(36,{rows:[...many(2,4,{help:'tutor'}),...many(2)]});
for(const [i,code] of ['gain','rising','decline','challenge','foundation','ready'].entries())add(i+37,{codes:[code]});
add(43,{rows:many(5),topics:topic('solid',{signal:'strong'})});add(44,{rows:many(5),topics:topic('growing',{signal:'weak'})});
add(45,{topics:topic('solid',{override:true}),prior:topic()});
add(46,{topics:topic('solid'),rows:[row(25)]});
add(47,{settings:approve(47),rows:[...many(5),...many(3,1,{difficulty:1000,solved:false})]});
add(48,{topics:topic('master',{override:true}),prior:topic(),rows:many(2,1,{difficulty:1000})});
const hard={prediction:{p:.3,residual:.7,weight:1}},easy={prediction:{p:.8,residual:.2,weight:1}};
add(49,speed(600,600,many(7,1,{...hard,difficulty:1200,seconds:1200}),easy,easy));
add(50,speed(600,400,many(3,1,{...hard,difficulty:1200})));
add(51,speed(600,400,[],{...easy,wrong:1},easy));
add(52,{rows:many(3,1,{...hard,returned:true})});
add(53,{rows:many(2,2,{solved:false,unfinished_seconds:1500})});
add(54,speed(600,600,[],hard,{...hard,wrong:1}));
add(55,{rows:[...many(5),...many(5,30,{solved:false})]});
add(56,{topics:topic('help',{target:1200}),rows:[1,30].flatMap(d=>[...many(5,d),...many(5,d,{difficulty:1200,solved:false})])});
add(57,{rows:[...many(10,30,easy),...many(8,1,hard),...many(2,1,{solved:false,prediction:{p:.3,residual:-.3,weight:1}})]});
add(58,{rows:many(3,1,{partial:true,solved:false,prediction:{p:.8,residual:-.4,weight:1}})});
add(59,{rows:[row(20),...many(2)]});
add(60,{settings:approve(60),topics:topic('help',{auto:'solid',override:true,confirmedAt:now-10*day}),prior:topic('help',{auto:'solid'}),older:topic('help'),rows:many(5)});
add(61,{work:[pack('pending')]});
add(62,{work:[pack('done',now+day,{repaired:true})]});
add(63,{work:[1,2,3].map((k,i)=>({...pack('done'),key:String(k),start:now-(2+i*6)*day,due:now+(2-i*6)*day,tasks:[{state:'done',first:now-(i?i*6-1:1)*day,completed:now-1000}]}))});
add(64,{topics:topic('solid',{override:true}),history:[topic('help'),topic('master')]});
add(65,{rows:[row(1,{methods:{A03:'a'}}),row(2,{methods:{A03:'b'}}),row(3,{methods:{A03:'a'}})]});
add(66,{rows:[1,8,15,29,30,31].map(d=>row(d))});
test('every approved template has an executable positive fixture',()=>{
 assert.equal(catalog.length,66);assert.equal(cases.size,66);
 assert.equal(new Set(catalog.map(r=>r[5])).size,66);
});
for(const [id,sample] of cases)test('card '+id+' '+catalog[id-1][3],()=>{
 const result=cards(sample).find(c=>c.id===id);
 assert.ok(result);assert.ok(result.detail&&result.action&&!result.title.includes('{'));
});
test('never nudge for hidden, pending, exempt or not yet released exercises',()=>{
 assert.deepEqual(cards({work:[pack('pending')]}).map(c=>c.id),[61]);
 for(const state of ['unknown','exempt'])assert.equal(cards({work:[pack(state)]}).length,0);
 assert.equal(cards({work:[{...pack('missing'),start:now+1}]}).length,0);
 assert.equal(cards({work:[pack('missing')],settings:{...defaults.settings,rest:true}}).length,0);
 assert.equal(cards({work:[pack('missing')],settings:approve(1,'hide')}).length,0);
 assert.ok(!cards({settings:approve(1,'pin')}).length);
});
test('late grading, rejudge, revisions and decreasing scores',()=>{
 const s={problem_id:1,submitted_at:new Date(now).toISOString(),official:true,max_score:100,score:100,status:'available'};
 for(const [x,status] of [[[], 'missing'],[[s],'done'],[[{...s,status:'pending',official:false}],'pending'],[[{...s,status:'withheld'}],'unknown'],[[{...s,score:30}],'retry']]){
  assert.equal(taskState(1,x,now,false).state,status);
 }
 assert.equal(taskState(1,[s],now+1,false).state,'missing');assert.equal(taskState(1,[s],now,true).state,'exempt');
 assert.ok(!cards({topics:topic('solid'),prior:topic('help',{revision:2})}).some(c=>c.id===12));
});
test('limit, no repeating weak evidence and no shaming on missing time',()=>{
 const pool=cards({rows:many(8,1,{wrong:2}),work:[pack('retry')]});
 const selected=pickCards(pool,[],date);assert.equal(selected.length,2);
 assert.equal(selected[0].id,3);assert.equal(selected[1].intent,'Động viên');
 const past=pool.map(c=>({key:c.key,day:ago(1),evidence:c.detail}));
 assert.deepEqual(pickCards(pool,past,date),[]);
 assert.ok(!cards(speed(600,null)).some(c=>c.id>=19&&c.id<=23));
 assert.equal(cards({rows:[]}).length,0);
});
test('28-day shadow run keeps 3/7-day intervals and prioritizes a deadline over optional AI choices',()=>{
 const records=[],byId=new Map();
 for(let i=0;i<28;i++){
   const stamp=vnDay(now+i*day);
   const pool=cards({rows:many(8+i,1,{wrong:2})});
   const selected=pickCards(pool,records,stamp);
   for(const c of selected){
     const prior=byId.get(c.id);
     if(prior)assert.ok(i-prior.i>=(c.intent==='Động viên'?7:3));
     byId.set(c.id,{i});records.push({key:c.key,day:stamp,evidence:c.detail});
   }
   assert.deepEqual(pickCards(pool,records,stamp),selected);
 }
 assert.ok(records.length>=10);
 const pool=cards({rows:many(10,2,{wrong:2}),work:[pack('missing')]});
 assert.equal(pickCards(pool,[],date,[25,31])[0].id,1);
 assert.ok(pickCards(pool,[],date,[25,31]).length<=2);
});
test('work submitted at 22:01 or 23:59 replaces a missing reminder before midnight',()=>{
 const attempts=[1,119].map((minutes,i)=>({problem_id:i+1,submitted_at:new Date(now+minutes*60000).toISOString(),score:10,max_score:10,status:'available',official:true}));
 for(const id of [1,2]){
   assert.equal(taskState(id,attempts,now,false).state,'done');
   assert.equal(vnDay(Date.parse(attempts[id-1].submitted_at)),date);
 }
});
test('rest, tutor expiry, conflicting levels and pending grades suppress unsupported claims',()=>{
 assert.ok(!cards({rows:many(10),settings:{...defaults.settings,rest:true}}).some(c=>c.id===13));
 for(const id of [7,10]){
   const rescheduled=approve(id);rescheduled.next+=3600000;
   assert.ok(!cards({settings:rescheduled}).some(c=>c.id===id));
 }
 const old=approve(7);old.decisions[0].until=ago(1);assert.ok(!cards({settings:old}).length);
 assert.ok(!cards({topics:topic('help',{signal:'strong',override:true}),rows:many(5)}).some(c=>c.id===43));
 assert.ok(!cards({rows:many(5,1,{pending:true,wrong:4})}).length);
});
test('optional AI receives catalog only, rejects invented, excess or repeated codes',async()=>{
 const env={CSAT_MODEL_RANKING_ENABLED:'true',GEMINI_API_KEY:'local-test',GEMINI_MODEL:'test'};
 const local=fs.readFileSync(path.join(__dirname,'../../lib/companion-local.ts'),'utf8');
 const {outputText}=ts.transpileModule(local,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}});
 const exports={},mock={'./companion-cards.json':catalog,'./oj-grants':{ojContext:{extend:()=>({})}},'./oj-practice':{},zod:require('zod')};
 let answer=[13,25],calls=0;
 const fake=async(_,options)=>{
  calls++;
  assert.ok(!options.body.includes('Minh Anh'));
  assert.ok(!options.body.includes('Hạn 11:00'));
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(answer)}]}}]});
 };
 Function('exports','require','process','fetch',outputText)(exports,n=>mock[n]??{},{env},fake);
 const pool=cards({rows:many(8,1,{wrong:2}),work:[pack('missing')]}).map(c=>({...c,title:'Minh Anh',detail:'Hạn 11:00'}));
 assert.deepEqual(await exports.aiPreference(pool),answer);
 for(answer of [[13,13],[25,13,31],[1,25],[100],['13']])assert.deepEqual(await exports.aiPreference(pool),[]);
 env.CSAT_MODEL_RANKING_ENABLED='false';assert.deepEqual(await exports.aiPreference(pool),[]);assert.equal(calls,6);
});

test('Quy lượt nộp đúng cuộc thi và khoảng giao bài, bỏ lượt tự luyện mơ hồ',()=>{
 const {homeworkLedger}=require('../../lib/homework-ledger.ts');
 const a={start:now-day,due:now,contests:[1],late:false,exempt:[],optional:[]};
 const b={...a,contests:[2]};
 const catalog=new Map([[1,[5]],[2,[5]]]);
 const attempt=(contest_id,ms=now)=>({contest_id,problem_id:5,submission_id:1,submitted_at:new Date(ms).toISOString()});
 const list=homeworkLedger([a,b],catalog,[attempt(1),attempt(3),attempt(null),attempt(2,now+1000),attempt(2,now-2*day)],now+2000);
 assert.deepEqual(list.get(a).get(1),[attempt(1)]);
 assert.equal(list.get(b).size,0);
 assert.deepEqual(homeworkLedger([a],catalog,[attempt(null)],now).get(a).get(1),[attempt(null)]);
});
test('Đợt chỉ một bài cũng cần nhắc sửa, không gán hoàn thành khi chờ chấm',()=>{
 const w=pack('retry');w.tasks=w.tasks.slice(0,1);
 assert.equal(cards({work:[w]})[0].id,3);
 assert.equal(cards({work:[pack('pending')]})[0].id,61);
 assert.equal(cards({work:[pack('done',now-1,{completed:now,repaired:true})]})[0].id,5);
});
test('Gỡ trùng ý, giữ thẻ gia sư và bỏ lời khuyên trái chiều',()=>{
 const {quickLabels}=mod.exports;
 const quick=['ready','switch','persist','return','gain','rising'].map(code=>({code,title:code,detail:'d'}));
 const x=quickLabels([{id:41,title:'Ôn nền tảng',detail:'d'}],quick,defaults.settings,date);
 assert.deepEqual(x.map(i=>i.code),['family-41','gain','persist']);
 assert.equal(cards({...cases.get(65),topics:topic('growing',{taughtAt:now})}).some(c=>c.id===65),false);
 assert.equal(cards({rows:many(5,1,{methods:{A03:'a'}})}).some(c=>c.id===65),false);
 assert.equal(cards({rows:many(12)}).some(c=>c.id===14),false);
});
test('Học bù theo buổi, không để buổi đã xong che buổi còn thiếu',()=>{
 const found=cards({makeups:[{id:'a',date:ago(4),done:true},{id:'b',date:ago(1),done:false}]});
 assert.deepEqual(found.map(c=>c.id),[8]);
 assert.ok(found[0].key.endsWith('/b'));
});
