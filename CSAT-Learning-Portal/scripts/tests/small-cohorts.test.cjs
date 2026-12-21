const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm');
function load(file,mocks={},env={},globals={}) {
 const module={exports:{}};
 const {outputText}=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../..',file),'utf8'),
  {fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}});
 const run=vm.runInNewContext('(function(require,module,exports){'+outputText+'})',{URL,URLSearchParams,process:{env},AbortSignal,...globals});
 run(n=>Object.hasOwn(mocks,n)?mocks[n]:require(n),module,module.exports);
 return module.exports;
}

const topics=load('lib/learning-progress.ts',{'./learning-curriculum-20260922.json':require('../../lib/learning-curriculum-20260922.json')});
const {contextualNotes}=load('lib/small-cohorts.ts',{'./learning-progress':topics});
const today='2026-12-21',prior='2026-11-23';
const pathContext={standard:1200,grade:9,months:8};
function pack(day,solved,n=10,changes={}){
 return Array.from({length:n},(_,i)=>({day,problem_id:i+(day===today?100:0),solved:i<solved,help:'solo',seconds:600,difficulty:1200,...changes}));
}
const note=(rows,c=null)=>contextualNotes(c,rows,today)?.notes[0];
const title=(now,old)=>note([...pack(today,now),...pack(prior,old)])?.title;
test('3 · compare with a configured level only when supported by evidence',()=>{
 const label=(n,options)=>note(pack(today,n,10,options),pathContext).title;
 assert.match(label(7),/đáp ứng/);
 assert.match(label(7,{difficulty:1500}),/vượt/);
 assert.match(label(7,{difficulty:1000}),/tiến gần/);
 assert.match(label(7,{difficulty:800}),/thử thêm/);
 assert.match(label(4),/đang luyện/);
 assert.match(label(3),/củng cố/);
 assert.match(label(10,{help:null}),/tham khảo/);
 assert.match(note(pack(today,4,4),pathContext).detail,/Chưa đủ/);
 assert.match(note(pack(today,10,10,{problem_id:1}),pathContext).detail,/Chưa đủ/);
 assert.equal(note([],{...pathContext,standard:null}),undefined);
});
test('4 · improvement, stability and decline use two non-overlapping periods',()=>{
 assert.match(title(8,6),/tiến bộ rõ/);
 assert.match(title(8,7),/giải đúng nhiều/);
 assert.match(title(8,8),/ổn định/);
 assert.match(title(6,7),/ôn lại/);
 assert.equal(note([...pack('2026-12-22',10),...pack('2026-10-26',10)]),undefined);
 assert.match(note([...pack('2026-11-24',10,10,{problem_id:120}),...pack('2026-10-27',5)]).title,/tích lũy/);
 assert.match(note([...pack(today,9),...pack('2026-10-27',5)]).title,/tiến bộ rõ/);
});
test('4 · different bands, repeat tasks and new students never imply a gain',()=>{
 assert.equal(note([...pack(today,9,10,{difficulty:800}),...pack(prior,7)]),undefined);
 assert.equal(note([...pack(today,9).map(r=>({...r,problem_id:r.problem_id-100})),...pack(prior,7)]),undefined);
 assert.match(note(pack(today,1,2)).title,/tích lũy/);
 assert.match(note([...pack(today,7,10,{difficulty:1500}),...pack(prior,7)]).title,/khó hơn/);
 assert.equal(note([...pack(today,6,10,{difficulty:1500}),...pack(prior,7)]),undefined);
});
test('4 · autonomy and median time require enough comparable successful tasks',()=>{
 const compare=(now,old,n=10)=>note([...pack(today,n,10,now),...pack(prior,10,10,old)])?.title;
 assert.match(compare({},{help:'hint'}),/tự lập/);
 assert.match(compare({seconds:480},{}),/nhanh/);
 assert.match(compare({seconds:481},{}),/ổn định/);
 assert.match(compare({seconds:59},{}),/ổn định/);
 assert.match(compare({seconds:60},{},8),/ôn lại/);
 assert.match(compare({seconds:60,help:'hint'},{}),/ổn định/);
 assert.match(compare({},{help:null}),/ổn định/);
});
test('1–4 · at most two labels and a private detail, no change to the inputs',()=>{
 const rows=[...pack(today,9),...pack(prior,5)],snapshot=JSON.stringify(rows);
 const {renderToStaticMarkup}=require('react-dom/server');
 const {PeerInsight}=load('components/learning/ParentProgress.tsx',{'@/lib/learning-progress':topics,'@/lib/calendar':load('lib/calendar.ts')});
 const personal=renderToStaticMarkup(PeerInsight({peer:contextualNotes(null,rows,today)}));
 assert.match(personal,/Tiến bộ cá nhân/);assert.match(personal,/50% lên 90%/);
 assert.doesNotMatch(personal,/undefined|Nhóm mở rộng|Nhóm cùng khối/);
 for(const [tier,label] of [[1,'strong'],[2,'near']]){
  const result=contextualNotes({...pathContext,peer:{tier,label,week:'2026-12-20'}},rows,today);
  assert.equal(result.notes.length,2);assert.equal(result.notes[0].tier,tier);
  assert.equal(result.notes[1].tier,4);assert.equal(result.extra.tier,3);
  const html=renderToStaticMarkup(PeerInsight({peer:result}));
  assert.equal((html.match(/data-note=/g)||[]).length,2);
  assert.doesNotMatch(html.split('</summary>')[0],/50%|90%|lộ trình/);
  assert.match(html,/Lộ trình tham khảo/);
  assert.doesNotMatch(JSON.stringify(result),/problem_id|profile_id|theta|seconds/);
 }
 assert.equal(JSON.stringify(rows),snapshot);
 assert.equal(note(rows,pathContext).tier,3);assert.equal(note(rows).tier,4);
});
