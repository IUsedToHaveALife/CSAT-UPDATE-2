"""Only run on the disposable family fixture. Restart it after configuring class 31."""
from portal_login import login, ORIGIN
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as w:
    b = w.chromium.launch(channel="msedge")
    page = b.new_page(viewport={"width":1366, "height":768})
    page.set_default_timeout(30000)
    expect.set_options(timeout=18000)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith((ORIGIN+"/","http://127.0.0.1:53678/")) else r.abort())
    page.route_web_socket('**/_next/webpack-hmr*', lambda socket: None)
    page.add_init_script("""localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))""")
    admin = login("quan-tri")
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in admin.cookies])
    errors = []
    page.on("pageerror",lambda e:errors.append(str(e)[:150]))
    def btn(name):
        return page.get_by_role("button",name=name,exact=True)
    page.goto(ORIGIN+"/admin/programs",wait_until="domcontentloaded",timeout=60000)
    main = page.locator('main').last

    assert admin.get(ORIGIN + "/qa-profile-check", timeout=10).json() == {"disposable": True}
    settings = ORIGIN + "/api/local/class-settings"
    def post(session, action, **data):
        return session.post(settings, headers={"Origin": ORIGIN}, json=dict(action=action, **data), timeout=20)
    def current():
        return next(r for r in post(admin, "directions").json()["items"] if r["code"] == "A1")
    first = current()
    assert not first["description"], "Use a clean disposable fixture"
    for role in ["phu-huynh","gia-su"]:
        assert post(login(role),"direction",**first).status_code == 403
    assert post(admin,"direction",code="A1",description="x"*4001, revision=first["revision"]).status_code == 422

    room = "20000000-0000-4000-8000-000000000031"
    page.goto(ORIGIN+"/admin/classes/"+room+"?tab=program",wait_until="domcontentloaded")
    editor = page.locator("#program-editor")
    editor.get_by_role("button",name="Xác nhận chương trình").click()
    editor.get_by_label("Loại lớp").select_option(label="Kèm riêng")
    editor.get_by_label("Chương trình học").select_option("A1")
    editor.get_by_label("Lý do thay đổi").fill("Kiểm thử định hướng trên lớp mẫu")
    editor.get_by_role("checkbox").check()
    editor.get_by_role("button",name="Lưu thay đổi",exact=True).click()
    expect(editor.get_by_role("button",name="Sửa chương trình")).to_be_visible()
    page.goto(ORIGIN+"/admin/programs",wait_until="domcontentloaded")
    family = b.new_page()
    family.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login("phu-huynh").cookies])
    def parent(n):
        family.goto(ORIGIN+"/parents?student="+room[:-2]+n,wait_until="domcontentloaded",timeout=60000)
        expect(family.locator('#insights')).to_be_visible()
        return family.locator("main").last

    btn("Thêm định hướng").click()
    area = page.locator("textarea:visible")
    save = btn("Lưu định hướng")
    area.fill("   ")
    expect(save).to_be_disabled()
    area.fill("a"*4000)
    expect(save).to_be_enabled()
    copy = "Mục tiêu riêng của lớp mẫu A1\nLuyện đọc đề."
    area.fill(copy)
    btn("Xem trước").click()
    btn("Chỉnh lại").click()
    expect(area).to_have_value(copy)
    def offline(route):
        if route.request.post_data_json["action"] == "direction":
            route.fulfill(status=503,json={"error":"Thử lại"})
        else:
            route.continue_()
    page.route("**/api/local/class-settings",offline)
    save.click()
    expect(page.get_by_role("dialog").get_by_role("alert")).to_contain_text("Chưa lưu")
    expect(area).to_have_value(copy)
    page.unroute("**/api/local/class-settings",offline)
    save.dblclick()
    expect(btn("Chỉnh sửa")).to_be_visible()
    assert current()["revision"] == first["revision"]+1
    expect(parent("12")).to_contain_text("Mục tiêu riêng của lớp mẫu A1")
    expect(parent("10")).not_to_contain_text("Mục tiêu riêng của lớp mẫu A1")
    print("PASS permissions, preview, network error, single save, family isolation")
    btn("Chỉnh sửa").click()
    area.fill("Nội dung sau đối chiếu")
    assert post(admin,"direction",code="A1",description="Bản từ cửa sổ khác",revision=current()["revision"]).ok
    save.click()
    expect(page.get_by_role("dialog")).to_contain_text("Bản từ cửa sổ khác")
    expect(save).to_be_disabled()
    btn("Tiếp tục với bản nháp").click()
    save.click()
    expect(main).to_contain_text("Nội dung sau đối chiếu")
    expect(parent("12")).to_contain_text("Nội dung sau đối chiếu")
    btn("Chỉnh sửa").click()
    btn("Xóa định hướng").click()
    btn("Xóa").click()
    expect(btn("Thêm định hướng")).to_be_visible()
    expect(parent("12")).not_to_contain_text("Nội dung sau đối chiếu")
    assert not current()["description"]
    main.get_by_role("link",name="Xem lớp").click()
    expect(main.get_by_role("combobox",name="Chương trình",exact=True)).to_have_value("A1")
    expect(main).to_contain_text("C++ nhập môn")
    expect(main).not_to_contain_text("Luyện thi chuyên Tin")
    page.go_back()
    expect(btn("Thêm định hướng")).to_be_visible()
    assert not errors, errors
    print("PASS conflict, edit, delete, class filtering and Back")
    b.close()
