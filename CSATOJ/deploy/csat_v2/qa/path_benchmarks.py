"""Program catalog, directional copy and grade benchmarks on disposable Portal."""
from portal_login import login, ORIGIN
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as w:
    b = w.chromium.launch(channel="msedge")
    page = b.new_page(viewport={"width":1366, "height":768})
    page.set_default_timeout(30000)
    expect.set_options(timeout=18000)
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(ORIGIN+"/") else r.abort())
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

    expect(btn("Xem các buổi")).to_be_visible()
    for role in ["gia-su","phu-huynh"]:
        assert login(role).get(ORIGIN+'/api/admin/program-catalog?program=A1',timeout=20).status_code in [401,403]
    assert admin.get(ORIGIN+'/api/admin/program-catalog?program=AB',timeout=20).status_code == 422
    picker = main.get_by_label('Chương trình của lớp',exact=True)
    for i,(code,total) in enumerate(dict(A1=25,A2=42,B=60,C=71,A1B=85,A2B=102,BC=131).items()):
        main.locator("aside button").nth(i).click()
        expect(picker).to_have_value(code)
        expect(main.get_by_text(str(total)+" buổi mẫu",exact=False)).to_be_visible()
        expect(main.get_by_role('link',name='Xem lớp')).to_have_attribute('href','/admin/classes?program='+code)
    btn('Xem các buổi').click()
    dialog = page.get_by_role('dialog')
    expect(dialog.locator("li")).to_have_count(131)
    expect(dialog.locator("li").nth(60)).to_contain_text("Buổi 1")
    search = dialog.get_by_role("searchbox",name="Tìm buổi mẫu")
    search.fill("71")
    expect(dialog.locator("li")).to_have_count(1)
    search.fill("b2-khoa")
    expect(dialog.locator("li")).to_have_count(60)
    search.fill("999")
    expect(dialog.get_by_role("status")).to_be_visible()
    search.fill("")
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    print("PASS 7 program totals, search, order of BC, filtered links and permissions")

    def unavailable(route):
        route.fulfill(status=503,json={"error":"Thử lại"})
    def incomplete(route):
        route.fulfill(json={"version":2,"modules":["A1"],
                            "lessons":[{"module":"A1","number":1,"classwork":"A1-TL","homework":None}]})
    endpoint = "**/api/admin/program-catalog?program=A1"
    page.route(endpoint,unavailable)
    main.locator("aside button").first.click()
    expect(btn("Thử lại")).to_be_visible()
    page.unroute(endpoint,unavailable)
    page.route(endpoint,incomplete)
    btn("Thử lại").click()
    btn("Xem các buổi").click()
    expect(dialog).to_contain_text("Thiếu BTVN")
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    page.unroute(endpoint,incomplete)
    main.locator("aside button").last.click()
    expect(btn("Xem các buổi")).to_be_visible()
    print("PASS isolated load failure, retry and missing homework")

    tab = btn('Mốc tham khảo theo khối lớp')
    tab.click()
    grades = main.get_by_role('combobox',name='Khối lớp',exact=True)
    for i in range(5):
        grades.select_option(str(i))
        expect(grades).to_have_value(str(i))
    grades.select_option("3")
    select = main.get_by_label("6–11 tháng",exact=False)
    expect(select).to_have_value("1200")
    select.select_option("1000")
    save = btn("Lưu mốc tham khảo")
    expect(save).to_be_enabled()
    grades.select_option("1")
    assert grades.input_value() == "1", "the next change must use the new group immediately"
    main.get_by_label("3–5 tháng",exact=False).select_option("")
    select.select_option("1000")
    expect(main.get_by_role("status").filter(has_text="mốc đã sửa")).to_contain_text("4–5, 8–9")
    btn('Chương trình').click()
    expect(picker).to_have_value('BC')
    tab.click()
    expect(grades).to_have_value("1")
    grades.select_option("3")
    expect(select).to_have_value("1000")
    main.get_by_label("3–5 tháng",exact=False).select_option("")
    main.get_by_label("Dưới 3 tháng",exact=False).select_option("1200")
    expect(save).to_be_disabled()
    expect(select).to_have_attribute("aria-invalid","true")
    btn("Hoàn tác thay đổi").click()
    btn("Hoàn tác").click()
    expect(select).to_have_value("1200")
    expect(save).to_be_disabled()
    print("PASS grade switching, multi-group drafts, tab retention, gaps, validation and undo")

    original = admin.get(ORIGIN+"/api/admin/path-benchmarks", timeout=30).json()
    def conflict(route):
        if route.request.method == 'POST':
            route.fulfill(status=409,json={'error':'Xung đột'})
        else:
            original['revision'] += 1
            original['levels'][0][0] = 800
            route.fulfill(json=original)
    page.route("**/api/admin/path-benchmarks",conflict)
    select.select_option("1000")
    save.click()
    btn("Áp dụng nháp lên bản mới").click()
    expect(select).to_have_value("1000")
    grades.select_option("0")
    expect(main.get_by_label("Dưới 3 tháng",exact=False)).to_have_value("800")
    assert not errors, errors
    print("PASS conflict preserves changes from other groups")
    b.close()
