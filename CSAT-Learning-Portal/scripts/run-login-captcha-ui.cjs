// Node 24 + completed fixture build. Real Cloudflare, Supabase and email are never called.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const http = require('node:http');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'http://127.0.0.1:3198';
const output = path.join(root, 'scratch/login-captcha-qa');
const secret = 'synthetic-captcha-secret';
const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54329', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-qa-anon-placeholder', SUPABASE_SERVICE_ROLE_KEY: 'local-qa-service-placeholder', APP_ORIGIN: origin, CONSULTATIONS_ENABLED: 'false', CONSULTATIONS_EMAIL_ENABLED: 'false', TURNSTILE_LOGIN_ENABLED: 'true', TURNSTILE_CONSULTATIONS_ENABLED: 'true', TURNSTILE_SITE_KEY: 'synthetic-sitekey', TURNSTILE_SECRET_KEY: secret, NEXT_TELEMETRY_DISABLED: '1' };
const widgetScript = `(() => {
 let serial=0; const widgets=new Map();
 window.turnstile={ready(){throw Error('Turnstile.ready is incompatible with async/defer');},render(container,options){
  console.info('[fixture widget rendered]',options.action);const id=String(++serial),box=document.createElement('div');box.dataset.fixtureWidget=options.action;
  box.style.cssText='border:1px solid #aaa;padding:12px;box-sizing:border-box;width:'+(options.size==='compact'?'150px':'100%');
  const solve=document.createElement('button');solve.type='button';solve.textContent='Xác minh thử nghiệm';solve.onclick=()=>options.callback('fixture-'+options.action+'-'+id);
  const expire=document.createElement('button');expire.type='button';expire.textContent='Hết hạn thử nghiệm';expire.onclick=()=>options['expired-callback']();
  const error=document.createElement('button');error.type='button';error.textContent='Lỗi Cloudflare thử nghiệm';error.onclick=()=>options['error-callback']('200500');
  const domain=document.createElement('button');domain.type='button';domain.textContent='Lỗi hostname thử nghiệm';domain.onclick=()=>options['error-callback']('110200');
  const unsafe=document.createElement('button');unsafe.type='button';unsafe.textContent='Lỗi không hợp lệ thử nghiệm';unsafe.onclick=()=>options['error-callback']('private-payload@example.test');
  const timeout=document.createElement('button');timeout.type='button';timeout.textContent='Quá hạn thử nghiệm';timeout.onclick=()=>options['timeout-callback']();
  box.append(solve,expire,error,domain,unsafe,timeout);container.append(box);widgets.set(id,box);return id;
 },remove(id){widgets.get(id)?.remove();widgets.delete(id);}};
})();`;

async function selectRole(page, name) {
  const radio = page.getByRole('radio', { name, exact: true });
  const value = await radio.getAttribute('value');
  // Click the visible label and allow Next's native-history integration to settle.
  // The one-pixel native radio may be restored until useSearchParams updates.
  await radio.locator('..').click();
  await page.waitForFunction(expected => {
    const selected = document.querySelector('input[name="entry-role"]:checked');
    const role = new URLSearchParams(location.search).get('role') === 'tutor' ? 'tutor' : 'parent';
    return selected?.value === expected && role === expected;
  }, value);
}

async function main() {
  await fs.mkdir(output, { recursive: true });
  try { await fetch(origin); throw Error('QA port already in use; refusing to test an unknown server.'); } catch (error) { if (error.message.startsWith('QA port')) throw error; }
  const server = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '3198'], { cwd: root, env, windowsHide: true, stdio: 'ignore' });
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const expires = Math.floor(Date.now()/1000)+3600;
  const sessions = Object.fromEntries(['admin','tutor','parent'].map((role,index) => {
    const user = { id:'70000000-0000-4000-8000-'+String(index+1).padStart(12,'0'), aud:'authenticated', role:'authenticated', app_metadata:{role,provider:'google'}, created_at:'2026-01-01T00:00:00Z' };
    const access_token = encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,exp:expires})+'.'+encode('synthetic');
    return [role,{access_token,refresh_token:'fixture-refresh',expires_at:expires,expires_in:3600,token_type:'bearer',user}];
  }));
  const authFixture = http.createServer((request,response) => {
    response.setHeader('Content-Type','application/json');
    const session = Object.values(sessions).find(value => request.headers.authorization === 'Bearer '+value.access_token);
    if (request.url === '/auth/v1/user' && session) return response.end(JSON.stringify(session.user));
    if (request.url === '/rest/v1/rpc/current_tutor_id') return response.end(JSON.stringify(session?.user.app_metadata.role==='tutor'?'70000000-0000-4000-8000-000000000099':null));
    if (request.url?.startsWith('/auth/v1/logout')) { response.statusCode=204;return response.end(); }
    response.statusCode=401;response.end('{}');
  });
  let browser, assertions = 0;
  const check = (value, message) => { assertions++; assert.ok(value, message); };
  try {
    await new Promise((resolve,reject) => { authFixture.once('error',reject); authFixture.listen(54329,'127.0.0.1',resolve); });
    let ready = false;
    for (let i = 0; i < 60; i++) { try { if ((await fetch(origin + '/login')).ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
    check(ready, 'Preview started');
    browser = await chromium.launch({ headless: true, channel: process.env.CSAT_BROWSER_CHANNEL || 'msedge' });
    const bootstrap = await browser.newContext();
    const legacyHost = { Host: 'ctycsat.vercel.app' };
    for (const [method, query, expected] of [
      ['GET', '', ''], ['HEAD', '?role=tutor', '?role=tutor'],
      ['GET', '?role=parent&error=google&other=ignored', '?role=parent&error=google'],
    ]) {
      const response = await bootstrap.request.fetch(origin + '/login' + query, { method, headers: legacyHost, maxRedirects: 0 });
      check(response.status() === 308 && response.headers().location === 'https://portal.csatoj.vn/login' + expected, 'Old login bookmarks lead directly to the official login');
    }
    for (const [method, pathname, headers] of [
      ['GET', '/login', { Host: 'portal.csatoj.vn' }], ['GET', '/', legacyHost], ['POST', '/login', legacyHost],
    ]) {
      const response = await bootstrap.request.fetch(origin + pathname, { method, headers, maxRedirects: 0 });
      check(!response.headers().location, 'Only navigation to the legacy login is redirected');
    }
    const wrongOrigin = await bootstrap.request.post(origin+'/api/auth/verification', {
      headers: { ...legacyHost, Origin: 'https://ctycsat.vercel.app' }, data: { action: 'status' }, maxRedirects: 0,
    });
    const diagnostic = await wrongOrigin.json();
    check(wrongOrigin.status() === 403 && diagnostic.code === 'CSAT-ORIGIN' && diagnostic.stage === 'origin-check', 'Legacy verification is rejected before bootstrap');
    check(/^[a-f0-9-]{36}$/.test(diagnostic.requestId) && !wrongOrigin.headers()['set-cookie'], 'Origin rejection supplies correlation without starting a session');
    const status = await bootstrap.request.post(origin+'/api/auth/verification',{headers:{Origin:origin},data:{action:'status'}});
    check(status.status()===200 && !(await status.json()).verified,'Actual bootstrap requires proof');
    const binding = (await bootstrap.cookies()).find(cookie=>cookie.name==='csat_login_binding');
    check(binding?.httpOnly && binding.sameSite==='Strict' && binding.expires===-1,'Actual cookie is HttpOnly Strict and browser-session scoped');
    check(status.headers()['cache-control'].includes('no-store') && status.headers().vary.includes('Cookie'),'Actual verification response is private and varies by cookie');
    check(!(await status.text()).includes(secret),'Verification never returns secret');
    await bootstrap.request.post(origin+'/api/auth/verification',{headers:{Origin:origin},data:{action:'status'}});
    check((await bootstrap.cookies()).find(cookie=>cookie.name==='csat_login_binding').value===binding.value,'Actual bootstrap does not rotate binding across tab checks');
    for(const pathname of ['/api/auth/login','/api/parents/auth']){
      const denied=await bootstrap.request.post(origin+pathname,{headers:{Origin:origin},data:pathname.endsWith('/login')?{email:'fixture@example.test',password:'fixture'}:{}});
      check(denied.status()===403 && (await denied.json()).code==='LOGIN_VERIFICATION_REQUIRED','Actual login API rejects missing proof');
    }
    await bootstrap.close();
    for (const role of ['admin','tutor','parent']) {
      const auth = await browser.newContext();
      await auth.addCookies([{name:'sb-127-auth-token',value:'base64-'+encode(sessions[role]),domain:'127.0.0.1',path:'/',httpOnly:true,sameSite:'Lax',expires}]);
      const response = await auth.request.get(origin+'/login?role=tutor',{maxRedirects:0});
      check(response.status()===307,'Existing Auth bypasses gate for '+role);
      check(new URL(response.headers().location,origin).pathname === (role==='parent'?'/parents':'/'+role+'/dashboard'),'Auth resumes own portal for '+role);
      check(response.headers()['cache-control'].includes('no-store'),'Login redirect never shared cached');
      for (const pathname of ['/api/auth/signout','/api/parents/logout']) {
        await auth.addCookies([{name:'csat_login_binding',value:'a'.repeat(64),domain:'127.0.0.1',path:'/',httpOnly:true,sameSite:'Strict'}]);
        const signedOut = await auth.request.post(origin+pathname,{headers:{Origin:origin},maxRedirects:0});
        check([200,303].includes(signedOut.status()),'Actual logout route succeeds');
        check(!(await auth.cookies()).some(cookie=>cookie.name==='csat_login_binding'),'Actual logout clears binding cookie');
        check(signedOut.headers()['cache-control'].includes('no-store'),'Actual logout is not cached');
      }
      await auth.close();
    }
    async function context(options = {}) {
      const c = await browser.newContext({ viewport: { width: 1440, height: 1000 }, javaScriptEnabled: options.javaScriptEnabled !== false });
      await c.addInitScript(()=>{try{localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:true}));}catch{}});
      if(options.blockStorage) await c.addInitScript(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(...args){if(this===sessionStorage)throw new DOMException('Blocked','SecurityError');return set.apply(this,args);};});
      const activity = { scripts: 0, renders: 0, posts: [], verifies: [], errors: [], unexpected: [], logs: [] };
      c.on('page', p => {
        p.on('pageerror', e => activity.errors.push(e.message));
        p.on('console', message => { if (message.text().startsWith('[fixture widget rendered]')) activity.renders++; if (message.text().startsWith('[CSAT Turnstile]')) activity.logs.push(message.text()); });
      });
      await c.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.href === 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit') {
          activity.scripts++;
          if (options.failFirst && activity.scripts === 1) return route.abort();
          return route.fulfill({ status: 200, contentType: 'application/javascript', body: widgetScript });
        }
        if (url.origin !== origin) { activity.unexpected.push(url.origin); return route.abort(); }
        if (url.pathname === '/api/auth/verification') {
          check(request.method() === 'POST', 'No cached GET verification');
          const body = request.postDataJSON();
          const hasCookie = (request.headers().cookie || '').includes('fixture-binding=present');
          const proof = request.headers()['x-csat-login-verification'];
          if (body.action === 'status' && options.originFailure) return route.fulfill({status:403,json:diagnostic});
          if (body.action === 'status' && options.serverFailure) return route.fulfill({status:503,json:{error:'Dịch vụ xác minh đang gián đoạn.',code:'CSAT-SERVER',stage:'bootstrap-cookie',requestId:'70000000-0000-4000-8000-000000000999'}});
          if (body.action === 'status' && options.malformedStatus) return route.fulfill({status:200,contentType:'text/html',body:'<h1>Invalid upstream</h1>'});
          if (body.action === 'status') return route.fulfill({status:200,headers:{'Cache-Control':'private, no-store', ...(!hasCookie ? {'Set-Cookie':'fixture-binding=present; HttpOnly; SameSite=Strict; Path=/'} : {})},json:{verified:hasCookie && proof === 'fixture-signed-proof',cookieReady:hasCookie && !options.blockCookies}});
          check(body.action === 'verify' && body.captchaToken.startsWith('fixture-login_page-'), 'Only common action is verified');
          check(/^[a-f0-9-]{36}$/.test(body.requestId), 'Verification has request ID');
          activity.verifies.push(body);
          await new Promise(resolve => setTimeout(resolve, 200));
          if (options.dropFirst && activity.verifies.length === 1) return route.abort();
          if (options.rejectFirst && activity.verifies.length === 1) return route.fulfill({status:403,json:{error:'Token đã hết hạn.',code:'CSAT-REJECTED'}});
          if (options.blockCookies) return route.fulfill({status:409,json:{error:'Vui lòng cho phép cookie.',code:'CSAT-COOKIE'}});
          return route.fulfill({status:200,headers:{'Cache-Control':'private, no-store'},json:{verified:true,proof:'fixture-signed-proof'}});
        }
        if (['/api/auth/login', '/api/parents/auth'].includes(url.pathname) && request.method() === 'POST') {
          activity.posts.push({ path: url.pathname, data: request.postDataJSON(), proof: request.headers()['x-csat-login-verification'] });
          if (options.invalidate) return route.fulfill({status:403,json:{error:'Vui lòng xác minh lại.',code:'LOGIN_VERIFICATION_REQUIRED'}});
          if (options.success) {
            await new Promise(resolve => setTimeout(resolve, 350));
            return route.fulfill({status:200,json:{redirectUrl:'/auth-fixture-complete',url:origin+'/auth-fixture-complete'}});
          }
          return route.fulfill({ status: options.rateLimited ? 429 : 401, json: { error: options.rateLimited ? 'Đã vượt quá số lượt đăng nhập. Vui lòng chờ 15 phút rồi thử lại.' : 'Đăng nhập thử nghiệm bị từ chối.' } });
        }
        if (url.pathname === '/auth-fixture-complete') return route.fulfill({status:200,contentType:'text/html',body:'<html lang="vi"><title>Fixture</title><main>Đã mở cổng</main></html>'});
        if (!['GET', 'HEAD'].includes(request.method())) { activity.unexpected.push(url.pathname); return route.abort(); }
        return route.continue();
      });
      return { c, activity, p: await c.newPage() };
    }
    async function openAndSolve(fixture, role = '') {
      await fixture.p.goto(origin + '/login' + (role ? '?role=tutor' : ''));
      check(!await fixture.p.locator('.contact-role-switch').isVisible(), 'Entire role/form area gated');
      check(!await fixture.p.locator('.contact-entry-forms').isVisible(), 'Credentials are hidden before verification');
      await fixture.p.getByRole('button', {name:'Xác minh thử nghiệm',exact:true}).click();
      await fixture.p.locator('.contact-role-switch').waitFor({state:'visible'});
      check(await fixture.p.locator('[data-login-captcha]').count() === 0, 'Widget removed after verification');
      check(await fixture.p.locator('h2').evaluate(node => document.activeElement === node), 'Focus transferred to login heading');
    }
    {
      const { p, c, activity } = await context();
      const attempts = [];
      await p.route(origin + '/api/consultations', async route => {
        attempts.push({ body: route.request().postDataJSON(), token: route.request().headers()['x-csat-turnstile'] });
        if (attempts.length === 1) return route.abort('failed');
        return route.fulfill({status:201, json:{ok:true, request_id:attempts[1].body.request_id}});
      });
      await p.goto(origin + '/enroll', {waitUntil:'networkidle'});
      check(activity.scripts === 0, 'Reading enrollment does not load Cloudflare');
      const form = p.locator('.public-intake form');
      await form.locator('[name=name]').fill('Fixture Parent');
      await form.locator('[name=phone]').fill('0912345678');
      await form.locator('[name=consent]').check();
      const solve = form.getByRole('button', {name:'Xác minh thử nghiệm', exact:true});
      const submit = form.locator('button[type=submit]');
      await solve.click();
      await form.getByRole('button', {name:'Hết hạn thử nghiệm'}).click();
      await submit.click();
      check(attempts.length === 0, 'Expired token blocks submission');
      await solve.click();
      await submit.click();
      await form.getByRole('alert').filter({hasText:'gián đoạn'}).waitFor();
      check(await form.locator('[name=name]').inputValue() === 'Fixture Parent', 'Lost response retains form fields');
      await solve.click();
      await submit.click();
      await p.locator('.intake-success').waitFor();
      check(attempts.length === 2 && attempts[0].body.request_id === attempts[1].body.request_id, 'Lost response retries the same registration');
      check(attempts.every(a => a.token?.startsWith('fixture-consultation_submit-')) && attempts[0].token !== attempts[1].token, 'Retry obtains a new consultation token');
      await c.close();
    }
    const f = await context(), {p,c,activity} = f;
    for (const pathname of ['/', '/enroll', '/roadmap/a']) {
      await p.goto(origin + pathname, {waitUntil:'networkidle'});
      check(activity.scripts === 0, 'No CAPTCHA on passive public page visits');
    }
    await openAndSolve(f);
    check(activity.verifies.length === 1, 'One common server verification');
    const parent = p.locator('#entry-parent'), google = parent.getByRole('button',{name:'Đăng nhập bằng Google',exact:true});
    check(await parent.locator('input').count() === 0, 'No phone before OAuth');
    check(await google.locator('img').evaluate(image => image.complete && image.naturalWidth > 0), 'Local official Google mark');
    await google.click(); await parent.getByRole('alert').waitFor();
    check(activity.posts[0].proof === 'fixture-signed-proof' && Object.keys(activity.posts[0].data).length === 0, 'OAuth uses proof header without identity or CAPTCHA');
    check(await google.isEnabled(), 'Failed OAuth keeps verification');
    await selectRole(p,'Gia sư / Admin');
    await p.getByLabel('Email / Tên đăng nhập').fill('tutor@example.test');
    await p.getByLabel('Mật khẩu',{exact:true}).fill('synthetic-password');
    await p.getByRole('button',{name:'Đăng nhập hệ thống',exact:true}).click();
    await p.locator('#entry-tutor').getByRole('alert').waitFor();
    check(await p.getByLabel('Email / Tên đăng nhập').inputValue() === 'tutor@example.test', 'Email survives failure');
    check(await p.getByLabel('Mật khẩu',{exact:true}).inputValue() === 'synthetic-password', 'Password survives only in memory');
    check(!JSON.stringify(activity.posts[1].data).includes('captchaToken'), 'Staff login never redeems a CAPTCHA');
    for (const width of [320,375,768,1440]) {
      await p.setViewportSize({width,height:1000});
      for (const dark of [false,true]) {
        await p.evaluate(dark => document.documentElement.classList.toggle('dark',dark),dark);
        check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),'Verified layout fits '+width+' dark='+dark);
        const button=p.getByRole('button',{name:'Đăng nhập hệ thống',exact:true});await button.focus();await p.keyboard.press('Shift+Tab');await p.keyboard.press('Tab');
        check(await button.evaluate(node => node === document.activeElement && getComputedStyle(node).outlineStyle !== 'none'),'Visible keyboard focus');
        await p.locator('.contact-entry-card').screenshot({path:path.join(output,'verified-'+width+'-'+dark+'.png')});
      }
    }
    await selectRole(p,'Phụ huynh');
    check(activity.renders === 1 && activity.scripts === 1 && activity.verifies.length === 1,'Role change/failure/resize never reverify');
    await p.reload({waitUntil:'networkidle'});
    check(await google.isVisible() && activity.renders === 1,'Reload restores tab proof without loading script');
    check(await p.evaluate(() => !JSON.stringify(sessionStorage).includes('synthetic-password')),'Password never stored');
    const second=await c.newPage();await second.goto(origin+'/login');
    await second.getByRole('button',{name:'Xác minh thử nghiệm',exact:true}).waitFor();
    check(!await second.locator('.contact-entry-forms').isVisible(),'New tab without opener requires verification');
    await second.getByRole('button',{name:'Xác minh thử nghiệm',exact:true}).click();
    await second.locator('.contact-role-switch').waitFor({state:'visible'});
    await p.reload({waitUntil:'networkidle'});check(await google.isVisible(),'Second tab does not invalidate first tab');
    await p.bringToFront();await c.clearCookies();
    await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    await p.getByRole('button',{name:'Xác minh thử nghiệm',exact:true}).waitFor();
    check(!await p.locator('.contact-entry-forms').isVisible(),'Logout/cookie loss invalidates saved proof');
    await second.close();
    check(activity.errors.length === 0 && activity.unexpected.length === 0,'No browser errors or external business calls: '+JSON.stringify({errors:activity.errors,unexpected:activity.unexpected}));
    await c.close();
    for (const options of [{dropFirst:true},{rejectFirst:true},{blockCookies:true},{failFirst:true}]) {
      const f=await context(options);await f.p.goto(origin+'/login');
      if(options.failFirst){
        await f.p.getByRole('status').filter({hasText:'CSAT-LOAD'}).waitFor();
        await f.p.getByRole('button',{name:'Thử lại xác minh',exact:true}).click();
      }
      if(options.blockCookies){await f.p.locator('[data-login-verification] [role="alert"]').filter({hasText:'CSAT-COOKIE'}).waitFor();check(f.activity.renders===0 && f.activity.verifies.length===0,'Blocked cookies stop before consuming a challenge');await f.c.close();continue;}
      await f.p.getByRole('button',{name:'Xác minh thử nghiệm',exact:true}).click();
      if(options.failFirst){await f.p.locator('.contact-role-switch').waitFor({state:'visible'});check(f.activity.scripts===2,'Script failure retries');}
      else {
        await f.p.locator('[data-login-verification] [role="alert"]').waitFor();
        check(!await f.p.locator('.contact-entry-forms').isVisible(),'Server failure keeps login gated');
        if(options.dropFirst){
          await f.p.getByRole('button',{name:'Thử lại xác nhận',exact:true}).click();
          await f.p.locator('.contact-role-switch').waitFor({state:'visible'});
          check(JSON.stringify(f.activity.verifies[0])===JSON.stringify(f.activity.verifies[1]),'Network retry preserves token and idempotency ID');
          check(f.activity.renders===1,'Response loss does not create another widget');
        }
        if(options.rejectFirst){
          await f.p.getByRole('button',{name:'Xác minh thử nghiệm',exact:true}).click();
          await f.p.locator('.contact-role-switch').waitFor({state:'visible'});
          check(f.activity.verifies[0].requestId!==f.activity.verifies[1].requestId,'Expired/rejected token gets a new verification');
        }
        if(options.blockCookies){await f.p.locator('[data-login-verification] [role="alert"]').filter({hasText:'CSAT-COOKIE'}).waitFor();check(true,'Cookie error is actionable');}
      }
      check(f.activity.posts.length===0,'No credentials sent while gate is failing');await f.c.close();
    }
    for(const options of [{serverFailure:true},{malformedStatus:true}]){
      const f=await context(options);await f.p.goto(origin+'/login');await f.p.locator('[data-login-verification] [role="alert"]').waitFor();
      const message=await f.p.locator('[data-login-verification] [role="alert"]').innerText();check(message.includes(options.serverFailure?'CSAT-SERVER':'CSAT-RESPONSE'),'Bootstrap errors have specific support codes');
      check(!message.includes('cho phép cookie'),'Server/response failures do not blame browser cookies');check(f.activity.renders===0,'Bootstrap failure never consumes a challenge');
      await f.p.getByRole('button',{name:'Thử lại xác nhận',exact:true}).click();await f.p.locator('[data-login-verification] [role="alert"]').waitFor();check(f.activity.posts.length===0,'Retry never submits credentials');await f.c.close();
    }
    const oldTab = await context({originFailure:true});
    await oldTab.p.goto(origin+'/login?role=tutor');
    const recovery = oldTab.p.getByRole('link',{name:'Mở trang đăng nhập chính thức'});
    await recovery.waitFor();
    check(await recovery.getAttribute('href') === 'https://portal.csatoj.vn/login?role=tutor', 'Origin recovery keeps the selected role');
    check((await oldTab.p.getByRole('alert').filter({hasText:'CSAT-ORIGIN'}).count()) === 1 && oldTab.activity.renders === 0, 'Origin error appears before the widget');
    await oldTab.c.close();
    const errors=await context();await errors.p.goto(origin+'/login');
    await errors.p.getByRole('button',{name:'Lỗi hostname thử nghiệm',exact:true}).click();
    await errors.p.getByRole('status').filter({hasText:'CF-110200'}).waitFor();
    check(errors.activity.logs.some(line=>line.includes('CF-110200') && line.includes('login_page')),'110200 gets safe diagnostics for common gate');
    for (const width of [320,375,768,1440]) {
      await errors.p.setViewportSize({width,height:1000});
      await errors.p.getByRole('button',{name:'Lỗi Cloudflare thử nghiệm',exact:true}).click();
      await errors.p.getByRole('status').filter({hasText:'CF-200500'}).waitFor();
      check(await errors.p.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1),'Gate error fits '+width);
      await errors.p.locator('.contact-entry-card').screenshot({path:path.join(output,'gate-'+width+'.png')});
    }
    check(errors.activity.logs.filter(line=>line.includes('CF-200500')).length<=3,'Errors deduplicated per widget size/attempt');
    await errors.p.getByRole('button',{name:'Lỗi không hợp lệ thử nghiệm',exact:true}).click();
    check(!errors.activity.logs.join('').includes('private-payload'),'Unsafe callback not logged');
    await errors.p.getByRole('button',{name:'Sao chép thông tin hỗ trợ',exact:true}).click();
    check((await errors.p.locator('.contact-entry-card').innerText()).includes('CSAT-WIDGET'),'Safe support metadata available');
    await errors.c.close();
    const storage=await context({blockStorage:true});await storage.p.goto(origin+'/login');
    await storage.p.getByRole('alert').filter({hasText:'CSAT-STORAGE'}).waitFor();
    check(storage.activity.renders===0 && !await storage.p.locator('.contact-entry-forms').isVisible(),'Blocked session storage fails safely before challenge');await storage.c.close();
    const limited=await context({rateLimited:true});await openAndSolve(limited);
    for(const name of ['Phụ huynh','Gia sư / Admin']){
      await selectRole(limited.p,name);
      if(name!=='Phụ huynh'){await limited.p.getByLabel('Email / Tên đăng nhập').fill('fixture@example.test');await limited.p.getByLabel('Mật khẩu',{exact:true}).fill('fixture');}
      await limited.p.getByRole('button',{name:name==='Phụ huynh'?'Đăng nhập bằng Google':'Đăng nhập hệ thống',exact:true}).click();
      await limited.p.getByRole('alert').filter({hasText:'15 phút'}).waitFor();
      check(limited.activity.renders===1,'Rate limit does not reverify');
    }
    check(limited.activity.posts.length===2,'No automatic credential retry');await limited.c.close();
    const invalid=await context({invalidate:true});await openAndSolve(invalid,'tutor');
    await invalid.p.getByLabel('Email / Tên đăng nhập').fill('fixture@example.test');await invalid.p.getByLabel('Mật khẩu',{exact:true}).fill('fixture');
    await invalid.p.getByRole('button',{name:'Đăng nhập hệ thống',exact:true}).click();
    await invalid.p.getByRole('button',{name:'Xác minh thử nghiệm',exact:true}).waitFor();
    check(!await invalid.p.locator('.contact-entry-forms').isVisible(),'Server revocation returns to gate');
    await invalid.p.getByRole('button',{name:'Xác minh thử nghiệm',exact:true}).click();
    await invalid.p.locator('.contact-role-switch').waitFor({state:'visible'});
    check(await invalid.p.getByLabel('Email / Tên đăng nhập').inputValue()==='fixture@example.test','Revocation preserves in-memory input');await invalid.c.close();
    for(const role of ['', 'tutor']){
      const done=await context({success:true});await openAndSolve(done,role);
      if(role){await done.p.getByLabel('Email / Tên đăng nhập').fill('fixture@example.test');await done.p.getByLabel('Mật khẩu',{exact:true}).fill('fixture');}
      await done.p.getByRole('button',{name:role?'Đăng nhập hệ thống':'Đăng nhập bằng Google',exact:true}).click();
      await done.p.waitForURL(origin+'/auth-fixture-complete');
      check(done.activity.posts.length===1 && done.activity.renders===1,'Success navigates once without resetting widget');await done.c.close();
    }
    const nojs=await context({javaScriptEnabled:false});await nojs.p.goto(origin+'/login');
    check(!await nojs.p.locator('.contact-entry-forms').isVisible(),'No-JS hides credentials');
    check(await nojs.p.locator('.contact-entry-help a').isVisible(),'No-JS support visible');
    check(nojs.activity.scripts===0,'No-JS does not load challenge');await nojs.c.close();
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify({passed:true,assertions,runtime:process.version,browser:browser.version(),scope:'Synthetic widget and API; real device CF110200 pending.'},null,2));
    console.log('Login verification QA passed: '+assertions+' assertions. Synthetic data only.');
  } finally { await browser?.close(); server.kill(); await new Promise(resolve=>authFixture.close(resolve)); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
