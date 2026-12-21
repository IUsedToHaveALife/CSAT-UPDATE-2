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
      const tags = p.getByRole('group', { name: 'Lọc theo tag loại lớp' });
      const a = tags.getByRole('checkbox', { name: 'A · Nhập môn', exact: true });
      const b = tags.getByRole('checkbox', { name: 'B · Thi đấu cơ bản', exact: true });
      const e = tags.getByRole('checkbox', { name: 'E · Chủ lực', exact: true });
      await a.click();
      await p.waitForURL(u => u.searchParams.get('classType') === 'A' && !u.searchParams.has('page'));
      await p.getByText(/Hiển thị 12 trên tổng 12/).waitFor();
      check(await e.isDisabled(), 'E cannot be selected alongside A');
      check(await tags.getByRole('checkbox', { name: 'K · Kèm riêng / tùy chỉnh', exact: true }).isDisabled(), 'K remains a separate class tag');
      await b.click();
      await p.waitForURL(u => u.searchParams.get('classType') === 'AB');
      await p.getByText(/Hiển thị 18 trên tổng 18/).waitFor();
      check(await p.locator('tbody tr').count() === 18, 'A or B includes single and combined classes');
      for (const row of await p.locator('tbody tr td:nth-child(2)').allTextContents()) check(row.includes('A') || row.includes('B'), 'Every result has at least one selected tag');
      check(await p.getByText('Lớp fixture A 0', { exact: true }).isVisible() && await p.getByText('Lớp fixture B 1', { exact: true }).isVisible(), 'Selecting A and B includes both single-tag classes');
      await layout(p, 'admin-class-tags', width);
      await tags.getByRole('button', { name: 'Bỏ lọc loại lớp', exact: true }).click();
      await p.waitForURL(u => !u.searchParams.has('classType'));
      await e.click();
      await p.getByText(/Hiển thị 3 trên tổng 3/).waitFor();
      check(await a.isDisabled(), 'Selecting E dims and disables A/B/C');
      for (const row of await p.locator('tbody tr td:nth-child(2)').allTextContents()) check(row === 'E', 'E filter returns E only');
      await p.goto(origin + '/admin/classes?page=2&classType=ABC', { waitUntil: 'networkidle' });
      await p.getByText(/Trang 2 \/ 2/).waitFor();
      await p.getByLabel('Tìm theo tên lớp').fill('fixture ABC 6');
      await p.waitForURL(u => u.searchParams.get('search') === 'fixture ABC 6' && !u.searchParams.has('page'));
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
        if (url.pathname === '/rest/v1/students') return json(route, 200, []);
        throw Error('Unexpected new-class fixture request: ' + url.pathname);
      });
      const attempts = [];
      await p.route(origin + '/api/admin/classes', async route => {
        attempts.push(route.request().postDataJSON()); await pause();
        return json(route, 503, { error: 'Lỗi mạng dữ liệu giả. Thử lại cùng thao tác.' });
      });
      await p.goto(origin + '/admin/classes/new', { waitUntil: 'networkidle' });
      await p.getByLabel('Tên lớp học', { exact: false }).fill('Lớp ABC dữ liệu giả');
      const tags = p.getByRole('group', { name: 'Loại lớp', exact: true });
      check(await tags.getByRole('checkbox').count() === 5, 'New class offers exactly five selectable tags');
      check(await tags.getByRole('checkbox', { checked: true }).count() === 0, 'New class starts with no tag selected');
      check(await tags.getByRole('checkbox', { disabled: false }).count() === 5, 'All five tags are initially available');
      await p.getByRole('button', { name: 'Tiếp tục Lên Lịch Dạy', exact: true }).click();
      await p.getByText('Chọn ít nhất một tag loại lớp.', { exact: true }).waitFor();
      await p.getByRole('button', { name: 'Đóng', exact: true }).click();
      await tags.getByRole('checkbox', { name: 'K · Kèm riêng / tùy chỉnh', exact: true }).click();
      const ownContent = p.getByRole('group', { name: 'Nội dung lớp học', exact: true });
      check(await ownContent.getByRole('checkbox', { checked: true }).count() === 0, 'K content can start empty');
      check(await ownContent.getByText('Chọn nội dung hoặc bỏ trống để tạo nội dung riêng sau', { exact: true }).isVisible(), 'K shows the concise approved hint');
      await layout(p, 'admin-create-k-empty', width);
      await tags.getByRole('checkbox', { name: 'K · Kèm riêng / tùy chỉnh', exact: true }).click();
      await tags.getByRole('checkbox', { name: 'A · Nhập môn', exact: true }).click();
      await tags.getByRole('checkbox', { name: 'B · Thi đấu cơ bản', exact: true }).click();
      check(await tags.getByRole('checkbox', { name: 'E · Chủ lực', exact: true }).isDisabled(), 'E is visibly unavailable while A/B are selected');
      await tags.getByRole('checkbox', { name: 'C · Nâng cao', exact: true }).focus();
      await p.keyboard.press('Space');
      await tags.getByRole('checkbox', { name: 'C · Nâng cao', exact: true, checked: true }).waitFor();
      await p.waitForFunction(() => {
        const selected = [...document.querySelectorAll('fieldset button[role="checkbox"][aria-checked="true"]')];
        return selected.length === 3 && selected.every(b => getComputedStyle(b).backgroundColor === getComputedStyle(selected[0]).backgroundColor);
      });
      await layout(p, 'admin-create-tags', width);
      await p.getByRole('button', { name: 'Chọn gia sư', exact: true }).click();
      await p.getByRole('option', { name: 'Gia sư dữ liệu giả', exact: true }).click();
      await p.getByRole('button', { name: 'Tiếp tục Lên Lịch Dạy', exact: true }).click();
      await p.getByLabel('Bắt đầu học từ ngày').fill('2026-11-09');
      await p.getByLabel('Kết thúc ngày').fill('2026-11-30');
      await p.getByRole('button', { name: '+ Thêm Lịch Cố Định', exact: true }).click();
      for (let n = 0; n < 2; n++) {
        await p.getByRole('button', { name: 'Hoàn tất & Tạo Lớp', exact: true }).click();
        await p.getByRole('button', { name: 'Đang xử lý...', exact: true }).waitFor();
        check(await p.getByRole('button', { name: 'Đang xử lý...', exact: true }).isDisabled(), 'Pending create disables repeat submit');
        await p.getByText('Lỗi mạng dữ liệu giả. Thử lại cùng thao tác.', { exact: true }).waitFor();
        await p.getByRole('button', { name: 'Đóng', exact: true }).click();
      }
      check(attempts.length === 2 && attempts[0].requestId === attempts[1].requestId, 'Same create retry reuses request identity');
      check(attempts[0].program_code === 'ABC' && attempts[0].program === 'custom' && attempts[0].class_type === 'Lớp A+B+C', 'Combined type matches database creator contract');
      check(attempts[0].sessions.length === 4 && attempts[0].tutor_id === tutorId, 'Schedule and tutor are preserved');
      await layout(p, 'admin-create-class', width);
    } finally { await c.close(); }
  });
  for(const width of [375,1440])await run('backend curriculum source selection '+width,async()=>{
    const c=await context('valid',{viewport:{width,height:900}},'admin'),p=await c.newPage();
    try{
      const standards=require('../../lib/learning-curriculum-20260922.json');
      const templates=standards.map((t,i)=>({...t,version:2,template_id:`30000000-0000-4000-8000-00000000003${i}`}));
      const classId='30000000-0000-4000-8000-000000000020';
      const workspace={class:{class_id:classId,name:'Lớp K dữ liệu giả',class_type:'Lớp K',program_code:'K'},templates,defaults:[],records:[],students:[],sessions:[],queue:[]};
      let saved;
      await p.route(origin+'/api/admin/learning/reviews**', route => json(route,200,[]));
      await p.route(origin+'/api/learning**',async route=>{
        if(route.request().method()==='GET')return json(route,200,workspace);
        saved=route.request().postDataJSON();
        return json(route,200,{record_id:classId,class_id:classId,kind:'class',student_id:null,session_id:null,draft:saved.body,published:null,revision:1,published_at:null});
      });
      await p.goto(origin+'/admin/learning/'+classId,{waitUntil:'networkidle'});
      const sources=p.getByRole('group',{name:'Nội dung lớp học'});
      await sources.getByLabel('A · Nhập môn',{exact:true}).check();
      await sources.getByLabel('C · Nâng cao',{exact:true}).check();
      check(await p.getByText('D07 · QHĐ: Mở rộng',{exact:true}).count()>0,'K editor previews the complete C source');
      await p.getByLabel('Nội dung riêng của lớp',{exact:true}).fill('Mục tiêu và bài luyện riêng đã thống nhất.');
      await p.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
      await p.getByText('Đã lưu nháp.',{exact:true}).waitFor();
      check(JSON.stringify(saved.body.source_parts)==='["A","C"]','Save carries selected A/C sources');
      check(saved.body.content==='Mục tiêu và bài luyện riêng đã thống nhất.'&&!saved.publish,'Own content remains a draft');
      await layout(p,'curriculum-source-selection',width);
    }finally{await c.close();}
  });
  for (const width of [375,1440]) await run('backend tutor scoped class management ' + width, async () => {
    const c=await context('valid',{viewport:{width,height:900},reducedMotion:'reduce'},'tutor'),p=await c.newPage();
    try {
      if(width===375)await c.addInitScript(()=>localStorage.setItem('theme','dark'));
      const classId='30000000-0000-4000-8000-000000000020',tutorId='30000000-0000-4000-8000-000000000040';
      const row={class_id:classId,name:'Lớp gia sư dữ liệu giả',program_code:'AB',program_revision:1,status:'active',tutor_id:tutorId,csat_fee_per_session:30000,start_date:'2026-01-01',end_date:'2026-12-31'};
      const roster=[],writes=[];let creates=0,paid=0;
      const mockOrigin='http://127.0.0.1:'+(process.env.PARENT_TOPICS_QA_RPC_PORT||'54329');
      await p.route(mockOrigin+'/rest/v1/**',route=>{
        const url=new URL(route.request().url());
        if(url.pathname==='/rest/v1/rpc/current_tutor_id')return json(route,200,tutorId);
        if(url.pathname==='/rest/v1/class_current_state')return json(route,200,row);
        if(url.pathname==='/rest/v1/class_students_current')return json(route,200,roster);
        if(url.pathname==='/rest/v1/sessions')return json(route,200,[]);
        throw Error('Tutor must not request a global student list: '+url.pathname);
      });
      await p.route(origin+'/api/tutor/classes',async route=>{
        const body=route.request().postDataJSON();writes.push(body);await pause();
        check(body.class_id===classId,'Tutor operation targets the current class');
        if(body.action==='create_student'){
          creates++;if(creates===1)return json(route,503,{error:'Lỗi mạng dữ liệu giả. Thử lại.'});
          roster.push({tuition_fee_per_session:body.tuition_fee_per_session,students:{student_id:'30000000-0000-4000-8000-000000000060',name:body.student.name,parent_number:body.student.parent_number}});
        }else if(body.action==='extend'){
          check(body.schedule_configs.length===1&&body.end_date==='2027-01-31','Renewal includes dates and schedule in one operation');row.end_date=body.end_date;
        }else if(body.action==='set_program'){
          check(body.code==='K'&&body.revision===1,'Tutor classification preserves revision');row.program_code='K';row.program_revision=2;
        }else throw Error('Unexpected tutor action '+body.action);
        return json(route,200,{ok:true});
      });
      await p.goto(origin+'/tutor/classes/'+classId,{waitUntil:'networkidle'});
      check(await p.getByText('Chưa có học sinh.',{exact:true}).isVisible(),'Tutor own class starts empty');
      await p.getByRole('button',{name:'Thêm học sinh mới',exact:true}).click();
      const dialog=p.getByRole('dialog');
      await dialog.getByLabel('Tên học sinh',{exact:true}).fill('Học sinh mới dữ liệu giả');
      await dialog.getByLabel('Tên phụ huynh',{exact:true}).fill('Phụ huynh dữ liệu giả');
      await dialog.getByLabel('Số điện thoại phụ huynh',{exact:true}).fill('0912345678');
      await dialog.getByLabel('Học phí / buổi (VND)',{exact:true}).fill('120000');
      await dialog.getByRole('button',{name:'Tạo và thêm vào lớp',exact:true}).click();
      await dialog.getByRole('alert').waitFor();
      check(await dialog.getByLabel('Tên học sinh',{exact:true}).inputValue()==='Học sinh mới dữ liệu giả','Failed creation preserves the form');
      await dialog.getByRole('button',{name:'Tạo và thêm vào lớp',exact:true}).click();
      await dialog.waitFor({state:'hidden'});await p.getByRole('heading',{name:'Học sinh mới dữ liệu giả',exact:true}).waitFor();
      check(writes[0].requestId===writes[1].requestId,'New student retry keeps one request identity');
      check(!('student_id' in writes[0].student),'Tutor creates a new profile without choosing a global student');
      await p.getByRole('button',{name:'Gia hạn / thêm lịch cố định',exact:true}).click();
      await dialog.getByLabel('Từ ngày',{exact:true}).fill('2027-01-01');await dialog.getByLabel('Đến ngày',{exact:true}).fill('2027-01-31');
      await dialog.getByRole('button',{name:'Tạo Lịch Hàng Loạt',exact:true}).click();await dialog.waitFor({state:'hidden'});
      await p.getByText('Thời hạn: 2026-01-01 – 2027-01-31',{exact:true}).waitFor();
      await p.getByRole('button',{name:'Đổi phân loại',exact:true}).click();
      const editor=p.locator('section').filter({has:p.getByRole('button',{name:'Đổi phân loại',exact:true})});
      await editor.getByRole('combobox').selectOption('K');await editor.getByLabel('Lý do',{exact:true}).fill('Phân loại lớp kèm riêng');await editor.getByRole('checkbox').check();
      await editor.getByRole('button',{name:'Xác nhận thay đổi',exact:true}).click();await p.getByRole('heading',{name:'Chương trình: K · Kèm riêng / tùy chỉnh',exact:true}).waitFor();
      await layout(p,'tutor-managed-class',width);
      const receipt={payment_id:'30000000-0000-4000-8000-000000000070',student_name:'Học sinh mới dữ liệu giả',class_id:classId,class_name:row.name,period:'Tháng 11',amount:240000,balance:240000};
      await p.route(origin+'/api/tutor/payments',async route=>{
        if(route.request().method()==='GET')return json(route,200,{payments:[receipt,{...receipt,payment_id:'30000000-0000-4000-8000-000000000071',class_id:'30000000-0000-4000-8000-000000000021',student_name:'Lớp khác'}]});
        const body=route.request().postDataJSON();paid++;await pause();check(body.paymentId===receipt.payment_id&&body.expectedBalance===240000,'Receipt uses displayed finalized balance');receipt.balance=0;return json(route,200,{balance:0});
      });
      await p.getByRole('navigation',{name:'Quản lý lớp',exact:true}).getByRole('link',{name:'Thu học phí',exact:true}).click();await p.getByRole('button',{name:'Đã thu tiền',exact:true}).waitFor();
      check(await p.getByText('Lớp khác',{exact:true}).count()===0,'Class shortcut filters receipts to this class');
      await p.getByRole('button',{name:'Đã thu tiền',exact:true}).click();await p.getByRole('button',{name:'Xác nhận đã thu đủ',exact:true}).click();
      await p.getByText('Đã ghi nhận tiền đã thu.',{exact:true}).waitFor();
      check(paid===1&&await p.getByRole('button',{name:'Đã thu tiền',exact:true}).isDisabled(),'Paid invoice cannot be collected twice');
      await layout(p,'tutor-class-receipt',width);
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
        throw Error('Unexpected program fixture request: ' + url.pathname);
      });
      let writes = 0;
      await p.route(origin + '/api/admin/classes', async route => {
        const body = route.request().postDataJSON(); writes++;
        check(body.action === 'set_program' && body.class_id === classId && body.code === 'K' && body.revision === 1 && body.reason === 'Lý do dữ liệu giả', 'Program mutation carries explicit code, revision and reason');
        await pause(); if (writes === 1) return json(route, 409, { error: 'Phân loại đã thay đổi. Hãy tải lại.' });
        row.program_code = 'K'; row.program_revision = 2; return json(route, 200, { ok: true });
      });
      await p.goto(origin + '/admin/classes/' + classId, { waitUntil: 'networkidle' });
      await p.getByRole('button', { name: 'Đổi phân loại' }).click();
      const section = p.locator('section').filter({ has: p.getByRole('button', { name: 'Đổi phân loại' }) });
      await section.getByRole('combobox').waitFor();
      check(!(await section.getByRole('combobox').locator('option').allTextContents()).join('|').includes('PreVOI'), 'PreVOI is historical and not offered as a new classification');
      check(await section.getByRole('combobox').locator('option').count() === 10, 'A/B/C combinations, separate E/K, plus placeholder');
      await section.getByRole('combobox').selectOption('K');
      await section.getByLabel('Lý do', { exact: true }).fill('Lý do dữ liệu giả');
      check(await section.getByRole('button', { name: 'Xác nhận thay đổi' }).isDisabled(), 'Explicit confirmation required');
      await section.getByRole('checkbox').check();
      await section.getByRole('button', { name: 'Xác nhận thay đổi' }).click();
      await section.getByRole('button', { name: 'Đang lưu…' }).waitFor();
      check(await section.getByRole('button', { name: 'Đang lưu…' }).isDisabled(), 'Pending program change blocked');
      await section.getByRole('alert').waitFor();
      check(await section.getByRole('combobox').inputValue() === 'K', 'Conflict retains selected program');
      await layout(p, 'backend-admin-program', width);
      await section.getByRole('button', { name: 'Xác nhận thay đổi' }).click();
      await p.getByRole('heading', { name: 'Chương trình: K · Kèm riêng / tùy chỉnh' }).waitFor();
      check(await p.getByRole('button', { name: 'Xác nhận thay đổi' }).count() === 0, 'Successful update exits editor');
    } finally { await c.close(); }
  });
};
