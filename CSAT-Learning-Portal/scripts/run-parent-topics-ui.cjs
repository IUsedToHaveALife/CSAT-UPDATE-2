// Isolated production-build QA: every parent/class/session and RPC response is synthetic.
// Requires Node 24 and a completed `next build`; local defaults to installed Edge.
// CI can select its isolated Chromium with CSAT_BROWSER_CHANNEL=chromium.
// NEXT_PUBLIC_SUPABASE_URL can be inlined by Next: build with http://127.0.0.1:54329,
// placeholder anon/service keys and consultation/email disabled. For another fixture build,
// set PARENT_TOPICS_QA_RPC_PORT to its build-time port (the runner must own it exclusively).
// No runtime bypass route is added. The real private page reads its normal HTTP-only cookie and RPC.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { gzipSync } = require('node:zlib');
const { ojContextFixture } = require('./tests/parent-topics-transport.cjs');
const serviceKey = 'local-qa-service-placeholder';
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const { topics: publicSlugs } = require('../lib/route-aliases.json');
const output = path.join(root, 'scratch', 'parent-topics-qa');
const ids = {
  parent: '20000000-0000-4000-8000-000000000001',
  session: '20000000-0000-4000-8000-000000000002',
  student: '20000000-0000-4000-8000-000000000010',
  otherStudent: '20000000-0000-4000-8000-000000000011',
  basicClass: '20000000-0000-4000-8000-000000000020',
  advancedClass: '20000000-0000-4000-8000-000000000021',
  otherClass: '20000000-0000-4000-8000-000000000022',
};
const samples = [
  ['a04-cau-truc-lap', ids.basicClass],
  ['b14-tim-kiem-nhi-phan', ids.basicClass],
  ['c01-cong-don-mot-chieu', ids.advancedClass],
  ['c01-cong-don-hai-chieu', ids.advancedClass],
  ['d03-cai-tui-01', ids.advancedClass],
  ['d03-cai-tui-khong-gioi-han', ids.advancedClass],
];
const library = ['ab', 'bc', 'cd'].flatMap(group => require('../lib/parent-topic-catalog/' + group + '.json'));
const allArticles = library.map(article => [article.slug, /^[AB]/.test(article.topicCode) ? ids.basicClass : ids.advancedClass]);
// Optional targeted content refresh; unknown slugs fail instead of silently skipping QA.
const requestedSlugs = process.env.PARENT_TOPICS_QA_ARTICLE_SLUGS?.split(',').map(slug => slug.trim()).filter(Boolean);
if (requestedSlugs && (!requestedSlugs.length || requestedSlugs.some(slug => !library.some(article => article.slug === slug)))) throw Error('Unknown or empty article selection.');
const articlesToReview = requestedSlugs ? allArticles.filter(([slug]) => requestedSlugs.includes(slug)) : allArticles;
const modes = ['valid', 'excluded', 'old', 'expired', 'revoked', 'withdrawn', 'draft', 'nullStudent', 'zero', 'missingProgress', 'refresh', 'unlinked','composition'];
const filter = process.env.PARENT_TOPICS_QA_FILTER ? new RegExp(process.env.PARENT_TOPICS_QA_FILTER) : null;
const demo = process.env.PARENT_TOPICS_QA_DEMO === '1';
const report = { filter: filter?.source || null, assertions: 0, checks: [], failures: [], browserErrors: [], unexpectedRequests: [], mockRequests: [] };
const check = (value, message) => { report.assertions++; assert.ok(value, message); };
// Synthetic Auth transport only; this does not certify a real Supabase login.
const sessions = Object.fromEntries(['parent', 'admin', 'tutor'].flatMap(role => modes.map(mode => {
  const user = { id: ids.parent, aud: 'authenticated', role: 'authenticated', app_metadata: { role, provider: 'google' }, user_metadata: { name: 'Người dùng dữ liệu giả' }, created_at: '2026-01-01T00:00:00Z' };
  const expires = Math.floor(Date.now() / 1000) + (mode === 'refresh' ? -120 : 7200);
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const access_token = encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ sub: user.id, aud: 'authenticated', role: 'authenticated', session_id: ids.session, app_metadata: user.app_metadata, exp: expires, iat: expires - 7200 }) + '.' + Buffer.from('synthetic-fixture-signature-' + mode).toString('base64url');
  return [role + ':' + mode, { access_token, token_type: 'bearer', refresh_token: 'synthetic-refresh-' + role + '-' + mode, expires_in: 7200, expires_at: expires, user }];
})));
const authCookie = (mode = 'valid', role = 'parent') => ({ name: 'sb-127-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(sessions[role + ':' + mode])).toString('base64url'), domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' });
async function run(name, fn) {
  if (filter && !filter.test(name)) return;
  try { await fn(); report.checks.push(name); console.log('PASS ' + name); }
  catch (error) { report.failures.push({ name, error: error.message }); console.error('FAIL ' + name + ': ' + error.message); }
}
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function main() {
  check(process.versions.node.split('.')[0] === '24', 'Use Node.js 24 to run this QA harness.');
  await fs.access(path.join(root, '.next', 'BUILD_ID'));
  await fs.mkdir(output, { recursive: true });
  const standards = JSON.parse(await fs.readFile(path.join(root, 'lib', 'learning-curriculum-20260922.json'), 'utf8'));
  function portal(mode, args) {
    const plans = standards.map((standard, i) => {
      const template = structuredClone(standard);
      template.template_id = `20000000-0000-4000-8000-00000000003${i}`;
      template.version = 2;
      if (mode === 'old') template.stages[0].lessons[0].description += ' · tùy chỉnh kiểm thử';
      return {
        class_id: i === 0 ? ids.basicClass : ids.advancedClass,
        class_name: i === 0 ? 'Lớp cơ bản kiểm thử' : 'Lớp nâng cao kiểm thử', kind: 'class',
        template, published_at: mode === 'draft' ? null : '2026-09-01T00:00:00Z',
        body: { goal: 'Nắm cách phân tích bài toán.', focus_tags: [], next_step: 'Thực hành trên ví dụ nhỏ.', stage_index: null,
          title: '', content: '', continuation: '', program: template.program, format: 'group', template_id: template.template_id,
          curriculum: { parts: ['A', 'B'], excluded_stage_ids: [], excluded_topic_codes: mode === 'excluded' ? standards.flatMap(program => program.stages.flatMap(stage => stage.lessons.map(lesson => lesson.code))) : [], current_stage_id: mode === 'missingProgress' ? template.stages[2].id : null } },
      };
    });
    if(mode==='composition'){
      const snapshot={template_id:ids.otherClass,version:2,program:'custom',title:'CSAT · A + C',source:'Phối nguồn V2',stages:[...plans[0].template.stages.filter(s=>s.part==='A'),...plans[1].template.stages],sources:[{part:'A',version:2,template_id:plans[0].template.template_id},{part:'C',version:2,template_id:plans[1].template.template_id}]};
      plans[0]={...plans[0],program_code:'K',body:{...plans[0].body,program:'custom',template_id:null,source_parts:['A','C'],source_snapshot:snapshot},template:snapshot};
      plans[1]={...plans[1],program_code:'E',body:{...plans[1].body,program:'custom',template_id:null,goal:'',curriculum:undefined},template:null};
    }
    const student = { student_id: ids.student, name: 'Học sinh dữ liệu giả', date_of_birth: null, province: null,
      status: 'Đang học', parent_name: 'Phụ huynh dữ liệu giả', parent_number: '0912345678' };
    return { parent: { name: 'Phụ huynh dữ liệu giả', phone: '0912345678' }, student: mode === 'nullStudent' ? null : student,
      students: [{ student_id: ids.student, name: student.name }], month: args.p_month || '2026-09', reviewPage: args.p_review_page || 0,
      reviewCount: 0, reviews: [], plans: mode === 'withdrawn' ? [] : plans,
      enrolledClasses: plans.map(plan => ({ class_id: plan.class_id, classes: { name: plan.class_name, class_type: plan.body.program === 'basic' ? 'Lớp Cơ bản' : 'Lớp Nâng cao', status: 'active', tutors: { name: 'Gia sư dữ liệu giả' } } })),
      attendanceCount: 0, attendance: [], invoices: [], provisional: [], tutors: [], contact: { label: 'CSAT', url: 'https://zalo.me/0916246867' },
      class_progress: mode === 'missingProgress' ? undefined : plans.map(plan => ({ class_id: plan.class_id, completed_sessions: mode === 'zero' ? 0 : 5, as_of: '2026-10-08T08:00:00Z' })) };
  }
  const mock = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const entry = Object.entries(sessions).find(([, value]) => req.headers.authorization === 'Bearer ' + value.access_token);
    const mode = entry?.[0].split(':')[1];
    if (req.url === '/auth/v1/token?grant_type=refresh_token' && req.method === 'POST') {
      let body = ''; for await (const chunk of req) body += chunk;
      const input = JSON.parse(body), old = Object.entries(sessions).find(([, session]) => session.refresh_token === input.refresh_token);
      if (!old || !old[0].endsWith(':refresh')) { res.writeHead(400); res.end(JSON.stringify({ message: 'Synthetic refresh denied.' })); return; }
      report.refreshes = (report.refreshes || 0) + 1;
      res.end(JSON.stringify(sessions[old[0].split(':')[0] + ':valid'])); return;
    }
    if (req.url === '/auth/v1/logout?scope=local' && req.method === 'POST') {
      res.end('{}'); return;
    }
    if (req.url === '/auth/v1/user' && req.method === 'GET') {
      if (!entry || mode === 'expired') { res.writeHead(401); res.end(JSON.stringify({ message: 'Unknown or expired synthetic Auth token.' })); return; }
      res.end(JSON.stringify(entry[1].user)); return;
    }
    if (req.url === '/rest/v1/rpc/current_tutor_id' && req.method === 'POST' && entry?.[0].startsWith('tutor:')) {
      res.end(JSON.stringify('30000000-0000-4000-8000-000000000040')); return;
    }
    if (req.url === '/rest/v1/rpc/oj_grants_workspace' && req.method === 'POST' && entry?.[0].startsWith('tutor:')) {
      res.end(JSON.stringify({classes:[],students:[],sessions:[]})); return;
    }
    if (req.url === '/rest/v1/rpc/admin_class_weeks' && req.method === 'POST' && entry?.[0].startsWith('admin:')) {
      res.end('{}'); return;
    }
    if (req.url.startsWith('/rest/v1/class_current_state?') && req.method === 'GET' && entry?.[0].startsWith('admin:')) {
      const query = new URL(req.url, 'http://127.0.0.1').searchParams;
      if (query.get('class_id') === 'eq.30000000-0000-4000-8000-000000000020' && query.get('select') === 'name') {
        res.end(JSON.stringify([{name:'Lớp kiểm thử'}])); return;
      }
      const codes = ['A', 'B', 'AB', 'C', 'AC', 'BC', 'A2B', 'E', 'K'];
      let rows = Array.from({ length: 27 }, (_, i) => ({ class_id: `30000000-0000-4000-8000-${String(i + 100).padStart(12, '0')}`, name: 'Lớp fixture ' + codes[i % codes.length] + ' ' + i, class_type:i<9?'Kèm riêng':'Chủ lực',program_code: codes[i % codes.length], status: 'active', tutors: { name: 'Gia sư dữ liệu giả' } }));
      if(query.has('class_type'))rows=rows.filter(r=>'eq.'+r.class_type===query.get('class_type'));
      if (query.has('program_code')) {
        const value = query.get('program_code');
        const codes = value.startsWith('in.(') ? value.slice(4, -1).split(',') : [value.slice(3)];
        rows = rows.filter(r => codes.includes(r.program_code));
      }
      if (query.has('status')) rows = rows.filter(r => 'eq.' + r.status === query.get('status'));
      if (query.has('name')) {
        const search = query.get('name').slice(7, -1).replace(/\\([\\%_])/g, '$1').toLocaleLowerCase();
        rows = rows.filter(r => r.name.toLocaleLowerCase().includes(search));
      }
      const offset = Number(query.get('offset') || 0), limit = Number(query.get('limit') || 20), total = rows.length;
      const page = rows.slice(offset, offset + limit);
      res.setHeader('Content-Range', page.length ? `${offset}-${offset + page.length - 1}/${total}` : `*/${total}`);
      res.end(JSON.stringify(page)); return;
    }
    if (req.url === '/rest/v1/rpc/oj_account_context') {
      try {
        let body = ''; for await (const chunk of req) body += chunk;
        const result = ojContextFixture({ path: req.url, method: req.method, headers: req.headers, args: body ? JSON.parse(body) : null },
          { student: ids.student, actor: ids.parent, serviceKey });
        if (result.status !== 200) report.unexpectedRequests.push({ surface: 'mock', path: req.url, method: req.method });
        else report.ojContextReads = (report.ojContextReads || 0) + 1;
        res.writeHead(result.status); res.end(JSON.stringify(result.body));
      } catch {
        report.unexpectedRequests.push({ surface: 'mock', path: req.url, method: req.method });
        res.writeHead(400); res.end(JSON.stringify({ message: 'Invalid synthetic OJ request.' }));
      }
      return;
    }
    if (req.url === '/rest/v1/rpc/parent_courses' && req.method === 'POST' && entry && mode !== 'revoked') {
      const chunks = []; for await (const chunk of req) chunks.push(chunk);
      if (JSON.parse(Buffer.concat(chunks)).p_student === ids.student) { res.end('[]'); return; }
    }
    if (req.url === '/rest/v1/rpc/learning_progress_view' && req.method === 'POST') {
      res.end(JSON.stringify({ entries: [], next_lesson: null })); return;
    }
    if (!['/rest/v1/rpc/parent_portal', '/rest/v1/rpc/parent_access'].includes(req.url) || req.method !== 'POST') {
      report.unexpectedRequests.push({ surface: 'mock', path: req.url, method: req.method });
      res.writeHead(404); res.end(JSON.stringify({ message: 'Only the read-only parent RPC fixture exists.' })); return;
    }
    try {
      let body = ''; for await (const chunk of req) body += chunk;
      const args = JSON.parse(body);
      if (req.url === '/rest/v1/rpc/parent_access') {
        res.end(JSON.stringify({ state: mode === 'revoked' ? 'blocked' : !mode || mode === 'unlinked' ? 'unlinked' : 'active', student_id: mode && mode !== 'unlinked' ? ids.student : undefined })); return;
      }
      // Report only synthetic argument metadata, never cookies or token hashes.
      report.mockRequests.push({ mode: mode || 'unknown', student: args.p_student_id, month: args.p_month, page: args.p_review_page });
      if (!mode || ['expired', 'revoked'].includes(mode) || (args.p_student_id && args.p_student_id !== ids.student)) {
        res.writeHead(403); res.end(JSON.stringify({ code: '42501', message: 'Synthetic parent access denied.' })); return;
      }
      res.end(JSON.stringify(portal(mode, args)));
    } catch {
      res.writeHead(400); res.end(JSON.stringify({ message: 'Invalid fixture request.' }));
    }
  });
  let preview, browser, log;
  try {
    const mockPort = process.env.PARENT_TOPICS_QA_RPC_PORT ? Number(process.env.PARENT_TOPICS_QA_RPC_PORT) : 54329;
    check(Number.isInteger(mockPort) && mockPort > 0 && mockPort < 65536, 'Valid fixture port.');
    await new Promise((resolve, reject) => { mock.once('error', reject); mock.listen(mockPort, '127.0.0.1', resolve); });
    const mockOrigin = 'http://127.0.0.1:' + mock.address().port;
    const port = process.env.CSAT_PARENT_QA_PORT ? Number(process.env.CSAT_PARENT_QA_PORT) : await freePort();
    check(Number.isInteger(port) && port > 0 && port < 65536, 'Valid preview port.');
    const origin = 'http://127.0.0.1:' + port;
    report.origin = origin;
    log = (await fs.open(path.join(output, 'server.log'), 'w')).createWriteStream();
    const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: mockOrigin, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-qa-anon-placeholder',
      SUPABASE_SERVICE_ROLE_KEY: serviceKey, APP_ORIGIN: origin,
      CONSULTATIONS_ENABLED: 'false', CONSULTATIONS_EMAIL_ENABLED: 'false', TURNSTILE_LOGIN_ENABLED: 'false', NEXT_TELEMETRY_DISABLED: '1' };
    preview = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)],
      { cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    preview.stdout.pipe(log, { end: false }); preview.stderr.pipe(log, { end: false });
    let ready = false;
    for (let attempt = 0; attempt < 45; attempt++) {
      if (preview.exitCode !== null) throw Error('Isolated preview exited; inspect scratch/parent-topics-qa/server.log.');
      try { if ((await fetch(origin + '/login')).ok) { ready = true; break; } } catch {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    check(ready, 'Isolated preview started.');
    // NEXT_PUBLIC values are build-time inputs. A different fixture port must fail before UI assertions.
    const beforeProbe = report.mockRequests.length;
    try {
      const cookie = authCookie();
      const response = await fetch(origin + '/parents?student=' + ids.student, {
        headers: { Cookie: cookie.name + '=' + cookie.value }, signal: AbortSignal.timeout(10000),
      });
      await response.text();
      check(response.ok && new URL(response.url).pathname === '/parents' &&
        report.mockRequests.slice(beforeProbe).some(request => request.mode === 'valid'),
        'Authenticated SSR must reach this fixture. Rebuild with NEXT_PUBLIC_SUPABASE_URL=' + mockOrigin + ' and placeholder keys.');
    } catch (error) {
      throw Error('Parent fixture preflight failed: ' + error.message + ' Expected build-time Supabase URL: ' + mockOrigin);
    }
    browser = await chromium.launch({ headless: !demo, channel: process.env.CSAT_BROWSER_CHANNEL || 'msedge' });
    report.runtime = process.version;
    report.browser = { channel: process.env.CSAT_BROWSER_CHANNEL || 'msedge', version: browser.version() };
    async function context(mode = 'valid', options = {}, role = 'parent') {
      const result = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
      await result.addInitScript(()=>{try{if(!localStorage.getItem('csat.cookie-preferences.v1'))localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:true}));}catch{}});
      await result.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (['data:', 'blob:'].includes(url.protocol)) return route.continue();
        if (demo && url.origin === 'https://csatoj.vn' && ['GET', 'HEAD'].includes(request.method())) return route.continue();
        if (url.origin !== origin) return route.abort('blockedbyclient');
        if (!['GET', 'HEAD'].includes(request.method())) {
          report.unexpectedRequests.push({ surface: 'browser', path: url.pathname, method: request.method() });
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      result.on('page', page => page.on('pageerror', error => report.browserErrors.push(error.message)));
      // This suite isolates article access; OJ requests have their own grants/activity suite.
      await result.route(origin + '/api/parents/oj**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: false }) }));
      if (role === 'tutor' || role === 'admin') await result.route(origin + '/api/learning/class-week', route => {
        const request = route.request();
        if (request.method() !== 'POST' || !request.postDataJSON().room || request.postDataJSON().action) return route.fallback();
        return route.fulfill({json:{revision:1,slots:[]}});
      });
      if (mode) await result.addCookies([authCookie(mode, role)]);
      return result;
    }
    const articleUrl = (slug, classId, overrides = {}) => origin + '/parents/topics/' + (require('../lib/route-aliases.json').topics[slug] || slug) + '?' + new URLSearchParams({
      student: ids.student, class: classId, month: '2026-09', page: '2', ...overrides,
    });
    const visit = async (page, url) => {
      const response = await page.goto(url, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      return response;
    };
    if (demo) {
      const demoContext = await context();
      const demoPage = await demoContext.newPage();
      await visit(demoPage, origin + '/parents?' + new URLSearchParams({ student: ids.student, month: '2026-09' }));
      await demoPage.locator('#roadmap').evaluate(node => window.scrollTo({top: scrollY + node.getBoundingClientRect().top - 125, behavior: 'instant'}));
      console.log('Synthetic parent demo: ' + demoPage.url() + ' — close this Edge window to stop the fixture.');
      await new Promise(resolve => browser.once('disconnected', resolve));
      return;
    }
    async function exportReview(slug) {
      const review = path.join(output, 'review');
      await fs.mkdir(review, { recursive: true });
      const stylesheets = await page.locator('link[rel="stylesheet"]').evaluateAll(nodes => nodes.map(node => node.href));
      const styles = [];
      for (const stylesheet of stylesheets) {
        check(new URL(stylesheet).origin === origin, 'Review export reads only local compiled CSS.');
        const response = await fetch(stylesheet);
        check(response.ok, 'Compiled stylesheet is available.');
        let css = await response.text();
        const urls = [...css.matchAll(/url\((['"]?)([^)'"\s]+)\1\)/g)];
        for (const match of urls) {
          if (/^(data:|#)/.test(match[2])) continue;
          const asset = new URL(match[2], stylesheet);
          check(asset.origin === origin, 'Review embeds only local stylesheet assets.');
          const fetched = await fetch(asset);
          check(fetched.ok, 'Local font/style asset available.');
          const type = fetched.headers.get('content-type') || 'application/octet-stream';
          const value = Buffer.from(await fetched.arrayBuffer()).toString('base64');
          css = css.replace(match[0], `url("data:${type};base64,${value}")`);
        }
        styles.push(css.replace(/<\/style/gi, '<\\/style'));
      }
      const images = {};
      for (const image of await page.locator('img').evaluateAll(nodes => nodes.map(node => ({ src: node.src, current: node.currentSrc || node.src })))) {
        const src = image.current;
        if (!src || src.startsWith('data:')) continue;
        const asset = new URL(src, origin);
        check(asset.origin === origin, 'Review image comes from loopback.');
        const response = await fetch(asset);
        check(response.ok, 'Review image available.');
        images[src] = 'data:' + (response.headers.get('content-type') || 'application/octet-stream') + ';base64,' + Buffer.from(await response.arrayBuffer()).toString('base64');
        images[image.src] = images[src];
      }
      const html = await page.evaluate(({ styles, images, slugs, aliases }) => {
        const clone = document.documentElement.cloneNode(true);
        clone.querySelectorAll('script,link').forEach(node => node.remove());
        clone.querySelectorAll('img').forEach(node => {
          const absolute = new URL(node.getAttribute('src'), location.origin).href;
          if (images[absolute]) node.setAttribute('src', images[absolute]);
          node.removeAttribute('srcset'); node.removeAttribute('loading');
        });
        clone.querySelectorAll('a').forEach(node => {
          const href = node.getAttribute('href') || '';
          if (href.startsWith('/parents/topics/')) {
            const english = new URL(href, location.origin).pathname.split('/').pop();
            const target = Object.keys(aliases).find(key => aliases[key] === english);
            node.setAttribute('href', slugs.includes(target) ? target + '.html' : 'index.html');
          } else if (href.startsWith('/parents')) node.setAttribute('href', 'index.html');
        });
        const style = document.createElement('style'); style.textContent = styles.join('\n'); clone.querySelector('head').append(style);
        return '<!doctype html>\n' + clone.outerHTML;
      }, { styles, images, slugs: allArticles.map(article => article[0]), aliases: require('../lib/route-aliases.json').topics });
      await fs.writeFile(path.join(review, slug + '.html'), html);
      await fs.writeFile(path.join(review, 'index.html'), '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CSAT · Chuyên đề học tập</title><style>body{max-width:900px;margin:40px auto;padding:0 24px;font:17px/1.8 system-ui;background:#fffaf1;color:#132440}a{color:#244fd7}li{margin:15px 0}b{font-size:13px;color:#5c6270}h2{margin-top:32px}</style><h1>Chuyên đề học tập CSAT</h1><p>54 bài cho 43 chủ đề. Bản HTML nội bộ dùng dữ liệu giả để xem nội dung và bố cục; trang phụ huynh thật vẫn yêu cầu phiên và quyền đọc.</p>' + ['A', 'B', 'C'].map(group => '<h2>Chương trình ' + group + '</h2><ul>' + library.filter(article => group === 'C' ? /^[CD]/.test(article.topicCode) : article.topicCode.startsWith(group)).map(article => '<li><b>' + article.topicCode + ' · ' + article.order + '</b> <a href="' + article.slug + '.html">' + article.title + '</a></li>').join('') + '</ul>').join('') + '</html>');
    }
    await run('Auth is required and legacy lookup cookies grant no access', async () => {
      const c = await context(null), p = await c.newPage();
      await visit(p, articleUrl(...samples[0])); check(new URL(p.url()).pathname === '/login', 'No cookie must redirect to login.');
      await c.addCookies([{ name: 'csat_parent_lookup', value: 'malformed', domain: '127.0.0.1', path: '/' }]);
      await visit(p, articleUrl(...samples[0])); check(new URL(p.url()).pathname === '/login', 'Malformed cookie must redirect.');
      await c.addCookies([{ name: 'csat_parent_lookup', value: 'a'.repeat(43), domain: '127.0.0.1', path: '/' }]);
      await visit(p, articleUrl(...samples[0])); check(new URL(p.url()).pathname === '/login', 'Legacy phone cookie cannot replace Auth.');
      await c.addCookies([authCookie()]);
      await visit(p, articleUrl(...samples[0])); check(new URL(p.url()).pathname.includes('/parents/topics/'), 'Current authenticated parent access opens article.');
      await c.close();
      const wrongRole = await context('valid', {}, 'admin');
      const rejected = await wrongRole.request.get(articleUrl(...samples[0]), { maxRedirects: 0 });
      check(rejected.status() === 307 && new URL(rejected.headers().location, origin).pathname === '/admin/dashboard', 'Staff redirects to its own portal even with a parent link.');
      check(!(await rejected.text()).includes('parent-topic-content'), 'No private article for staff.');
      await wrongRole.close();
    });
    await run('remembered parent session refreshes, survives reopening and ends on logout', async () => {
      const initialRefreshes = report.refreshes || 0;
      const c = await context('refresh'), p = await c.newPage();
      await visit(p, origin + '/login');
      check(new URL(p.url()).pathname === '/parents', 'Expired access token resumes through refresh without Google or CAPTCHA.');
      check((report.refreshes || 0) === initialRefreshes + 1, 'Refresh token is exchanged once.');
      const saved = await c.storageState();
      const authCookies = saved.cookies.filter(cookie => cookie.name.startsWith('sb-127-auth-token'));
      check(authCookies.length > 0 && authCookies.every(cookie => cookie.expires > Date.now() / 1000 + 86400), 'Real SSR refresh writes persistent Auth cookies.');
      await c.close();
      const reopened = await context(null, { storageState: saved }), page = await reopened.newPage();
      await visit(page, origin + '/login');
      check(new URL(page.url()).pathname === '/parents', 'A reopened browser with stored cookies resumes the parent portal.');
      await page.reload({ waitUntil: 'networkidle' });
      check(new URL(page.url()).pathname === '/parents', 'Reload keeps the parent session.');
      check((report.refreshes || 0) === initialRefreshes + 1, 'Revisiting does not start OAuth or refresh a healthy session again.');
      await reopened.route(origin + '/api/parents/logout', route => route.continue());
      await page.getByRole('button', { name: 'Đăng xuất', exact: true }).first().click();
      await page.waitForURL(url => url.pathname === '/login');
      await page.getByRole('button', { name: 'Đăng nhập bằng Google', exact: true }).waitFor();
      await visit(page, origin + '/parents');
      check(new URL(page.url()).pathname === '/login', 'Logout prevents automatic re-entry.');
      await reopened.close();
    });
    await run('parent phone link stays centered, readable and keyboard accessible', async () => {
      const c = await context('unlinked'), p = await c.newPage();
      await visit(p, origin + '/parents');
      const form = p.locator('main form'), phone = p.getByLabel('Số điện thoại', { exact: true });
      const submit = p.getByRole('button', { name: 'Liên kết hồ sơ', exact: true });
      await p.waitForFunction(() => !document.getElementById('link-phone').disabled);
      for (const theme of ['light', 'dark']) {
        await p.evaluate(theme => { document.documentElement.classList.toggle('dark', theme === 'dark'); }, theme);
        for (const [width, height] of [[320, 740], [375, 812], [768, 1024], [1440, 1000], [812, 375]]) {
          await p.setViewportSize({ width, height });
          const box = await form.boundingBox();
          check(Math.abs(box.x + box.width / 2 - width / 2) <= 5, 'Phone form is centered: ' + theme + '/' + width);
          check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow: ' + theme + '/' + width);
          check((await phone.boundingBox()).height >= 44 && (await submit.boundingBox()).height >= 44, 'Phone controls retain comfortable touch targets.');
          await p.screenshot({ path: path.join(output, 'parent-link-' + width + '-' + theme + '.png'), fullPage: true });
        }
      }
      await p.setViewportSize({ width: 375, height: 812 });
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await phone.fill('123');
      await p.keyboard.press('Tab');
      check(await submit.evaluate(node => node === document.activeElement && getComputedStyle(node).outlineStyle !== 'none'), 'Keyboard reaches visible submit focus.');
      await p.keyboard.press('Enter');
      await p.locator('#link-error').waitFor();
      check(await phone.evaluate(node => node === document.activeElement && node.getAttribute('aria-describedby').includes('link-error')), 'Invalid phone focuses its field with associated error.');
      await c.route(origin + '/api/parents/link', route => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Số điện thoại đã được liên kết với tài khoản khác.' }) }));
      await phone.fill('+84 912 345 678');
      await submit.click();
      await p.getByRole('alert').filter({ hasText: 'Số điện thoại đã được liên kết' }).waitFor();
      check(await phone.inputValue() === '+84 912 345 678' && await submit.isEnabled(), 'Conflict preserves input and permits recovery.');
      await p.screenshot({ path: path.join(output, 'parent-link-conflict.png'), fullPage: true });
      await c.close();
    });
    await run('remembered parent access states and explicit staff entry avoid redirect loops', async () => {
      for (const mode of ['valid', 'unlinked', 'revoked', 'expired']) {
        const c = await context(mode), p = await c.newPage();
        await visit(p, origin + '/login');
        check(new URL(p.url()).pathname === (mode === 'expired' ? '/login' : '/parents'), 'Login resumes verified identity: ' + mode);
        if (mode === 'unlinked') check(await p.getByLabel('Số điện thoại', { exact: true }).isVisible(), 'New Google session resumes phone linking.');
        if (mode === 'revoked') check(await p.locator('.parent-topic-content').count() === 0 && (await p.locator('main').innerText()).includes('bị khóa'), 'Remembering Auth does not reopen blocked access.');
        if (mode === 'valid') {
          await visit(p, origin + '/login?role=tutor');
          check(new URL(p.url()).pathname === '/parents', 'Existing parent session stays in its authorized portal.');
        }
        await c.close();
      }
      const staff = await context('unlinked', {}, 'admin');
      const response = await staff.request.get(origin + '/login', { maxRedirects: 0 });
      check(response.status() === 307 && new URL(response.headers().location, origin).pathname === '/admin/dashboard', 'Staff resumes its own portal.');
      await staff.close();
    });
    for (const mode of ['expired', 'revoked', 'excluded', 'old', 'withdrawn', 'draft', 'nullStudent']) await run('private article denied: ' + mode, async () => {
      const c = await context(mode), p = await c.newPage();
      await visit(p, articleUrl(...samples[0]));
      check(await p.locator('.parent-topic-content').count() === 0, mode + ' must not return article content.');
      if (mode === 'expired') check(new URL(p.url()).pathname === '/login', 'Expired Auth returns to login.');
      if (mode === 'revoked') check(new URL(p.url()).pathname === '/parents', 'Revoked parent access returns to blocked parent screen.');
      check(!(await p.content()).includes('for (int'), mode + ' must not leak core article code.');
      const prefetch = await c.request.get(articleUrl(...samples[0]), { headers: { RSC: '1', 'Next-Router-Prefetch': '1' } });
      check(!(await prefetch.text()).includes('parent-topic-content'), mode + ' must not return an article through RSC prefetch.');
      await c.close();
    });
    await run('class/student scope, slug and query validation', async () => {
      const c = await context(), p = await c.newPage();
      for (const url of [articleUrl(samples[0][0], ids.otherClass), articleUrl(...samples[0], { student: ids.otherStudent }),
        articleUrl('khong-co-chuyen-de', ids.basicClass), articleUrl(...samples[0], { class: 'invalid' }),
        articleUrl(samples[2][0], ids.basicClass)]) {
        await visit(p, url); check(await p.locator('.parent-topic-content').count() === 0, 'Invalid scope/slug must not serve article.');
      }
      await c.close();
    });
    const c = await context(), page = await c.newPage();
    // The shared navigation places the contact controls in the header, outside the private report.
    async function checkContactDock(page) {
      const dock = page.locator('.contact-dock');
      if (await dock.isVisible()) {
        check(await dock.evaluate(node => node.closest('.public-header-only') !== null &&
          getComputedStyle(node).position === 'relative' && node.getBoundingClientRect().bottom <=
          document.querySelector('main').getBoundingClientRect().top + 1), 'Contact controls must not overlap the private report.');
      }
    }
    const mapUrl = month => origin + '/parents/roadmap/' + ids.basicClass + '?' + new URLSearchParams({student:ids.student,month,page:'2'});
    await run('parent dashboard links and class stage independent of month', async () => {
      const dashboard = month => origin + '/parents?' + new URLSearchParams({ student: ids.student, month, page: '2' });
      await visit(page, dashboard('2026-09'));
      check(await page.locator('#roadmap .node').count() === 0, 'The dashboard no longer embeds a map.');
      check(await page.locator('#insights').evaluate(node => node.nextElementSibling?.id === 'roadmap'), 'Knowledge follows insights.');
      check(await page.locator('#roadmap .topic-resource').count() === 43,'Both published curricula are available.');
      await checkContactDock(page);
      const hrefs = await page.locator('#roadmap .parent-read-topic').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')));
      for (const [slug, classId] of library.filter(article => article.order === 1).map(article => [article.slug, /^[AB]/.test(article.topicCode) ? ids.basicClass : ids.advancedClass])) {
        const href = hrefs.find(value => value.includes('/' + publicSlugs[slug] + '?'));
        check(!!href, 'Dashboard links first article for ' + slug);
        const url = new URL(href, origin);
        check(url.searchParams.get('student') === ids.student && url.searchParams.get('class') === classId && url.searchParams.get('month') === '2026-09' && url.searchParams.get('page') === '2', 'Article link carries dashboard context.');
      }
      check(!hrefs.some(href => /c01-two-dimensional-prefix-sums|d03-unbounded-knapsack/.test(href)), 'Dashboard opens each series from its first article.');
      const practice = await page.locator('#roadmap .parent-practice-link').evaluateAll(nodes => nodes.map(node => ({ href: node.href, rel: node.rel, target: node.target })));
      check(new Set(practice.map(link => link.href)).size === 43, 'All 43 published topics have practice links.');
      check(practice.every(link => link.href.startsWith('https://csatoj.vn/problems/?tag=') && !/student|class|month|page=/.test(link.href) && link.target === '_blank' && link.rel.includes('noreferrer')), 'Practice links carry no parent context and open safely.');
      await visit(page, mapUrl('2026-09'));
      const basic = page.locator('.parent-map-page');
      const current = await basic.locator('.pkm-session-card').innerText();
      const highlighted = (await basic.locator('.group-current .group-label').allTextContents()).join(' ');
      check((await basic.locator('.group-current').getAttribute('id')).endsWith('group-' + standards[0].stages[1].id) && highlighted.includes(standards[0].stages[1].title), 'Five completed class sessions highlight the entire second basic stage.');
      check(current.includes(standards[0].stages[1].title), 'Current class stage is visible outside the paper.');
      const progress = basic.getByRole('progressbar', { name: 'Tiến độ lộ trình lớp', exact: true });
      check(await progress.getAttribute('aria-valuenow') === '20' && await progress.getAttribute('aria-valuemax') === '100', 'Five of 24 planned sessions show 20 percent after rounding down.');
      check(await progress.getAttribute('aria-valuetext') === '5 buổi đã hoàn thành trên 24 buổi dự kiến', 'Accessible progress retains completed and planned session counts.');

      check(await basic.locator('.pkm-paper .pkm-session-card').count() === 0, 'Session card is outside the paper.');
      check(await basic.locator('.roadmap-stage-nav').count() === 0, 'No internal stage table of contents.');
      await basic.locator('[data-node="B15"]').click();
      check(await basic.locator('.pkm-drawer').isVisible(), 'A topic opens the detail drawer.');
      check((await basic.locator('.pkm-drawer').innerText()).includes(standards[0].stages.at(-1).title), 'Drawer carries the selected topic stage.');
      check(await basic.locator('.pkm-session-card').innerText() === current, 'Browsing a topic does not change class focus.');
      await page.keyboard.press('Escape');
      await basic.locator('.pkm-jump').click();
      check(await basic.locator('.pkm-viewport').evaluate(node => node.scrollTop > 0), 'Current stage jump scrolls the bounded map viewport.');
      await visit(page, mapUrl('2026-08'));
      check(await basic.locator('.pkm-session-card').innerText() === current, 'Changing attendance month does not change current class stage.');
      await visit(page,dashboard('2026-08'));
      await page.setViewportSize({ width: 375, height: 900 });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Parent dashboard remains responsive.');
      await page.screenshot({ path: path.join(output, 'parent-dashboard-375.png'), fullPage: true });
      await page.setViewportSize({ width: 1440, height: 900 });
    });
    for (const mode of ['excluded', 'old', 'draft']) await run('dashboard has no article links for ' + mode, async () => {
      const scope = await context(mode), p = await scope.newPage();
      await visit(p, origin + '/parents?student=' + ids.student);
      check(await p.locator('#roadmap .parent-read-topic').count() === 0, 'Unavailable/custom topics have no read-article links.');
      check(await p.locator('#roadmap .parent-practice-link').count() === 0, 'Unavailable/custom topics have no inferred practice links.');
      await scope.close();
    });
    await run('parent roadmap responsive, color modes and keyboard', async () => {
      await visit(page, mapUrl('2026-09'));
      const roadmap = page.locator('.parent-map-page');
      for (const width of [320, 375, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const dark of [false, true]) {
          await page.evaluate(dark => document.documentElement.classList.toggle('dark', dark), dark);
          check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Roadmap fits ' + width + (dark ? ' dark' : ' light'));
          await roadmap.scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(output, 'roadmap-' + width + (dark ? '-dark' : '-light') + '.png'), animations: 'disabled' });
        }
        check(await roadmap.locator('[data-node="A01"]').evaluate(node => {
          const region = node.closest('.pkm-viewport'), viewport = region.getBoundingClientRect(), box = node.getBoundingClientRect();
          const left = viewport.left + region.clientLeft, right = left + region.clientWidth;
          return box.left >= left - 2 && box.right <= right + 2;
        }), 'Full first node and shadow fit the bounded map at ' + width + 'px.');
      }
      const typography = await page.locator('.parent-map-page .node').evaluateAll(nodes => nodes.map(node => {
        const height = Number(node.dataset.height);
        const titles = [...node.querySelectorAll('.node-title')].map(text => {const b = text.getBBox();return {x:b.x,y:b.y,w:b.width,h:b.height};});
        return {id:node.dataset.node,height,titles};
      }));
      for (const node of typography) for (const title of node.titles) check(title.x >= 10 && title.x + title.w <= 226 && title.y > 36 && title.y + title.h < node.height - 19, 'Long approved title fits card: ' + node.id);
      const button = roadmap.locator('[data-node="B15"]');
      await button.focus();
      await page.keyboard.press('Enter');
      check(await roadmap.locator('.pkm-drawer').isVisible(), 'Topic details can be opened by keyboard.');
      await page.keyboard.press('Escape');
      check(await button.evaluate(node => document.activeElement === node), 'Closing drawer returns keyboard focus.');
      await roadmap.locator('.pkm-viewport').evaluate(node => {node.scrollTop = 240;});
      await roadmap.getByRole('button', {name: 'Phóng to bản đồ', exact: true}).click();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      check(await roadmap.locator('.pkm-controls output').innerText() === '115%', 'Manual zoom remains available after adaptive default framing.');
      check(await roadmap.locator('.pkm-viewport').evaluate(node => Math.abs(node.scrollTop - 240) <= 1), 'Zoom preserves the existing vertical scroll position.');
      await page.setViewportSize({ width: 720, height: 450 });
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Roadmap reflows with enlarged text at half desktop width.');
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; document.documentElement.classList.remove('dark'); });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => { document.querySelector('.parent-portal').style.zoom = '2'; });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Roadmap at 200% CSS zoom does not overflow the viewport.');
      await page.evaluate(() => { document.querySelector('.parent-portal').style.zoom = ''; });
    });
    for (const mode of ['zero', 'missingProgress']) await run('dashboard class-stage fallback: ' + mode, async () => {
      const scope = await context(mode), p = await scope.newPage();
      await visit(p, mapUrl('2026-09'));
      const basic = p.locator('.parent-map-page');
      const selected = (await basic.locator('.group-current .group-label').allTextContents()).join(' ');
      const expectedStage = standards[0].stages[mode === 'zero' ? 0 : 2];
      check((await basic.locator('.group-current').getAttribute('id')).endsWith('group-' + expectedStage.id) && selected.includes(expectedStage.title), 'Zero/fallback select the expected curriculum stage independently of label formatting.');
      const card = await basic.locator('.pkm-session-card').innerText();
      const progress = basic.getByRole('progressbar', { name: 'Tiến độ lộ trình lớp', exact: true });
      if (mode === 'zero') {
        check(await progress.getAttribute('aria-valuenow') === '0' && await progress.getAttribute('aria-valuetext') === '0 buổi đã hoàn thành trên 24 buổi dự kiến', 'Zero sessions have a real zero-percent progress indicator.');
      } else {
        check(await progress.count() === 0 && (await basic.locator('.pkm-progress').innerText()).includes('Chưa đủ dữ liệu'), 'Missing aggregate is not presented as zero percent.');
      }

      check(card.toLocaleLowerCase('vi-VN').includes(mode === 'zero' ? 'chặng chuẩn bị' : 'chặng đang tập trung'), 'Preparation or published tutor fallback is displayed.');
      await scope.close();
    });
    await run(articlesToReview.length + ' articles, HTTP privacy, questions and rendered code', async () => {
      for (const [slug, classId] of articlesToReview) {
        const response = await visit(page, articleUrl(slug, classId));
        const htmlBytes = await response.body();
        (report.articlePayloads ||= []).push({ slug, decodedHtmlBytes: htmlBytes.length, estimatedGzipBytes: gzipSync(htmlBytes).length });
        check(response.status() === 200, slug + ' returns 200.');
        check(/private/.test(response.headers()['cache-control'] || '') && /no-store/.test(response.headers()['cache-control'] || ''), 'Private no-store header.');
        check(/noindex/.test(response.headers()['x-robots-tag'] || ''), 'No-index header.');
        check(await page.locator('h1').count() === 1, 'One article heading.');
        check(await page.locator('.parent-topic-content').isVisible(), 'Article content visible.');
        const tag = require('../lib/knowledge-map-links.json')[library.find(item => item.slug === slug).topicCode].practiceTag;
        const exercise = page.locator('.parent-topic-practice .parent-practice-action a');
        check(await exercise.count() === 1, 'One practice action per article.');
        check(await exercise.getAttribute('href') === `https://csatoj.vn/problems/?tag=${tag}&point_start=&point_end=`, 'Article links the matching topic tag, including series.');
        check(await exercise.getAttribute('target') === '_blank' && (await exercise.getAttribute('rel')).includes('noreferrer'), 'External practice link has safe new-tab behavior.');
        await checkContactDock(page);
        check(await page.locator('.parent-codeblock pre code').count() > 0, 'Code or pseudocode present.');
        check((await page.locator('.parent-codeblock pre').allTextContents()).every(code => !/using\s+namespace\s+std\s*;/.test(code)), 'Namespace convention is implicit in displayed code.');
        check((await page.locator('.parent-topic-content').innerText()).length > 1000, 'Detailed content is rendered server-side.');
        check(await page.locator('.parent-topic-content script').count() === 0, 'Markdown does not produce scripts.');
        check(await page.locator('.parent-topic-question').count() === 2, slug + ' has two self-check questions.');
        check(await page.locator('.parent-topic-question[open]').count() === 0, 'Answers start closed.');
        check(await page.locator('.parent-topic-content h2').last().innerText() === 'Nguồn tham khảo thêm', 'Sources use the approved heading.');
        await exportReview(slug);
        if (samples.some(sample => sample[0] === slug)) await page.screenshot({ path: path.join(output, slug + '.png'), fullPage: true });
      }
    });
    await run('self-check answers open by keyboard and close again', async () => {
      await visit(page, articleUrl(...samples[5]));
      const question = page.locator('.parent-topic-question').first();
      check(!await question.locator('.parent-topic-answer').isVisible(), 'Answer hidden before interaction.');
      await question.locator('summary').focus();
      await page.keyboard.press('Enter');
      check(await question.locator('.parent-topic-answer').isVisible(), 'Enter opens the answer.');
      await page.keyboard.press('Space');
      check(!await question.locator('.parent-topic-answer').isVisible(), 'Space closes the answer.');
      await page.screenshot({ path: path.join(output, 'questions-desktop.png') });
    });
    await run('series, section links and preserved return context', async () => {
      await visit(page, articleUrl(...samples[4]));
      const next = page.locator('a[href*="d03-unbounded-knapsack"]').first();
      check(await next.count() > 0, 'Series provides next article.');
      const nextUrl = new URL(await next.getAttribute('href'), origin);
      check(nextUrl.searchParams.get('student') === ids.student && nextUrl.searchParams.get('class') === ids.advancedClass, 'Series keeps child/class context.');
      await next.click(); await page.waitForURL(url => url.pathname.endsWith('d03-unbounded-knapsack'));
      const back = page.locator('a[href^="/parents?"]').first();
      check(await back.count() > 0, 'Back-to-parent link exists.');
      const backUrl = new URL(await back.getAttribute('href'), origin);
      check(backUrl.searchParams.get('student') === ids.student && backUrl.searchParams.get('month') === '2026-09' && backUrl.searchParams.get('page') === '2', 'Return keeps child/month/review page.');
      const links = await page.locator('a[href^="#"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')));
      for (const href of links) check(await page.evaluate(id => !!document.getElementById(id), decodeURIComponent(href.slice(1))), 'TOC link resolves: ' + href);
      const headings = await page.locator('.parent-topic-content h2[id],.parent-topic-content h3[id]').evaluateAll(nodes => nodes.map(node => node.id));
      check(headings.length > 2 && new Set(headings).size === headings.length, 'Heading anchors unique.');
    });
    await run('responsive code, keyboard, dark and reduced motion', async () => {
      await visit(page, articleUrl(...samples[0]));
      for (const width of [320, 375, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No page overflow at ' + width);
        check(await page.locator('h1').isVisible(), 'Heading readable at ' + width);
        if (width <= 900) {
          const toc = page.locator('.parent-topic-toc-mobile');
          check(await toc.isVisible() && await toc.getAttribute('open') === null, 'Mobile/tablet TOC starts collapsed.');
        } else check(await page.locator('.parent-topic-toc-desktop nav').isVisible(), 'Desktop TOC visible beside content.');
        check(await page.locator('.parent-codeblock pre code').first().evaluate(node => /monospace|Consolas|Menlo|Monaco/.test(getComputedStyle(node).fontFamily)), 'Code uses a fixed-width font.');
        await page.screenshot({ path: path.join(output, 'article-light-' + width + '.png'), fullPage: true });
        if ([375, 1440].includes(width)) {
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({ path: path.join(output, 'article-top-' + width + '.png') });
          await page.locator('.parent-topic-content').scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(output, 'article-body-' + width + '.png') });
          await page.evaluate(() => scrollTo(0, 0));
        }
      }
      await page.setViewportSize({ width: 720, height: 450 });
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Landscape enlarged-text reflow.');
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; document.querySelector('.parent-portal').style.zoom = '2'; });
      await page.setViewportSize({ width: 1440, height: 900 });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Article remains readable at 200% CSS zoom.');
      await page.evaluate(() => { document.querySelector('.parent-portal').style.zoom = ''; document.documentElement.classList.add('dark'); });
      await page.setViewportSize({ width: 720, height: 450 });
      await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Dark/reduced-motion remains readable.');
      check(await page.locator('.parent-topic-header').evaluate(node => getComputedStyle(node).animationName === 'none'), 'Reduced motion disables reveal animation.');
      await page.screenshot({ path: path.join(output, 'article-dark-reduced.png'), fullPage: true });
      await page.locator('.parent-topic-practice').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(output, 'article-practice-dark.png') });
      await page.locator('.parent-practice-action').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(output, 'article-practice-button-dark.png'), animations: 'disabled' });
      await page.keyboard.press('Tab'); check(await page.evaluate(() => document.activeElement !== document.body), 'Keyboard focus is available.');
      const code = page.locator('.parent-codeblock').first();
      const copy = code.getByRole('button');
      if (await copy.count()) {
        await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
        const expected = await code.locator('pre code').textContent();
        await copy.first().focus();
        check(await copy.first().evaluate(node => getComputedStyle(node).outlineStyle !== 'none'), 'Keyboard copy control has visible focus.');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('.parent-code-copy')?.textContent === 'Đã sao chép');
        const actual = await page.evaluate(() => navigator.clipboard.readText());
        // Windows native clipboard can convert LF into CRLF. Normalize only that transport
        // convention; every other character, indentation and trailing space must match.
        const comparable = actual.replace(/\r\n/g, '\n');
        report.clipboard = { expectedLength: expected.length, actualLength: actual.length, nativeCRLF: (actual.match(/\r\n/g) || []).length };
        if (comparable !== expected) {
          const index = [...expected].findIndex((character, i) => character !== actual[i]);
          report.clipboardMismatch = { expectedLength: expected.length, actualLength: actual.length, index,
            expectedCodePoint: expected.codePointAt(index), actualCodePoint: actual.codePointAt(index),
            expectedCRLF: (expected.match(/\r\n/g) || []).length, actualCRLF: (actual.match(/\r\n/g) || []).length };
        }
        check(comparable === expected, 'Copy preserves source and whitespace, allowing Windows CRLF line endings.');
      } else check(false, 'Copy button is present.');
    });
    await run('no-JavaScript and print reading', async () => {
      const nojs = await context('valid', { javaScriptEnabled: false, viewport: { width: 375, height: 900 } });
      const p = await nojs.newPage(); await visit(p, articleUrl(...samples[4]));
      check(await p.locator('.parent-topic-content').isVisible(), 'No-JS article readable.');
      check(await p.locator('.parent-codeblock pre code').count() > 0, 'No-JS code readable.');
      const toc = p.locator('.parent-topic-toc-mobile');
      check(await toc.getAttribute('open') === null, 'No-JS mobile TOC starts collapsed.');
      await toc.locator('summary').click();
      check(await toc.locator('nav').isVisible(), 'Native TOC opens without JavaScript.');
      const question = p.locator('.parent-topic-question').first();
      check(!await question.locator('.parent-topic-answer').isVisible(), 'No-JS answer starts closed.');
      await question.locator('summary').click();
      check(await question.locator('.parent-topic-answer').isVisible(), 'Answer opens without JavaScript.');
      await question.locator('summary').click();
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No-JS mobile has no overflow.');
      await p.screenshot({ path: path.join(output, 'article-no-js-375.png'), fullPage: true });
      await p.emulateMedia({ media: 'print' });
      check(await p.locator('.parent-topic-answer').last().isVisible(), 'Print includes answers even when disclosures were closed.');
      check(!await p.locator('.parent-session-toolbar').isVisible() && !await p.locator('.parent-topic-back').isVisible(), 'Printed article hides session and navigation controls.');
      await p.pdf({ path: path.join(output, 'article-a4.pdf'), format: 'A4', printBackground: true });
      check(await p.locator('.parent-codeblock pre').first().evaluate(node => ['pre-wrap', 'break-spaces'].includes(getComputedStyle(node).whiteSpace)), 'Printed code wraps.');
      await p.emulateMedia({ media: 'screen' });
      for (const width of [375, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        await visit(p, origin + '/parents?student=' + ids.student);
        const all = p.locator('.topic-library').first(), summary = all.locator(':scope > summary');
        if (await all.getAttribute('open') === null) await summary.click();
        await summary.focus(); await p.keyboard.press('Enter');
        check(await all.getAttribute('open') === null && !await all.locator('section').first().isVisible(), 'Native keyboard interaction closes the no-JS curriculum at ' + width);
        await p.keyboard.press('Enter');
        check(await all.getAttribute('open') !== null, 'Native keyboard interaction reopens the no-JS curriculum at ' + width);
        check(await all.locator('.parent-practice-link').first().isVisible(), 'No-JS full roadmap exposes practice links at ' + width);
        check(await all.locator('.parent-read-topic').first().isVisible(), 'No-JS full roadmap exposes articles at ' + width);
        await summary.click();
        await p.emulateMedia({ media: 'print' });
        check(await all.locator('section').last().isVisible(), 'Print includes every effective stage even when the outer disclosure was closed at ' + width);
        check(!await p.locator('.pkm-paper').first().isVisible(), 'Print uses readable curriculum instead of a clipped scroll canvas.');
        await p.emulateMedia({ media: 'screen' });
      }

      await nojs.close();
    });
    await c.close();
    for(const width of [375,1440])await run('curriculum composition and E placeholder '+width,async()=>{
      const c=await context('composition',{viewport:{width,height:900}}),p=await c.newPage();
      try{
        await visit(p,origin+'/parents?student='+ids.student+'&month=2026-09');
        const roadmap=p.locator('#roadmap');
        check(await roadmap.locator('.topic-library').count()===1,'Only the class with published learning material has a resource list');
        check(await roadmap.locator('.topic-library').first().getByText('A01 · Nhập môn: Môi trường và I/O',{exact:true}).count()===1,'Composed K contains A source');
        check(await roadmap.locator('.topic-library').first().getByText('D07 · QHĐ: Mở rộng',{exact:true}).count()===1,'Composed K retains the complete C/D source');
        check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Composition has no horizontal page overflow');
        await p.screenshot({path:path.join(output,'curriculum-composition-'+width+'.png'),fullPage:true});
        await visit(p,origin+'/parents/roadmap/'+ids.advancedClass+'?student='+ids.student+'&month=2026-09');
        check(await p.getByText('Đang cá nhân hoá lộ trình theo trình độ học viên.',{exact:true}).isVisible(),'E shows approved personalised roadmap placeholder');
      }finally{await c.close();}
    });
    await require('./tests/backend-ui.browser.cjs')({ context, origin, run, check, output });
    await run('no browser errors or unexpected backend operations', async () => {
      check(report.browserErrors.length === 0, 'No browser errors: ' + report.browserErrors.join('; '));
      check(report.unexpectedRequests.length === 0, 'No unexpected API requests: ' + JSON.stringify(report.unexpectedRequests));
      if (!filter || report.mockRequests.length) check(report.mockRequests.some(request => request.mode === 'valid'), 'Real SSR made a validated fixture RPC request.');
    });
  } finally {
    await browser?.close();
    if (preview?.pid) {
      if (process.platform === 'win32') { try { execFileSync('taskkill', ['/PID', String(preview.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch {} }
      else preview.kill('SIGTERM');
    }
    log?.end();
    if (mock.listening) await new Promise(resolve => mock.close(resolve));
    await fs.writeFile(path.join(output, demo ? 'report-demo.json' : filter ? 'report-targeted.json' : 'report.json'), JSON.stringify(report, null, 2));
  }
  if (!report.checks.length && !report.failures.length) throw Error('Parent topic QA filter selected no checks.');
  if (report.failures.length) throw Error(`${report.failures.length} parent topic QA checks failed; see scratch/parent-topics-qa/report.json.`);
  console.log(`Parent topic QA passed: ${report.checks.length} checks, ${report.assertions} assertions. Synthetic data only.`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
