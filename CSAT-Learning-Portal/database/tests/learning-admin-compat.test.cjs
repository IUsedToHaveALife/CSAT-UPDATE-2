const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'../..');
function load(relative,state){const filename=path.join(root,relative),m=new Module(filename,module);m.paths=Module._nodeModulePaths(path.dirname(filename));const req=m.require.bind(m);m.require=name=>{
 if(name==='next/server')return {NextResponse:{json:(b,o)=>Response.json(b,o)}};
 if(name==='@/lib/learning')return load('lib/learning.ts',state);
 if(name.startsWith('.')&&fs.existsSync(path.resolve(path.dirname(filename),name+'.ts')))return load(path.relative(root,path.resolve(path.dirname(filename),name+'.ts')),state);
 if(name==='@/lib/business-api')return {businessError:e=>Response.json({error:e.code},{status:500}),businessSession:async()=>({supabase:{rpc:async(name,args)=>{state.calls.push({name,args});return {data:null}},from:table=>{let selection='';const query={select(s){selection=s;return query;},order(){return query;},not(){return query;},single(){return query;},limit(){return query;},then(resolve){state.calls.push({table,selection});if(table==='review_email_outbox'&&selection.includes('email_reconciliations')&&state.error)return Promise.resolve({data:null,error:{code:state.error}}).then(resolve);return Promise.resolve({data:table==='parent_portal_settings'?{revision:1}:table==='review_email_outbox'?[{outbox_id:'synthetic',status:'pending'}]:[],error:null}).then(resolve);}};return query;}}})};
 return req(name);
 };m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);return m.exports;}
test('curriculum admin works before email migration 19 while preserving operational errors',async()=>{
 for(const code of ['PGRST200','PGRST204','42703','42P01']){const state={calls:[],error:code},res=await load('app/api/admin/learning/route.ts',state).GET(new Request('http://localhost/api/admin/learning'));assert.equal(res.status,200);const b=await res.json();assert.equal(b.emailOperationsReady,false);assert.deepEqual(b.classes,[]);assert.equal(b.settings.revision,1);assert.equal(state.calls.filter(c=>c.table==='review_email_outbox').length,2);}
 const healthy=await load('app/api/admin/learning/route.ts',{calls:[]}).GET(new Request('http://localhost/api/admin/learning'));assert.equal((await healthy.json()).emailOperationsReady,true);
 const state={calls:[],error:'42501'},failed=await load('app/api/admin/learning/route.ts',state).GET(new Request('http://localhost/api/admin/learning'));assert.equal(failed.status,500);assert.equal(state.calls.filter(c=>c.table==='review_email_outbox').length,1);
});

test('contact settings load without fetching class lists or the email log',async()=>{
 const state={calls:[]};
 const response=await load('app/api/admin/learning/route.ts',state).GET(new Request('http://localhost/api/admin/learning?scope=settings'));
 assert.equal(response.status,200);
 const {settings,emailConfigured,deliveryAllowed}=await response.json();
 assert.deepEqual(settings,{revision:1});
 assert.equal(typeof emailConfigured,'boolean');
 assert.equal(deliveryAllowed,process.env.VERCEL_ENV==='production');
 assert.deepEqual(state.calls.map(c=>c.table),['parent_portal_settings']);
});

test('email history loads separately from contact settings and class lists',async()=>{
 const state={calls:[]};
 const response=await load('app/api/admin/learning/route.ts',state).GET(new Request('http://localhost/api/admin/learning?scope=email'));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.equal(data.emails[0].outbox_id,'synthetic');
 assert.deepEqual(state.calls.map(c=>c.table),['review_email_outbox']);
});

test('settings API checks address limits and activation even if the browser is bypassed',async()=>{
 const state={calls:[]},route=load('app/api/admin/learning/route.ts',state);
 const base={action:'settings',revision:4,contact_url:'',contact_label:'',email_enabled:false,admin_emails:[]};
 const post=change=>route.POST(new Request('http://localhost/api/admin/learning',{method:'POST',body:JSON.stringify({...base,...change})}));
 const emails=Array.from({length:21},(_,i)=>'admin'+i+'@example.org');
 for(const change of [{contact_url:'http://example.org'},{contact_label:'x'.repeat(101)},{admin_emails:emails},
   {admin_emails:['a@example.org','A@example.org']},{admin_emails:['invalid']},{email_enabled:true},{singleton:true}]){
   const r=await post(change);assert.equal(r.status,422);
 }
 assert.equal(state.calls.length,0);
 assert.equal((await post({admin_emails:emails.slice(0,20),contact_label:'y'.repeat(100),contact_url:'https://example.org'})).status,200);
 assert.equal(state.calls[0].name,'admin_learning_settings');
 assert.equal(state.calls[0].args.p_data.revision,4);
 assert.equal((await post({})).status,200);
});

test('one shared revision, two children, no exposure of internal addresses',async()=>{
 const db=await require('./learning-portal.test.cjs').ready();
 const {as,id,value}=require('./accounting.test.cjs');
 try{
  const settings={revision:await value(db,'select revision from parent_portal_settings'),contact_url:'https://example.org/help',
    contact_label:'Trung tâm',email_enabled:false,admin_emails:['internal@example.org']};
  const save=s=>value(db,"select admin_learning_settings('settings',$1)",[JSON.stringify(s)]);
  await as(db,'tutor');await assert.rejects(()=>save(settings),{code:'42501'});
  await as(db);await save(settings);
  await assert.rejects(()=>save({...settings,contact_label:'stale'}),{code:'40001'});
  await db.exec('reset role');
  await db.query("insert into parent_accounts(parent_id,display_name,phone) values($1,'P','+84912345678')",[id(80)]);
  await db.query('insert into parent_student_links(parent_id,student_id) values($1,$2),($1,$3)',[id(80),id(10),id(11)]);
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'service_role'})]);
  await db.exec('set role service_role');
  await value(db,'select start_parent_lookup($1,$2,$3)',['+84912345678','a'.repeat(64),'b'.repeat(64)]);
  for(const child of [10,11]){
   const result=await value(db,'select parent_learning_portal($1,$2,$3,0)',['a'.repeat(64),id(child),'2026-06']);
   assert.deepEqual(result.contact,{label:settings.contact_label,url:settings.contact_url});
   assert.doesNotMatch(JSON.stringify(result),/internal@example/);
  }
 }finally{await db.close()}
});
