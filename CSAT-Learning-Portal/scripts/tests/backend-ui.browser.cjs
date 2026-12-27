// Called only by the isolated loopback runner. Every API response below is synthetic.
// Browser transport checks do not replace API, database or Supabase Auth integration tests.
const path = require('node:path');

module.exports = async function backendUi({ context, origin, run, check, output }) {
  const pause = () => new Promise(resolve => setTimeout(resolve, 500));
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const widths = [375, 768, 1440];
  async function layout(page, name, width) {
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ' no overflow at ' + width);
    await page.screenshot({ path: path.join(output, name + '-' + width + '.png'), fullPage: true });
  }
  for (const width of [375, 1440]) await run('backend class search combined types and pagination ' + width, async () => {
    const c = await context('valid', { viewport: { width, height: 900 } }, 'admin'), p = await c.newPage();
    try {
      await p.goto(origin + '/admin/classes?page=2', { waitUntil: 'networkidle' });
      await p.getByText(/Trang 2 \/ 2/).waitFor();
      const program=p.getByRole('combobox',{name:'Chương trình học'});
      await program.selectOption('A2B');
      await p.waitForURL(u => u.searchParams.get('program') === 'A2B' && !u.searchParams.has('page'));
      await p.getByText(/Hiển thị 3 trên tổng 3/).waitFor();
      const kind=p.getByRole('combobox',{name:'Loại lớp'});
      await kind.selectOption({label:'Kèm riêng'});
      await p.waitForURL(u=>u.searchParams.get('classType')==='Kèm riêng'&&u.searchParams.get('program')==='A2B');
      await p.getByText(/Hiển thị 1 trên tổng 1/).waitFor();
      await layout(p,'admin-class-filters',width);
      await p.getByLabel('Tìm theo tên lớp').fill('fixture A2B 6');
      await p.waitForURL(u => u.searchParams.get('search') === 'fixture A2B 6' && !u.searchParams.has('page'));
      await p.getByText(/Hiển thị 1 trên tổng 1/).waitFor();
      check(await p.locator('tbody tr').count() === 1, 'Name search combines with selected tags and resets pagination');
      await p.getByLabel('Tìm theo tên lớp').fill('Không có lớp này');
      await p.getByText('Không tìm thấy lớp học nào phù hợp.', { exact: true }).waitFor();
      check(await p.getByRole('button', { name: 'Sau', exact: true }).isDisabled(), 'Empty result disables next page');
      await layout(p, 'admin-class-search', width);
      await p.goto(origin + '/admin/classes?page=2', { waitUntil: 'networkidle' });
      await p.getByLabel('Tìm theo tên lớp').fill('fixture B 1');
      await p.waitForURL(u => u.searchParams.get('search') === 'fixture B 1' && !u.searchParams.has('page'));
      await p.getByText(/Hiển thị 3 trên tổng 3/).waitFor();
      check(!new URL(p.url()).searchParams.has('classType'), 'Direct navigation clears previous classification');
    } finally { await c.close(); }
  });
  for (const width of [375, 1440]) await run('backend create class combined types and stable retry ' + width, async () => {
    const c = await context('valid', { viewport: { width, height: 900 } }, 'admin'), p = await c.newPage();
    try {
      const tutorId = '30000000-0000-4000-8000-000000000040';
      const mockOrigin = 'http://127.0.0.1:' + (process.env.PARENT_TOPICS_QA_RPC_PORT || '54329');
      await p.route(mockOrigin + '/rest/v1/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/rest/v1/tutors') return json(route, 200, [{ tutor_id: tutorId, name: 'Gia sư dữ liệu giả' }]);
        if (url.pathname === '/rest/v1/rpc/class_candidates') return json(route, 200, [
          {id:'30000000-0000-4000-8000-000000000010',name:'Học sinh thử',dob:'2010-02-03',status:'Đang học',rooms:[]}
        ]);
        if (url.pathname === '/rest/v1/rpc/class_conflicts') return json(route, 200, []);
        throw Error('Unexpected new-class fixture request: ' + url.pathname);
      });
      const attempts = [];
      await p.route(origin + '/api/admin/classes', async route => {
        attempts.push(route.request().postDataJSON()); await pause();
        return json(route, 503, { error: 'Lỗi mạng dữ liệu giả. Thử lại cùng thao tác.' });
      });
      await p.goto(origin + '/admin/classes/new', { waitUntil: 'networkidle' });
      await p.getByLabel('Tên lớp học', { exact: false }).fill('Lớp ABC dữ liệu giả');
      const program=p.getByRole('combobox',{name:'Chương trình học'});
      check(await program.locator('option').count()===8,'Seven programs plus placeholder');
      await p.getByRole('combobox',{name:'Loại lớp'}).selectOption({label:'Kèm riêng'});
      await program.selectOption('BC');
      await p.getByLabel('Phí trung tâm / buổi').fill('30000');
      await p.getByRole('checkbox',{name:'Học sinh thử'}).click();
      await p.getByLabel('Học phí chung').fill('120000');
      await p.getByLabel('Học phí Học sinh thử').fill('90000');
      await p.getByLabel('Học phí chung').fill('150000');
      await layout(p,'admin-create-fields',width);
      await p.getByRole('button', { name: 'Chọn gia sư', exact: true }).click();
      await p.getByRole('option', { name: 'Gia sư dữ liệu giả', exact: true }).click();
      await p.getByRole('button', { name: 'Tiếp tục Lên Lịch Dạy', exact: true }).click();
      await p.getByLabel('Bắt đầu học từ ngày').fill('2026-11-09');
      await p.getByLabel('Kết thúc ngày').fill('2026-11-30');
      await p.getByRole('button', { name: '+ Thêm khung giờ', exact: true }).click();
      for (let n = 0; n < 2; n++) {
        await p.getByRole('button', { name: 'Hoàn tất & Tạo Lớp', exact: true }).click();
        await p.getByRole('button', { name: 'Đang xử lý...', exact: true }).waitFor();
        check(await p.getByRole('button', { name: 'Đang xử lý...', exact: true }).isDisabled(), 'Pending create disables repeat submit');
        await p.getByText('Lỗi mạng dữ liệu giả. Thử lại cùng thao tác.', { exact: true }).waitFor();
        await p.getByRole('dialog').locator('[data-slot=button]').filter({hasText:/^Đóng$/}).click();
      }
      check(attempts.length === 2 && attempts[0].requestId === attempts[1].requestId, 'Same create retry reuses request identity');
      check(attempts[0].program_code === 'BC' && attempts[0].program === 'custom' && attempts[0].class_type === 'Kèm riêng', 'Combined type matches database creator contract');
      check(attempts[0].students[0].tuition_fee_per_session === 90000 && attempts[0].fixed_week.length === 1, 'Individual fee and weekly timetable are preserved');
      check(attempts[0].sessions.length === 4 && attempts[0].tutor_id === tutorId, 'Schedule and tutor are preserved');
      await layout(p, 'admin-create-class', width);
    } finally { await c.close(); }
  });
  // The old template editor was retired in migration 69. This route now manages monthly reviews.
  for(const width of [375,1440])await run('backend monthly reviews by class '+width,async()=>{
    const c=await context('valid',{viewport:{width,height:900}},'admin'),p=await c.newPage();
    try{
      const classId='30000000-0000-4000-8000-000000000020';
      await p.route(origin+'/api/admin/learning/reviews**',route=>{
        const query=new URL(route.request().url()).searchParams;
        if(query.get('class_id')!==classId || route.request().method()!=='GET') return json(route,403,{error:'Sai lớp'});
        const month=query.get('month');
        return json(route,200,[{review_id:classId,student_id:'30000000-0000-4000-8000-000000000010',
          month_year:month,review_period:'month',student_name:'Học sinh thử',tutor_name:'Gia sư thử',
          review_status:month==='2026-09'?'draft':'published'}]);
      });
      await p.goto(origin+'/admin/learning/'+classId+'?month=2026-09',{waitUntil:'networkidle'});
      await p.getByRole('button',{name:'Xem nháp',exact:true}).waitFor();
      check(await p.getByRole('button',{name:'Lưu bản nháp',exact:true}).count()===0,'Retired curriculum editor stays unavailable');
      await p.locator('input[name=month]').fill('2026-10');
      await p.getByRole('button',{name:'Xem nhận xét',exact:true}).click();
      await p.getByRole('button',{name:'Xem nhận xét',exact:true}).nth(1).waitFor();
      check(await p.getByRole('button',{name:'Xem nháp'}).count()===0,'No stale draft after month change');
      await layout(p,'monthly-reviews',width);
    }finally{await c.close();}
  });
  for (const width of [375,1440]) await run('backend tutor scoped class management ' + width, async () => {
    const c=await context('valid',{viewport:{width,height:900},reducedMotion:'reduce'},'tutor'),p=await c.newPage();
    try {
      if(width===375)await c.addInitScript(()=>localStorage.setItem('theme','dark'));
      const classId='30000000-0000-4000-8000-000000000020',tutorId='30000000-0000-4000-8000-000000000040';
      const row={class_id:classId,name:'Lớp gia sư dữ liệu giả',program_code:'AB',program_revision:1,status:'active',tutor_id:tutorId,csat_fee_per_session:30000,start_date:'2026-01-01',end_date:'2026-12-31'};
      const roster=[],writes=[];
      const mockOrigin='http://127.0.0.1:'+(process.env.PARENT_TOPICS_QA_RPC_PORT||'54329');
      await p.route(mockOrigin+'/rest/v1/**',route=>{
        const url=new URL(route.request().url());
        if(url.pathname==='/rest/v1/rpc/course_progress'&&route.request().postDataJSON().p_class===classId)return json(route,200,null);
        if(url.pathname==='/rest/v1/rpc/current_tutor_id')return json(route,200,tutorId);
        if(url.pathname==='/rest/v1/class_current_state')return json(route,200,row);
        if(url.pathname==='/rest/v1/class_students_current')return json(route,200,roster);
        if(url.pathname==='/rest/v1/sessions')return json(route,200,[]);
        throw Error('Tutor must not request a global student list: '+url.pathname);
      });
      await p.route(origin+'/api/tutor/classes',async route=>{
        const body=route.request().postDataJSON();writes.push(body);await pause();
        check(body.class_id===classId,'Tutor operation targets the current class');
        if(body.action==='extend'){
          check(body.schedule_configs.length===1&&body.end_date==='2027-01-31','Renewal includes dates and schedule in one operation');row.end_date=body.end_date;
        }else throw Error('Unexpected tutor action '+body.action);
        return json(route,200,{ok:true});
      });
      await p.route(mockOrigin+'/rest/v1/rpc/class_course',route=>{
        const {p_input:body}=route.request().postDataJSON();
        if(body.action==='type'){
          check(body.revision===1&&body.type==='Kèm riêng','Changing type requires revision');
          row.class_type=body.type;row.program_revision=2;
        }
        return json(route,200,{code:row.program_code,type:row.class_type,revision:row.program_revision,history:[]});
      });
      await p.goto(origin+'/tutor/classes/'+classId,{waitUntil:'domcontentloaded'});
      await p.getByText('Chưa có học sinh.',{exact:true}).waitFor();
      check(await p.getByText('Chưa có học sinh.',{exact:true}).isVisible(),'Tutor own class starts empty');
      check(await p.getByRole('button',{name:/Thêm học sinh|Tạo học sinh/}).count()===0,'Tutor cannot create or enroll students');
      const dialog=p.getByRole('dialog');
      await p.getByRole('button',{name:'Tạo buổi hàng loạt',exact:true}).click();
      await dialog.getByLabel('Từ ngày',{exact:true}).fill('2027-01-01');await dialog.getByLabel('Đến ngày',{exact:true}).fill('2027-01-31');
      await dialog.getByRole('button',{name:'Xác nhận tạo buổi',exact:true}).click();await dialog.waitFor({state:'hidden'});
      await p.getByText('Quản lý lớp và chương trình',{exact:true}).click();
      await p.getByText('2026-01-01 – 2027-01-31',{exact:true}).waitFor();
      await p.getByRole('button',{name:'Đổi loại lớp'}).click();
      const editor=p.locator('form').filter({hasText:'Lý do thay đổi'});
      await editor.getByRole('combobox').selectOption({label:'Kèm riêng'});
      await editor.getByLabel('Lý do thay đổi').fill('Phân loại lớp kèm riêng');
      await editor.getByRole('checkbox').check();
      await editor.getByRole('button',{name:'Lưu thay đổi'}).click();
      await p.getByText('Kèm riêng',{exact:true}).first().waitFor();
      check(row.program_code==='AB','Changing type preserves the legacy program');
      await layout(p,'tutor-managed-class',width);
      check(await p.getByRole('link',{name:'Thu học phí'}).count()===0,'Tutor class has no collection shortcut');
    }finally{await c.close();}
  });
  for (const width of widths) await run('backend registration retry and stable request ID ' + width, async () => {
    const c = await context(null, { viewport: { width, height: 900 } }), p = await c.newPage();
    try {
      const attempts = [];
      await p.route(origin + '/api/consultations', async route => {
        check(route.request().method() === 'POST', 'Registration explicitly uses POST');
        attempts.push(route.request().postDataJSON()); await pause();
        return json(route, attempts.length < 3 ? 503 : 200, attempts.length < 3 ? { error: 'Lỗi fixture, vui lòng thử lại.' } : { ok: true });
      });
      await p.goto(origin + '/enroll?course=C', { waitUntil: 'networkidle' });
      const form = p.locator('.public-intake form');
      await form.locator('[name=name]').fill('Phụ huynh dữ liệu giả');
      await form.locator('[name=phone]').fill('0912345678');
      await form.locator('[name=message]').fill('Nhu cầu kiểm thử tổng hợp.');
      const submit=form.getByRole('button', { name: 'Đăng kí ngay', exact: true });
      await submit.click(); check(attempts.length === 0, 'Consent required before direct submission');
      await form.locator('[name=consent]').check();
      const consent=await form.locator('.intake-consent').boundingBox(), button=await submit.boundingBox();
      check(consent.y+consent.height+12<=button.y, 'Consent and submit do not overlap');
      const text=await form.locator('.intake-consent span').boundingBox(), checkbox=await form.locator('[name=consent]').boundingBox();
      check(checkbox.x+checkbox.width<text.x && Math.abs(checkbox.y-text.y)<3, 'Consent checkbox aligns with text');
      await layout(p, 'backend-registration-form', width);
      await form.screenshot({path:path.join(output,'backend-registration-fields-'+width+'.png')});
      for(let i=0;i<2;i++){
        await submit.click();await form.getByRole('button',{name:'Đang gửi…'}).waitFor();
        check(await form.getByRole('button',{name:'Đang gửi…'}).isDisabled(),'Sending disables submit');
        check(await form.locator('[name=name]').isDisabled(),'Sending freezes payload');
        await form.evaluate(el=>{el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
        await form.getByRole('alert').waitFor();
        check(attempts.length===i+1,'Repeated submit while pending does not duplicate requests');
        check(await form.locator('[name=phone]').inputValue()==='0912345678','Error retains input');
        check(await p.locator('.intake-review').count()===0,'No review step before submission');
      }
      check(attempts[0].request_id === attempts[1].request_id, 'Unchanged retry preserves idempotency key');
      check(attempts[0].schema_version === 2 && attempts[0].course === 'C' && attempts[0].consent === true, 'Versioned intake has course and consent');
      await form.locator('[name=message]').fill('Nhu cầu kiểm thử đã sửa.');await submit.click();
      const success=p.locator('.intake-success');await success.getByRole('status').waitFor();
      check(attempts[2].request_id !== attempts[1].request_id,'Changed payload gets new idempotency key');
      check(await success.locator('h3').evaluate(e=>e===document.activeElement),'Success receives focus');
      check(await form.isHidden(),'Success prevents resubmission');
      check(!p.url().includes('0912345678'),'Contact stays out of URL');
      await layout(p,'backend-registration',width);
    } finally { await c.close(); }
  });
  for (const pathname of ['/roadmap', '/roadmap/a']) await run('backend consultation direct send ' + pathname, async () => {
    const c=await context(null,{viewport:{width:375,height:900}}),p=await c.newPage();
    try {
      let calls=0;
      await p.route(origin+'/api/consultations',async route=>{
        calls++;const body=route.request().postDataJSON();check(body.source_path===pathname,'Shared form retains source');
        if(pathname==='/roadmap/a')check(body.course==='A','Detail course stays selected');
        return json(route,200,{ok:true});
      });
      await p.goto(origin+pathname,{waitUntil:'networkidle'});
      const form=p.locator('.public-intake[data-intake-mode=registration] form');
      await form.locator('[name=name]').fill('Liên hệ thử nghiệm');await form.locator('[name=phone]').fill('0912345678');
      const submit=form.getByRole('button',{name:'Đăng kí ngay',exact:true});
      await submit.click();check(calls===0,'Shared form requires consent');
      await form.locator('[name=consent]').check();
      const box=await form.locator('.intake-consent').boundingBox(),button=await submit.boundingBox();
      check(box.y+box.height+12<=button.y,'Shared consent does not overlap button');
      await submit.click();await p.locator('.intake-success').waitFor();check(calls===1,'One click sends shared consultation');
    } finally {await c.close();}
  });
  for (const width of widths) await run('backend parent Google entry and retired password ' + width, async () => {
    const c = await context(null, { viewport: { width, height: 900 } }), p = await c.newPage();
    try {
      let loginRequests = 0;
      const donor = await context('valid'); const loginCookies = await donor.cookies(); await donor.close();
      await p.route(origin + '/api/parents/auth', async route => {
        loginRequests++; const body = route.request().postDataJSON();
        check(!('phone' in body) && !('password' in body) && !('studentId' in body), 'Google start sends no phone, password or student identity');
        await pause();
        if (loginRequests === 1) return json(route, 401, { error: 'Thông tin đăng nhập không đúng.' });
        await c.addCookies(loginCookies); return json(route, 200, { url: origin + '/parents' });
      });
      await p.goto(origin + '/login', { waitUntil: 'networkidle' });
      const form = p.locator('#entry-parent form');
      check(await form.locator('input').count() === 0, 'Parent entry waits for Google before requesting phone');
      await form.getByRole('button', { name: 'Đăng nhập bằng Google', exact: true }).focus(); await p.keyboard.press('Enter');
      await form.getByRole('button', { name: 'Đang mở Google…' }).waitFor();
      check(await form.getByRole('button', { name: 'Đang mở Google…' }).isDisabled(), 'Login pending disabled');
      await form.getByRole('alert').waitFor();
      check(loginRequests === 1 && await form.getByRole('button', { name: 'Đăng nhập bằng Google', exact: true }).isEnabled(), 'Failed Google start permits explicit retry');
      check(!p.url().includes('Fixture') && !p.url().includes('0912345678'), 'Credentials never enter login URL');
      await layout(p, 'backend-login', width);
      await form.getByRole('button', { name: 'Đăng nhập bằng Google', exact: true }).click();
      await p.waitForURL(url => url.pathname === '/parents');
      await p.getByText('Học sinh dữ liệu giả', { exact: true }).first().waitFor();
      check(!p.url().includes('Fixture') && !p.url().includes('0912345678'), 'Login success navigates without credentials');
    } finally { await c.close(); }
    const authenticated = await context('valid', { viewport: { width, height: 900 } }), page = await authenticated.newPage();
    try {
      await page.goto(origin + '/parents/account', { waitUntil: 'networkidle' });
      check(new URL(page.url()).pathname === '/parents', 'Old password page redirects to dashboard');
      check(await page.getByRole('link', { name: 'Đổi mật khẩu' }).count() === 0, 'Password navigation removed');
      await layout(page, 'backend-google-dashboard', width);
    } finally { await authenticated.close(); }
  });
  for (const width of widths) await run('backend admin intake filters and revision conflict ' + width, async () => {
    const c = await context('valid', { viewport: { width, height: 900 } }, 'admin'), p = await c.newPage();
    try {
      const requests = [], row = { request_id: '30000000-0000-4000-8000-000000000001', data: { name: 'Liên hệ dữ liệu giả', phone: '0912345678', role: 'parent', course: 'K', level: 'thcs', message: 'Nhu cầu kiểm thử.', source_path: '/enroll' }, status: 'new', revision: 1, created_at: '2026-10-13T01:00:00Z', consultation_status_history: [] };
      let writes = 0, blockedUntil = null;
      await p.route(origin + '/api/admin/consultations**', async route => {
        const request = route.request();
        if (new URL(request.url()).searchParams.has('source_status')) return json(route, 200, { available: true, until: blockedUntil });
        if (request.method() === 'GET') { requests.push(new URL(request.url()).searchParams); return json(route, 200, { data: [row], total: 1, newCount: 1, contactedCount: 0, completedCount: 0 }); }
        const change = request.postDataJSON();
        if (['block','unblock'].includes(change.action)) {
          check(change.request_id === row.request_id, 'Source control references the selected application');
          if (change.action === 'block') {
            check(change.hours === 168, 'Seven-day duration is submitted');
            blockedUntil = new Date(Date.now() + 604800000).toISOString();
          } else {
            check(change.until === blockedUntil, 'Unblock references the active block');
            blockedUntil = null;
          }
          return json(route, 200, {available:true,until:blockedUntil});
        }
        const body = request.postDataJSON(); writes++; check(body.revision === 1 && body.status === 'contacted', 'Status mutation carries known revision');
        await pause(); if (writes === 1) return json(route, 409, { error: 'Đơn đã thay đổi. Hãy tải lại.' });
        row.status = 'contacted'; row.revision = 2; return json(route, 200, { ok: true });
      });
      await p.goto(origin + '/admin/consultations', { waitUntil: 'networkidle' });
      await p.getByRole('heading', { name: 'Liên hệ dữ liệu giả' }).waitFor();
      await p.getByRole('combobox').nth(0).selectOption('new');
      await Promise.all([p.waitForResponse(r => r.url().includes('/api/admin/consultations?') && r.url().includes('course=K')), p.getByRole('combobox').nth(1).selectOption('K')]);
      check(requests.some(q => q.get('status') === 'new' && q.get('course') === 'K'), 'Status and course filters reach list API');
      await p.getByLabel('Tên hoặc số điện thoại').fill('Nguyễn An');
      await Promise.all([p.waitForResponse(r => r.url().includes('/api/admin/consultations?') && new URL(r.url()).searchParams.get('q') === 'Nguyễn An'), p.getByRole('button', { name: 'Tìm kiếm', exact: true }).click()]);
      await p.getByLabel('Nguồn gửi', { exact: true }).selectOption('enrollment');
      await p.getByLabel('Từ ngày', { exact: true }).fill('2026-10-01');
      await Promise.all([p.waitForResponse(r => r.url().includes('to=2026-10-14')), p.getByLabel('Đến ngày', { exact: true }).fill('2026-10-14')]);
      check(requests.some(q => q.get('source') === 'enrollment' && q.get('from') === '2026-10-01' && q.get('to') === '2026-10-14'), 'Source and inclusive day filters reach API');
      await layout(p, 'backend-admin-intake', width);
      await p.getByRole('button', { name: 'Xem đơn của Liên hệ dữ liệu giả' }).click();
      const status = p.getByLabel('Trạng thái của Liên hệ dữ liệu giả');
      await p.getByRole('button', {name:'Chặn nguồn gửi'}).click();
      await p.getByText('Người dùng chung mạng cũng sẽ tạm thời không gửi được đơn mới.').waitFor();
      await p.getByLabel('Thời hạn').selectOption('168');
      await p.getByRole('button', {name:'Xác nhận chặn'}).click();
      await p.getByText(/Đã chặn đến/).waitFor();
      await p.getByRole('button', {name:'Gỡ chặn'}).click();
      await p.getByRole('button', {name:'Chặn nguồn gửi'}).waitFor();
      await status.selectOption('contacted'); await p.getByRole('button', { name: 'Lưu trạng thái' }).click(); check(await status.isDisabled(), 'Status write blocks duplicate changes');
      await p.getByRole('alert').filter({ hasText: 'Đơn đã thay đổi.' }).waitFor(); check(await p.getByRole('button', { name: 'Lưu trạng thái' }).count() === 0, 'Conflict requires refresh before another write');
      await p.getByRole('button', { name: 'Tải lại thông tin đơn' }).click(); await status.waitFor();
      await status.selectOption('contacted'); await p.getByRole('button', { name: 'Lưu trạng thái' }).click(); await p.getByRole('status').filter({ hasText: 'Đã cập nhật' }).waitFor();
      await p.getByRole('dialog').waitFor({ state: 'hidden' });
      check(await p.getByRole('button', { name: 'Trang sau' }).isDisabled(), 'Single result disables next page');
      await p.getByRole('button', { name: 'Xem đơn của Liên hệ dữ liệu giả' }).click();
      check(await status.inputValue() === 'contacted', 'Successful update reloads server status');
      await p.getByText('Nguồn và lịch sử xử lý', { exact: true }).click();
      check(await p.getByText('Hồ sơ cũ chưa ghi nhận trường đồng ý lưu thông tin.', { exact: true }).isVisible(), 'Legacy intake never invents recorded consent');
      check(!p.url().includes('0912345678'), 'List URL does not carry contact data');
      await layout(p, 'backend-admin-intake-detail', width);
      await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'hidden' });
      await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Xem đơn của Liên hệ dữ liệu giả');
      check(await p.getByRole('button', { name: 'Xem đơn của Liên hệ dữ liệu giả' }).evaluate(e => e === document.activeElement), 'Closing detail restores keyboard focus');
    } finally { await c.close(); }
  });
  for (const width of widths) await run('backend admin program mapping and conflict ' + width, async () => {
    const c = await context('valid', { viewport: { width, height: 900 } }, 'admin'), p = await c.newPage();
    try {
      const classId = '30000000-0000-4000-8000-000000000020';
      const row = { class_id: classId, name: 'Lớp dữ liệu giả', program_code: 'AB', program_revision: 1, status: 'active', tutors: { name: 'Gia sư giả' }, csat_fee_per_session: 0 };
      const mockOrigin = 'http://127.0.0.1:' + (process.env.PARENT_TOPICS_QA_RPC_PORT || '54329');
      await p.route(mockOrigin + '/rest/v1/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/rest/v1/class_current_state') return json(route, 200, row);
        if (['class_students_current', 'students', 'tutors', 'sessions', 'rpc/admin_class_history'].some(suffix => url.pathname === '/rest/v1/' + suffix)) return json(route, 200, []);
        if(url.pathname==='/rest/v1/rpc/course_progress'&&route.request().postDataJSON().p_class===classId)return json(route,200,null);
        throw Error('Unexpected program fixture request: ' + url.pathname);
      });
      let writes = 0;
      await p.route(mockOrigin+'/rest/v1/rpc/class_course',async route=>{
        const {p_input:body}=route.request().postDataJSON();
        if(body.action==='preview')return json(route,200,{topics:['A01'],taught:[],count:25});
        if(body.action==='configure'){
          check(body.code==='A1'&&body.revision===1&&body.reason==='Lý do dữ liệu giả','Explicit program revision and reason');
          await pause();
          if(++writes===1)return json(route,409,{message:'Phân loại đã thay đổi. Hãy tải lại.'});
          row.program_code=body.code;row.class_type=body.type;row.program_revision=2;
        }
        return json(route,200,{code:row.program_code,type:row.class_type,revision:row.program_revision,history:[]});
      });
      await p.goto(origin+'/admin/classes/'+classId,{waitUntil:'networkidle'});
      await p.getByRole('button',{name:'Xác nhận chương trình'}).click();
      const section=p.locator('form').filter({hasText:'Lý do thay đổi'});
      await section.getByRole('combobox',{name:'Loại lớp'}).selectOption({label:'Chủ lực'});
      await section.getByRole('combobox',{name:'Chương trình học'}).selectOption('A1');
      await section.getByLabel('Lý do thay đổi').fill('Lý do dữ liệu giả');
      await section.getByRole('checkbox').check();
      await section.getByRole('button',{name:'Lưu thay đổi'}).click();
      await p.getByRole('alert').filter({hasText:'Phân loại đã thay đổi'}).waitFor();
      check(await section.getByRole('combobox',{name:'Chương trình học'}).inputValue()==='A1','Conflict retains selection');
      await layout(p,'backend-admin-program',width);
      await section.getByRole('button',{name:'Lưu thay đổi'}).click();
      await p.getByRole('heading',{name:'A1 · Nhập môn – Cấp tốc'}).waitFor();
    } finally { await c.close(); }
  });
};
