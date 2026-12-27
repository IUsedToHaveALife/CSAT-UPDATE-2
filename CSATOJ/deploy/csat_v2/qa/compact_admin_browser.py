"""QA local, không xác nhận thay đổi dữ liệu lớp hoặc gửi email."""
from io import BytesIO
from urllib.parse import parse_qs, urlsplit

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright

from portal_login import ORIGIN, login

admin = login("quan-tri")
headers = {"Origin": ORIGIN}
api = ORIGIN + "/api/local/assignments"
ctx = admin.post(api, json={"op": "context"}, headers=headers).json()
slot = next(s for s in ctx["sessions"] if s["class_id"].endswith("030") and s["status"] == "scheduled")
room, sid = slot["class_id"], slot["id"]
old = ORIGIN + "/admin/oj/studio"
for tab in ["bank", "contests", "templates", "grading", "history"]:
    r = admin.get(old + "?tab=" + tab + "&ignored=test", allow_redirects=False)
    assert r.status_code == 302 and r.headers["Location"] == "http://127.0.0.1:19765/api/csat/v2/studio/?tab=" + tab
assert admin.get(old+"?tab=history&type=access", allow_redirects=False).headers["Location"] == "/admin/oj/access?view=history"
assign = old + "?tab=assign&class=" + room + "&session=" + sid
dest = urlsplit(admin.get(assign + "&ignored=test", allow_redirects=False).headers["Location"])
assert dest.path == "/admin/oj/assign" and parse_qs(dest.query) == {"room": [room], "session": [sid]}
# Exercise the running HTTP adapter even when the outbox is empty. An empty
# payload reaches validation for an admin but can never create a record.
reconcile = ORIGIN + "/api/admin/emails/reconcile"
assert admin.post(reconcile, json={}, headers=headers, timeout=60).status_code == 422
assert admin.post(reconcile, json={}, timeout=15).status_code == 403
for role in ("phu-huynh", "gia-su"):
    client = login(role)
    assert client.post(reconcile, json={}, headers=headers, timeout=15).status_code == 403
    assert client.get(assign, allow_redirects=False).status_code == 403
    assert client.post(api, json={"op": "context"}, headers=headers).status_code == 403
for path in ("studio", "lesson-contests"):
    assert admin.post(ORIGIN+"/api/local/"+path, json={"op": "index"}, headers=headers).status_code == 403
assert admin.post(ORIGIN+"/api/oj/links", json={"action":"mapping"}, headers=headers).status_code == 403
print("PASS old routes, parameters and role checks", flush=True)

# The family fixture includes a scored lesson shared by all three roles.
scores = []
for role in ("quan-tri", "gia-su", "phu-huynh"):
    path = "/api/parents/oj" if role == "phu-huynh" else "/api/oj/accounts"
    params = {"student": "20000000-0000-4000-8000-000000000010", "kind": "session",
              "session": "20000000-0000-4000-8000-000000000043"}
    response = login(role).get(ORIGIN + path, params=params, timeout=60)
    response.raise_for_status()
    result = response.json()
    assert result["connected"] and result["as_of"]
    scores.append({entry["contest"]["contest_id"]: {p["problem_id"]:p["score"] for p in entry["problems"]}
                   for entry in result["data"]["contests"]})
assert scores[0] == scores[1] == scores[2] and len(scores[0]) == 3
assert any(score for row in scores[0].values() for score in row.values())
print("PASS scores for admin, tutor and parent", flush=True)

# Compile the class page and the settings readers before editing a draft.
# Next dev can otherwise reload the active page on their first request.
for path in (f"/admin/classes/{room}?tab=oj", "/api/admin/learning?scope=settings",
             "/api/admin/learning/emails"):
    response = admin.get(ORIGIN + path, allow_redirects=False, timeout=60)
    assert response.status_code == 200, (path, response.status_code)

with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge", args=["--disable-gpu"])
    page = browser.new_page(viewport={"width": 1360, "height": 900})
    page.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in admin.cookies])
    page.route_web_socket("**/_next/webpack-hmr*", lambda socket: None)
    page.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    page.set_default_timeout(45000)
    expect.set_options(timeout=30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)[:160]))

    def visit(path):
        page.goto(ORIGIN + path, wait_until="domcontentloaded")
        assert page.url.startswith(ORIGIN + "/admin/"), page.url

    def width(px):
        page.set_viewport_size({"width":px, "height":860})
        page.wait_for_function("document.documentElement.scrollWidth<=innerWidth", timeout=2500)

    def button(label):
        return page.get_by_role("button", name=label, exact=True)

    visit("/admin/dashboard")
    expect(page.locator('main a[href="/admin/reports"]')).to_be_visible()
    expect(page.locator('main a[href="/admin/consultations"]')).to_be_visible()
    expect(page.locator('#judge, a[href="/admin/oj/studio"]')).to_have_count(0)
    labels = ["Trang chủ", "Học viên", "Gia sư", "Lớp học", "Tài chính", "Báo cáo"]
    for px in (1360, 390, 320):
        width(px)
        mobile = px < 1000
        if mobile:
            button("Mở menu").click()
        items = page.locator(("#csat-mobile-navigation" if mobile else "#nav-list") + " > li > a:first-child")
        expect(items).to_have_text(labels)
        if mobile:
            button("Mục con của Lớp học").click()
            expect(page.locator('#csat-mobile-navigation a[href="/admin/schedule"]')).to_have_count(0)
            expect(page.locator('#csat-mobile-navigation a[href="/admin/programs"]')).to_be_visible()
            button("Mục con của Học viên").click()
            expect(page.locator('#csat-mobile-navigation a[href="/admin/programs"]')).to_have_count(0)
            expect(page.locator('#csat-mobile-navigation a[href="/admin/consultations"]')).to_be_visible()
            button("Đóng menu").click()
        page.locator('#user-links button[aria-label^="Tài khoản"]').click()
        expect(page.get_by_role("menuitem", name="Thiết lập")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.get_by_role("menuitem", name="Thiết lập")).to_have_count(0)
    print("PASS navigation 1360/390/320", flush=True)
    with page.expect_response('**/api/learning?month=*') as queue:
        visit("/admin/learning")
    assert queue.value.ok
    expect(page.get_by_text("Nhận xét theo lớp", exact=True)).to_be_visible()
    expect(page.get_by_role("heading", name="Email nhắc việc cuối tháng")).to_have_count(0)
    expect(page.get_by_text("Nhóm mẫu đối chiếu",exact=True)).to_have_count(0)
    page.get_by_label("Tháng nhận xét").fill("2026-06")
    button("Bộ lọc").click()
    page.get_by_label("Lớp",exact=True).select_option(room)
    room_link=page.locator(f'main a[href*="/admin/classes/{room}?tab=reviews"]').first
    expect(room_link).to_have_attribute("href",f"/admin/classes/{room}?tab=reviews&month=2026-06")
    room_link.click()
    expect(page.locator('main input[name="month"]')).to_have_value("2026-06")
    page.get_by_role("link",name="Nhận xét các lớp").click()
    expect(page.get_by_label("Tháng nhận xét")).to_have_value("2026-06")
    visit("/admin/settings")
    expect(page.get_by_role("heading", name="Email nhắc việc cuối tháng")).to_be_visible()
    draft=page.get_by_label("Tên nút liên hệ")
    draft.fill("Bản nháp liên hệ")
    page.get_by_role("tab", name="Đợt nhắc").click()
    expect(page.get_by_role("heading", name="Đợt nhắc cuối tháng")).to_be_visible()
    with page.expect_response(lambda r: r.url == ORIGIN + "/api/admin/learning/emails"
                              and r.request.method == "POST") as preview:
        page.get_by_role("button", name="Xem trước đợt nhắc").click()
    assert preview.value.ok, preview.value.status
    expect(page.get_by_role("heading", name="Gia sư nhận nhắc công việc cuối tháng")).to_be_visible()
    expect(page.get_by_role("button", name="Xử lý thư đang chờ")).to_be_disabled()
    page.get_by_role("tab", name="Nhật ký").click()
    expect(page.get_by_role("heading", name="Nhật ký email")).to_be_visible()
    page.get_by_role("tab", name="Cấu hình").click()
    expect(draft).to_have_value("Bản nháp liên hệ")
    expect(page.get_by_role("heading", name="Liên hệ trung tâm")).to_be_visible()
    expect(page.get_by_text("Nhận xét theo lớp", exact=True)).to_have_count(0)
    for px in (320, 390, 1360):
        width(px)
    with page.expect_response("**/api/local/oj-access") as access:
        visit("/admin/classes/"+room+"?tab=oj")
    assert access.value.ok, access.value.status
    assert any(row["owner"] == room for row in access.value.json()["rows"])
    expect(page.locator("main").first).to_contain_text("Học sinh có quyền")
    expect(page.locator('a[href="/admin/oj/studio"]')).to_have_count(0)
    expect(page.get_by_role("button",name="Đồng bộ tất cả lớp")).to_be_visible()
    page.get_by_role("button",name="Đồng bộ tất cả lớp").click()
    expect(page.get_by_role("dialog")).to_contain_text("mọi lớp")
    page.get_by_role("dialog").get_by_role("button",name="Hủy").click()
    visit("/admin/classes/"+room+"?tab=attendance")
    expect(page.locator('nav[aria-label="Mục chính"] button[aria-pressed=true]')).to_have_text("Buổi học")
    expect(page.get_by_role("group",name="Lọc trạng thái buổi học").get_by_role("button",name="Đã qua")).to_have_attribute("aria-pressed","true")
    page.goto(assign)
    expect(page.locator("#slot")).to_have_value(sid)
    visit("/admin/classes/" + room + "?tab=schedule&session=" + params["session"])
    rankings = page.get_by_role("link", name="Xem trên OJ")
    expect(rankings).to_have_count(len(scores[0]))
    for link in rankings.all():
        url = urlsplit(link.get_attribute("href"))
        assert url.netloc == "127.0.0.1:19765" and url.path.startswith("/contest/") and url.path.endswith("/ranking/")
        assert link.get_attribute("target") == "_blank"
    print("PASS settings, attendance tab and direct OJ rankings", flush=True)

    # The live fixture has an unlinked learner. Simulate a ready roster and
    # saved course for click counting, without sending a confirm to the VM.
    confirmed = []
    def ready(route):
        body = route.request.post_data_json
        if body.get("confirm"):
            assert body["op"] == "assign" and body["classId"] == room and body["session"] == sid
            confirmed.append(body["category"])
            return route.fulfill(json={"done":True})
        res = route.fetch()
        data = res.json()
        if body["op"] == "context":
            next(c for c in data["classes"] if c["id"] == room)["course"] = "A1"
        if body["op"] == "assign":
            data["missing"] = []
        route.fulfill(response=res, json=data)

    page.wait_for_load_state("networkidle")
    page.route("**/api/local/assignments", ready)
    for px in (1360, 390, 320):
        visit("/admin/classes/" + room + "?tab=schedule&session=" + sid)
        width(px)
        button("Giao theo lộ trình").click()
        button("Giao theo lộ trình và thiết lập nâng cao").click()
        frame = page.frame_locator('iframe[title="Giao bài cho buổi học"]')
        expect(frame.locator("#preview .line")).to_have_count(2)
        width(px)
        frame.locator("#save").click()
        expect(frame.locator("#notice")).to_contain_text("Đã giao 2 contest")
    assert sorted(confirmed) == ["classwork"]*3 + ["homework"]*3
    page.unroute("**/api/local/assignments", ready)
    visit("/admin/oj/assign?room=" + room + "&session=invalid")
    expect(page.locator("#notice")).to_contain_text("không còn khả dụng")
    expect(page.locator("#save")).to_have_count(0)
    print("PASS embedded assignment with ready fixture (simulated confirmation), stale link", flush=True)
    visit("/admin/reports?tab=finance")
    expect(page.locator("main nav button")).to_have_count(5)
    expect(button("Xuất dữ liệu")).to_be_enabled()
    expect(page.locator("main nav").get_by_role("button", name="Tài chính")).to_have_attribute("aria-pressed","true")
    for tab, title, columns in [
        ("Học viên", "Hoạt động CSATOJ", ["Học sinh", "Liên kết", "7 ngày", "30 ngày", "Lượt nộp", "Bài giải được", "BTVN", "Nộp gần nhất", "Chi tiết"]),
        ("Lớp học", "Đồng bộ lớp hiện tại", ["Lớp", "Trạng thái", "Chi tiết"]),
    ]:
        page.locator("main nav").get_by_role("button", name=tab, exact=True).click()
        button(title).click()
        expect(page.get_by_role("table", name=title)).to_be_visible()
        for px in (320, 390, 1360):
            width(px)
        with page.expect_download() as dl:
            button("Xuất dữ liệu").click()
            page.get_by_role("dialog").get_by_role("button",name="Excel",exact=True).click()
            page.get_by_role("dialog").get_by_role("button",name="Tải Excel",exact=True).click()
        book = load_workbook(BytesIO(dl.value.path().read_bytes()))
        assert [cell.value for cell in book[title][1]] == columns
        assert book[title].max_row > 1
    print("PASS report tabs, student and class Excel columns", flush=True)

    def disconnected(route):
        if route.request.post_data_json["op"] == "oj":
            route.fulfill(status=503, json={"error":"QA"})
        else:
            route.continue_()

    page.route("**/api/local/operations", disconnected)
    visit("/admin/dashboard")
    expect(page.locator('main a[href="/admin/oj/access?view=audit"]')).to_contain_text("Chưa kiểm tra được")
    assert not errors, errors
    print("PASS disconnected state")
    browser.close()
