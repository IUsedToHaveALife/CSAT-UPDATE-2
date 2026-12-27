"""Edge on UPDATE 2. All settings, outbox and delivery calls use fake responses."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login

out = Path(".local/settings-qa")
out.mkdir(parents=True, exist_ok=True)
errors, posts, delayed = [], [], []
state = dict(revision=1, singleton=True, contact_label="", contact_url="", email_enabled=True,
             admin_emails=["test@example.org"])
mode = ""
prepared = False
month = "2026-12"
stamp = "2026-12-28T01:00:00Z"
jobs = [dict(month=month if i==0 else "2026-11", kind="tutor", outbox_id=str(i),
             recipient=f"tutor{i}@example.org", status="failed" if i==0 else "accepted",
             error_code="transport_uncertain" if i==0 else None, attempts=1,
             next_attempt_at=stamp, email_reconciliations=[]) for i in range(100)]


def api(route):
    global mode, prepared
    r = route.request
    if r.method == "GET":
        if r.url.endswith("scope=settings"):
            if mode in ("fail-read","initial"):
                if mode == "initial":
                    return route.fulfill(status=500,json={})
                mode = ""
                return route.fulfill(status=500, json={})
            return route.fulfill(json=dict(settings=state, deliveryAllowed=True, emailConfigured=True))
        if r.url.endswith("scope=email"):
            if mode == "fail-log":
                return route.fulfill(status=503, json={})
            return route.fulfill(json=dict(emails=jobs, emailOperationsReady=mode!="legacy"))
        if r.url.endswith("/emails"):
            run = dict(month=month, accepted=0, pending=1, total=1, needs_review=1,
                       digest_missing=True, created_at=stamp)
            return route.fulfill(json=dict(month=month, recovery_month=month, missing_run=not prepared,
                                           runs=[run] if prepared else []))
        return route.continue_()
    d = r.post_data_json
    posts.append(d)
    action = d.get("action")
    if action == "settings":
        assert "singleton" not in d
        if mode == "conflict":
            state.update(revision=state["revision"]+1, admin_emails=["changed@example.org"])
            mode = ""
            return route.fulfill(status=409,json={"error":"Conflict"})
        if mode == "invalid":
            mode = ""
            return route.fulfill(status=422,json={"error":"Sai email", "field":"admin_emails"})
        if mode == "lost":
            mode = ""
            return route.abort()
        assert d["revision"] == state["revision"]
        state.update({k:d[k] for k in state if k in d})
        state["revision"] += 1
        return route.fulfill(json={"ok":True})
    if action == "preview":
        data = dict(month=d["month"], allowed=True, token="a"*32, existing=prepared, disabled=False,
                    previewed_at=stamp, tutor_classes=[dict(class_id=str(i),class_name="Lớp "+str(i),
                    tutor_id="t",tutor_name="Gia sư",email=None) for i in range(50)],
                    queue=[dict(class_id="a",student_id="b",student_name="Học sinh",class_name="A",
                                tutor_name="Gia sư",status="draft",actionable=True)])
        if mode == "delay":
            delayed.append((route,data))
            return
        return route.fulfill(json=data)
    if action == "prepare":
        assert d["month"] == month and d["token"] == "a"*32 and d["request_id"]
        if mode == "stale":
            mode = ""
            return route.fulfill(status=409,json={"error":"Danh sách đã thay đổi"})
        prepared = True
        return route.fulfill(json={"prepared":True})
    if action == "drain":
        assert d == {"action":"drain"}
        if mode == "timeout":
            mode = ""
            return route.abort()
        return route.fulfill(json={"accepted":1,"failed":0})
    if r.url.endswith("/reconcile"):
        assert d["kind"] == "review" and d["id"] == "0"
        jobs[0]["email_reconciliations"].append(dict(created_at=stamp, note=d["note"],outcome=d["outcome"]))
        return route.fulfill(json={"ok":True})
    raise AssertionError(r.url)


with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge", args=["--disable-gpu"])
    page = browser.new_page(viewport={"width":1366,"height":768})
    page.set_default_timeout(15000)
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login("quan-tri").cookies])
    page.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
    page.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("**/api/admin/**",api)
    def tab(name):
        page.get_by_role("tab",name=name).click()
    def button(name):
        return page.get_by_role("button",name=name,exact=True)
    def visible(text):
        expect(page.get_by_text(text,exact=False).first).to_be_visible()
    def shot(name):
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.screenshot(path=str(out/(name+".png")))
    mode = "initial"
    page.goto(ORIGIN+"/admin/settings#email",wait_until="domcontentloaded",timeout=45000)
    expect(button("Tải lại cấu hình")).to_be_visible(timeout=25000)
    mode = ""
    button("Tải lại cấu hình").click()
    label,url,addresses = [page.locator("#"+x) for x in ["contact_label","contact_url","admin_emails"]]
    save = button("Lưu cấu hình")
    expect(save).to_be_disabled()
    url.fill("http://example.org")
    visible("HTTPS hợp lệ")
    expect(save).to_be_disabled()
    url.fill("https://zalo.me/0916246867")
    expect(page.get_by_role("link",name="Liên hệ CSAT")).to_have_attribute("href","https://zalo.me/0917791599")
    label.fill("x"*101)
    expect(label).to_have_value("x"*100)
    for size in [(320,700),(390,844),(1366,768)]:
        page.set_viewport_size(dict(zip(("width","height"),size)))
        page.wait_for_timeout(180)
        shot("draft-"+str(size[0]))
        expect(save).to_be_in_viewport()
    for bad,hint in [("","ít nhất"),("a@b.org\n\nA@b.org","Dòng 3"),("wrong","Dòng 1")]:
        addresses.fill(bad)
        visible(hint)
        expect(save).to_be_disabled()
    emails = ["a%d@example.org"%i for i in range(21)]
    addresses.fill("\n".join(emails))
    visible("Dòng 21")
    expect(save).to_be_disabled()
    addresses.fill("\n".join(emails[:20]))
    expect(save).to_be_enabled()
    button("Bỏ thay đổi").click()
    page.keyboard.press("Escape")
    expect(label).to_have_value("x"*100)
    button("Bỏ thay đổi").click()
    page.get_by_role("dialog").get_by_role("button",name="Bỏ thay đổi").click()
    expect(label).to_have_value("")
    label.fill("Hỗ trợ")
    url.fill("https://example.org/help")
    addresses.fill(" test@example.org \n\n")
    mode = "invalid"
    save.click()
    expect(addresses).to_be_focused()
    mode = "conflict"
    save.click()
    visible("changed@example.org")
    button("Giữ phần tôi sửa").click()
    expect(addresses).to_have_value("changed@example.org")
    expect(label).to_have_value("Hỗ trợ")
    mode = "lost"
    save.click()
    visible("Máy chủ chưa ghi nhận")
    mode = "fail-read"
    save.click()
    visible("Đã lưu. Chưa tải được bản mới")
    button("Tải lại cấu hình").click()
    visible("Đã lưu cập nhật")
    expect(save).to_be_disabled()
    url.fill("")
    visible("sẽ ẩn nút liên hệ")
    print("PASS validation, cancel, conflict, lost response, retry after write",flush=True)
    tab("Đợt nhắc")
    preview = button("Xem trước đợt nhắc")
    create = button("Xác nhận tạo đợt "+month)
    picker = page.get_by_label("Tháng cần kiểm tra")
    mode = "delay"
    with page.expect_request(lambda r:r.method=="POST" and r.url.endswith("/emails")):
        preview.click()
    picker.fill("2026-10")
    picker.fill(month)
    route,data = delayed.pop()
    route.fulfill(json=data)
    page.wait_for_timeout(300)
    expect(create).to_have_count(0)
    mode = ""
    preview.click()
    expect(create).to_be_enabled()
    for size in [(1366,768),(390,844),(320,700)]:
        page.set_viewport_size(dict(zip(("width","height"),size)))
        page.wait_for_timeout(160)
        for title in ["Gia sư và lớp","Danh sách nhận xét"]:
            button(title).click()
            dialog=page.get_by_role("dialog")
            expect(dialog).to_be_visible()
            page.wait_for_timeout(250)
            assert dialog.evaluate("d=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().bottom<=innerHeight+1")
            if title=="Gia sư và lớp":
                dialog.get_by_text("Lớp 49 ·",exact=False).scroll_into_view_if_needed()
                shot("class-list-"+str(size[0]))
            page.keyboard.press("Escape")
            expect(dialog).to_be_hidden()
    tab("Cấu hình")
    expect(url).to_have_value("")
    save.click()
    visible("Đã lưu cập nhật")
    tab("Đợt nhắc")
    expect(create).to_have_count(0)
    preview.click()
    mode = "stale"
    create.click()
    visible("Danh sách đã thay đổi")
    expect(create).to_have_count(0)
    preview.click()
    create.click()
    visible("Đã tạo đợt.")
    assert not any(d.get("action")=="drain" for d in posts)
    drain=button("Xử lý thư đang chờ")
    drain.click()
    button("Hủy").click()
    assert not any(d.get("action")=="drain" for d in posts)
    mode = "timeout"
    drain.click()
    button("Gửi thư chờ").click()
    page.get_by_role("dialog").get_by_role("button",name="Đóng",exact=True).last.click()
    expect(drain).to_be_disabled()
    button("Tải lại tổng quan và nhật ký").click()
    drain.click()
    button("Gửi thư chờ").click()
    visible("Nhà cung cấp tiếp nhận 1 thư")
    print("PASS A-B-A, stale preview, save invalidation, dialogs, prepare, cancel, uncertain delivery, drain",flush=True)
    button("Xem nhật ký").click()
    expect(page.get_by_label("Tháng đợt nhắc")).to_have_value(month)
    query=page.get_by_role("searchbox")
    query.fill("nothing")
    visible("Không tìm thấy trong 100")
    query.fill("TUTOR0")
    page.get_by_role("combobox",name="Trạng thái",exact=True).select_option("failed")
    page.locator("summary").filter(has_text="tutor0@").click()
    visible("transport_uncertain")
    page.get_by_text("Đối chiếu email",exact=True).click()
    note=page.get_by_label("Ghi chú",exact=True)
    note.fill("ok")
    expect(button("Lưu đối chiếu")).to_be_disabled()
    note.fill("Đang kiểm tra")
    mode = "fail-log"
    button("Tải lại nhật ký").click()
    visible("Chưa tải được nhật ký")
    tab("Cấu hình")
    label.fill("Bản nháp")
    tab("Nhật ký")
    mode = ""
    button("Tải lại nhật ký").click()
    expect(note).to_be_enabled()
    expect(note).to_have_value("Đang kiểm tra")
    expect(query).to_have_value("TUTOR0")
    note.scroll_into_view_if_needed()
    shot("reconcile-320")
    button("Lưu đối chiếu").click()
    visible("Đã kiểm tra, còn theo dõi")
    page.get_by_label("Kết quả đối chiếu").select_option("provider_confirmed")
    note.fill("Đã xác minh")
    button("Lưu đối chiếu").click()
    visible("Đã đối chiếu và xử lý")
    button("Đặt lại").click()
    visible("100 thư")
    mode = "legacy"
    button("Tải lại nhật ký").click()
    visible("Chỉ xem nhật ký")
    tab("Đợt nhắc")
    expect(preview).to_be_disabled()
    tab("Cấu hình")
    expect(label).to_have_value("Bản nháp")
    assert not errors,errors
    print("PASS 100 messages, filters, reconciliation, independent recovery, draft retention and legacy",flush=True)
    browser.close()
