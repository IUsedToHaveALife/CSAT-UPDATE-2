const assert = require('node:assert/strict');
const { test } = require('node:test');
// Each test file runs in its own process; do not inherit a deployment/preview origin.
process.env.APP_ORIGIN = 'https://portal.test';
process.env.TURNSTILE_LOGIN_ENABLED = 'false';
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname,'../..');
// Synthetic key used only by the local test process.
process.env.SUPABASE_SERVICE_ROLE_KEY='test-only-service-key';
const id = n => '30000000-0000-4000-8000-'+String(n).padStart(12,'0');
function state(overrides={}) { return {
  user:{id:id(1),app_metadata:{role:'admin'}}, calls:[], cookies:[],
  parent_accounts:[{parent_id:id(2),phone:'0912345678',active:true}],students:[{student_id:id(11),is_deleted:false}],
  targetUser:{id:id(2),app_metadata:{role:'parent'}}, ...overrides,
}; }
function client(s) {
  const call = (name, payload, result) => { s.calls.push({name,payload}); return Promise.resolve(result); };
  return {
    auth:{
      exchangeCodeForSession:code=>call('exchangeCode',code,{data:{session:null,user:s.user},error:s.exchangeError||null}),
      signInWithOAuth:payload=>call('oauth',payload,{data:{url:'https://accounts.google.com/synthetic'},error:s.oauthError||null}),
      getClaims:()=>call('claims',null,{data:{claims:{session_id:id(50)}}}),
      getUser:()=>call('getUser',null,{data:{user:s.user}}),
      signInWithPassword:payload=>call('login',payload,{data:{user:s.targetUser,session:s.loginError?null:{access_token:'synthetic'}},error:s.loginError||null}),
      signOut:payload=>call('logout',payload,{error:s.logoutError||null}),
      updateUser:payload=>call('password',payload,{error:s.passwordError||null}),
      admin:{
        createUser:payload=>call('create',payload,{data:{user:s.targetUser},error:s.createError||null}),
        deleteUser:payload=>call('delete',payload,{error:s.cleanupError||null}),
        getUserById:payload=>call('target',payload,{data:{user:s.targetUser},error:s.targetError||null}),
        updateUserById:(uid,payload)=>call('reset',{uid,...payload},{error:s.resetError||null}),
      },
    },
    rpc:(name,payload)=>call(name,payload,{data:s.rpcResults?.[name]??s.rpcData??(['consume_auth_attempt','parent_phone_session_valid'].includes(name)?true:'ok'),error:s.rpcError||null}),
    from(table) {
      const filters=[]; let single=false, mutation=null;
      const chain = {
        insert(payload){mutation='insert';s.calls.push({name:'insert:'+table,payload});return chain;},
        update(payload){mutation='update';s.calls.push({name:'update:'+table,payload});return chain;},
        select(){return chain;}, limit(){return chain;}, order(){return chain;}, range(){return chain;},ilike(column,pattern){s.calls.push({name:'ilike',payload:{column,pattern}});return chain;},
        eq(k,v){filters.push(r=>r[k]===v);return chain;}, in(k,v){filters.push(r=>v.includes(r[k]));return chain;},
        single(){single=true;return chain;},
        then(resolve,reject){const rows=(s[table]||[]).filter(r=>filters.every(f=>f(r)));return Promise.resolve({data:single?rows[0]||null:rows,error:(mutation?s.mutationErrors?.[table]:s.queryErrors?.[table])||null,count:rows.length}).then(resolve,reject);},
      }; return chain;
    },
  };
}
function load(relative,s) {
  const filename = path.join(root,relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod = new Module(filename,module); mod.paths = module.paths;
  const baseRequire = mod.require.bind(mod);
  mod.require = name => {
    if(name.startsWith('.')) name='@/'+path.relative(root,path.resolve(path.dirname(filename),name)).replaceAll('\\','/');
    if(name==='@supabase/supabase-js') return {createClient:()=>client(s)};
    if(name==='server-only') return {};
    if(name==='@/lib/login-security') return load('lib/login-security.ts',s);
    if(name==='@/lib/login-captcha') return load('lib/login-captcha.ts',s);
    if(name==='@/lib/business-api') return load('lib/business-api.ts',s);
    if(name==='@/lib/auth-routing') return load('lib/auth-routing.ts',s);
    if(name==='next/navigation') return {redirect: url => {throw new Error('redirect:'+url);}};
    if(name==='@/lib/parent-auth') return load('lib/parent-auth.ts',s);
    if(name==='next/server') return {NextResponse:{json:(body,init)=>Response.json(body,init),redirect:url=>Response.redirect(url,307)}};
    if(name==='next/headers') return {cookies:async()=>({set:(...args)=>{if(s.cookieWriteFailure)throw Error('Synthetic private provider detail');s.cookies.push(args);(s.cookieValues ||= {})[args[0]]=args[1];},get:name=>s.cookieValues?.[name]?{value:s.cookieValues[name]}:undefined})};
    if(name==='@/lib/supabase/server') return {createClient:async()=>client(s)};
    if(name==='@/lib/supabase/service') return {createAdminClient:()=>{s.calls.push({name:'service'});return client(s);}};
    if(name==='@/lib/rate-limit') return {rateLimit:()=>({success:!s.limited}),getClientIp:()=> '127.0.0.1'};
    if(name==='@/lib/parents'||name==='./parents') return load('lib/parents.ts',s);
    if(name==='@/lib/parent-lookup') return load('lib/parent-lookup.ts',s);
    if(name.startsWith('@/')) return load(name.slice(2)+(name.endsWith('.ts')?'':'.ts'),s);
    return baseRequire(name);
  };
  mod._compile(compiled,filename);return mod.exports;
}
const manage = 'app/api/admin/parents/route.ts';
const login = 'app/api/parents/auth/route.ts';
const password = 'app/api/parents/password/route.ts';
const createBody = {reason:'verified',action:'create',name:'Parent',phone:'0912 345 678',studentIds:[id(11)]};
function post(route,s,body,origin='https://portal.test',headers={}) { return load(route,s).POST(new Request('https://portal.test/api',{method:'POST',headers:{'Content-Type':'application/json',...(origin?{origin}:{}),...headers},body:JSON.stringify(body)})); }
const did = (s,name) => s.calls.filter(c=>c.name===name);

function captchaConfig(t) {
 const names=['TURNSTILE_LOGIN_ENABLED','TURNSTILE_SITE_KEY','TURNSTILE_SECRET_KEY','APP_ORIGIN','VERCEL_ENV'];
 const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
 Object.assign(process.env,{TURNSTILE_LOGIN_ENABLED:'true',TURNSTILE_SITE_KEY:'synthetic-sitekey',TURNSTILE_SECRET_KEY:'synthetic-captcha-secret',APP_ORIGIN:'https://portal.test'});
 t.after(()=>{for(const name of names){if(previous[name]===undefined)delete process.env[name];else process.env[name]=previous[name];}});
 return load('lib/login-captcha.ts',state());
}

test('login CAPTCHA fails closed on configuration errors and protects secret from page props',async t=>{
 const captcha=captchaConfig(t);let calls=0;const fetcher=async()=>{calls++;throw Error('Must not call');};
 assert.deepEqual(captcha.loginCaptchaPresentation(),{enabled:true,siteKey:'synthetic-sitekey'});
 for(const flag of ['true','typo']){
  process.env.TURNSTILE_LOGIN_ENABLED=flag;process.env.TURNSTILE_SECRET_KEY='';
  assert.equal((await captcha.verifyLoginCaptcha('token','login_page',fetcher)).status,503);
  assert.deepEqual(captcha.loginCaptchaPresentation(),{enabled:true,siteKey:''});
 }
 process.env.TURNSTILE_LOGIN_ENABLED='false';
 assert.deepEqual(await captcha.verifyLoginCaptcha(undefined,'login_page',fetcher),{ok:true});assert.equal(calls,0);
});

test('login CAPTCHA validates hostname/action/expiry and fails safely on network or malformed responses',async t=>{
 const {verifyLoginCaptcha}=captchaConfig(t);
 const valid={success:true,hostname:'portal.test',action:'login_page',challenge_ts:new Date().toISOString()};
 let calls=0;
 const fetcher=async(url,options)=>{
  calls++;assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.deepEqual(JSON.parse(options.body),{secret:'synthetic-captcha-secret',response:'synthetic-token'});
  assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.ok(options.signal);
  return Response.json(valid);
 };
 for(const token of [undefined,'','x'.repeat(2049)])assert.equal((await verifyLoginCaptcha(token,'login_page',fetcher)).status,403);
 assert.equal(calls,0);assert.deepEqual(await verifyLoginCaptcha('synthetic-token','login_page',fetcher),{ok:true});
 for(const result of [null,{...valid,success:false},{...valid,hostname:'attacker.test'},{...valid,action:'wrong_action'},{...valid,challenge_ts:'invalid'},{...valid,challenge_ts:new Date(Date.now()-301000).toISOString()}]){
  assert.equal((await verifyLoginCaptcha('synthetic-token','login_page',async()=>Response.json(result))).status,403);
 }
 for(const fail of [async()=>{throw Error('timeout');},async()=>new Response('unavailable',{status:503}),async()=>new Response('not JSON')]){
  assert.equal((await verifyLoginCaptcha('synthetic-token','login_page',fail)).status,503);
 }
});

test('official CAPTCHA test keys cannot be used on a deployed hostname',async t=>{
 const captcha=captchaConfig(t);process.env.TURNSTILE_SITE_KEY='1x00000000000000000000AA';
 assert.equal(captcha.loginCaptchaPresentation().siteKey,'');
 process.env.APP_ORIGIN='http://127.0.0.1:3197';process.env.VERCEL_ENV='development';
 assert.equal(captcha.loginCaptchaPresentation().siteKey,'1x00000000000000000000AA');
 process.env.VERCEL_ENV='production';assert.equal(captcha.loginCaptchaPresentation().siteKey,'');
});

test('verification bootstrap, idempotency, proof binding, logout and both login endpoints',async t=>{
 const captcha=captchaConfig(t),route='app/api/auth/verification/route.ts';
 const previousFetch=global.fetch;t.after(()=>{global.fetch=previousFetch;});
 let verifies=0;
 global.fetch=async(url,options)=>{
  verifies++;assert.equal(JSON.parse(options.body).idempotency_key,id(80));
  return Response.json({success:true,hostname:'portal.test',action:'login_page',challenge_ts:new Date().toISOString()});
 };
 const s=state({targetUser:{id:id(1),app_metadata:{role:'admin'}}});
 const payload={action:'verify',captchaToken:'synthetic-token',requestId:id(80)};
 assert.equal((await post(route,s,payload)).status,409);assert.equal(verifies,0);assert.equal(s.calls.length,0);
 let response=await post(route,s,{action:'status'});
 const boot=await response.json();assert.equal(boot.verified,false);assert.equal(boot.cookieReady,false);assert.match(boot.requestId,/^[a-f0-9-]{36}$/);assert.match(response.headers.get('cache-control'),/private, no-store/);
 assert.equal((await(await post(route,s,{action:'status'})).json()).cookieReady,true);
 const cookie=s.cookies[0];assert.equal(cookie[0],'csat_login_binding');assert.match(cookie[1],/^[a-f0-9]{64}$/);
 assert.deepEqual(cookie[2],{httpOnly:true,secure:true,sameSite:'strict',path:'/'});
 response=await post(route,s,payload);assert.equal(response.status,200);
 const {proof}=await response.json();assert.ok(proof);assert.equal(verifies,1);
 assert.equal((await (await post(route,s,payload)).json()).proof,proof,'Response-loss retry is deterministic');
 const headers={'X-CSAT-Login-Verification':proof};
 assert.equal((await (await post(route,s,{action:'status'},'https://portal.test',headers)).json()).verified,true);
 const before=verifies;
 for(const [endpoint,body] of [[login,{}],['app/api/auth/login/route.ts',{email:'staff@example.test',password:'synthetic-only'}]]){
  assert.equal((await post(endpoint,s,body,'https://portal.test',headers)).status,200);
  assert.equal((await post(endpoint,s,{...body,captchaToken:'legacy'},'https://portal.test',headers)).status,403);
  for(const invalid of ['',proof.slice(0,-1)+(proof.endsWith('a')?'b':'a'),'x'.repeat(5000)]){
   const other=state({cookieValues:{...s.cookieValues}});
   const r=await post(endpoint,other,body,'https://portal.test',{'X-CSAT-Login-Verification':invalid});
   assert.equal(r.status,403);assert.equal((await r.json()).code,'LOGIN_VERIFICATION_REQUIRED');assert.equal(other.calls.length,0);
  }
  const other=state();assert.equal((await post(endpoint,other,body,'https://portal.test',headers)).status,403);
  assert.equal((await post(endpoint,state(),body,'https://foreign.test',headers)).status,403);
 }
 assert.equal(verifies,before,'Login and status never call Cloudflare');
 const copied=state({cookieValues:{csat_login_binding:'b'.repeat(64)}});
 assert.equal((await post(login,copied,{},'https://portal.test',headers)).status,403,'Proof cannot move to another browser binding');
 const originalSecret=process.env.TURNSTILE_SECRET_KEY;
 process.env.TURNSTILE_SECRET_KEY='rotated-synthetic-secret';
 assert.equal((await post(login,s,{},'https://portal.test',headers)).status,403,'Secret rotation invalidates proof');
 process.env.TURNSTILE_SECRET_KEY=originalSecret;
 const clock=Date.now;t.after(()=>{Date.now=clock;});Date.now=()=>clock()+7*86400000;
 assert.equal((await post(login,s,{},'https://portal.test',headers)).status,200,'Tab proof has no fixed timeout');Date.now=clock;
 const firstBinding=s.cookieValues.csat_login_binding;
 await post(route,s,{action:'status'});assert.equal(s.cookieValues.csat_login_binding,firstBinding,'New tab bootstrap cannot rotate shared binding');
 await post('app/api/parents/logout/route.ts',s,{});
 assert.equal((await (await post(route,s,{action:'status'},'https://portal.test',headers)).json()).verified,false);
 assert.notEqual(s.cookieValues.csat_login_binding,firstBinding,'Logout invalidates all old tab proofs');
 assert.equal((await post(route,state(),payload,'https://foreign.test')).status,403);
 assert.equal((await post(route,state(),{...payload,requestId:'bad'})).status,422);
 assert.equal((await post(route,state(),{...payload,captchaToken:'x'.repeat(5000)})).status,422);
});

test('verification failures never issue proof, bypass limits or mutate Auth cookies',async t=>{
 captchaConfig(t);const previousFetch=global.fetch;t.after(()=>{global.fetch=previousFetch;});
 const route='app/api/auth/verification/route.ts',payload={action:'verify',captchaToken:'synthetic-token',requestId:id(80)};
 for(const [overrides,status] of [[{rpcData:false},429],[{rpcError:{}},503],[{},403]]){
  const s=state({...overrides,cookieValues:{csat_login_binding:'a'.repeat(64)}});
  global.fetch=async()=>Response.json({success:false});
  const response=await post(route,s,payload);assert.equal(response.status,status);assert.equal((await response.json()).proof,undefined);
  assert.equal(did(s,'login').length,0);assert.equal(did(s,'oauth').length,0);assert.equal(s.cookies.length,0);
 }
});

test('phone normalization accepts full local/international numbers and rejects suffixes',()=>{
  const {normalizeParentPhone}=load('lib/parents.ts',state());
  for(const value of ['0912 345 678','+84 912-345-678','0084912345678']) assert.equal(normalizeParentPhone(value),'0912345678');
  for(const value of ['912345678','12345678','abc0912345678','+1 912345678','++84912345678','0112345678']) assert.equal(normalizeParentPhone(value),null);
});
test('admin endpoints require verified admin; parent lookup never grants admin',async()=>{
  for(const user of [null,{id:id(2),app_metadata:{role:'parent'}},{id:id(2),user_metadata:{role:'admin'},app_metadata:{}}]){
    const s=state({user});assert.equal((await post(manage,s,createBody)).status,403);
    assert.equal((await load(manage,s).GET(new Request('https://portal.test/api'))).status,403);
    assert.equal(did(s,'service').length,0);assert.equal(did(s,'admin_save_family').length,0);
  }
});
test('cross-site parent lookup, logout and admin mutations fail before DB access',async()=>{
  for(const route of [manage,login,password,'app/api/parents/logout/route.ts']){
    const s=state();assert.equal((await post(route,s,createBody,'https://attacker.test')).status,403);assert.equal(s.calls.length,0);
  }
});
test('admin creates a phone contact through guarded RPC without provisioning Auth or passwords',async()=>{
  const s=state();const response=await post(manage,s,createBody);const body=await response.json();
  assert.equal(response.status,200);assert.equal(body.password,undefined);
  assert.deepEqual(did(s,'admin_save_family')[0].payload,{p_parent_id:null,p_display_name:'Parent',p_phone:'0912345678',p_students:[id(11)],p_reason:'verified',p_active:true,p_revision:null});
  assert.equal(did(s,'create').length,0);assert.equal(did(s,'service').length,0);
});
test('validation, duplicate phone and missing migration errors are surfaced without Auth mutations',async()=>{
  for(const [rpcError,code] of [[{code:'23505'},409],[{code:'PGRST202'},503],[{code:'22023'},400]]){
    const s=state({rpcError});assert.equal((await post(manage,s,createBody)).status,code);assert.equal(did(s,'create').length,0);
  }
  const s=state();assert.equal((await post(manage,s,{...createBody,studentIds:[id(11),id(11)]})).status,400);assert.equal(did(s,'admin_save_family').length,0);
});
test('family edits require revision and reason, including last child removal',async()=>{
 const body={reason:'verified',action:'update',parentId:id(2),name:'Edited',phone:'0987654321',studentIds:[id(11)],active:false,revision:2};
 const s=state();assert.equal((await post(manage,s,body)).status,200);
 assert.deepEqual(did(s,'admin_save_family')[0].payload,{p_parent_id:id(2),p_display_name:'Edited',p_phone:'0987654321',p_students:[id(11)],p_reason:'verified',p_active:false,p_revision:2});
 assert.equal((await post(manage,state(),{...body,revision:undefined})).status,400);
 assert.equal((await post(manage,state(),{...body,studentIds:[]})).status,200);
 assert.equal((await post(manage,state(),{...body,reason:' '})).status,400);
 assert.equal((await post(manage,state(),{...createBody,studentIds:[]})).status,400);
 assert.equal((await post(manage,s,{...body,studentIds:[id(11),id(12)]})).status,200);
 assert.deepEqual(did(s,'admin_save_family')[1].payload.p_students,[id(11),id(12)]);
 assert.equal((await post(manage,state({rpcError:{code:'40001'}}),body)).status,409);
});

test('new sibling and transfer use dedicated versioned RPCs',async()=>{
 const s=state(), shared={parentId:id(2),revision:2,reason:'verified'};
 assert.equal((await post(manage,s,{...shared,action:'newChild',name:'Sibling',birth:'2015-05-12'})).status,200);
 assert.deepEqual(did(s,'admin_new_child')[0].payload,{p_parent:id(2),p_revision:2,p_name:'Sibling',p_birth:'2015-05-12',p_reason:'verified'});
 const move={...shared,action:'move',target:id(3),student:id(12)};
 assert.equal((await post(manage,s,move)).status,400);
 assert.equal((await post(manage,s,{...move,targetRevision:4})).status,200);
 assert.deepEqual(did(s,'admin_move_child')[0].payload,{p_from:id(2),p_to:id(3),p_student:id(12),p_from_revision:2,p_to_revision:4,p_reason:'verified'});
});

test('retired parent password endpoint never calls Auth or database',async()=>{
 const s=state();assert.equal((await post(password,s,{current_password:'old',password:'new',confirmation:'new'})).status,410);assert.equal(s.calls.length,0);
 assert.equal((await post(manage,state(),{action:'reset_password',authUid:id(2)})).status,400);
});

test('Google OAuth starts PKCE with fixed callback and rejects legacy phone login',async()=>{
 const s=state({user:null});const r=await post(login,s,{});assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{url:'https://accounts.google.com/synthetic'});
 assert.deepEqual(did(s,'oauth')[0].payload,{provider:'google',options:{redirectTo:'https://portal.test/auth/callback',skipBrowserRedirect:true}});
 assert.equal((await post(login,state(),{phone:'0912345678'})).status,422);
 assert.equal(did(s,'start_parent_phone_session').length,0);
 for(const [override,status] of [[{rpcError:{code:'offline'}},503],[{rpcResults:{consume_auth_attempt:false}},429],[{oauthError:{message:'offline'}},503]]){
  assert.equal((await post(login,state(override),{})).status,status);
 }
});

test('parent session requires verified Auth and current DB linkage; legacy cookie grants nothing',async()=>{
 const old={csat_parent_lookup:'a'.repeat(43),parent_session:'0912345678'};
 assert.equal(await load('lib/parent-auth.ts',state({user:null,cookieValues:old})).parentSession(),null);
 const s=state({user:{id:id(1),app_metadata:{provider:'google'}},rpcResults:{parent_access:{state:'active',student_id:id(11)}}});
 const session=await load('lib/parent-auth.ts',s).parentSession();assert.equal(session.access.student_id,id(11));
 assert.equal(did(s,'getUser').length,1);assert.equal(did(s,'parent_access').length,1);
 await assert.rejects(()=>load('lib/parent-auth.ts',state({rpcError:{code:'offline'}})).parentSession());
});

test('parent phone claim is authenticated, bounded and does not reveal owner identity',async()=>{
 const route='app/api/parents/link/route.ts';
 assert.equal((await post(route,state({user:null}),{phone:'0912345678'})).status,401);
 const s=state({user:{id:id(1),app_metadata:{provider:'google'}},rpcResults:{claim_parent_phone:{code:'PHONE_ALREADY_LINKED'}}});
 const response=await post(route,s,{phone:'+84 912 345 678'});assert.equal(response.status,409);
 assert.equal((await response.json()).code,'PHONE_ALREADY_LINKED');
 assert.deepEqual(did(s,'claim_parent_phone')[0].payload,{p_phone:'0912345678'});
 assert.equal((await post(route,state({user:{id:id(1),app_metadata:{provider:'google'}}}),{phone:'0912345678',studentId:id(11)})).status,422);
});

test('logout ends the local Supabase session and clears obsolete lookup cookies',async()=>{
 const s=state();assert.equal((await post('app/api/parents/logout/route.ts',s,{})).status,200);
 assert.deepEqual(did(s,'logout')[0].payload,{scope:'local'});
 assert.deepEqual(s.cookies.map(c=>c[0]).sort(),['csat_login_binding','csat_parent_lookup','parent_session']);
 assert.ok(s.cookies.every(c=>c[2].maxAge===0));
 assert.equal((await post('app/api/parents/logout/route.ts',state({logoutError:{message:'offline'}}),{})).status,503);
});

test('all three portals reject cross-role entry and resume only their own sessions',()=>{
 const {authRedirect}=load('lib/auth-routing.ts',state());
 for(const role of ['parent','admin','tutor']){
  const user={app_metadata:{role,provider:'google'}};
  const own=role==='parent'?'parents':role;
  const home=role==='parent'?'/parents':'/'+role+'/dashboard';
  for(const area of ['admin','tutor','parents']){
   for(const suffix of ['/dashboard','/classes/example','/account']){
    assert.equal(authRedirect('/'+area+suffix,user),area===own?null:home);
   }
  }
  assert.equal(authRedirect('/login',user),home);
 }
 assert.equal(authRedirect('/parents',null),'/login');
 assert.equal(authRedirect('/tutor/classes',null),'/login?role=tutor');
 assert.equal(authRedirect('/admin/parents',{user_metadata:{role:'admin'}}),'/access-denied');
 assert.equal(authRedirect('/tutor/dashboard',{app_metadata:{role:'invalid'}}),'/access-denied');
 assert.equal(authRedirect('/tutor/dashboard',{app_metadata:{role:'tutor'}},false),'/access-denied');
});
test('same-origin checks use forwarded authority and reject foreign or opaque origins',()=>{
  const {isSameOrigin}=load('lib/parents.ts',state());const req=origin=>new Request('http://localhost:3000/api',{headers:{host:'portal.test','x-forwarded-proto':'https',origin}});
  const configuredOrigin=process.env.APP_ORIGIN;
  try {
    delete process.env.APP_ORIGIN;
    assert.equal(isSameOrigin(req('https://portal.test')),true);
    for(const origin of ['https://attacker.test','http://portal.test','null','not-a-url'])assert.equal(isSameOrigin(req(origin)),false);
  } finally {
    process.env.APP_ORIGIN=configuredOrigin;
  }
});

test('configured origin takes precedence over request authority and still rejects cross-site requests',()=>{
  const {isSameOrigin}=load('lib/parents.ts',state());
  const req=(origin,extra={})=>new Request('http://localhost:3000/api',{
    headers:{host:'attacker.test','x-forwarded-proto':'https',...(origin?{origin}:{}),...extra},
  });
  assert.equal(isSameOrigin(req('https://portal.test')),true);
  for(const origin of ['https://attacker.test','http://portal.test','https://portal.test:444','null','not-a-url',''])assert.equal(isSameOrigin(req(origin)),false);
  assert.equal(isSameOrigin(req('https://portal.test',{'sec-fetch-site':'cross-site'})),false);
});

test('admin searches domestic storage using local or international prefixes',async()=>{
 for(const q of ['0912','+84912','0084912']){
  const s=state();await load(manage,s).GET(new Request('https://portal.test/api?q='+encodeURIComponent(q)));
  assert.deepEqual(did(s,'ilike')[0].payload,{column:'phone',pattern:'%0912%'});
 }
});

test('staff login performs durable limiting and refuses inactive or unlinked tutor identities',async()=>{
 const route='app/api/auth/login/route.ts',body={email:'staff@example.test',password:'synthetic-only'};
 const admin=state({targetUser:{id:id(1),app_metadata:{role:'admin'}}});
 assert.equal((await post(route,admin,body)).status,200);assert.equal(did(admin,'consume_auth_attempt').length,1);
 const limited=state({rpcResults:{consume_auth_attempt:false}}),limitedResponse=await post(route,limited,body);assert.equal(limitedResponse.status,429);assert.equal(limitedResponse.headers.get('retry-after'),'900');assert.match((await limitedResponse.json()).error,/vượt quá.*15 phút/);assert.equal(did(limited,'login').length,0);
 for(const profile of [[],[{auth_uid:id(3),status:'inactive',is_deleted:false}],[{auth_uid:id(3),status:'active',is_deleted:true}]]){
  const s=state({targetUser:{id:id(3),app_metadata:{role:'tutor'}},tutors:profile});assert.equal((await post(route,s,body)).status,403);assert.equal(did(s,'logout').length,1);
 }
 const s=state();assert.equal((await post(route,s,body,'https://outside.test')).status,403);assert.equal(s.calls.length,0);
});
test('both login endpoints share source budget, isolate identities and bound request bodies',async()=>{
 const {authAttemptKeys}=load('lib/login-security.ts',state());const request=new Request('https://portal.test/api');
 const parent=authAttemptKeys(request,'parent:0912345678'),staff=authAttemptKeys(request,'staff:tutor@example.test');
 assert.equal(parent.p_source,staff.p_source);assert.notEqual(parent.p_identity,staff.p_identity);
 for(const route of [login,'app/api/auth/login/route.ts']){
  const s=state();const r=await post(route,s,{phone:'0912345678',email:'tutor@example.test',password:'x'.repeat(5000)});assert.ok([400,422].includes(r.status));assert.equal(s.calls.length,0);
 }
});

test('missing Origin is rejected before authentication or mutations',async()=>{
 for(const route of [login,password,manage,'app/api/auth/login/route.ts']){const s=state();assert.equal((await post(route,s,{},'')).status,403);assert.equal(s.calls.length,0);}
});

test('tutor create uncertainty preserves Auth and legacy ambiguous delete requires a reload',async()=>{
 const route='app/api/admin/tutors/route.ts';
 const failedCreate=state({mutationErrors:{tutors:{message:'timeout'}}});
 const created=await post(route,failedCreate,{action:'create',name:'Tutor fixture',email:'fixture@example.test',phone:'0912345678'});
 assert.equal(created.status,503);assert.equal(did(failedCreate,'create').length,1);assert.equal(did(failedCreate,'delete').length,0);
 const unreadable=state({queryErrors:{tutors:{message:'offline'}}});
 assert.equal((await post(route,unreadable,{action:'delete',tutor_id:id(21)})).status,422);
 assert.equal(did(unreadable,'update:tutors').length,0);assert.equal(did(unreadable,'reset').length,0);
 const disable=state({tutors:[{tutor_id:id(21),auth_uid:id(22)}],resetError:{message:'provider failed'}});
 assert.equal((await post(route,disable,{action:'delete',tutor_id:id(21)})).status,422);
 assert.equal(did(disable,'update:tutors').length,0);assert.equal(did(disable,'reset').length,0);assert.equal(did(disable,'delete').length,0);
 for(const user of [null,{id:id(2),app_metadata:{role:'parent'}}]){
  const denied=state({user});assert.ok([401,403].includes((await post(route,denied,{action:'delete',tutor_id:id(21)})).status));assert.equal(did(denied,'service').length,0);
 }
});

test('Google callback exchanges PKCE once, ignores client redirect and hides provider errors',async()=>{
 const route='app/auth/callback/route.ts';
 for(const role of [undefined,'tutor','admin']){
  const s=state({user:{id:id(1),app_metadata:{role,provider:'google'}}});
  const r=await load(route,s).GET(new Request('https://portal.test/auth/callback?code=synthetic&next=https://outside.test'));
  assert.equal(r.headers.get('location'),'https://portal.test'+(role?'/'+role+'/dashboard':'/parents'));assert.deepEqual(did(s,'exchangeCode').map(c=>c.payload),['synthetic']);
  assert.equal(did(s,'updateUserById').length,0);assert.equal(did(s,'updateUser').length,0);
 }
 for(const url of ['?error=access_denied','?code='+('x'.repeat(2048)),'?code=expired']){
  const s=state({exchangeError:{message:'Provider-sensitive-detail'}});
  const r=await load(route,s).GET(new Request('https://portal.test/auth/callback'+url));
  assert.equal(r.headers.get('location'),'https://portal.test/login?error=google');
  assert.equal(did(s,'exchangeCode').length,url==='?code=expired'?1:0);
 }
});

test('parent directory accepts the one-to-one PostgREST embedding and preserves a list contract',async()=>{
 const link={student_id:id(11),students:{name:'Fixture student'}};
 for(const embedded of [link,[link],null]){
  const s=state({parent_accounts:[{parent_id:id(2),parent_student_links:embedded,parent_identity_links:{state:'active',revision:1}}],rpcResults:{admin_parent_link_details:{[id(2)]:{google_email:'fixture@example.test'}}}});
  const r=await load(manage,s).GET(new Request('https://portal.test/api'));assert.equal(r.status,200);
  const body=await r.json();assert.deepEqual(body.parents[0].parent_student_links,embedded?[link]:[]);
  assert.equal(body.parents[0].link_details.google_email,'fixture@example.test');
 }
});

test('legacy student API uses the atomic admin RPC, checks Origin/revision and never writes through service role',async()=>{
 const route='app/api/admin/students/route.ts';
 for(const user of [null,{id:id(2),app_metadata:{role:'tutor'}},{id:id(2),user_metadata:{role:'admin'}}]){
  const s=state({user});assert.ok([401,403].includes((await post(route,s,{action:'create',name:'Fixture'})).status));assert.equal(did(s,'admin_save_student').length,0);
 }
 const foreign=state();assert.equal((await post(route,foreign,{action:'create',name:'Fixture'},'https://outside.test')).status,403);assert.equal(foreign.calls.length,0);
 for(const action of ['create','update']){
  const s=state();const body=action==='create'?{action,name:'Fixture',parent_name:'Parent',parent_number:'0912345678'}:{action,student_id:id(11),revision:3,...(action==='update'?{parent_number:'0987654321'}:{})};
  assert.equal((await post(route,s,body)).status,200);assert.equal(did(s,'service').length,0);assert.equal(did(s,'admin_save_student').length,1);
  const payload=did(s,'admin_save_student')[0].payload;assert.equal(payload.p_revision,action==='create'?null:3);
  assert.deepEqual(payload.p_data,action==='update'?{parent_number:'0987654321'}:{name:'Fixture',parent_name:'Parent',parent_number:'0912345678'});
  if(action!=='create'){delete body.revision;assert.equal((await post(route,state(),body)).status,422);}
 }
 assert.equal((await post(route,state(),{action:'delete',student_id:id(11),revision:3})).status,422);
});

test('contact import marks shared normalized phone for review even when parent names match',()=>{
 const {previewParentImport}=load('lib/parent-import.ts',state());
 const source=[{student_id:id(11),name:'Student A',parent_name:'Parent',parent_number:'0912345678'},{student_id:id(12),name:'Student B',parent_name:'Parent',parent_number:'+84912345678'}];
 assert.equal(previewParentImport([{...source[0],parent_name:null}],[])[0].status,'ready');
 assert.ok(previewParentImport(source,[]).every(row=>row.status==='review'));
 assert.equal(previewParentImport(source.slice(0,1),[])[0].status,'ready');
 const existing={parent_id:id(2),phone:'0912345678',active:true,display_name:'Parent',parent_student_links:[{student_id:id(11)}]};
 assert.deepEqual(previewParentImport(source,[existing]).map(r=>r.status),['existing','review']);
 assert.deepEqual(previewParentImport(source,[{...existing,parent_student_links:source.map(({student_id})=>({student_id}))}]).map(r=>r.status),['existing','existing']);
 assert.equal(previewParentImport(source.slice(0,1),[existing])[0].status,'existing');
 assert.equal(previewParentImport(source.slice(1),[existing])[0].status,'review');
 assert.equal(previewParentImport(source.slice(0,1),[{...existing,phone:'0987654321'}])[0].status,'review');
});

test('API roles reject other portals before RPC and local staff logout enforces Origin', async()=>{
 const requirements=['admin','tutor','parent','staff'];
 for(const role of ['admin','tutor','parent','unknown']){
  for(const required of requirements){
   const s=state({user:{id:id(1),app_metadata:{role,provider:'google'}}});
   const session=await load('lib/business-api.ts',s).businessSession(required);
   const permitted=required==='staff'?['admin','tutor'].includes(role):role===required;
   assert.equal(session.response?.status,permitted?undefined:403);
   if(!permitted)assert.equal(s.calls.filter(c=>c.name!=='getUser').length,0);
  }
 }
 const route=load('app/api/auth/signout/route.ts',state());
 const foreign=new Request('https://portal.test/api/auth/signout',{method:'POST',headers:{Origin:'https://foreign.test'}});
 assert.equal((await route.POST(foreign)).status,403);
});


test('verification bootstrap distinguishes server cookie-write failure and emits only safe correlation metadata',async t=>{
 captchaConfig(t);const logs=[],warn=console.warn;t.after(()=>{console.warn=warn;});console.warn=(...args)=>logs.push(args);
 const s=state({cookieWriteFailure:true});const response=await post('app/api/auth/verification/route.ts',s,{action:'status'}),body=await response.json();
 assert.equal(response.status,503);assert.equal(body.code,'CSAT-SERVER');assert.equal(body.stage,'bootstrap-cookie');assert.match(body.requestId,/^[a-f0-9-]{36}$/);
 assert.equal(body.proof,undefined);assert.equal(body.cookieReady,undefined);assert.equal(s.calls.length,0);assert.equal(s.cookies.length,0);
 assert.deepEqual(logs,[['[CSAT login verification]',{requestId:body.requestId,stage:'bootstrap-cookie',code:'CSAT-SERVER'}]]);
 assert.ok(!JSON.stringify(body).includes('Synthetic private provider detail'));
});

test('admin directory resolves one normalized phone or account, never a fuzzy match', async () => {
  const identity={auth_uid:id(91),state:'blocked',revision:6};
  const s=state({parent_accounts:[
    {parent_id:id(2),phone:'0912345678',parent_identity_links:[identity]},
    {parent_id:id(3),phone:'0912345679',parent_identity_links:[]},
  ]});
  const {GET}=load(manage,s);
  const lookup=(view,q)=>GET(new Request('https://portal.test/api?'+new URLSearchParams({view,q})));
  const result=await (await lookup('phone','+84 912.345.678')).json();
  assert.equal(result.total,1);
  assert.deepEqual(result.parents[0].parent_identity_links,identity);
  const byId=await (await lookup('account',id(3))).json();
  assert.deepEqual(byId.parents.map(p=>p.phone),['0912345679']);
  assert.equal(byId.parents[0].parent_identity_links,null);
  assert.equal((await lookup('phone','0912')).status,400);
  assert.equal((await lookup('account','')).status,400);
  assert.equal((await (await lookup('phone','0987654321')).json()).total,0);
  assert.equal(did(s,'ilike').length,0);
});

test('stale family changes require a refresh without retrying the write', async () => {
  const s=state({rpcError:{code:'40001'}});
  const response=await post(manage,s,{...createBody,action:'update',parentId:id(2),revision:1,active:true});
  assert.equal(response.status,409);
  assert.equal((await response.json()).conflict,'revision');
  assert.equal(did(s,'admin_save_family').length,1);
});
