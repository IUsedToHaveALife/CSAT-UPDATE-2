const assert = require('node:assert/strict');
const { test } = require('node:test');
// Each test file runs in its own process; do not inherit a deployment/preview origin.
process.env.APP_ORIGIN = 'https://portal.test';
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const id = n => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function fixture() {
  return {
    user: { id: id(1), app_metadata: { role: 'tutor' } }, calls: [],
    tutors: [{ tutor_id: id(1), auth_uid: id(1), status: 'active', is_deleted: false }],
    classes: [{ class_id: id(10), tutor_id: id(1), name: 'Class', class_type: 'Lớp Cơ bản' }],
    students: [{ student_id: id(11), name: 'Student', is_deleted: false }],
    class_students: [{ class_id: id(10), student_id: id(11), status: 'active' }],
    student_reviews: [],
  };
}
function client(state) {
  return {
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    rpc: async (name, params) => { state.calls.push({ name, params }); return { data: { review_id: params.p_review_id }, error: state.rpcError || null }; },
    from(table) {
      table=({class_current_state:'classes',class_students_current:'class_students'})[table]??table;
      const filters = []; let single = false, limit = Infinity;
      const chain = {
        select() { return chain; }, eq(k, v) { filters.push(r => r[k] === v); return chain; },
        in(k,v){filters.push(r=>v.includes(r[k]));return chain;},
        gte(k,v){filters.push(r=>r[k]>=v);return chain;},
        lte(k,v){filters.push(r=>r[k]<=v);return chain;},
        not(k, op, v) { assert.equal(op, 'is'); filters.push(r => r[k] !== v); return chain; },
        maybeSingle() { single = true; return chain; }, order() { return chain; }, limit(n) { limit = n; return chain; },
        then(resolve, reject) { const rows = (state[table] || []).filter(r => filters.every(f => f(r))).slice(0, limit); return Promise.resolve({ data: single ? rows[0] || null : rows, error: state.queryErrors?.[table] || null }).then(resolve, reject); },
      }; return chain;
    },
  };
}
function loader(state) {
  const cache = new Map();
  function load(file) {
    const filename = path.join(root, file);
    if (cache.has(filename)) return cache.get(filename).exports;
    const mod = new Module(filename, module); mod.filename = filename; mod.paths = Module._nodeModulePaths(path.dirname(filename)); cache.set(filename, mod);
    const base = mod.require.bind(mod);
    mod.require = name => {
      if (name === 'server-only') return {};
      if (name === '@/lib/oj-account-api') return {readOJAccount: async request=>{
        const params=new URL(request.url).searchParams;
        state.ojCalls.push(params);
        return Response.json({connected:true,data:state.oj?.[params.get('kind')]});
      }};
      if (name === 'next/server') return { NextResponse: { json: (data, options) => Response.json(data, options) } };
      if (name === '@/lib/supabase/server') return { createClient: async () => client(state) };
      if (name.startsWith('@/')) return load(name.slice(2) + '.ts');
      return base(name);
    };
    mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
    return mod.exports;
  }
  return load;
}
const body = (overrides = {}) => ({ review_id: id(100), student_id: id(11), class_id: id(10), expected_updated_at: null, month_year: '2026-09', review_context: 'Buổi 14–18', general_assessment: '', learning_attitude: '', logical_thinking: '', review_status: 'published', tags: [{ tag_id: 'k-arrays', level: 'guided', evidence: 'Observed work', comparison: '', next_step: '', propose_focus: false }], ...overrides });
const request = (payload, origin = 'https://portal.test') => new Request('https://portal.test/api/tutor/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(payload) });
const route = state => loader(state)('app/api/tutor/reviews/route.ts');

test('review POST derives tag snapshots and never accepts caller-supplied ownership/labels', async () => {
  const state = fixture(), api = route(state);
  assert.equal((await api.POST(request(body()))).status, 200);
  const saved = state.calls[0].params;
  assert.equal(saved.p_tags[0].label, 'Mảng & bài toán dãy'); assert.equal(saved.p_tags[0].catalog_version, 1);
  assert.ok(!('p_tutor_id' in saved));
  assert.equal((await api.POST(request(body({ tutor_id: id(2) })))).status, 400);
  assert.equal((await api.POST(request(body({ tags: [{ ...body().tags[0], label: 'Unverified praise' }] })))).status, 400);
  assert.equal(state.calls.length, 1);
});
test('review publishing requires evidence, comparison, level and context; draft permits unfinished content', async () => {
  const state = fixture(), api = route(state);
  for (const payload of [
    body({ review_context: '  ' }), body({ month_year: '2026-13' }), body({ tags: [body().tags[0], body().tags[0]] }),
    body({ tags: [{ ...body().tags[0], evidence: '\n ' }] }), body({ tags: [{ ...body().tags[0], level: '' }] }),
    body({ tags: [{ ...body().tags[0], tag_id: 'r-independent', level: '', comparison: '' }] }),
    body({ tags: [{ ...body().tags[0], propose_focus: true }] }),
    body({ tags: [] }),
  ]) assert.equal((await api.POST(request(payload))).status, 400);
  assert.equal(state.calls.length, 0);
  assert.equal((await api.POST(request(body({ review_status: 'draft', review_context: '', tags: [{ ...body().tags[0], level: '', evidence: '' }] })))).status, 200);
  assert.equal((await api.POST(request(body({ tags: [], review_context: '', general_assessment: 'Text-only review still supported' })))).status, 200);
});
test('review routes reject other tutors, inactive students/enrollments and cross-site writes', async () => {
  for (const change of [s => { s.user = null; }, s => { s.tutors[0].status = 'inactive'; }, s => { s.classes[0].tutor_id = id(2); }, s => { s.class_students[0].status = 'dropped'; }, s => { s.students[0].is_deleted = true; }]) {
    const state = fixture(); change(state); const api = route(state);
    assert.ok([401, 403].includes((await api.POST(request(body()))).status));
    assert.ok([401, 403].includes((await api.GET(new Request(`https://portal.test/api/tutor/reviews?class_id=${id(10)}&student_id=${id(11)}`))).status));
    assert.equal(state.calls.length, 0);
  }
  const state = fixture(); assert.equal((await route(state).POST(request(body(), 'https://unrelated.test'))).status, 403); assert.equal(state.calls.length, 0);
});
test('legacy nullable soft-delete flags do not incorrectly block an active tutor/student', async () => {
  const state = fixture(); state.tutors[0].is_deleted = null; state.students[0].is_deleted = null;
  assert.equal((await route(state).POST(request(body()))).status, 200);
});
test('GET returns assigned student/class history across tutor changes with private no-store response', async () => {
  const state = fixture(); state.student_reviews = [
    { review_id: id(100), tutor_id: id(1), class_id: id(10), student_id: id(11) },
    { review_id: id(101), tutor_id: id(2), class_id: id(10), student_id: id(11) },
    { review_id: id(102), tutor_id: id(1), class_id: id(10), student_id: id(12) },
  ];
  const response = await route(state).GET(new Request(`https://portal.test/api/tutor/reviews?class_id=${id(10)}&student_id=${id(11)}`));
  assert.equal(response.status, 200); assert.match(response.headers.get('cache-control'), /no-store/);
  assert.deepEqual((await response.json()).reviews.map(r => r.review_id), [id(100), id(101)]);
});
test('DB deployment, authorization, concurrency and transport errors are actionable', async () => {
  for (const [code, status] of [['PGRST202',503],['42703',503],['40001',409],['23505',409],['42501',403],['22023',400],['23514',400],['UNKNOWN',500]]) {
    const state = fixture(); state.rpcError = { code, message: 'Internal details must not leak' };
    const response = await route(state).POST(request(body())); assert.equal(response.status, status); assert.doesNotMatch(JSON.stringify(await response.json()), /Internal details/);
  }
  const state = fixture(); state.queryErrors = { student_reviews: { code: '42703' } };
  assert.equal((await route(state).GET(new Request(`https://portal.test/api/tutor/reviews?class_id=${id(10)}&student_id=${id(11)}`))).status, 503);
  assert.equal((await route(state).POST(new Request('https://portal.test/api/tutor/reviews', { method: 'POST', headers:{Origin:'https://portal.test'}, body: '{invalid' }))).status, 400);
});

test('summary-only drafts allow a single idea, publication requires all three or none',async()=>{
  const state=fixture(),api=route(state);
  const partial={tags:[],summary_done:'  Done  '};
  assert.equal((await api.POST(request(body({...partial,review_status:'draft'})))).status,200);
  assert.equal(state.calls[0].params.p_summary_done,'Done');
  assert.equal((await api.POST(request(body(partial)))).status,400);
  assert.equal((await api.POST(request(body({summary_next:'x'.repeat(241)})))).status,400);
  assert.equal((await api.POST(request(body({...partial,summary_blocker:'Needs practice',summary_next:'Try again'})))).status,200);
  assert.equal(state.calls.length,2);
});

test('period filter resolves exact session, day and ISO week crossing New Year without mixing monthly records',async()=>{
  const state=fixture(),api=route(state);
  const {weekStart,reviewPeriodLabel}=loader(state)('lib/student-reviews.ts');
  assert.equal(weekStart('2027-01-01'),'2026-12-28');
  const week={review_period:'week',month_year:'2026-12',period_start:'2026-12-28'};
  assert.equal(reviewPeriodLabel(week),'Tuần 28/12/2026 – 03/01/2027');
  assert.equal((await api.POST(request(body(week)))).status,200);
  for(const invalid of [{...week,month_year:'2027-01'},{...week,period_start:'2026-12-29'},
    {...week,review_period:'session'},{...week,review_period:'day',session_id:id(998)},
    {...week,period_start:'2026-12-32'},{...week,review_period:'month'}]){
    assert.equal((await api.POST(request(body(invalid)))).status,400);
  }
  const session={review_period:'session',period_start:'2026-09-01',session_id:id(998)};
  assert.equal((await api.POST(request(body(session)))).status,200);
  assert.equal(state.calls[1].params.p_session_id,id(998));
  state.student_reviews=[...Array.from({length:30},(_,i)=>body({review_id:id(200+i),month_year:'2024-01'})),body(session)];
  const query=new URLSearchParams({...session,class_id:id(10),student_id:id(11),month:'2026-09'});
  const response=await api.GET(new Request('https://portal.test/api/tutor/reviews?'+query));
  assert.equal((await response.json()).reviews[0].session_id,id(998));
});

test('14-day totals exclude older days and remain unknown for hidden or incomplete data',()=>{
  const {recentSubmissions}=loader(fixture())('lib/student-reviews.ts');
  const days=Array.from({length:15},(_,i)=>({date:'2026-06-'+String(i+1).padStart(2,'0'),submission_count:i?1:100}));
  const count=(items,status='available')=>recentSubmissions({days:items,status},'2026-06-02','2026-06-15');
  assert.equal(count(days),14);
  assert.equal(count(days.slice(0,14)),null);
  assert.equal(count(days,'limited'),null);
  days[5].submission_count=null;
  assert.equal(count(days),null);
});

test('optional on-device draft uses only approved labels and levels, forfeits downloads and falls back to templates', async()=>{
  const {suggestLocalReview}=loader(fixture())('lib/review-suggestions.ts');
  const tags=[{...body().tags[0],evidence:'Secret name',next_step:'Private phone',label:'Untrusted label'}];
  let sent='',destroyed=false;
  const model={availability:async()=>'available',create:async()=>({prompt:async text=>{sent=text;return 'Con làm được khi có gợi ý.';},destroy:()=>{destroyed=true;}})};
  const result=await suggestLocalReview(tags,model);
  assert.equal(result.ai,true);
  assert.match(sent,/Mảng & bài toán dãy/);
  assert.doesNotMatch(sent,/Secret name|Private phone|Untrusted label/);
  assert.equal(destroyed,true);
  assert.equal((await suggestLocalReview(tags)).ai,false);
  assert.equal((await suggestLocalReview(tags,{availability:async()=>'downloadable',create:()=>assert.fail()})).ai,false);
  assert.equal(await suggestLocalReview([{...tags[0],evidence:''}],model),null);
});

test('period evidence uses local BM25, anonymized approved facts and opt-in Gemini without any writes',async()=>{
 const state=fixture();
 state.ojCalls=[];
 const load=loader(state),api=load('app/api/tutor/reviews/suggest/route.ts');
 const {reviewRange,reviewReferences}=load('lib/review-knowledge.ts');
 assert.equal(reviewRange({review_period:'month',month:'2024-02'},'2024-03-05').end,'2024-02-29');
 assert.equal(reviewRange({review_period:'week',month:'2026-12',period_start:'2026-12-28'},'2027-01-03').previousStart,'2026-12-21');
 assert.deepEqual(reviewReferences(''),[]);
 assert.deepEqual(reviewReferences('vong lap'),reviewReferences('vòng lặp'));
 const session={session_id:id(90),class_id:id(10),date:'2025-09-01',start_time:'08:00:00',end_time:'10:00:00',status:'completed'};
 state.sessions=[session];
 state.attendance_current=[{student_id:id(11),session_id:id(90),status:'absent',notes:'Private notes'}];
 state.learning_records=[{class_id:id(10),session_id:id(90),kind:'session',published:{title:'vòng lặp Secret Student'}}];
 state.student_reviews=[{class_id:id(10),student_id:id(11),review_period:'session',period_start:'2025-08-31',month_year:'2025-08',review_status:'draft',review_tags:[{tag_id:'k-loops',level:'guided'}]}];
 const data={student_id:id(11),class_id:id(10),review_period:'session',session_id:id(90),period_start:'2025-09-01',month:'2025-09',
  tags:[{tag_id:'k-arrays',level:'guided'}],use_oj:false,use_gemini:false};
 assert.equal((await api.POST(request({...data,use_gemini:true},'https://outside.test'))).status,403);
 assert.equal((await api.POST(request({...data,name:'secret'}))).status,400);
 assert.equal((await api.POST(request({...data,student_id:id(99)}))).status,403);
 assert.equal((await api.POST(request({...data,session_id:id(91)}))).status,400);
 const response=await api.POST(request(data));
 assert.equal(response.status,200);
 const {evidence}=await response.json();
 assert.match(evidence.facts.join(' '),/Vắng trong buổi này/);
 assert.ok(evidence.references.length>0 && evidence.references.length<=2);
 assert.equal(evidence.history.length,0);
 assert.ok(evidence.guidance.some(line=>line.includes('vắng')));
 assert.equal(state.ojCalls.length,0);
 assert.doesNotMatch(JSON.stringify(evidence),/Private|Secret|Student|40000000/);
 const prior={...process.env},old=global.fetch;
 try{
  process.env.GEMINI_API_KEY='fixture';
  process.env.GEMINI_MODEL='synthetic';
  process.env.CSAT_REVIEW_GEMINI_ENABLED='true';
  process.env.CSAT_OJ_DETAILS_ENABLED='true';
  state.student_reviews.push({...state.student_reviews[0],review_status:'published',
    summary_blocker:'Secret Student cần kiểm tra chỉ số mảng. 0912345678'});
  let sent='';
  global.fetch=async(url,options)=>{
    sent=options.body;
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({summary_done:'Con làm được khi có gợi ý.',summary_blocker:'',summary_next:'Ôn lại mảng.',general_assessment:'Con đang luyện cách kiểm tra chỉ số.'})}]}}]});
  };
  state.oj={summary:{},practice:{report:{homework:{done:2,assigned:3},includingClass:{attempted:4,solved:2}}}};
  const result=await (await api.POST(request({...data,use_oj:true,use_gemini:true}))).json();
  assert.match(result.summary.summary_next,/mảng/);
  assert.match(result.summary.general_assessment,/kiểm tra chỉ số/);
  assert.match(sent,/Khó khăn kỳ trước có nhắc đến mảng, chỉ số/);
  assert.match(sent,/2\/3 bài về nhà/);
  assert.doesNotMatch(sent,/Private|Secret|Student|40000000|2025-09|0912345678/);
  assert.equal(state.ojCalls.length,5);
  global.fetch=async()=>Response.json({candidates:[{finishReason:'MAX_TOKENS'}]});
  const partial=await (await api.POST(request({...data,use_gemini:true}))).json();
  assert.equal(partial.summary,undefined);
  assert.match(partial.note,/chưa hoàn chỉnh/);
  global.fetch=async()=>{state.classes=[];return Response.json({},{status:429});};
  assert.equal((await api.POST(request({...data,use_gemini:true}))).status,403);
 }finally{
  global.fetch=old;
  for(const key of ['GEMINI_API_KEY','GEMINI_MODEL','CSAT_REVIEW_GEMINI_ENABLED','CSAT_OJ_DETAILS_ENABLED']){
   if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];
  }
 }
 assert.equal(state.calls.length,0);
});

test('centre references reload approved markdown and extract only approved subjects from history',()=>{
 const {reviewReferences,historyTopics}=loader(fixture())('lib/review-knowledge.ts');
 const original=process.cwd(),tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'csat-md-'));
 try{
  process.chdir(root);
  const markdown=path.join(root,'review-knowledge');
  for(const file of fs.readdirSync(markdown).filter(n=>n.endsWith('.md'))){
    const content=fs.readFileSync(path.join(markdown,file),'utf8');
    const heading=content.match(/^### (.+)$/m)[1];
    assert.ok(reviewReferences(heading).some(x=>x.includes(heading)),file);
  }
  assert.deepEqual(historyTopics({summary_next:'Võ Bình An 0912345678 học lại mảng, vòng lặp.'}),
                   ['Dặn dò kỳ trước có nhắc đến vòng lặp, mảng']);
  process.chdir(tmp);
  fs.mkdirSync('review-knowledge');
  const q='csatqatracuu';
  assert.deepEqual(reviewReferences(q),[]);
  fs.writeFileSync('review-knowledge/qa.md','### '+q+'\nChia nhỏ bài.');
  assert.match(reviewReferences(q)[0],/Chia nhỏ bài/);
  fs.writeFileSync('review-knowledge/qa.md','### '+q+'\nĐã cập nhật.');
  assert.match(reviewReferences(q)[0],/Đã cập nhật/);
 }finally{process.chdir(original);fs.rmSync(tmp,{recursive:true,force:true});}
});

test('monthly AI rejects invented free text, keeps class counts and never writes', async t=>{
  const old=process.env.CSAT_LOCAL_REVIEW_KEY;
  process.env.CSAT_LOCAL_REVIEW_KEY='fixture-only';
  t.after(()=>{if(old===undefined)delete process.env.CSAT_LOCAL_REVIEW_KEY;else process.env.CSAT_LOCAL_REVIEW_KEY=old;});
  const state=fixture();
  const {monthReview,anonymize}=loader(state)('lib/month-review.ts');
  const facts={attendance:{done:2,total:3},homework:{done:1,total:4},observations:[],topics:[]};
  const replies=['Con nên nghỉ thêm 5 buổi.'];
  const mock=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'http://127.0.0.1:53668/month-model');
    assert.equal(options.redirect,'error');
    return Response.json({text:replies.shift()});
  });
  const result=await monthReview('suggest','',facts);
  assert.match(result.text,/2\/3 buổi.*1\/4 bài/);
  assert.doesNotMatch(result.text,/5 buổi/);
  assert.equal(result.mode,'evidence');
  assert.equal(mock.mock.callCount(),1);
  assert.doesNotMatch(anonymize('Minh Anh 0912345678 mail@example.test','Minh Anh'),/Minh Anh|0912345678|@/);
  assert.deepEqual(state.calls,[]);
});

test('monthly AI refuses a bad rewrite and does not retry an unavailable local worker',async t=>{
  const old=process.env.CSAT_LOCAL_REVIEW_KEY;
  process.env.CSAT_LOCAL_REVIEW_KEY='fixture-only';
  t.after(()=>{if(old===undefined)delete process.env.CSAT_LOCAL_REVIEW_KEY;else process.env.CSAT_LOCAL_REVIEW_KEY=old;});
  const {monthReview}=loader(fixture())('lib/month-review.ts');
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({text:'Liên hệ mail@example.test.'}));
  assert.ok((await monthReview('rewrite','Ghi chú.',{observations:[],topics:[]})).error);
  assert.equal(mock.mock.callCount(),1);
  mock.mock.mockImplementation(async()=>Response.json({},{status:429}));
  assert.ok((await monthReview('suggest','',{homework:{done:1,total:2},observations:[],topics:[]})).error);
  assert.equal(mock.mock.callCount(),2);
});

test('monthly claims distinguish submitted and correct, absence and attendance, and reject conflicting fractions',async t=>{
 const {monthReview,verifyClaims}=loader(fixture())('lib/month-review.ts');
 const evidence={attendance:{done:5,total:8},homework:{done:2,total:3,attempted:3},topics:[],observations:[]};
 for(const line of ['Con đã nộp 3/3 bài về nhà, làm đúng 2/3.','Con nộp đủ bài về nhà nhưng chỉ làm đúng 2/3.','Con đã nộp tất cả bài về nhà.','Con làm đúng 2/3 bài về nhà.','Con nghỉ 3 buổi.','Con có mặt 5/8 buổi.'])
   assert.equal(verifyClaims(line,evidence),undefined,line);
 const mock=t.mock.method(globalThis,'fetch',()=>assert.fail());
 for(const line of ['Con nộp 2/3 bài về nhà và làm đúng 2/3.','Con chưa nộp bài nào trong số bài về nhà.','Con đã làm đúng tất cả bài tập về nhà trên OJ tháng này.','Con làm đúng cả 10 bài tập về nhà.','Con đi học đầy đủ.','Con nghỉ 1 buổi.','Con có mặt 7/8 buổi.','Con làm đúng 3/3 bài về nhà.']){
   for(const action of ['suggest','rewrite','shorten'])assert.equal((await monthReview(action,line,evidence)).code,'conflict',line);
 }
 assert.equal(mock.mock.callCount(),0);
});

test('monthly suggestions abstain for attendance alone, a syllabus alone or activity alone',async()=>{
 const {monthReview}=loader(fixture())('lib/month-review.ts');
 for(const extra of [{attendance:{done:0,total:1}},{practiceDays:1},{topics:['C++']},{}]){
  assert.equal((await monthReview('suggest','',{observations:[],topics:[],...extra})).code,'insufficient');
 }
});

test('monthly rewrite refuses invented promises, unverified subjects, lost conditions and invented results',async t=>{
 const old=process.env.CSAT_LOCAL_REVIEW_KEY;
 process.env.CSAT_LOCAL_REVIEW_KEY='fixture-only';
 t.after(()=>{if(old===undefined)delete process.env.CSAT_LOCAL_REVIEW_KEY;else process.env.CSAT_LOCAL_REVIEW_KEY=old;});
 const {monthReview}=loader(fixture())('lib/month-review.ts');
 let output;
 t.mock.method(globalThis,'fetch',async()=>Response.json({text:output}));
 for(output of ['Gia sư sẽ hỗ trợ con.','Con biết dùng Excel.','Con giải được 3 bài.','Con tự làm được bài.']){
   const result=await monthReview('rewrite','Con chưa tự làm được bài khi không có gợi ý.',{topics:[],observations:[]});
   assert.equal(result.code,'unsafe');
   assert.equal(result.text,undefined);
 }
});

test('class practice excludes other groups, deduplicates assignments and withholds incomplete results',()=>{
 const {reviewLessons,reviewPractice}=loader(fixture())('lib/oj-practice.ts');
 const a={date:'2026-06-01',start_time:'18:00:00',contest_ids:[1],contest_groups:[{category:'homework',contest_id:1}]};
 const b={...a,contest_ids:[2],contest_groups:[{category:'homework',contest_id:2}]};
 const lessons=reviewLessons([a,b],[a]);
 assert.equal(lessons.length,1);
 const submission={submitted_at:'2026-06-02T09:00:00Z',official:true,status:'available',score:1,max_score:1};
 const data={status:'available',from_date:a.date,until_date:'2026-06-30',contests:[{contest_id:1,problem_ids:[11,12,13]},{contest_id:2,problem_ids:[21]}],
   submissions:[11,11,21].map(problem_id=>({...submission,problem_id})).concat([{...submission,problem_id:12,score:0},{...submission,problem_id:13,submitted_at:'2026-05-20T00:00:00Z'}])};
 assert.deepEqual(reviewPractice(data,[...lessons,...lessons]).homework,{done:1,total:3,attempted:2});
 data.submissions.push({...submission,status:'withheld',problem_id:13});
 assert.equal(reviewPractice(data,lessons).homework,undefined);
});

test('monthly progress accepts only taught, current-revision, published evidence within the class and month',()=>{
 const {learningSignals}=loader(fixture())('lib/month-sources.ts');
 const topic={ref:'A01',class_id:'a',kind:'topic',published:true,recorded_at:'2026-05-20T10:00:00Z',revision:3,body:{taught:true}};
 const valid={...topic,kind:'assessment',recorded_at:'2026-06-01T10:00:00Z',body:{mark:80,reason:'Con nhập được hai số.',topic_revision:3}};
 const entries=[topic,valid,...[{class_id:'b'},{published:false},{recorded_at:'2026-07-01T02:00:00Z'},{recorded_at:'2026-05-01T10:00:00Z'},{ref:'A02'}].map(change=>({...valid,...change,body:{...valid.body,reason:'Không dùng'}})),
 {...valid,body:{...valid.body,topic_revision:1,reason:'Không dùng'}}];
 const evidence={topics:[],observations:[]},facts=[];
 learningSignals({entries},undefined,'a','2026-06-01','2026-06-30',x=>x,evidence,facts);
 assert.deepEqual(evidence.observations,[valid.body.reason]);
 assert.doesNotMatch(facts.join(' '),/Không dùng/);
});

test('quality checks flag tone, jargon, promises and multiple tips without changing manual text',()=>{
 const {monthlyQuality}=loader(fixture())('lib/month-quality.ts');
 assert.equal(monthlyQuality('   ').words,0);
 assert.ok(monthlyQuality('Con dùng binary search.').hints.some(s=>s.includes('thuật ngữ')));
 assert.ok(monthlyQuality('Con có thể thử cách khác. Con nên tự tính tổng.').multipleTips);
 assert.equal(monthlyQuality('Con đã tìm ra lỗi. Con đã tìm ra lỗi.').blocks.length,1);
 assert.ok(monthlyQuality('Gia sư sẽ hỗ trợ con.').blocks.length);
 assert.equal(monthlyQuality('Con tự làm được bài khi được gợi ý.').blocks.length,0);
});

test('compact edits keep support and uncertainty and meet the 20 percent threshold',async t=>{
 const {monthReview}=loader(fixture())('lib/month-review.ts');
 const input='Con đã giải đúng ba bài về mảng khi có gia sư hướng dẫn. Con chưa tự chọn được cách xử lý khi mảng có các phần tử trùng nhau. Tuần tới, con nên tự làm lại một bài không nhìn lời giải.';
 const evidence={topics:[],observations:[]};
 const res=await monthReview('shorten',input,evidence);
 assert.ok(res.text.length<=input.length*.8);
 assert.match(res.text,/ba bài.*hướng dẫn.*chưa tự.*trùng.*Tuần tới.*không nhìn/);
 const old=process.env.CSAT_LOCAL_REVIEW_KEY;
 process.env.CSAT_LOCAL_REVIEW_KEY='fixture';
 t.after(()=>{if(old===undefined)delete process.env.CSAT_LOCAL_REVIEW_KEY;else process.env.CSAT_LOCAL_REVIEW_KEY=old;});
 let answer='Con tự kiểm tra lại phép chia.';
 t.mock.method(globalThis,'fetch',async()=>Response.json({text:answer}));
 assert.equal((await monthReview('shorten','Con tự kiểm tra lại phép chia nhé.',evidence)).code,'unsafe');
 answer='Con đã giải được bài.';
 assert.equal((await monthReview('shorten','Khi được gia sư gợi ý từng bước, con đã giải được bài.',evidence)).code,'unsafe');
});

test('CSAT rewrite removes internal labels and explains common technical terms',async()=>{
 const {monthReview}=loader(fixture())('lib/month-review.ts');
 const rewrite=s=>monthReview('rewrite',s,{topics:[],observations:[]});
 const result=await rewrite('Chưa rõ lý do con nộp ít bài. Trên lớp con giải thích được cách làm, không có căn cứ nói con lười.');
 assert.match(result.text,/Chưa rõ.*nộp ít bài.*giải thích/);
 assert.doesNotMatch(result.text,/lười/);
 const tech=await rewrite('Con đã biết dùng binary search nhưng còn nhầm lower_bound và upper_bound.');
 assert.doesNotMatch(tech.text,/binary search|_bound/);
 assert.match(tech.text,/không nhỏ hơn.*lớn hơn/);
});

test('automatic comparison only considers another active student in the same class, month and period',async()=>{
 const state=fixture(), api=loader(state)('app/api/tutor/reviews/suggest/route.ts');
 const note='Con có thể tự thử từng giá trị trong dãy và tìm ra lỗi.';
 const input={class_id:id(10),student_id:id(11),month:'2025-09',review_period:'month',period_start:null,session_id:null,
  action:'suggest',notes:note,tags:[],use_oj:false,use_gemini:false};
 const peer={class_id:id(10),student_id:id(12),review_status:'draft',month_year:input.month,review_period:'month',general_assessment:note+' Private.'};
 state.class_students.push({class_id:id(10),student_id:id(12),status:'active'});
 state.student_reviews.push(...[{student_id:id(11)},{month_year:'2025-08'},{review_period:'week'},{class_id:id(20)},{student_id:id(13)}].map(p=>({...peer,...p})));
 const run=async()=>{const res=await api.POST(request(input));assert.equal(res.status,200);return res.json();};
 assert.equal((await run()).duplicate,null);
 state.student_reviews.push(peer);
 const result=await run();
 assert.ok(result.duplicate);
 assert.doesNotMatch(JSON.stringify(result),/Private|40000000/);
 state.class_students[1].status='dropped';
 assert.equal((await run()).duplicate,null);
});
