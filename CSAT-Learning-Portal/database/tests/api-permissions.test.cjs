const assert=require('node:assert/strict');
const {test}=require('node:test');
// Each test file runs in its own process; do not inherit a deployment/preview origin.
process.env.APP_ORIGIN='https://portal.test';
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'../..');
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
function state(role='admin'){return {user:{id:id(1),app_metadata:{role}},calls:[]};}
function load(file,s){
 const filename=path.join(root,file),mod=new Module(filename,module);mod.paths=Module._nodeModulePaths(path.dirname(filename));
 const base=mod.require.bind(mod);
 mod.require=name=>{
  if(name==='next/server')return {NextResponse:{json:(d,o)=>Response.json(d,o)}};
  if(name==='@/lib/supabase/server')return {createClient:async()=>({auth:{getUser:async()=>({data:{user:s.user}})},
   rpc:async(name,params)=>{if(name==='current_tutor_id')return {data:s.inactive?null:id(2),error:null};s.calls.push({name,params});return {data:s.rpcData??{ok:true},error:s.rpcError??null};},
   from(){throw new Error('Unexpected direct table access');}})};
  if(name==='@/lib/supabase/service')throw new Error('Business writes must use the authenticated user client');
  if(name.startsWith('@/'))return load(name.slice(2)+'.ts',s);
  return base(name);
 };
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
 return mod.exports;
}
const req=(body,origin='https://portal.test')=>new Request('https://portal.test/api',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
const attendance={content:{mode:'review',topics:[],items:{},course:null,revision:null,seq:0},sessionId:id(10),attendanceData:[{session_id:id(10),student_id:id(20),status:'absent',tuition_fee_snapshot:1}]};
const close={startDate:'2026-06-01',endDate:'2026-06-30',billingPeriod:'June',previewToken:'observed-state',requestId:id(30)};
test('billing rejects forged metadata and missing sessions before database access',async()=>{
 for(const user of [null,{id:id(1),app_metadata:{},user_metadata:{role:'admin'}}]){
  const s=state();s.user=user;
  assert.equal((await load('app/api/admin/billing/generate/route.ts',s).POST(req(close))).status,user?403:401);
  assert.equal(s.calls.length,0);
 }
});
test('GET never closes a period; POST requires preview and request identity',async()=>{
 const s=state(),api=load('app/api/admin/billing/generate/route.ts',s);
 assert.equal((await api.GET()).status,405);
 for(const field of ['requestId','previewToken','startDate']){
  const b={...close};delete b[field];assert.equal((await api.POST(req(b))).status,422);
 }
 assert.equal(s.calls.length,0);
 assert.equal((await api.POST(req(close))).status,200);
 assert.equal(s.calls[0].name,'close_billing_period');
 assert.equal(s.calls[0].params.p_request_id,close.requestId);
});
test('cross-origin business mutations are rejected before RPC',async()=>{
 const s=state();assert.equal((await load('app/api/admin/billing/generate/route.ts',s).POST(req(close,'https://foreign.test'))).status,403);
 assert.equal(s.calls.length,0);
});
test('attendance strips caller prices and rejects mixed session identities',async()=>{
 const s=state('tutor'),api=load('app/api/attendance/route.ts',s);
 assert.equal((await api.POST(req({...attendance,content:undefined}))).status,422);
 assert.equal((await api.POST(req({...attendance,content:{...attendance.content,mode:'teach'}}))).status,422);
 assert.equal((await api.POST(req(attendance))).status,200);
 assert.equal(s.calls[0].name,'take_attendance_safe');
 assert.ok(!('tuition_fee_snapshot' in s.calls[0].params.p_attendance_data.marks[0]));
 assert.equal((await api.POST(req({...attendance,sessionId:id(99)}))).status,422);
 assert.equal(s.calls.length,1);
});
test('RPC permission, conflict and validation failures are not reported as success',async()=>{
 for(const [code,status] of [['42501',403],['22023',422],['P0002',404],['40001',409],['23505',409],['23514',409]]){
  const s=state('tutor');s.rpcError={code,message:'Database rejected the operation'};
  assert.equal((await load('app/api/attendance/route.ts',s).POST(req(attendance))).status,status);
 }
});
test('renewal endpoint is retired and cannot independently extend class validity',async()=>{
 const s=state('tutor');assert.equal((await load('app/api/tutor/classes/renew/route.ts',s).POST()).status,409);assert.equal(s.calls.length,0);
});
const tutorSchedule = {
  action: 'add_sessions',
  class_id: id(10),
  requestId: id(50),
  sessions: [{ date: '2026-10-01', start_time: '18:00', end_time: '19:00' }],
};
test('tutor class management allows renewal but rejects enrollment and classification',async()=>{
 const s=state('tutor'),api=load('app/api/tutor/classes/route.ts',s);
 const create={action:'create_student',class_id:id(10),requestId:id(55),student:{name:'Fixture student',parent_name:'Fixture parent',parent_number:'0912345678'},tuition_fee_per_session:100000};
 for(const action of ['create_student','add_student','enroll'])
  assert.equal((await api.POST(req({...create,action}))).status,403);
 assert.equal(s.calls.length,0);
 const renew={action:'extend',class_id:id(10),requestId:id(56),start_date:'2027-01-01',end_date:'2027-01-31',schedule_configs:[{dayOfWeek:1,start_time:'18:00',end_time:'19:00'}]};
 assert.equal((await api.POST(req(renew))).status,200);assert.equal(s.calls.at(-1).name,'manage_class');assert.equal(s.calls.at(-1).params.p_action,'extend');
 const classification={action:'set_program',class_id:id(10),requestId:id(57),code:'ABC',revision:1,reason:'Fixture reason'};
 assert.equal((await api.POST(req(classification))).status,422);
 for(const input of [{...renew,tutor_id:id(99)}, {...classification,code:'AE'}, {...classification,revision:0}])assert.equal((await api.POST(req(input))).status,422);
 assert.equal(s.calls.length,1);
 for(const role of ['parent','admin']){
  const other=state(role);assert.equal((await load('app/api/tutor/classes/route.ts',other).POST(req(create))).status,403);assert.equal(other.calls.length,0);
 }
 s.inactive=true;assert.equal((await api.POST(req(create))).status,403);
});
test('tutor class scheduling preserves request identity and delegates add/cancel to the user-scoped RPC', async () => {
  const s = state('tutor');
  s.rpcData = { message: 'Saved', affected_sessions: 1 };
  const api = load('app/api/tutor/classes/route.ts', s);
  const cancelled = { action: 'cancel_sessions', class_id: id(10), requestId: id(51), session_ids: [id(60)] };
  for (const input of [tutorSchedule, cancelled]) {
    const response = await api.POST(req(input));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), s.rpcData);
    const { action, class_id, requestId, ...details } = input;
    assert.deepEqual(s.calls.at(-1), {
      name: 'manage_class',
      params: { p_action: action, p_class_id: class_id, p_request_id: requestId, p_data: details },
    });
  }
  await api.POST(req(tutorSchedule));
  assert.equal(s.calls.at(-1).params.p_request_id, tutorSchedule.requestId);
});
test('tutor class scheduling rejects guests, other roles, inactive tutors and foreign origins before mutation', async () => {
  for (const role of ['parent', 'admin', 'guest', 'inactive', 'tutor']) {
    const s = state(role === 'inactive' ? 'tutor' : role);
    if (role === 'parent') s.user.app_metadata.provider = 'google';
    if (role === 'guest') s.user = null;
    if (role === 'inactive') s.inactive = true;
    const response = await load('app/api/tutor/classes/route.ts', s).POST(
      req(tutorSchedule, role === 'tutor' ? 'https://foreign.test' : 'https://portal.test'),
    );
    assert.equal(response.status, role === 'guest' ? 401 : 403);
    assert.equal(s.calls.length, 0);
  }
  const s = state('tutor');
  assert.equal((await load('app/api/admin/classes/route.ts', s).POST(req(tutorSchedule))).status, 403);
  assert.equal(s.calls.length, 0);
});
test('tutor class scheduling accepts only schedule fields and rejects invalid requests before mutation', async () => {
  const { requestId, ...withoutRequestId } = tutorSchedule;
  const cases = [
    withoutRequestId,
    { ...tutorSchedule, class_id: 'invalid' },
    { ...tutorSchedule, action: 'set_program', code: 'B', revision: 1 },
    { ...tutorSchedule, action: 'update_csat_fee', fee: 100 },
    { ...tutorSchedule, tuition_fee_per_session: 100 },
    { ...tutorSchedule, sessions: [] },
    { ...tutorSchedule, sessions: [{ ...tutorSchedule.sessions[0], date: '2026-02-30' }] },
    { ...tutorSchedule, sessions: [{ ...tutorSchedule.sessions[0], start_time: '25:00' }] },
    { ...tutorSchedule, sessions: [{ ...tutorSchedule.sessions[0], tutor_id: id(99) }] },
    { action: 'cancel_sessions', class_id: id(10), requestId, session_ids: [] },
    { action: 'cancel_sessions', class_id: id(10), requestId, session_ids: ['invalid'] },
  ];
  const s = state('tutor');
  const api = load('app/api/tutor/classes/route.ts', s);
  for (const input of cases) assert.equal((await api.POST(req(input))).status, 422);
  const malformed = new Request('https://portal.test/api/tutor/classes', {
    method: 'POST', headers: { Origin: 'https://portal.test', 'Content-Type': 'application/json' }, body: '{',
  });
  assert.equal((await api.POST(malformed)).status, 422);
  assert.equal(s.calls.length, 0);
});
test('tutor class scheduling propagates current ownership and closed-session failures from the database', async () => {
  for (const [code, status] of [['42501', 403], ['23514', 409], ['40001', 409], ['22023', 422]]) {
    const s = state('tutor');
    s.rpcError = { code, message: 'Database rejected the schedule' };
    const response = await load('app/api/tutor/classes/route.ts', s).POST(req(tutorSchedule));
    assert.equal(response.status, status);
    assert.equal((await response.json()).code, code);
    assert.equal(s.calls.length, 1);
  }
});

test('create returns the class identity expected by the existing new-class form',async()=>{
 const s=state();s.rpcData={class_id:id(42),message:'Created',affected_sessions:2};
 const api=load('app/api/admin/classes/route.ts',s);
 const payload={action:'create',requestId:id(70),name:'Nhóm thử',tutor_id:id(20),students:[],teaching_format:'group',
   csat_fee_per_session:0,sessions:[{date:'2026-08-03',start_time:'18:00',end_time:'19:30'}]};
 const pupil={student_id:id(10),tuition_fee_per_session:100000};
 for(const bad of [{sessions:[]},{csat_fee_per_session:-1},{teaching_format:'individual',students:[pupil,{...pupil,student_id:id(11)}]}])
   assert.equal((await api.POST(req({...payload,...bad}))).status,422);
 assert.equal(s.calls.length,0);
 const response=await api.POST(req(payload));
 assert.equal(response.status,200);const body=await response.json();
 assert.equal(body.data.class_id,id(42));assert.equal(body.class_id,id(42));
});
test('retired class deletion does not call a mutating RPC',async()=>{
 const s=state();const response=await load('app/api/admin/classes/route.ts',s).POST(req({action:'hard_delete',class_id:id(42)}));
 assert.equal(response.status,409);assert.equal(s.calls.length,0);
});

test('legacy classification endpoint cannot bypass course revisions', async () => {
 const s=state(),api=load('app/api/admin/classes/route.ts',s);
 const before=s.calls.length;
 for(const code of ['A1','B','ABC','E','K','PREVOI','D','ABCD',''])assert.equal((await api.POST(req({action:'set_program',class_id:id(42),code,revision:1,reason:'Approved fixture change'}))).status,422);
 assert.equal(s.calls.length,before);
});


test('tutor student GET authenticates, validates UUID, uses scoped RPC and never caches private data',async()=>{
 const file='app/api/tutor/students/[studentId]/route.ts';
 const get=(s,studentId=id(10))=>load(file,s).GET(new Request('https://portal.test/api/tutor/students/'+studentId),{params:Promise.resolve({studentId})});
 for(const [user,inactive,status]of [[null,false,401],[{app_metadata:{role:'parent'}},false,403],[{app_metadata:{role:'admin'}},false,403],[{app_metadata:{role:'tutor'}},true,403]]){
  const s=state();s.user=user;s.inactive=inactive;const r=await get(s);assert.equal(r.status,status);assert.equal(s.calls.length,0);assert.match(r.headers.get('cache-control'),/private, no-store/);
 }
 const s=state('tutor');assert.equal((await get(s,'bad')).status,422);assert.equal(s.calls.length,0);
 s.rpcData={student:{student_id:id(10)},attendance:[],enrolledClasses:[],payments:[],reviews:[]};
 const response=await get(s);assert.equal(response.status,200);assert.equal((await response.json()).student.student_id,id(10));assert.deepEqual(s.calls,[{name:'student_detail',params:{p_student_id:id(10)}}]);assert.equal(response.headers.get('vary'),'Cookie');
 s.rpcData.student.notes='private';assert.equal((await get(s)).status,503);
 delete s.rpcData.student.notes;
 s.rpcError={code:'42501',message:'No longer assigned'};assert.equal((await get(s)).status,403);
 s.rpcError={code:'PGRST202'};assert.equal((await get(s)).status,503);
});
test('93: receipts require a verified tutor, same origin and an exact positive amount',async()=>{
 const body={paymentId:id(31),requestId:id(32),expectedBalance:99000.5};
 const path='app/api/tutor/payments/route.ts';
 for(const s of [state('admin'),state('parent'),{...state('tutor'),inactive:true},{user:null,calls:[]}]){
  const api=load(path,s);
  for(const res of [await api.GET(),await api.POST(req(body))])assert.equal(res.status,s.user?403:401);
  assert.deepEqual(s.calls,[]);
 }
 const s=state('tutor'),api=load(path,s);
 assert.equal((await api.POST(req(body,'https://other.test'))).status,403);
 for(const patch of [{actorId:id(1)},{classId:id(2)},{requestId:null},{expectedBalance:0},{expectedBalance:-1},{expectedBalance:0.001}])
   assert.equal((await api.POST(req({...body,...patch}))).status,422);
 assert.deepEqual(s.calls,[]);
 s.rpcData=[{payment_id:id(31),class_id:id(40),student_name:'A',class_name:'C',period:'T',due:null,amount:100000,balance:99000.5,private:true}];
 const list=await api.GET();
 assert.equal(list.headers.get('Cache-Control'),'private, no-store');
 assert.equal((await list.json()).payments[0].private,undefined);
 s.rpcData={balance:0};
 assert.equal((await api.POST(req(body))).status,200);
 assert.deepEqual(s.calls[1],{name:'tutor_record_receipt',params:{p_payment_id:id(31),p_request_id:id(32),p_expected_balance:99000.5}});
 s.rpcError={code:'40001',message:'Changed'};
 assert.equal((await api.POST(req(body))).status,409);
});
test('82: tutor salary stays separate from fee and attendance details',async()=>{
 const s=state('tutor');
 const salary=load('app/api/tutor/salary/route.ts',s);
 const get=()=>salary.GET(new Request('https://portal.test/api/tutor/salary?billingPeriod=Legacy'));
 s.rpcData={periods:['Legacy'],totalTutorSalary:70000,totalCsatRevenue:30000,sessions:[{
  session_id:id(1),class_id:id(2),class_name:'A',date:'2026-06-01',start_time:'17:00',end_time:'18:00',
  net:70000,total:2,attended:1,tuition:100000,attendance:[{name:'private'}]}]};
 const res=await get();assert.equal(res.status,200);const data=await res.json();
 assert.equal(data.sessions[0].net,70000);assert.doesNotMatch(JSON.stringify(data),/tuition|Revenue|private/i);
 s.rpcData.settlement={paid:30000,offset:10000,account:'private',reference:'private'};
 assert.deepEqual((await (await get()).json()).settlement,{paid:30000,offset:10000});
 delete s.rpcData.sessions[0].attended;
 assert.equal((await get()).status,503);
});
test('48: admin batch edits and payout requests require the proper role and valid details',async()=>{
 const batch={action:'edit_sessions',class_id:id(1),session_ids:[id(20),id(21)],requestId:id(81),planned_content:'Thực hành'};
 const payout={periodId:id(2),tutorId:id(3),reference:'TX-1',amount:20000,expectedBalance:70000,requestId:id(82)};
 for(const role of ['tutor','parent']){
  const s=state(role);
  assert.equal((await load('app/api/admin/classes/route.ts',s).POST(req(batch))).status,403);
  assert.equal((await load('app/api/admin/billing/payouts/route.ts',s).POST(req(payout))).status,403);
  assert.equal(s.calls.length,0);
 }
 const s=state(),schedule=load('app/api/admin/classes/route.ts',s),ledger=load('app/api/admin/billing/payouts/route.ts',s);
 for(const extra of [{session_ids:[]},{session_ids:[id(20),id(20)]},{planned_content:' '},{start_time:'09:00'},{start_time:'09:00',end_time:'08:00'}])
  assert.equal((await schedule.POST(req({...batch,...extra}))).status,422);
 for(const extra of [{paidOn:'9999-12-31'},{paidOn:'2024-02-30'},{note:'Thiếu ngày'},{paidOn:'2024-02-29',note:'a'.repeat(161)},{amount:-1},{amount:0.009},{reference:' '},{periodId:'bad'},{requestId:null},{actorId:id(4)}])
  assert.equal((await ledger.POST(req({...payout,...extra}))).status,422);
 assert.equal((await ledger.POST(req(payout,'https://other.test'))).status,403);
 assert.equal(s.calls.length,0);
 assert.equal((await schedule.POST(req(batch))).status,200);assert.equal(s.calls[0].params.p_action,'edit_sessions');
 assert.equal((await ledger.POST(req(payout))).status,200);assert.equal(s.calls[1].name,'record_tutor_payout');
 assert.equal(s.calls[1].params.p_expected_balance,70000);
 assert.equal((await ledger.POST(req({...payout,paidOn:'2024-02-29',note:' Phiếu chi '}))).status,200);
 assert.equal(s.calls[2].params.p_paid_on,'2024-02-29');assert.equal(s.calls[2].params.p_note,'Phiếu chi');
});
test('48: absence classification is validated, prices and billing policy remain server-owned',async()=>{
 const s=state('tutor'),api=load('app/api/attendance/route.ts',s);
 const mark=extra=>api.POST(req({...attendance,attendanceData:[{...attendance.attendanceData[0],...extra}]}));
 assert.equal((await mark({absence_reason:'invalid'})).status,422);
 assert.equal((await mark({status:'attended',absence_reason:'unexcused'})).status,422);
 assert.equal((await mark({absence_reason:'unexcused',charge_unexcused:false})).status,200);
 const row=s.calls[0].params.p_attendance_data.marks[0];
 assert.equal(row.absence_reason,'unexcused');assert.ok(!('charge_unexcused' in row));assert.ok(!('tuition_fee_snapshot' in row));
});
