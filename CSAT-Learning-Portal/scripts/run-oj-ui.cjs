// Isolated browser transport fixtures; no real users, Supabase or OJ requests.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),net=require('node:net');
const {spawn,execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),output=path.join(root,process.env.CSAT_UI_OUTPUT||'scratch/oj-ui');
const {chromium}=require(root+'/node_modules/playwright');
const id=n=>`20000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const exp=Math.floor(Date.now()/1000)+7200,encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
const user={id:id(1),aud:'authenticated',role:'authenticated',app_metadata:{role:'admin',provider:'google'},user_metadata:{name:'Admin dữ liệu giả'},created_at:'2026-01-01T00:00:00Z'};
const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:id(1),aud:'authenticated',role:'authenticated',exp,iat:exp-7200})+'.'+Buffer.from('fixture-only').toString('base64url');
const auth={access_token:token,token_type:'bearer',refresh_token:'unused-fixture',expires_in:7200,expires_at:exp,user};
const student={student_id:id(10),name:'Học sinh kiểm thử',date_of_birth:null,province:null,status:'Đang học',parent_name:'Phụ huynh kiểm thử',parent_number:'0912345678'};
const portal={parent:{name:'Phụ huynh kiểm thử',phone:'0912345678'},student,students:[student],month:'2026-06',reviewPage:0,reviewCount:0,reviews:[],plans:[],enrolledClasses:[],attendanceCount:1,attendance:[{session_id:id(40),class_name:'Lớp lập trình kiểm thử',date:'2026-06-01',start_time:'18:00:00',end_time:'19:30:00',session_status:'completed',status:'attended',lesson:null,tuition_amount:100000,billing_period:null}],invoices:[],provisional:[],tutors:[],class_progress:[],contact:{label:'CSAT',url:'https://example.test'}};
const curriculum=JSON.parse(fs.readFileSync(path.join(root,'lib/learning-curriculum-20260922.json'),'utf8'))[0];
portal.plans=[{class_id:id(30),class_name:'Lớp lập trình kiểm thử',program_code:'AB',kind:'class',published_at:'2026-06-01T00:00:00Z',template:{...curriculum,template_id:id(31),version:1},body:{goal:'Rèn tư duy lập trình và cách tự kiểm tra lời giải.',focus_tags:[],next_step:'',stage_index:null,title:'',content:'',continuation:'',program:'basic',format:'group',template_id:id(31),curriculum:{parts:['A','B'],excluded_stage_ids:[],excluded_topic_codes:[],current_stage_id:null}}}];
portal.class_progress=[{class_id:id(30),completed_sessions:12,as_of:'2026-06-01T11:15:00Z'}];
portal.enrolledClasses=[{class_id:id(30),classes:{name:'Lớp lập trình kiểm thử'}}];
const workspace={classes:[{class_id:id(30),name:'Lớp lập trình kiểm thử',organization_id:null,revision:0}],students:[{...student,username:null,state:null,revision:0,pending_request:null}],sessions:[{session_id:id(40),date:'2026-06-01',start_time:'18:00:00',contest_ids:[1,2],contest_groups:[{contest_id:1,category:'classwork'},{contest_id:2,category:'classwork'}],revision:1}]};
const stats={submission_count:1200,attempted_count:12,solved_count:8,last_submission_at:null,status:'available'};
function activityFixture(start,end,mode='available'){
 const days=[];for(let time=Date.parse(start);time<=Date.parse(end);time+=86400000){const index=days.length;days.push({date:new Date(time).toISOString().slice(0,10),submission_count:mode==='zero'?0:mode==='limited'&&index===10?null:index%11===0?25:index%5===0?3:0});}
 return {metric:'submission_count',timezone:'Asia/Ho_Chi_Minh',start_date:start,end_date:end,status:mode==='limited'?'limited':'available',available_years:[2024,2025,2026],days,total_submissions:mode==='limited'?null:days.reduce((sum,d)=>sum+d.submission_count,0),active_days:mode==='limited'?null:days.filter(d=>d.submission_count>0).length};
}
const account={profile_id:7,username:'student_fixture',url:'/user/student_fixture'};
const parentData={connected:true,as_of:'2026-06-01T11:15:00Z',data:{account,learning:{scope:'learning',public_practice:stats,practice:stats,learning_total:stats},site:{rating:1500,rating_rank:5,performance_rank:null,rank_status:'listed'},counts:{live_contests:2,virtual_participations:1,registered_contests:0},activity:activityFixture('2025-06-02','2026-06-01')}};
const contest={contest:{contest_id:1,key:'fixture',url:'/contest/fixture',name:'Thuật toán và tư duy lập trình · buổi kiểm thử',start_time:'2026-06-01',end_time:'2026-06-02'},participation:{participation_id:1,mode:'live',state:'completed'},status:'frozen',metrics:{score:80,class_rank:2,class_participants:10,contest_rank:5,contest_participants:50,rank_scope:'live',submission_count:null,assigned_count:null,solved_count:null,attempted_count:null},rating:null};
let parentState='active',details=false;
const initialTopic={class_id:id(30),class_name:portal.plans[0].class_name,ref:'A01',published:true,revision:1,recorded_at:'2026-06-01T11:15:00Z'};
const progress={entries:[
 {...initialTopic,kind:'topic',body:{taught:true,target:1000}},
 {...initialTopic,kind:'assessment',body:{topic_revision:1,level:'solid',reason:'Con tự kiểm tra đầu vào và đầu ra.'},history:null}
],next_lesson:null};
let profile={tutor_id:id(20),name:'Gia sư kiểm thử',school:'',cohort:'',major:'',university:'',achievements:'',work:{},work_revision:0,avatar_path:null,avatar_url:null,revision:1};
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const json=(route,body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
async function renderFixture(page) {
  return page.evaluate(async()=>{
   let css=Array.from(document.styleSheets).flatMap(sheet=>{try{return Array.from(sheet.cssRules,r=>r.cssText.replace(/url\(["']?([^"')]+)["']?\)/g,(_,url)=>`url("${new URL(url,sheet.href||location.href).href}")`));}catch{return [];}}).join('\n');
   const urls=[...new Set([...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m=>m[1]))];
   for(const url of urls){if(url.startsWith('data:'))continue;try{const absolute=new URL(url,location.href);if(absolute.origin!==location.origin)continue;const blob=await (await fetch(absolute)).blob();const data=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});css=css.split(url).join(data);}catch{}}
   const clone=document.documentElement.cloneNode(true);clone.querySelectorAll('script,link,style,nextjs-portal').forEach(el=>el.remove());
   // A select's live selected state is a property, not necessarily an HTML attribute.
   Array.from(clone.querySelectorAll('select')).forEach((select,index)=>Array.from(select.options).forEach((option,i)=>option.toggleAttribute('selected',document.querySelectorAll('select')[index].options[i].selected)));
   for(const img of clone.querySelectorAll('img')){const original=[...document.images].find(el=>el.getAttribute('src')===img.getAttribute('src'));if(!original)continue;try{const blob=await(await fetch(original.currentSrc||original.src)).blob();img.src=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});img.removeAttribute('srcset');}catch{}}
   const style=document.createElement('style');style.textContent=css;clone.querySelector('head').append(style);return '<!doctype html>'+clone.outerHTML;
  });
}
(async()=>{fs.mkdirSync(output,{recursive:true});let server,browser,page;const errors=[];
 const mock=http.createServer((req,res)=>{res.setHeader('Content-Type','application/json');if(req.url==='/auth/v1/user'){res.end(JSON.stringify(user));return;}
  if(req.url==='/rest/v1/rpc/current_tutor_id'){res.end(JSON.stringify(id(20)));return;}
  if(req.url==='/rest/v1/rpc/parent_access'){res.end(JSON.stringify({state:parentState,student_id:student.student_id}));return;}
  if(req.url==='/rest/v1/rpc/learning_progress_view'){res.end(JSON.stringify(progress));return;}
  if(req.url==='/rest/v1/rpc/parent_portal'){res.end(JSON.stringify(portal));return;}
  res.end('[]');
 });
 const log=fs.createWriteStream(path.join(output,'server.log'));
 try{
  await new Promise(r=>mock.listen(0,'127.0.0.1',r));const mockOrigin='http://127.0.0.1:'+mock.address().port;
  const origin='http://127.0.0.1:'+await port();
  const env={...process.env,NEXT_PUBLIC_SUPABASE_URL:mockOrigin,NEXT_PUBLIC_SUPABASE_ANON_KEY:'synthetic-anon',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',APP_ORIGIN:origin,CSAT_OJ_ENABLED:'false',CONSULTATIONS_ENABLED:'false',CONSULTATIONS_EMAIL_ENABLED:'false',TURNSTILE_LOGIN_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1'};
  if(process.env.CSAT_UI_PRODUCTION){
   // NEXT_PUBLIC values are compiled into the bundle; build against this exact loopback fixture.
   const build=spawn(process.execPath,[root+'/node_modules/next/dist/bin/next','build'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
   build.stdout.pipe(log,{end:false});build.stderr.pipe(log,{end:false});
   await new Promise((resolve,reject)=>{build.on('error',reject);build.on('exit',code=>code===0?resolve():reject(Error('Fixture production build failed: '+code)));});
  }
  server=spawn(process.execPath,[root+'/node_modules/next/dist/bin/next',...(process.env.CSAT_UI_PRODUCTION?['start']:['dev','--webpack']),'--hostname','127.0.0.1','--port',new URL(origin).port],{cwd:root,env,windowsHide:true,detached:process.platform!=='win32',stdio:['ignore','pipe','pipe']});server.stdout.pipe(log,{end:false});server.stderr.pipe(log,{end:false});
  let ready=false;for(let n=0;n<90;n++){if(server.exitCode!==null)throw Error('Preview exited');try{if((await fetch(origin+'/login')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,500));}assert(ready,'preview ready');
  browser=await chromium.launch({headless:true,channel:process.env.CSAT_BROWSER_CHANNEL||'msedge'});
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.addInitScript(()=>{try{localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:true}));}catch{}});
  await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+encode(auth),domain:'127.0.0.1',path:'/',httpOnly:true,sameSite:'Lax'}]);
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  let writes=0,reads=0,denied=false,connectionReady=false,exchangeId=null,activityMode='available',mappingError=false,organizationMode='normal';
  const mappings=[];
  await context.route(origin+'/api/oj/links**',async route=>{
   if(route.request().method()==='POST'){
    const body=route.request().postDataJSON();
    if(body.action==='mapping'){
     mappings.push(body);await new Promise(r=>setTimeout(r,100));
     if(mappingError)return json(route,{error:'Dữ liệu vừa thay đổi. Kiểm tra và thử lại.'},409);
     if(body.kind==='session'){assert.equal(body.id,id(40));assert.equal(body.revision,workspace.sessions[0].revision);workspace.sessions[0].contest_ids=body.values;workspace.sessions[0].contest_groups=body.groups;workspace.sessions[0].revision++;}
     else {assert.equal(body.id,id(30));workspace.classes[0].organization_id=body.values[0];workspace.classes[0].revision++;}
     return json(route,{success:true});
    }
    writes++;
    if(body.action==='recover'){assert.equal(body.requestId,exchangeId);workspace.students[0].pending_request=null;return json(route,{success:true});}
    assert.equal(body.action,'exchange');assert.equal(body.studentId,id(10));assert.equal(body.code.length,43);assert.match(body.requestId,/^[a-f0-9-]{36}$/);
    if(writes===1){exchangeId=body.requestId;workspace.students[0].pending_request=exchangeId;return json(route,{error:'Chưa kết nối được CSATOJ. Thử đồng bộ lại.'},503);}
    assert.equal(body.requestId,exchangeId);Object.assign(workspace.students[0],{username:'student_fixture',state:'active',revision:1,pending_request:null});return json(route,{success:true});
   }
   return json(route,{...workspace,connection_ready:connectionReady});
  });
  const ojRead=route=>{reads++;if(denied)return json(route,{error:'Quyền truy cập đã được thu hồi.'},403);if(!workspace.students[0].username)return json(route,{connected:false});
   const query=new URL(route.request().url()).searchParams;
   if(query.get('kind')==='practice'){
    const counts={submissions:4,attempted:3,solved:2};
    return json(route,{connected:true,data:{report:{from:'2026-06-01',until:'2026-06-01',regular:counts,includingClass:counts,other:counts,unclassified:counts,homework:{done:2,assigned:3}}}});
   }
   if(query.get('kind')==='organizations'){
    if(organizationMode==='error')return json(route,{error:'Chưa tải được tổ chức OJ.'},503);
    const item={organization_id:1,slug:'csat-tutor',name:'CSAT Gia sư',url:'/organization/csat-tutor'};
    return json(route,{connected:true,data:{account,items:query.get('cursor')?[item,...(organizationMode==='duplicate'?[{...item,organization_id:2,slug:'csat-other'}]:[])]:[],next_cursor:query.get('cursor')?null:'org-page2'}});
   }
   const params=new URL(route.request().url()).searchParams;if(params.get('kind')==='session')return json(route,{connected:true,data:{account,roster_complete:true,class_rank_basis:'session',contests:[contest],totals:{...stats,assigned_count:null}}});if(params.get('kind')==='contests')return json(route,{connected:true,data:{account,items:params.get('contest')&&params.get('contest')!=='fixture'?[]:[contest],next_cursor:null}});
   if(activityMode==='error')return json(route,{error:'Chưa tải được lịch hoạt động.'},503);
   const year=params.get('year');return json(route,{...parentData,details,data:{...parentData.data,activity:activityMode==='legacy'?undefined:year?activityFixture(year+'-01-01',year+'-12-31',activityMode):parentData.data.activity}});
  };
  await context.route(origin+'/api/parents/oj**',ojRead);await context.route(origin+'/api/oj/accounts**',ojRead);
  await context.route(origin+'/api/parents/link',route=>{console.log('claim requested');return json(route,{error:'Số điện thoại đã được liên kết với tài khoản khác.',code:'PHONE_ALREADY_LINKED'},409);});
  await context.route(origin+'/api/tutor/profile',route=>{
   if(route.request().method()==='PUT'){
    const body=JSON.parse(route.request().postDataBuffer().toString().match(/\r\n\r\n(\{[^\r]+\})\r\n/)[1]);
    assert.equal(body.achievements,'Chứng chỉ thử 1\nChứng chỉ thử 2');profile={...profile,...body,revision:profile.revision+1};
   }
   return json(route,{profile});
  });
  page=await context.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(90000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/admin/oj/access',{waitUntil:'networkidle'});console.log('admin loaded');await page.getByRole('heading',{name:'Kết nối CSATOJ',exact:true}).waitFor();
  await page.getByLabel('Học sinh',{exact:true}).selectOption(id(10));
  await page.getByLabel('Mã kết nối từ admin OJ').fill('a'.repeat(43));await page.getByLabel('Lý do liên kết').fill('Kiểm thử giao diện');
  await page.getByRole('heading',{name:'Chưa bật kết nối CSATOJ',exact:true}).waitFor();assert(await page.getByRole('button',{name:'Lưu kết nối',exact:true}).isDisabled());assert.equal(writes,0);
  await page.setViewportSize({width:320,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'disabled-320.png'),fullPage:true});
  connectionReady=true;await page.reload({waitUntil:'networkidle'});await page.getByLabel('Học sinh',{exact:true}).selectOption(id(10));
  await page.getByLabel('Mã kết nối từ admin OJ').fill('a'.repeat(43));await page.getByLabel('Lý do liên kết').fill('Kiểm thử giao diện');
  const save=page.getByRole('button',{name:'Lưu kết nối',exact:true});assert(await save.isEnabled());assert((await save.boundingBox()).height>=48);assert.notEqual(await save.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
  await save.focus();await page.keyboard.press('Enter');await page.getByRole('alert').filter({hasText:'Chưa kết nối được CSATOJ'}).waitFor();
  assert.equal(await page.getByLabel('Mã kết nối từ admin OJ').inputValue(),'a'.repeat(43));await page.getByRole('button',{name:'Thử lại kết nối',exact:true}).click();
  await page.getByText('Đã lưu kết nối.',{exact:true}).waitFor();assert.equal(writes,2);
  workspace.students[0].pending_request=exchangeId;await page.reload({waitUntil:'networkidle'});await page.getByLabel('Học sinh',{exact:true}).selectOption(id(10));
  assert.equal(await page.getByLabel('Mã kết nối từ admin OJ').inputValue(),'');await page.getByRole('button',{name:'Kiểm tra kết quả',exact:true}).click();await page.getByText('Đã lưu kết nối.',{exact:true}).waitFor();assert.equal(writes,3);
  await page.getByLabel('Lớp',{exact:true}).selectOption(id(30));
  const sessionPanel=page.getByRole('region',{name:'Cuộc thi của buổi học',exact:true}),orgPanel=page.getByRole('region',{name:'Tổ chức của lớp',exact:true});
  await sessionPanel.getByLabel('Buổi học',{exact:true}).selectOption(id(40));
  const refs=sessionPanel.getByLabel('Trên lớp',{exact:true}),saveMapping=sessionPanel.getByRole('button',{name:'Lưu cuộc thi của buổi',exact:true});
  await refs.fill('fixture');await saveMapping.click();await sessionPanel.getByRole('alert').filter({hasText:'Chọn học sinh đã liên kết'}).waitFor();assert.equal(mappings.length,0);
  for(const value of ['1,1','9007199254740992','1,,2',Array.from({length:21},(_,i)=>i+1).join(',')]){await refs.fill(value);await saveMapping.click();await sessionPanel.getByRole('alert').waitFor();assert.equal(mappings.length,0);}
  await page.getByLabel('Học sinh',{exact:true}).selectOption(id(10));
  await refs.fill('missing_contest');await saveMapping.click();await sessionPanel.getByRole('alert').filter({hasText:'Chưa tra được mã'}).waitFor();assert.equal(mappings.length,0);
  await refs.fill('fixture, 1');await saveMapping.click();await sessionPanel.getByRole('alert').filter({hasText:'cùng trỏ tới một contest'}).waitFor();assert.equal(mappings.length,0);
  const preview=page.locator('.parent-card').filter({has:page.getByRole('heading',{name:'Kết quả CSATOJ',exact:true})});
  await preview.getByRole('button',{name:'Làm mới',exact:true}).click();await preview.getByLabel('Buổi học',{exact:true}).selectOption(id(40));await preview.getByRole('button',{name:'Xem kết quả buổi',exact:true}).click();await preview.getByRole('heading',{name:contest.contest.name,exact:true}).waitFor();
  mappingError=true;await refs.fill('fixture');await saveMapping.click();await sessionPanel.getByRole('alert').filter({hasText:'Dữ liệu vừa thay đổi'}).waitFor();assert.equal(await refs.inputValue(),'fixture');assert.equal(mappings.length,1);
  mappingError=false;await saveMapping.evaluate(el=>{el.click();el.click();});await sessionPanel.getByText('Đã lưu cuộc thi của buổi.',{exact:true}).waitFor();assert.equal(mappings.length,2);assert.deepEqual(mappings[1].values,[1]);assert.equal(await refs.inputValue(),'1');
  await page.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).find(el=>el.textContent==='Lưu cuộc thi của buổi')?.disabled);
  await preview.getByRole('heading',{name:contest.contest.name,exact:true}).waitFor({state:'detached',timeout:3000});
  assert.equal(await preview.getByRole('heading',{name:contest.contest.name,exact:true}).count(),0,'changed mapping clears old preview results');
  await page.getByLabel('Học sinh',{exact:true}).selectOption('');await refs.fill('101, 102');await saveMapping.focus();await page.keyboard.press('Enter');await sessionPanel.getByText('Đã lưu cuộc thi của buổi.',{exact:true}).waitFor();assert.deepEqual(mappings.at(-1).values,[101,102]);
  await refs.fill('');await saveMapping.click();await sessionPanel.getByText('Đã lưu cuộc thi của buổi.',{exact:true}).waitFor();assert.deepEqual(mappings.at(-1).values,[]);
  const orgInput=orgPanel.getByLabel('Tên hoặc slug tổ chức',{exact:true}),orgSave=orgPanel.getByRole('button',{name:'Lưu tổ chức',exact:true}),beforeOrg=mappings.length;
  const readsBeforeNumeric=reads;await orgInput.fill('1');await orgSave.click();await orgPanel.getByRole('alert').filter({hasText:'không nhập ID số'}).waitFor();assert.equal(mappings.length,beforeOrg);assert.equal(reads,readsBeforeNumeric);
  await orgInput.fill('csat-tutor');await orgSave.click();await orgPanel.getByRole('alert').filter({hasText:'Chọn học sinh đã liên kết'}).waitFor();assert.equal(mappings.length,beforeOrg);
  await page.getByLabel('Học sinh',{exact:true}).selectOption(id(10));
  await orgInput.fill('missing');await orgSave.click();await orgPanel.getByRole('alert').filter({hasText:'Không tìm thấy tổ chức'}).waitFor();assert.equal(mappings.length,beforeOrg);
  organizationMode='duplicate';await orgInput.fill('CSAT Gia sư');await orgSave.click();await orgPanel.getByRole('alert').filter({hasText:'trùng tên'}).waitFor();assert.equal(mappings.length,beforeOrg);
  organizationMode='error';await orgInput.fill('csat-tutor');await orgSave.click();await orgPanel.getByRole('alert').filter({hasText:'Chưa tải được tổ chức'}).waitFor();assert.equal(mappings.length,beforeOrg);assert.equal(await orgInput.inputValue(),'csat-tutor');
  organizationMode='normal';mappingError=true;await orgSave.click();await orgPanel.getByRole('alert').filter({hasText:'Dữ liệu vừa thay đổi'}).waitFor();assert.equal(await orgInput.inputValue(),'csat-tutor');mappingError=false;
  await orgInput.fill(' CSAT   Gia sư ');await orgSave.evaluate(el=>{el.click();el.click();});await orgPanel.getByText('Đã lưu tổ chức của lớp.',{exact:true}).waitFor();assert.equal(workspace.classes[0].organization_id,1);assert.equal(mappings.length,beforeOrg+2);
  organizationMode='duplicate';await orgInput.fill('csat-tutor');assert.equal(await orgPanel.getByText('Đã lưu tổ chức của lớp.',{exact:true}).count(),0);await orgSave.click();await orgPanel.getByText('Đã lưu tổ chức của lớp.',{exact:true}).waitFor();assert.equal(mappings.length,beforeOrg+3);organizationMode='normal';
  await refs.fill('fixture');
  assert.equal(await sessionPanel.getByText('Đã lưu cuộc thi của buổi.',{exact:true}).count(),0,'editing clears stale saved notice');
  for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:1000});await page.evaluate(()=>scrollTo(0,0));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'admin overflow '+width);await page.screenshot({path:path.join(output,'admin-'+width+'.png'),fullPage:true});}
  await page.evaluate(()=>document.documentElement.classList.add('dark'));await page.setViewportSize({width:320,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(output,'admin-dark-320.png'),fullPage:true});await page.evaluate(()=>document.documentElement.classList.remove('dark'));
  await page.evaluate(()=>document.activeElement?.blur());
  for(const width of [390,768,1024,1440]){
   await page.setViewportSize({width,height:900});assert.equal(await page.locator('main').count(),1,'one main landmark');
   const menu=page.getByRole('button',{name:'Mở menu',exact:true});
   if(width<1200){assert(await menu.isVisible());await menu.click();await page.getByRole('button',{name:'Đóng menu',exact:true}).focus();await page.keyboard.press('Escape');assert(await menu.isVisible());assert(await menu.evaluate(el=>el===document.activeElement));}
   else assert(await menu.isHidden());
   await page.screenshot({path:path.join(output,'workspace-'+width+'.png'),fullPage:true});
  }
  await page.evaluate(async()=>{await document.fonts.ready;});
  fs.writeFileSync(path.join(output,'workspace-rendered.html'),await renderFixture(page));
  user.app_metadata.role='tutor';await page.goto(origin+'/tutor/oj',{waitUntil:'networkidle'});
  await page.getByLabel('Lớp',{exact:true}).selectOption(id(30));
  await page.getByRole('region',{name:'Cuộc thi của buổi học',exact:true}).getByLabel('Buổi học',{exact:true}).selectOption(id(40));
  assert.equal(await page.getByRole('region',{name:'Tổ chức của lớp',exact:true}).count(),0);assert.equal(await page.getByRole('region',{name:'Tài khoản học sinh OJ',exact:true}).count(),0);
  // Account history, heatmap and its cursor now belong to the staff preview.
  await page.getByLabel('Học sinh',{exact:true}).selectOption(id(10));
  await preview.getByRole('button',{name:'Làm mới',exact:true}).click();
  const grid=preview.getByRole('group',{name:'Lịch lượt nộp bài theo ngày'});
  await grid.waitFor();
  assert.equal(await grid.locator('[data-index]').count(),365);
  const mainTotal=await preview.locator('dl').first().innerText();
  await grid.getByRole('button').last().focus();await page.keyboard.press('ArrowLeft');assert.equal(await grid.getByRole('button').nth(357).evaluate(el=>el===document.activeElement),true);
  await Promise.all([page.waitForResponse(r=>r.url().includes('kind=activity')&&r.url().includes('year=2024')),preview.getByLabel('Thời gian hoạt động').selectOption('2024')]);await page.waitForFunction(()=>document.querySelectorAll('[data-index]').length===366);assert.equal(await preview.locator('dl').first().innerText(),mainTotal);
  activityMode='limited';await preview.getByLabel('Thời gian hoạt động').selectOption('2025');await grid.getByRole('button',{name:/11\/1\/2025: chưa có dữ liệu/}).waitFor();assert.equal(await grid.locator('[data-level="unknown"]').count(),1);
  activityMode='error';await preview.getByLabel('Thời gian hoạt động').selectOption('2024');await preview.getByRole('alert').filter({hasText:'Chưa tải được lịch hoạt động.'}).waitFor();assert.equal(await preview.getByLabel('Thời gian hoạt động').inputValue(),'2025');assert.equal(await grid.locator('[data-level="unknown"]').count(),1);
  activityMode='zero';await preview.getByLabel('Thời gian hoạt động').selectOption('2024');await page.waitForFunction(()=>document.querySelectorAll('[data-index][data-level="0"]').length===366);
  // Hold the next page in flight while another section completes its own request.
  let releasePage;
  const delayedPage = new Promise(resolve => { releasePage = resolve; });
  const pagedContests = async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('kind') !== 'contests') return route.fallback();
    if (!url.searchParams.has('cursor')) return json(route,{connected:true,data:{items:[contest],next_cursor:'page2'}});
    await delayedPage;
    const nextContest = {...contest, contest:{...contest.contest,contest_id:'fixture-second',name:'Cuộc thi trang hai'}};
    return json(route,{connected:true,data:{items:[nextContest],next_cursor:null}});
  };
  await context.route(origin+'/api/oj/accounts**',pagedContests);
  await preview.getByRole('button',{name:'Lịch sử cuộc thi'}).click();
  await preview.getByRole('button',{name:'Xem thêm lượt tham gia'}).click();
  await preview.getByRole('button',{name:'Đang tải…',exact:true}).waitFor();
  assert.equal(await preview.getByText('2 / 10',{exact:true}).count(),1,'first page stays visible while loading');
  assert.equal(await preview.locator('dl').first().innerText(),mainTotal);
  activityMode='available';
  await preview.getByLabel('Thời gian hoạt động').selectOption('2025');
  await page.waitForFunction(()=>document.querySelectorAll('[data-index]').length===365);
  releasePage();
  await preview.getByText('Cuộc thi trang hai',{exact:true}).waitFor();
  assert.equal(await preview.getByText('2 / 10',{exact:true}).count(),2,'next page appends without replacing history');
  assert.equal(await preview.getByLabel('Thời gian hoạt động').inputValue(),'2025','finishing the page preserves the calendar');
  await context.unroute(origin+'/api/oj/accounts**',pagedContests);

  user.app_metadata.role='parent';
  const card={room:id(30),date:'2026-06-01',name:'Cuộc thi mở rộng',key:'other-1',category:'other',
    minimum:1,total:3,solved:2,points:70,closed:true,rank:2,size:10,average:64,status:'Đã hoàn thành',
    due:Date.parse('2026-06-01T12:00Z'),labels:[],alerts:[],note:'Con nên kiểm tra trường hợp biên.'};
  const lesson={...card,key:'lesson-1',sessionId:id(40),category:'classwork',name:'Bài luyện trên lớp'};
  let partial=true,historyReads=0;
  await context.route(origin+'/api/parents/oj**',route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get('kind')!=='contests')return route.fallback();
    assert.equal(query.get('student'),id(10));
    historyReads++;
    if(denied)return json(route,{error:'Quyền truy cập đã được thu hồi.'},403);
    return json(route,{items:[lesson,card],partial});
  });
  await page.goto(origin+'/parents?month=2026-06#oj',{waitUntil:'networkidle'});
  const panel=page.locator('#oj'),refresh=panel.getByRole('button',{name:'Cập nhật lịch sử'});
  await panel.getByText(card.name,{exact:true}).waitFor();
  assert.equal(await panel.getByText(lesson.name).count(),0,'Session results stay in their own lesson');
  assert(await panel.getByRole('status').isVisible());
  await panel.locator('summary').click();
  await panel.getByText(/Hạng 2\/10 trong lớp/).waitFor();
  assert.match(await panel.innerText(),/Con nên kiểm tra trường hợp biên/);
  partial=false;
  const oldReads=historyReads;
  await refresh.evaluate(el=>{el.click();el.click()});
  await panel.getByRole('status').waitFor({state:'detached'});
  assert.equal(historyReads,oldReads+1);
  await page.getByRole('button',{name:/Xem buổi 2026-06-01/}).click();
  await page.getByRole('dialog').getByText(lesson.name,{exact:true}).waitFor();
  assert.equal(await page.getByRole('dialog').getByText(card.name).count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('button',{name:/Làm mới/}).count(),0);
  assert.equal(await page.getByRole('link',{name:'Xem kết quả CSATOJ',exact:true}).count(),0);
  assert.equal(await page.getByRole('link',{name:/Xem ghi nhận mới nhất/}).count(),0);
  assert.equal(await page.locator('.parent-avatar svg').count(),1);
  assert.equal(await page.locator('.parent-active-days dd').first().innerText(),'100');
  assert.equal(await page.locator('.parent-active-days dt').innerText(),'Nộp bài trong 12 tháng qua');
  assert.equal(await page.locator('.parent-active-unit').innerText(),'ngày');
  assert.equal(await page.locator('.parent-active-days').getByText('12 tháng gần nhất',{exact:true}).count(),0);
  const knowledge=page.locator('#roadmap');
  assert.equal(await page.locator('.pkm-paper,.pkm-viewport,.pkm-readable,.pkm-session-card,.pkm-progress').count(),0);
  assert.equal(await knowledge.getByRole('progressbar').count(),0);
  assert.equal(await page.locator('#parent-navigation a[href="#insights"]').textContent(),'Đánh giá nhanh');
  assert.equal(await page.locator('#parent-navigation a[href="#roadmap"]').textContent(),'Kiến thức');
  const groups=knowledge.locator('.topic-group');
  assert(await groups.count()>0,'knowledge is grouped by subject');
  const checkedTopic=groups.locator('.topic-item').filter({hasText:'Môi trường lập trình và nhập xuất'});
  assert.equal(await checkedTopic.count(),1,'one row for the taught topic and its assessment');
  assert.equal(await checkedTopic.locator('.topic-badge').first().textContent(),'Đã vững');
  assert.match(await checkedTopic.textContent(),/Con tự kiểm tra đầu vào và đầu ra\./);
  assert.equal(await knowledge.locator('.topic-library a[href^="/parents/topics/"]').count(),24);
  assert.equal(await knowledge.locator('.topic-library a[href^="https://csatoj.vn/problems/"]').count(),24);
  assert.equal(await page.getByText('Giờ Việt Nam',{exact:false}).count(),0);
  assert.equal(await page.locator('#parent-navigation a[href="#development"]').evaluate(el=>el.parentElement.querySelector('p').textContent),'Đồng hành cùng con');
  assert.equal(await page.locator('#practice').count(),0,'Family view summarizes practice through active days');
  assert.equal(await page.getByText('Xem bảng số liệu theo ngày',{exact:true}).count(),0);
  assert.equal(await knowledge.locator('a[href^="/parents/roadmap/"]').count(),0);
  const mapHref='/parents/roadmap/'+id(30)+'?'+new URLSearchParams({student:id(10),month:portal.month,page:'0'});const mapResponse=await page.goto(origin+mapHref,{waitUntil:'networkidle'});assert.equal(mapResponse.status(),200);assert.match(mapResponse.headers()['cache-control'],/no-store/);assert.match(mapResponse.headers()['x-robots-tag'],/noindex/);
  await page.getByRole('heading',{name:'Bản đồ kiến thức',exact:true}).waitFor();assert(await page.locator('.pkm-paper').isVisible());await page.locator('.pkm-viewport [data-node]').first().focus();await page.keyboard.press('Enter');await page.getByRole('dialog').waitFor();assert(await page.getByRole('dialog').getByRole('link',{name:/Đọc chuyên đề/}).isVisible());await page.getByRole('button',{name:'Đóng nội dung chủ đề'}).click();
  assert.equal((await context.request.get(origin+mapHref.replace(id(30),id(99)))).status(),404);
  assert.equal((await context.request.get(origin+mapHref.replace(id(10),id(99)))).status(),404);
  const publication=portal.plans[0].published_at;portal.plans[0].published_at=null;assert.equal((await context.request.get(origin+mapHref)).status(),404);portal.plans[0].published_at=publication;
  parentState='blocked';assert.equal((await context.request.get(origin+mapHref,{maxRedirects:0})).status(),307);parentState='active';
  const guest=await browser.newContext();assert.equal((await guest.request.get(origin+mapHref,{maxRedirects:0})).status(),307);await guest.close();
  await page.locator('.parent-map-back').click();
  await refresh.waitFor();assert.match(page.url(),/#roadmap$/);
  assert(await page.getByRole('heading',{name:'Định hướng của lớp',exact:true}).isVisible());
  const captureStyle='nextjs-portal { visibility:hidden!important; }';
  for(const width of [320,375,390,768,1440]){
   await page.setViewportSize({width,height:1000});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'parent overflow '+width);
   await panel.screenshot({path:path.join(output,'parent-'+width+'.png'),style:captureStyle});
   await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(output,'report-'+width+'.png'),fullPage:true,style:captureStyle});
   if(width<768){
    const menu=page.getByRole('button',{name:'Mục lục'});await menu.click();assert.equal(await menu.getAttribute('aria-expanded'),'true');
    await page.getByRole('navigation',{name:'Nội dung phụ huynh'}).getByRole('link',{name:'Cuộc thi khác',exact:true}).click();assert.equal(await menu.getAttribute('aria-expanded'),'false');
   }else assert(await page.getByRole('navigation',{name:'Nội dung phụ huynh'}).isVisible());
  }
  await page.evaluate(()=>document.documentElement.classList.add('dark'));
  await page.setViewportSize({width:320,height:1000});
  assert(await panel.isVisible()&&await page.locator('.parent-active-days').isVisible());
  await panel.screenshot({path:path.join(output,'parent-dark-320.png'),style:captureStyle});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.evaluate(()=>document.documentElement.classList.remove('dark'));
  await page.evaluate(async()=>{await document.fonts.ready;if(![...document.fonts].some(font=>font.status==='loaded'&&font.family.includes('Archivo')))throw Error('Archivo not loaded');});
  // Frozen render of this exact fixture, with the actual bundled CSS/fonts, for the taste inspector.
  // Interaction/access tests above run against the live application, not this static export.
  await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(300);
  const rendered=await renderFixture(page);
  fs.writeFileSync(path.join(output,'rendered.html'),rendered);
  await page.emulateMedia({reducedMotion:'reduce'});await page.keyboard.press('Tab');assert(await page.evaluate(()=>document.activeElement!==document.body));
  denied=true;await refresh.click();
  await panel.getByRole('alert').waitFor();
  assert.equal(await panel.getByText(card.name).count(),0,'Revocation clears the previous contest');
  assert.equal(await page.locator('#attendance .lesson-open').getAttribute('data-contests'),'0');
  denied=false;await refresh.click();await panel.getByText(card.name,{exact:true}).waitFor();
  parentState='unlinked';await page.reload({waitUntil:'networkidle'});await page.getByLabel('Số điện thoại').fill('0912345678');await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/parents/link')),page.getByRole('button',{name:'Liên kết hồ sơ'}).click()]);await page.getByRole('alert').filter({hasText:'Số điện thoại đã được liên kết'}).waitFor();
  user.app_metadata.role='tutor';await page.goto(origin+'/tutor/payments',{waitUntil:'networkidle'});
  assert.equal(new URL(page.url()).pathname,'/tutor/payments');
  await page.getByText('Chưa có hóa đơn đã chốt.').waitFor();
  assert.equal(await page.getByRole('button',{name:'Đánh dấu đã thu'}).count(),0);
  user.app_metadata.role='tutor';await page.goto(origin+'/tutor/profile',{waitUntil:'networkidle'});await page.getByLabel('Thành tích').fill('Chứng chỉ thử 1\nChứng chỉ thử 2');await page.getByRole('button',{name:'Lưu hồ sơ',exact:true}).click();await page.getByRole('status').filter({hasText:'Đã lưu'}).waitFor();
  assert.equal(profile.achievements,'Chứng chỉ thử 1\nChứng chỉ thử 2');portal.tutors=[{...profile,class_name:'Lớp thử'}];parentState='active';denied=false;
  user.app_metadata.role='parent';await page.goto(origin+'/parents',{waitUntil:'networkidle'});await page.locator('#contact').getByText('Chứng chỉ thử 1',{exact:true}).waitFor();await page.locator('#contact').getByText('Chứng chỉ thử 2',{exact:true}).waitFor();
  await page.setViewportSize({width:320,height:1000});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.locator('#contact').screenshot({path:path.join(output,'achievements-320.png')});
  // The old tutor editor URL redirects to the class. Use a published record for parent presentation.
  user.app_metadata.role='tutor';
  await page.goto(origin+'/tutor/classes/'+id(30)+'/learning',{waitUntil:'domcontentloaded'});
  await page.waitForURL(url=>url.pathname==='/tutor/classes/'+id(30));
  progress.entries[1].body.reason='Con tự kiểm tra được kết quả.';
  progress.entries.push({...initialTopic,kind:'exam',ref:'exam-1',body:{school:'Trường thử',exam:'Thi thử',year:2026,
    version:'1',source:'Nguồn thử',total:1,credited:1,unknown:0,weight:1,parts:[{code:'A01',points:1,target:1000}],
    checks:[{status:'ready'}],note:'Con tiếp tục ôn tập.'}});
  user.app_metadata.role='parent';details=true;
  progress.next_lesson={class_name:'Lớp thử',date:'2026-07-01',start_time:'18:30:00',title:'Vòng lặp'};
  Object.assign(portal.attendance[0],{status:'absent',absence_reason:'unexcused',lesson:{title:'Câu điều kiện'}});
  await page.goto(origin+'/parents?month=2026-06',{waitUntil:'networkidle'});
  assert.equal(await checkedTopic.count(),1);
  assert.match(await checkedTopic.textContent(),/Con tự kiểm tra được kết quả\./);
  assert.equal(await checkedTopic.locator('.topic-badge').first().textContent(),'Đã vững');
  await page.getByText('Buổi học tiếp theo').waitFor();
  await page.locator('#roadmap summary').filter({hasText:'Mục tiêu thi'}).click();
  await page.getByText('1 / 1 điểm có minh chứng',{exact:true}).waitFor();
  await page.getByText('Vắng không phép',{exact:true}).waitFor();
  for(const width of [390,1366]){
   await page.setViewportSize({width,height:900});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'family progress overflow');
   assert(await page.locator('.parent-attendance-table').evaluate(table=>table.parentElement.scrollWidth<=table.parentElement.clientWidth+1),'attendance overflow');
   await page.locator('#attendance').screenshot({path:path.join(output,'upcoming-'+width+'.png')});
  }
  user.app_metadata.role='admin';await page.goto(origin+'/admin/parents/provisioning',{waitUntil:'networkidle'});await page.getByRole('heading',{name:'Đối soát liên hệ phụ huynh'}).waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'reconciliation mobile overflow');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,viewports:[320,375,390,768,1024,1440],writes,reads,historyReads,checks:['OJ grants and retry','staff activity and pagination','parent contest and lesson scope','mobile navigation','revocation and retry','contact conflict','tutor profile','published assessment and attendance'],output}));
 }catch(error){if(page){console.error('URL',page.url());await page.screenshot({path:path.join(output,'failure.png'),fullPage:true,timeout:5000}).catch(()=>{});console.error((await page.locator('body').innerText({timeout:5000}).catch(()=>'' )).slice(-4000));}console.error(errors);throw error;
 }finally{await browser?.close();if(server?.pid)try{if(process.platform==='win32')execFileSync('taskkill',['/PID',String(server.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});else process.kill(-server.pid,'SIGTERM');}catch{server.kill();}mock.close();log.end();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
