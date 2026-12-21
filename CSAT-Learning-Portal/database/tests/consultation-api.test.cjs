const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'../..');
const input=()=>({request_id:'30000000-0000-4000-8000-000000000001',role:'parent',name:'Test Parent',phone:'0912345678',email:'parent@example.test',level:'thcs',goal:'specialist',schema_version:2,course:'A',background:'none',source_path:'/dang-ky-hoc',school_year:'8',message:'Test only',consent:true,website:''});
function load(relative,s={}){const filename=path.join(root,relative),m=new Module(filename,module);m.paths=module.paths;const req=m.require.bind(m);m.require=name=>{
 if(name==='server-only')return {};
 if(name==='next/server')return {NextResponse:{json:(b,o)=>Response.json(b,o)},after:fn=>{(s.after??=[]).push(fn);}};
 if(name==='@/lib/supabase/service')return {createAdminClient:()=>({rpc:(name,args)=>{(s.calls??=[]).push({name,args});const result=Promise.resolve(s.rpc?s.rpc(name,args):{data:args.p_id,error:s.dbError});result.setHeader=(key,value)=>{(s.rpcHeaders??={})[key]=value;return result;};result.abortSignal=()=>result;return result;}})};
 if(name==='@/lib/business-api')return {businessSession:async()=>s.adminDb?{supabase:s.adminDb}:{response:Response.json({error:'denied'},{status:s.denied||403})},businessError:()=>Response.json({error:'error'},{status:500})};
 if(name==='@/lib/consultation-email'&&s.mockMail)return {sendConsultationEmail:async()=>{s.sent=true;if(s.mailError)throw Error('fake');}};
 if(name.startsWith('@/')&&name.endsWith('.json'))return require(path.join(root,name.slice(2)));
 if(name.startsWith('@/lib/'))return load(name.slice(2)+'.ts',s);
 if(name.startsWith('./')&&name.endsWith('.json'))return require(path.join(path.dirname(filename),name));
 if(name.startsWith('./')&&!name.endsWith('.json'))return load(path.relative(root,path.join(path.dirname(filename),name+'.ts')),s);
 return req(name);
 };m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);return m.exports;}
function env(){delete process.env.TURNSTILE_CONSULTATIONS_ENABLED;process.env.CONSULTATIONS_ENABLED='true';process.env.CONSULTATIONS_HASH_KEY='synthetic-test-only-key';process.env.APP_ORIGIN='https://portal.example.test';delete process.env.VERCEL;delete process.env.CONSULTATIONS_EMAIL_ENABLED;delete process.env.CONSULTATIONS_RECEIPT_ENABLED;}
function request(body=input(),headers={}){return new Request('https://portal.example.test/api/consultations',{method:'POST',headers:{origin:'https://portal.example.test','content-type':'application/json',...headers},body:JSON.stringify(body)});}
test('mapping never treats custom or university as HSGQG; public curriculum preserves the new approved topic codes and titles',()=>{const learning=load('lib/public-learning.ts');for(const level of ['thcs','thpt']){assert.equal(learning.recommendedProgram(level,'specialist'),'co-ban');assert.equal(learning.recommendedProgram(level,'thcs'),'co-ban');assert.equal(learning.recommendedProgram(level,'province'),'nang-cao');assert.equal(learning.recommendedProgram(level,'national'),'hsgqg');}assert.equal(learning.recommendedProgram('university','national'),'consultation');assert.equal(learning.recommendedProgram('thpt','custom'),'consultation');assert.equal(learning.validGoal('__proto__'),'undecided');for(const [slug,code] of [['co-ban','basic'],['nang-cao','advanced']]){const source=require('../../lib/learning-curriculum-20260922.json').find(t=>t.program===code);const stages=learning.publicStages(slug);assert.equal(stages.length,source.stages.length);assert.deepEqual(stages.flatMap(s=>s.lessons),source.stages.flatMap(s=>s.lessons.map(({code,title})=>({range:code,title}))));assert.doesNotMatch(JSON.stringify(stages),/Đề xuất|30 buổi|35 buổi/);}});
test('public API denies foreign or missing origin, malformed/oversized input, honeypot and missing consent before DB',async()=>{env();const s={mockMail:true},route=load('app/api/consultations/route.ts',s);for(const headers of [{origin:'https://evil.test'},{origin:''}])assert.equal((await route.POST(request(input(),headers))).status,403);for(const patch of [{consent:false},{website:'bot'},{phone:'123'},{role:'admin'},{message:'a'.repeat(2001)},{program:'hsgqg'}])assert.equal((await route.POST(request({...input(),...patch}))).status,422);assert.equal((await route.POST(request({...input(),message:'a'.repeat(20000)}))).status,413);assert.equal(s.calls,undefined);});
test('intake checks its own Turnstile action before saving or scheduling email', async t => {
  env();
  Object.assign(process.env, {
    TURNSTILE_CONSULTATIONS_ENABLED: 'true', TURNSTILE_LOGIN_ENABLED: 'false',
    TURNSTILE_SITE_KEY: 'fixture-site-key', TURNSTILE_SECRET_KEY: 'fixture-secret',
  });
  const state = {mockMail: true};
  const route = load('app/api/consultations/route.ts', state);
  const submit = token => route.POST(request(input(), token ? {'X-CSAT-Turnstile': token} : {}));
  const valid = {success: true, hostname: 'portal.example.test', action: 'consultation_submit', challenge_ts: new Date().toISOString()};
  const fetcher = t.mock.method(global, 'fetch', async () => Response.json(valid));
  assert.equal((await submit()).status, 403);
  assert.equal(fetcher.mock.callCount(), 0);
  for (const invalid of [{action: 'login_page'}, {hostname: 'other.example.test'}, {challenge_ts: new Date(Date.now()-301000).toISOString()}, {success: false}]) {
    fetcher.mock.mockImplementation(async () => Response.json({...valid, ...invalid}));
    assert.equal((await submit('fixture-token')).status, 403);
  }
  fetcher.mock.mockImplementation(async () => { throw new Error('fixture timeout'); });
  assert.equal((await submit('fixture-token')).status, 503);
  assert.equal(state.calls, undefined);
  assert.equal(state.after, undefined);
  fetcher.mock.mockImplementation(async () => Response.json(valid));
  assert.equal((await submit('new-fixture-token')).status, 201);
  assert.deepEqual(JSON.parse(fetcher.mock.calls.at(-1).arguments[1].body), {secret:'fixture-secret', response:'new-fixture-token'});
  assert.equal(state.calls.length, 1);
  assert.equal(state.after.length, 1);
  assert.ok(!JSON.stringify(state.calls).includes('fixture-token'));
});
test('registration schedules mail only after confirmed save; provider failure cannot undo acceptance',async()=>{
 env();const s={mockMail:true,mailError:true},route=load('app/api/consultations/route.ts',s),result=await route.POST(request());
 assert.equal(result.status,201);assert.equal((await result.json()).request_id,input().request_id);assert.equal(s.sent,undefined);assert.equal(s.after.length,1);
 const log=console.error,logs=[];try{console.error=message=>logs.push(message);await s.after[0]();}finally{console.error=log;}
 assert.equal(s.sent,true);assert.deepEqual(logs,['registration_email_processing_failed']);
 assert.equal(s.calls.length,1);assert.equal(s.calls[0].name,'submit_registration');assert.match(s.calls[0].args.p_source_hash,/^[a-f0-9]{64}$/);assert.ok(!('request_id' in s.calls[0].args.p_data));
 for(const [code,status] of [['P0429',429],['23505',409],['oops',503]]){s.dbError={code};s.sent=false;assert.equal((await route.POST(request())).status,status);assert.equal(s.sent,false);assert.equal(s.after.length,1);}
});
test('RPC receives a keyed hash and only a boolean marker for valid Vercel sources', async () => {
 env();
 try {
  for (const [vercel,source,expected] of [
   ['1','192.0.2.10','192.0.2.10'], ['1','2001:db8::15','2001:db8::15'],
   ['0','192.0.2.10',undefined], ['1','invalid',undefined], ['1','fe80::1%eth0',undefined], ['1','',undefined],
  ]) {
   process.env.VERCEL=vercel;
   const state={mockMail:true}, route=load('app/api/consultations/route.ts',state);
   const response=await route.POST(request(input(),{'x-vercel-forwarded-for':source,'x-csat-sender-ip':'198.51.100.9','x-forwarded-for':'198.51.100.9'}));
   assert.equal(response.status,201);
   assert.deepEqual(state.rpcHeaders,expected?{'x-csat-verified-source':'1'}:undefined);
   assert.match(state.calls[0].args.p_source_hash,/^[a-f0-9]{64}$/);
   if(expected) assert.ok(!JSON.stringify(state.calls[0].args).includes(expected));
   const key=expected||(vercel==='1'?'unknown':'local');
   assert.equal(state.calls[0].args.p_source_hash,require('node:crypto').createHmac('sha256',process.env.CONSULTATIONS_HASH_KEY).update(key).digest('hex'));
  }
 } finally { delete process.env.VERCEL; }
});
test('blocked submission returns retry timing without scheduling mail',async()=>{
 env();const s={mockMail:true,dbError:{code:'P0450',details:'86400'}};
 const r=await load('app/api/consultations/route.ts',s).POST(request());
 assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'86400');
 assert.match((await r.json()).error,/24 giờ/);assert.equal(s.after,undefined);
});
test('admin source operations only accept a request ID and the approved block periods',async()=>{
 const calls=[],rpc=async(name,args)=>{calls.push({name,args});return {data:{available:true,until:null}};};
 const api=load('app/api/admin/consultations/route.ts',{adminDb:{rpc}}),request_id=input().request_id;
 await api.GET(listRequest({source_status:request_id}));
 for(const hours of [24,168])assert.equal((await api.POST(request({action:'block',request_id,hours}))).status,200);
 for(const invalid of [{hours:1},{hours:24,source_hash:'a'.repeat(64)}])assert.equal((await api.POST(request({action:'block',request_id,...invalid}))).status,422);
 const until='2026-12-01T09:10:30.123456+00:00';
 assert.equal((await api.POST(request({action:'unblock',request_id,until}))).status,200);
 assert.deepEqual(calls.map(v=>v.args),[{p_id:request_id,p_action:'status'},{p_id:request_id,p_action:'block',p_hours:24},{p_id:request_id,p_action:'block',p_hours:168},{p_id:request_id,p_action:'unblock',p_expected_until:until}]);
});
test('disabled intake cannot write and admin mutations require authentication',async()=>{env();delete process.env.CONSULTATIONS_ENABLED;const s={mockMail:true};assert.equal((await load('app/api/consultations/route.ts',s).POST(request())).status,503);assert.equal(s.calls,undefined);for(const denied of [401,403]){const r=load('app/api/admin/consultations/route.ts',{denied});assert.equal((await r.POST(request())).status,denied);assert.equal((await r.GET(request())).status,denied);}});
test('mail is disabled locally and on preview even with keys; unconfigured production cannot claim',async()=>{
 env();const s={},mail=load('lib/consultation-email.ts',s);process.env.CONSULTATIONS_EMAIL_ENABLED='true';process.env.RESEND_API_KEY='test-only';process.env.CSAT_EMAIL_FROM='sender@example.test';
 for(const mode of [undefined,'development','preview']){if(mode)process.env.VERCEL_ENV=mode;else delete process.env.VERCEL_ENV;assert.equal((await mail.sendConsultationEmail(input().request_id)).state,'disabled');assert.equal((await mail.processConsultationEmails()).state,'disabled');}
 process.env.VERCEL_ENV='production';for(const sender of ['', 'sender@example.test\r\nBcc:attacker@example.test']){process.env.CSAT_EMAIL_FROM=sender;assert.equal((await mail.sendConsultationEmail(input().request_id)).state,'unconfigured');}
 assert.equal(s.calls,undefined);
});
test('provider timeout stays failed and accepted responses use stable idempotency key with frozen payload',async()=>{env();process.env.VERCEL_ENV='production';process.env.CONSULTATIONS_EMAIL_ENABLED='true';process.env.RESEND_API_KEY='test-only';process.env.CSAT_EMAIL_FROM='sender@example.test';const original=global.fetch;try{const s={rpc:(name)=>({data:name==='claim_registration_email'?{lease_id:'fake-lease',payload:{from:'frozen@example.test',to:['csattutor@gmail.com'],text:'synthetic'}}:true})},mail=load('lib/consultation-email.ts',s);let options;global.fetch=async(url,o)=>{options=o;return Response.json({id:'test-provider'});};assert.equal((await mail.sendConsultationEmail(input().request_id)).state,'accepted');assert.equal(options.headers['Idempotency-Key'],'csat-consultation-'+input().request_id);assert.equal(JSON.parse(options.body).from,'frozen@example.test');global.fetch=async()=>{throw Error('fake timeout');};assert.equal((await mail.sendConsultationEmail(input().request_id)).state,'failed');assert.equal(s.calls.at(-1).args.p_error,'transport_uncertain');}finally{global.fetch=original;delete process.env.CONSULTATIONS_EMAIL_ENABLED;delete process.env.VERCEL_ENV;}});

test('intake requires the database to confirm the saved request ID',async()=>{env();const s={rpc:()=>({data:null,error:null})};assert.equal((await load('app/api/consultations/route.ts',s).POST(request())).status,503);});

test('receipt has an independent switch and key, follows a failed staff attempt, and interleaves the recovery queues',async()=>{
 env();process.env.VERCEL_ENV='production';process.env.CONSULTATIONS_EMAIL_ENABLED='true';process.env.CONSULTATIONS_RECEIPT_ENABLED='true';process.env.CSAT_EMAIL_FROM='CSAT <sender@example.test>';process.env.RESEND_API_KEY='test-only';
 const fetch=global.fetch,timer=global.setTimeout;
 try{
  global.setTimeout=cb=>timer(cb,0);const sent=[];
  const s={rpc:(name,args)=>{
   if(name==='claim_registration_email')return {data:{lease_id:'lease-'+args.p_kind,payload:{to:[args.p_kind==='staff'?'csattutor@gmail.com':'parent@example.test'],text:args.p_kind}}};
   if(name==='pending_consultation_emails'||name==='pending_registration_receipts')return {data:[input().request_id]};
   return {data:true};
  }};
  global.fetch=async(url,options)=>{sent.push(options);return options.headers['Idempotency-Key'].startsWith('csat-consultation-')?Response.json({},{status:429}):Response.json({id:'receipt-provider'});};
  const mail=load('lib/consultation-email.ts',s);
  const result=await mail.sendConsultationEmail(input().request_id);assert.equal(result.state,'failed');assert.equal(result.receipt_state,'accepted');
  assert.equal(sent[1].headers['Idempotency-Key'],'csat-registration-receipt-'+input().request_id);
  assert.equal(s.calls.at(-1).name,'finish_registration_receipt');assert.equal(s.calls.at(-1).args.p_provider,'receipt-provider');
  assert.ok(s.calls.find(c=>c.name==='claim_registration_email').args.p_templates.registration_receipt);
  const batch=await mail.processConsultationEmails();assert.equal(batch.accepted,1);assert.equal(batch.failed,1);
  assert.deepEqual(s.calls.filter(c=>c.name==='claim_registration_email').map(c=>c.args.p_kind),['staff','receipt','staff','receipt']);
  process.env.CONSULTATIONS_EMAIL_ENABLED='false';const receiptOnly=await mail.sendConsultationEmail(input().request_id);assert.equal(receiptOnly.state,'disabled');assert.equal(receiptOnly.receipt_state,'accepted');
  const before=sent.length;process.env.VERCEL_ENV='preview';await mail.sendConsultationEmail(input().request_id);assert.equal(sent.length,before);
 }finally{global.fetch=fetch;global.setTimeout=timer;delete process.env.CONSULTATIONS_RECEIPT_ENABLED;delete process.env.VERCEL_ENV;}
});

test('registration drain honors persisted results, bounded time and stable provider payload without a real network',async()=>{
 env();process.env.VERCEL_ENV='production';process.env.CONSULTATIONS_EMAIL_ENABLED='true';process.env.RESEND_API_KEY='test-only';process.env.CSAT_EMAIL_FROM='sender@example.test';
 const fetch=global.fetch,timer=global.setTimeout;
 try{
  global.setTimeout=cb=>timer(cb,0);let calls=0;
  const payload={from:'frozen@example.test',to:['csattutor@gmail.com','canhthotho2007@gmail.com','phantranthiennhan1310@gmail.com'],subject:'Synthetic',text:'Synthetic only'};
  const s={rpc:(name,args)=>({data:name==='pending_consultation_emails'?[input().request_id,'30000000-0000-4000-8000-000000000002']:name==='claim_registration_email'?{lease_id:'fixture',payload}:args.p_provider==='provider-fixture'})};
  global.fetch=async(url,options)=>{calls++;assert.deepEqual(JSON.parse(options.body),payload);if(calls===2)return Response.json({},{status:429});return Response.json({id:'provider-fixture'});};
  const mail=load('lib/consultation-email.ts',s),result=await mail.processConsultationEmails();
  assert.equal(result.accepted,1);assert.equal(result.failed,1);assert.equal(calls,2);assert.equal(s.calls[0].args.p_limit,20);
  assert.equal(s.calls.at(-1).args.p_error,'provider_http_429');
  const deferred=await mail.processConsultationEmails(Date.now());assert.equal(deferred.deferred,1);assert.equal(calls,2);
  const broken={rpc:()=>({error:{code:'offline'}})};await assert.rejects(()=>load('lib/consultation-email.ts',broken).processConsultationEmails(),/queue unavailable/);
  const lost={rpc:name=>({data:name==='claim_registration_email'?{lease_id:'fixture',payload}:false})};
  global.fetch=async()=>Response.json({id:'provider-fixture'});await assert.rejects(()=>load('lib/consultation-email.ts',lost).sendConsultationEmail(input().request_id),/persistence failed/);
  const invalid={rpc:name=>({data:name==='claim_registration_email'?{lease_id:'fixture',payload}:true})};
  global.fetch=async()=>Response.json({id:''});assert.equal((await load('lib/consultation-email.ts',invalid).sendConsultationEmail(input().request_id)).state,'failed');
  assert.equal(invalid.calls.at(-1).args.p_provider,null);assert.equal(invalid.calls.at(-1).args.p_error,'provider_invalid_response');
 }finally{global.fetch=fetch;global.setTimeout=timer;delete process.env.CONSULTATIONS_EMAIL_ENABLED;delete process.env.VERCEL_ENV;}
});

function adminFixture(failedIndex=-1) {
 const queries=[];
 return {queries,adminDb:{from(table){const index=queries.length,steps=[['from',table]];queries.push(steps);const chain={};
  for(const method of ['select','order','range','or','eq','like','ilike','gte','lt','is'])chain[method]=(...args)=>{steps.push([method,...args]);return chain;};
  chain.then=(resolve,reject)=>Promise.resolve({data:index===0?[]:null,count:index===0?0:3,error:index===failedIndex?{code:'offline'}:null}).then(resolve,reject);return chain;
 }}};
}
const listRequest=query=>new Request('https://portal.example.test/api/admin/consultations?'+new URLSearchParams(query));
test('admin intake filters use bounded pagination, normalized phone, source and Vietnam date boundaries',async()=>{
 const s=adminFixture(),r=await load('app/api/admin/consultations/route.ts',s).GET(listRequest({q:'+84 912-345-678',status:'new',course:'K',source:'roadmap',from:'2026-10-01',to:'2026-10-14',offset:'50'}));
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');
 const steps=s.queries[0];for(const expected of [['range',50,99],['eq','status','new'],['eq','data->>course','K'],['or','data->>source_path.like./roadmap%,data->>source_path.like./lo-trinh%'],['ilike','data->>phone','%0912345678%'],['gte','created_at','2026-10-01T00:00:00+07:00'],['lt','created_at','2026-10-14T17:00:00.000Z']])assert.ok(steps.some(step=>JSON.stringify(step)===JSON.stringify(expected)),JSON.stringify(expected));
 const body=await r.json();assert.equal(body.completedCount,3);assert.equal(s.queries.length,4);assert.ok(s.queries.slice(1).every(steps=>!steps.some(step=>step[0]==='ilike'||step[0]==='gte')),'Summary covers all requests, not only filtered results');
});
test('admin intake rejects malformed dates, reversed dates, expressions and unbounded filters before querying',async()=>{
 for(const query of [{q:'x%,status.eq.new'},{q:'a'.repeat(101)},{from:'2026-02-30'},{from:'2026-11-01',to:'2026-10-01'},{offset:'-1'},{offset:'Infinity'},{status:'unknown'},{source:'external'},{course:'D'}]){
  const s=adminFixture();assert.equal((await load('app/api/admin/consultations/route.ts',s).GET(listRequest(query))).status,422);assert.equal(s.queries.length,0);
 }
});
test('admin intake preserves Unicode search and legacy source; summary failures do not masquerade as zero',async()=>{
 const s=adminFixture();assert.equal((await load('app/api/admin/consultations/route.ts',s).GET(listRequest({q:'Nguyễn An',source:'legacy'}))).status,200);
 assert.ok(s.queries[0].some(step=>step[0]==='ilike'&&step[2]==='%Nguyễn An%'));assert.ok(s.queries[0].some(step=>step[0]==='is'&&step[1]==='data->>source_path'&&step[2]===null));
 for(const index of [0,1,2,3])assert.equal((await load('app/api/admin/consultations/route.ts',adminFixture(index)).GET(listRequest({}))).status,500);
});
