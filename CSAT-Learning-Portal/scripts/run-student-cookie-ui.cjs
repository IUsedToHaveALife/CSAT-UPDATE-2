// Real components and SDKs, bundled into an isolated browser fixture. No bypass app route.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{webpack}=require('next/dist/compiled/webpack/webpack');
const root=path.resolve(__dirname,'..'),out=path.join(root,'scratch/student-cookie-ui');
const id=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const detail={student:{student_id:id(10),name:'Học sinh kiểm thử',date_of_birth:'2011-06-05',old_age:null,province:'Hà Nội',student_contact:'Liên hệ học sinh',parent_name:'Phụ huynh kiểm thử',parent_number:'0912345678',parent_link:'https://example.test/contact',notes:'Ghi chú kiểm thử',status:'Đang học'},
 enrolledClasses:[{class_id:id(31),status:'active',tuition_fee_per_session:100000,classes:{class_id:id(31),name:'Lớp của gia sư khác',status:'active',tutors:{name:'Gia sư khác'}}}],
 attendance:[{attendance_id:id(50),status:'attended',notes:'Điểm danh lớp khác',sessions:{date:'2026-06-01',start_time:'18:00:00',end_time:'19:00:00',classes:{name:'Lớp của gia sư khác'}}}],
 payments:[{payment_id:id(60),billing_period:'2026-06',amount:100000,adjustment_amount:20000,balance:120000,classes:{name:'Lớp của gia sư khác'}}],
 reviews:[{review_id:id(70),month_year:'2026-06',review_status:'draft',created_at:'2026-06-02T00:00:00Z',general_assessment:'Nhận xét nháp gia sư khác',learning_attitude:null,logical_thinking:null,tutors:{name:'Gia sư khác'},classes:{name:'Lớp của gia sư khác'}}]};
// Migration 82 limits tutor profiles to assigned classes and excludes private notes and billing.
const tutorDetail={
 student:{...detail.student,notes:undefined,parent_linked:true,parent_opt_out:false},
 enrolledClasses:[{class_id:id(32),status:'active',classes:{class_id:id(32),name:'Lớp phụ trách',status:'active',tutors:{name:'Gia sư kiểm thử'}}}],
 payments:[],
 attendance:[{...detail.attendance[0],notes:'Điểm danh lớp phụ trách',sessions:{...detail.attendance[0].sessions,classes:{name:'Lớp phụ trách'}}}],
 reviews:[{...detail.reviews[0],general_assessment:'Nhận xét lớp phụ trách',classes:{name:'Lớp phụ trách'},tutors:{name:'Gia sư kiểm thử'}}]
};
function write(name,content){fs.writeFileSync(path.join(out,name),content);}
async function bundle(){
 fs.mkdirSync(out,{recursive:true});
 write('loader.cjs',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=function(src){if(this.resourcePath.endsWith('.css')){const keys=[...src.matchAll(/\\.([a-zA-Z][\\w-]*)/g)].map(x=>x[1]);return 'const s=document.createElement("style");s.textContent='+JSON.stringify(src)+';document.head.append(s);export default '+JSON.stringify(Object.fromEntries(keys.map(k=>[k,k])))+';';}return ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText;};`);
 write('navigation.js',`import React from 'react';export function usePathname(){const [p,set]=React.useState(location.pathname);React.useEffect(()=>{const f=()=>set(location.pathname);addEventListener('popstate',f);return()=>removeEventListener('popstate',f)},[]);return p;}export const useParams=()=>({});export const useSearchParams=()=>new URLSearchParams(location.search);export const useRouter=()=>({push:p=>{history.pushState({},'',p);dispatchEvent(new Event('popstate'));}});`);
 write('supabase.js',`export const createClient=()=>({rpc:name=>({abortSignal:async()=>name==='student_detail'&&location.search.includes('legacy')?{data:null,error:{code:'PGRST202'}}:{data:name==='payment_accounts'?window.fixtureDetail.payments:window.fixtureDetail,error:null}}),from:table=>{const d=window.fixtureDetail;const rows={students:d.student,class_students_current:d.enrolledClasses.map(x=>({...x,classes:[{...x.classes,tutors:[x.classes.tutors]}]})),attendance_current:d.attendance.map(x=>({...x,sessions:[{...x.sessions,classes:[x.sessions.classes]}]})),student_reviews:d.reviews.map(x=>({...x,classes:[x.classes],tutors:[x.tutors]}))};const q={select:()=>q,eq:()=>q,order:()=>q,abortSignal:()=>q,single:()=>q,then:r=>Promise.resolve({data:rows[table],error:null}).then(r)};return q;}});`);
 write('entry.jsx',`import React from 'react';import{createRoot}from'react-dom/client';import{CookiePreferences,CookiePreferencesButton}from'@/components/CookiePreferences';import{StudentDetailView}from'@/features/students/components/StudentDetailView';import{usePathname}from'./navigation';window.fixtureDetail=${JSON.stringify(detail)};function App(){const p=usePathname();return <><header style={{padding:'24px',fontWeight:800}}>CSAT TUTOR</header>{p.startsWith('/tutor/students')||p.startsWith('/admin/students')?<main style={{maxWidth:1120,margin:'0 auto',padding:24}}><StudentDetailView studentId={p.split('/').pop()} scope={p.startsWith('/admin')?'admin':'tutor'}/></main>:<main style={{padding:24}}><h1>Website thử nghiệm CSAT</h1><CookiePreferencesButton/></main>}<CookiePreferences production={true} publicPaths={['/','/privacy-policy']}/></>};createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);`);
 const compiler=webpack({mode:'production',entry:path.join(out,'entry.jsx'),output:{path:out,filename:'bundle.js'},resolve:{extensions:['.tsx','.ts','.jsx','.js','.json'],alias:{'@/lib/supabase/client':path.join(out,'supabase.js'),'@':root,'next/navigation.js':path.join(out,'navigation.js'),'next/navigation':path.join(out,'navigation.js')}},module:{rules:[{test:/\.(tsx?|jsx|css)$/,exclude:/node_modules/,use:path.join(out,'loader.cjs')}]},plugins:[new webpack.DefinePlugin({'process.env.NODE_ENV':JSON.stringify('production')})],performance:{hints:false},optimization:{minimize:false}});
 await new Promise((resolve,reject)=>compiler.run((error,stats)=>{compiler.close(()=>{});if(error||stats.hasErrors())reject(error||Error(stats.toString({all:false,errors:true})));else resolve();}));
}
async function main(){
 await bundle();let browser;let assertions=0;const errors=[];const check=(value,message)=>{assertions++;assert.ok(value,message);};
 const staticDir = path.join(root, '.next/static');
 const stylesheets = fs.readdirSync(staticDir, { recursive: true }).filter(file => file.endsWith('.css'));
 assert.ok(stylesheets.length, 'Build the app before running the student/cookie browser fixture');
 const css = stylesheets.map(file => fs.readFileSync(path.join(staticDir, file), 'utf8')).join('\n');
 const server=http.createServer((req,res)=>{
  if(req.url.startsWith('/api/tutor/students/')){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(tutorDetail));}
  if(req.url==='/bundle.js'){res.setHeader('Content-Type','application/javascript');return res.end(fs.readFileSync(path.join(out,'bundle.js')));}
  if(req.url==='/fixture.css'){res.setHeader('Content-Type','text/css');return res.end(css);}
  if(req.url.startsWith('/media/')||req.url.startsWith('/_next/static/media/')){const f=path.join(root,'.next/static/media',path.basename(req.url));if(fs.existsSync(f))return res.end(fs.readFileSync(f));}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fixture.css"><style>body{font-family:Archivo,Arial,sans-serif;margin:0} @font-face{font-family:Archivo;src:url(/media/'+fs.readdirSync(path.join(root,'.next/static/media')).find(f=>f.endsWith('.woff2'))+')} </style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{
  browser=await chromium.launch({headless:true,channel:process.env.CSAT_BROWSER_CHANNEL||'msedge'});
  async function context(blockStorage=false){const c=await browser.newContext({viewport:{width:1440,height:1000}});if(blockStorage)await c.addInitScript(()=>{Storage.prototype.getItem=Storage.prototype.setItem=()=>{throw new DOMException('Blocked','SecurityError');};});
   c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
   await c.route('**/*',route=>{const u=new URL(route.request().url());if(u.pathname.includes('/insights/script.js')||u.pathname.includes('/speed-insights/script.js')){
     const kind=u.pathname.includes('speed-insights')?'si':'va',queue=kind+'q';
     return route.fulfill({contentType:'application/javascript',body:`(()=>{window.fixtureHooks=window.fixtureHooks||{};const q=window.${queue}||[];window.${kind}=(name,fn)=>{if(name==='beforeSend')window.fixtureHooks.${kind}=fn;};q.forEach(args=>window.${kind}(...args));})();`});
    }if(u.origin!==origin)return route.abort();return route.continue();});return c;}
  const c=await context(),p=await c.newPage();await p.goto(origin+'/');await p.locator('[data-cookie-notice]').waitFor();
  check(await p.getByRole('switch',{name:'Cookie cần thiết, luôn bật'}).isChecked(),'Necessary is enabled');check(await p.getByRole('switch',{name:'Cookie cần thiết, luôn bật'}).isDisabled(),'Necessary cannot be disabled');check(await p.getByRole('switch',{name:'Cookie tùy chọn',exact:true}).isChecked(),'Optional defaults on');
  await p.waitForFunction(()=>window.fixtureHooks?.si&&window.fixtureHooks?.va);
  check(await p.evaluate(()=>!!window.fixtureHooks.si({type:'vital',url:location.href})),'Default sends optional telemetry');
  for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:1000});check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Notice fits '+width);await p.screenshot({path:path.join(out,'cookie-'+width+'.png')});}
  await p.evaluate(()=>document.documentElement.classList.add('dark'));await p.waitForTimeout(200);check(await p.evaluate(()=>{
    const box=document.querySelector('[data-cookie-notice]'),link=box.querySelector('a'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    function luminance(color){ctx.fillStyle=color;ctx.fillRect(0,0,1,1);const rgb=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
    const bg=luminance(getComputedStyle(box).backgroundColor),fg=luminance(getComputedStyle(link).color);return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5;
  }),'Dark-mode policy link has readable contrast');await p.screenshot({path:path.join(out,'cookie-dark.png')});await p.evaluate(()=>document.documentElement.classList.remove('dark'));
  await c.addCookies([{name:'csat_login_binding',value:'fixture-preserved',domain:'127.0.0.1',path:'/',httpOnly:true,sameSite:'Strict'}]);await p.evaluate(()=>sessionStorage.setItem('csat.login-verification.v1','fixture-tab-proof'));
  await p.reload();await p.getByRole('button',{name:'Tùy chọn cookie',exact:true}).waitFor();check(await p.locator('[data-cookie-notice]').count()===0,'Ignored first display never reappears');
  await p.getByRole('button',{name:'Tùy chọn cookie',exact:true}).click();await p.getByRole('button',{name:'Từ chối',exact:true}).click();
  check((await c.cookies()).some(x=>x.name==='csat_login_binding'&&x.value==='fixture-preserved'),'Cookie refusal preserves login binding');check(await p.evaluate(()=>sessionStorage.getItem('csat.login-verification.v1')==='fixture-tab-proof'),'Cookie refusal preserves tab proof');
  check(await p.evaluate(()=>window.fixtureHooks.si({type:'vital',url:location.href})===null),'Refuse blocks already loaded SDK');check(await p.evaluate(()=>!!window.fixtureHooks.va({type:'pageview',url:location.href})),'Necessary Analytics remains enabled');
  const second=await c.newPage();await second.goto(origin+'/');await second.getByRole('button',{name:'Tùy chọn cookie',exact:true}).waitFor();check(await second.locator('script[src*="speed-insights"]').count()===0,'Reload/new tab respects refusal before loading Speed Insights');
  await p.getByRole('button',{name:'Tùy chọn cookie',exact:true}).click();await p.getByRole('switch',{name:'Cookie tùy chọn',exact:true}).check();await p.getByRole('button',{name:'Đồng ý',exact:true}).click();await second.waitForFunction(()=>window.fixtureHooks?.si);check(await second.evaluate(()=>!!window.fixtureHooks.si({type:'vital',url:location.href})),'Other tab observes re-enable');
  await second.goto(origin+'/tutor/students/'+id(10));
  const profile=second.getByRole('heading',{name:/Hồ sơ học sinh.*Học sinh kiểm thử/});
  await profile.waitFor();
  check(await second.locator('script[src*="insights/script"]').count()===0,'Private page loads neither SDK');
  check(await second.getByText('0912345678',{exact:true}).count()===1,'Parent contact visible with consent');
  check(await second.locator('span').filter({hasText:/^Ghi chú$/}).count()===0,'Tutor cannot see private notes');
  check(await second.getByRole('tab',{name:'Học phí',exact:true}).count()===0,'Tutor profile excludes student finances');
  await second.getByText('Điểm danh lớp phụ trách',{exact:true}).waitFor();
  await second.getByRole('tab',{name:'Nhận xét',exact:true}).click();
  await second.getByText('Nhận xét lớp phụ trách',{exact:true}).waitFor();
  check(await second.getByText('Nhận xét nháp gia sư khác',{exact:true}).count()===0,'Reviews limited to assigned class');
  const finance=second.getByRole('tabpanel',{name:'Học phí',exact:true});
  for(const width of [320,390,1440]){await second.setViewportSize({width,height:1000});check(await second.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Student profile fits '+width);await second.screenshot({path:path.join(out,'student-'+width+'.png')});}
  let denied=true;await second.route('**/api/tutor/students/*',route=>denied?route.fulfill({status:403,json:{error:'Bạn không còn phụ trách học sinh này.'}}):route.fulfill({json:tutorDetail}));
  await second.evaluate(()=>dispatchEvent(new Event('pageshow')));await second.getByRole('alert').filter({hasText:'không còn phụ trách'}).waitFor();check(await profile.count()===0 && await second.getByText('0912345678',{exact:true}).count()===0,'Revalidation removes stale private data');denied=false;await second.getByRole('button',{name:'Thử lại',exact:true}).click();await profile.waitFor();
  await second.goto(origin+'/admin/students/'+id(10));await second.waitForTimeout(1000);fs.writeFileSync(path.join(out,'admin.html'),await second.content());await second.getByText('Ghi chú kiểm thử',{exact:true}).waitFor();await second.getByRole('tab',{name:'Học phí',exact:true}).click();await second.screenshot({path:path.join(out,'admin.png')});fs.writeFileSync(path.join(out,'admin.html'),await second.content());await second.getByRole('button',{name:'Ghi nhận đã thu',exact:true}).waitFor();check(await second.getByRole('button',{name:'Ghi nhận đã thu',exact:true}).count()===1,'Admin retains existing payment action');
  await second.goto(origin+'/admin/students/'+id(10)+'?legacy=1');
  const attendancePanel = second.getByRole('tabpanel', { name: 'Điểm danh', exact: true });
  const legacyClass = { name: 'Lớp của gia sư khác', exact: true };
  const attendanceRow = attendancePanel.getByRole('row').filter({ hasText: 'Điểm danh lớp khác' });
  await attendanceRow.getByRole('cell', legacyClass).waitFor();
  check(await attendanceRow.count() === 1, 'Admin legacy attendance resolves the nested session and class');

  await second.getByRole('tab', { name: 'Học phí', exact: true }).click();
  const paymentRow = finance.getByRole('row').filter({ has: second.getByRole('cell', { name: '2026-06', exact: true }) });
  await paymentRow.getByRole('cell', legacyClass).waitFor();
  await paymentRow.getByRole('button', { name: 'Ghi nhận đã thu', exact: true }).waitFor();
  check(await paymentRow.getByText(/^Còn phải thu:\s*120\.000\s*₫$/u).isVisible(), 'Admin legacy payment shows the adjusted balance in the correct row');
  await p.getByRole('button',{name:'Tùy chọn cookie',exact:true}).click();const optional=p.getByRole('switch',{name:'Cookie tùy chọn',exact:true});await optional.focus();await p.keyboard.press('Space');check(!await optional.isChecked(),'Keyboard toggles optional permission');await p.getByRole('button',{name:'Đồng ý',exact:true}).click();await p.reload();await p.getByRole('button',{name:'Tùy chọn cookie',exact:true}).waitFor();check(await p.locator('script[src*="speed-insights"]').count()===0,'Agree saves a disabled switch without re-enabling it');
  await p.evaluate(student=>{history.pushState({},'','/tutor/students/'+student);dispatchEvent(new Event('popstate'));},id(10));await p.getByRole('heading',{name:/Hồ sơ học sinh.*Học sinh kiểm thử/}).waitFor();check(await p.evaluate(()=>window.fixtureHooks.va({type:'pageview',url:location.href})===null),'Already-loaded Analytics drops private SPA navigation');
  await c.close();
  const blocked=await context(true),bp=await blocked.newPage();await bp.goto(origin+'/');await bp.locator('[data-cookie-notice]').waitFor();await bp.getByRole('button',{name:'Từ chối',exact:true}).click();check(await bp.locator('[data-cookie-notice]').count()===0,'Blocked storage does not crash the notice');await blocked.close();
  check(errors.length===0,'No browser exceptions: '+errors.join(', '));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({passed:true,assertions,errors,browser:browser.version(),scope:'Synthetic data and provider scripts; actual components and SDKs'},null,2));console.log('Student/cookie QA passed: '+assertions+' assertions');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
