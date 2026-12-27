"""Check real period switching and multi-page exports using synthetic local data only."""
from copy import deepcopy
from io import BytesIO
from urllib.parse import parse_qs, urlsplit
from pathlib import Path
from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright
from portal_login import ORIGIN, login

admin = login("quan-tri")
assert admin.get(ORIGIN+"/qa-profile-check").json()=={"disposable": True}
url = ORIGIN+"/admin/billing?view=history&period=K%E1%BB%B3%20m%E1%BA%ABu"
api = ORIGIN+"/api/admin/billing/stats"
out = Path(".local/finance-phase3")
out.mkdir(exist_ok=True, parents=True)
data = admin.get(api,params=dict(billingPeriod="Kỳ mẫu")).json()
student, tutor = data["payments"][0], data["tutorSalaryDetail"][0]
payments, salaries = [], []
for i in range(23):
    suffix = "Tú" if i < 22 else "Nam"
    payments.append(dict(student,payment_id=f"{i:012d}",students=dict(name=f"{suffix} {i}"),
                         balance=0 if i==0 else -1000 if i==1 else 100000))
    row = deepcopy(tutor)
    row.update(tutor_id=f"T{i}",name=f"{suffix} {i}" if i>1 else ("Trần Tú" if i else "TRẦN TÚ"))
    salaries.append(row)
data.update(payments=payments,tutorSalaryDetail=salaries)

with sync_playwright() as pw:
    b=pw.chromium.launch(channel="msedge")
    p=b.new_page(viewport=dict(width=1366,height=768))
    expect.set_options(timeout=25000)
    p.set_default_timeout(40000)
    p.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in admin.cookies])
    p.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    p.route_web_socket("**/_next/webpack-hmr*",lambda socket:None)
    main=p.locator("main").last
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))

    def button(name):
        return main.get_by_role("button",name=name,exact=True).first

    def book():
        with p.expect_download() as dl:
            button("Xuất Excel").click()
        return load_workbook(BytesIO(dl.value.path().read_bytes()))

    p.goto(url,wait_until="domcontentloaded")
    expect(main.locator("tbody tr")).to_have_count(2)
    button("Kỳ mẫu").click()
    p.get_by_role("option",name="Legacy").click()
    expect(main).to_contain_text("Kỳ cũ được giữ nguyên")
    assert parse_qs(urlsplit(p.url).query)["period"]==["Legacy"]
    main.locator("summary").first.click()
    expect(main.get_by_role("link",name="Lương gia sư kỳ này →")).to_have_attribute("href","/admin/billing?view=salary&period=Legacy")
    button("Legacy").click()
    p.get_by_role("option",name="Kỳ mẫu").click()
    expect(main).not_to_contain_text("Kỳ cũ được giữ nguyên")
    expect(main.locator("tbody tr")).to_have_count(2)
    print("PASS real periods, legacy warning, summary and period links")
    p.route(api+"?*",lambda route:route.fulfill(json=data))
    def failed(route):
        route.fulfill(status=503,json={"error":"Lỗi đọc kỳ"})
    p.route(api+"?*",failed)
    p.reload(wait_until="domcontentloaded")
    expect(main.get_by_role("alert")).to_contain_text("Lỗi đọc kỳ")
    expect(button("Xuất Excel")).to_be_disabled()
    p.unroute(api+"?*",failed)
    button("Tải lại").click()
    expect(main.locator("tbody tr")).to_have_count(20)
    search=main.get_by_label("Tìm hóa đơn")
    search.fill("HP000000000001")
    expect(main.locator("tbody tr")).to_have_count(1)
    expect(main).to_contain_text("1 dòng · 0 chưa thu · 0 đã thu · 1 cần hoàn")
    expect(main.get_by_role("link",name="Hoàn tiền")).to_have_attribute("href","/admin/billing?view=fees&focus=000000000001")
    search.fill("tu ")
    button("Sau").click()
    expect(main.locator("tbody tr")).to_have_count(2)
    sheet=book().active
    assert sheet.max_row==23 and sheet["A23"].value=="Tú 21" and sheet["F3"].value==-1000
    button("Lọc chưa thu").click()
    expect(button("Sau")).to_have_count(0)
    assert book().active.max_row==21
    search.fill("no results")
    expect(button("Xuất Excel")).to_be_disabled()
    print("PASS reload, refund, accent insensitive student search, unpaid and all-page XLSX")
    button("Lương (23)").click()
    search=main.get_by_label("Tìm bảng lương")
    search.fill("tu")
    button("Sau").click()
    expect(main).to_contain_text("Tú 21")
    pay=book()
    assert len(pay.sheetnames)==23 and pay.active.max_row==23 and pay.active["A23"].value=="Tú 21"
    assert pay.active["C1"].value=="Học phí đã chốt (₫)" and pay.active["E2"].value==130000
    assert len({name.lower() for name in pay.sheetnames})==23
    search.fill("T0")
    expect(button("Sau")).to_have_count(0)
    search.fill("nhap mon")
    main.get_by_role("button",name="TRẦN TÚ",exact=False).first.press("Enter")
    main.get_by_role("button",name="C++ nhập môn").first.press("Enter")
    for w,h in [(1366,768),(390,844),(320,640)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(260)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        lesson = main.get_by_role("button",name="C++ nhập môn").first
        expect(lesson).to_have_attribute("aria-expanded","true")
        expect(lesson).to_contain_text("60.000")
        expect(lesson.locator("..").get_by_text("90.000 ₫",exact=True).first).to_be_visible()
        p.screenshot(path=out/f"lessons-{w}.png",animations="disabled")
    assert not errors,errors
    print("PASS tutor, class, case collisions, all sheets, keyboard and mobile details")
    b.close()
