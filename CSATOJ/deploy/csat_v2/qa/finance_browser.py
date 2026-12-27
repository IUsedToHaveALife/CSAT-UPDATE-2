"""Regression checks for Finance navigation, selections and XLSX. No financial writes."""
import sys
from io import BytesIO
from pathlib import Path

from openpyxl import load_workbook
from playwright.sync_api import expect, sync_playwright
from portal_login import ORIGIN, login

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
billing = ORIGIN + "/admin/billing"
day = "2026-06-01"


def invoice(i):
    return dict(id=str(i), code=f"HP{i:012d}", name="Nguyễn Văn An" if i in (1, 201) else f"Học viên {i}",
                room=f"A{i}", roomId=f"r{i}",
                period="Tháng 6", family=str(i), student=str(i), balance=100000,
                amount=100000, paid=0, events=[], reminders=[], version="1")


data = dict(invoices=[invoice(i) for i in range(202)], day=day, refs=[], salaries=[])
data["invoices"][-1].update(balance=0, paid=100000)
payments = [dict(payment_id=str(i), students={"name": f"HSQA{i}"}, classes={"name": "A"},
                 amount=100000, adjustment_amount=0 if i else 0.5, balance=0 if i else 100000.5) for i in range(21)]
stats = dict(payments=payments, studentInvoicePreview=[], tutorSalaryDetail=[], totalStudentTuition=2100000.5)
writes = []


def intercept(route):
    body = route.request.post_data_json
    if body.get("action") == "read" and body["op"] == "funds":
        return route.fulfill(json=data)
    if body.get("action") in ("reports", "read"):
        return route.continue_()
    writes.append(body["op"])
    route.abort()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page(viewport={"width": 1366, "height": 768})
    p.set_default_timeout(45000)
    expect.set_options(timeout=25000)
    p.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in login("quan-tri").cookies])
    p.route_web_socket("**/_next/webpack-hmr*", lambda socket: None)
    p.route(ORIGIN + "/api/local/operations", intercept)
    p.route("**/api/admin/billing/stats?*", lambda route: route.fulfill(json=stats))
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def button(name):
        return p.get_by_role("button", name=name, exact=True).first

    def link(name):
        return p.get_by_role("link", name=name, exact=True).first

    def visit(url):
        p.goto(url, wait_until="domcontentloaded")

    visit(billing)
    button("Từ chối").click()
    link("Tài chính").click()
    link("Báo cáo").hover()
    link("Báo cáo tài chính").click()
    p.wait_for_url(ORIGIN + "/admin/reports?tab=finance")
    link("Báo cáo").click()
    p.wait_for_url(ORIGIN + "/admin/reports")
    link("Tài chính").hover()
    link("Lương gia sư").click()
    p.wait_for_url(billing + "?view=salary")
    link("Tài chính").click()
    p.wait_for_url(billing)
    p.mouse.move(50, 280)
    draft = {"Tên kỳ": "QA kỳ thử", "Từ ngày": day, "Đến ngày": "2026-06-15",
             "Hạn đóng học phí (tùy chọn)": "2099-01-01"}
    expect(button("Kiểm tra dữ liệu")).to_be_enabled()
    for k, v in draft.items():
        p.get_by_label(k, exact=True).fill(v)
    for view in ("fees", "salary", "journal"):
        p.locator(f'main a[href="/admin/billing?view={view}"]').first.click()
        p.wait_for_url(billing + "?view=" + view)
        p.go_back(wait_until="domcontentloaded")
        p.wait_for_url(billing)
        p.wait_for_timeout(650)
        expect(button("Kiểm tra dữ liệu")).to_be_enabled()
        for k, v in draft.items():
            expect(p.get_by_label(k, exact=True)).to_have_value(v)
    p.locator('main a[href="/admin/billing?view=fees"]').first.click()
    p.locator("main").get_by_role("link", name="Chốt kỳ", exact=True).click()
    expect(button("Kiểm tra dữ liệu")).to_be_enabled()
    for k, v in draft.items():
        expect(p.get_by_label(k, exact=True)).to_have_value(v)
    print("PASS desktop menu, 3 quick links, return link and draft")

    visit(billing + "?view=history&period=Th%C3%A1ng%206")
    expect(p.get_by_text("HSQA0", exact=True)).to_be_visible()
    for width in (1366, 390, 320):
        p.set_viewport_size(dict(width=width, height=768 if width == 1366 else 844))
        p.wait_for_timeout(450)
        assert p.locator('tbody tr').first.bounding_box()["y"] < p.viewport_size["height"]
        assert p.locator('table').evaluate('t => t.scrollWidth <= t.parentElement.clientWidth + 1')
        for name in ("Xuất Excel", "Lọc chưa thu"):
            box = button(name).bounding_box()
            assert 0 <= box["x"] and box["x"] + box["width"] <= width, box
        p.screenshot(path=out / f"history-{width}.png")
    button("Sau").click()
    expect(p.get_by_text("HSQA20", exact=True)).to_be_visible()
    button("Lọc chưa thu").click()
    expect(p.locator("tbody tr")).to_have_count(1)
    expect(button("Sau")).to_have_count(0)
    expect(p.locator("tbody")).to_contain_text("100.000,5")
    with p.expect_download() as dl:
        button("Xuất Excel").click()
    sheet = load_workbook(BytesIO(dl.value.path().read_bytes())).active
    assert sheet.max_row == 2 and sheet["A2"].value == "HSQA0"
    button("Chỉ chưa thu").click()
    expect(p.locator("tbody tr")).to_have_count(20)
    print("PASS history widths, pages and filtered XLSX")

    for width in (390, 320):
        p.set_viewport_size(dict(width=width, height=844))
        for view, name in [("history", "Lịch sử tài chính"), ("salary", "Lương gia sư"),
                           ("fees", "Học phí & công nợ")]:
            visit(billing + "?view=" + view)
            p.wait_for_load_state("load")
            expect(button("Tải lại") if view != "history" else p.get_by_label("Mục lịch sử", exact=True)).to_be_visible()
            p.wait_for_timeout(900)
            button("Mở menu").click()
            expect(link(name)).to_have_attribute("aria-current", "page")
            expect(p.locator('#csat-mobile-navigation a[aria-current="page"]')).to_have_count(1)
            if view == "salary":
                p.wait_for_timeout(350)
                p.screenshot(path=out / f"menu-{width}.png")
            p.keyboard.press("Escape")
    p.set_viewport_size(dict(width=1366, height=768))
    search = p.get_by_role("searchbox", name="Tìm kiếm")
    search.fill("nguyen van an")
    expect(p.locator("article")).to_have_count(2)
    p.get_by_label("Tất cả lớp").select_option("r1")
    expect(p.locator("article")).to_have_count(1)
    button("Chi tiết").click()
    p.locator("main").get_by_role("link", name="Lương gia sư").click()
    expect(search).to_have_value("")
    p.locator("main").get_by_role("link", name="Học phí & công nợ").click()
    expect(search).to_have_value("nguyen van an")
    expect(button("Thu gọn")).to_be_visible()
    expect(p.get_by_label("Tất cả lớp")).to_have_value("r1")
    assert "nguyen" not in p.url
    button("Đặt lại").click()
    expect(p.locator("article")).to_have_count(30)
    p.locator("article input").first.check()
    p.get_by_label("Tất cả trạng thái").select_option("Đã thu")
    expect(p.locator("article")).to_have_count(1)
    expect(button("Bỏ chọn")).to_have_count(0)
    button("Đặt lại").click()
    p.get_by_label("Chọn 200 dòng đầu").check()
    expect(p.get_by_text("Đã chọn 200", exact=False)).to_be_visible()
    while button("Xem thêm").count():
        button("Xem thêm").click()
    expect(p.locator("article input:checked")).to_have_count(200)
    expect(p.locator("article input").nth(200)).to_be_disabled()
    button("Nhắc học phí").click()
    dlg = p.locator("dialog[open]")
    expect(dlg.get_by_role("checkbox")).to_have_count(200)
    p.keyboard.press("Escape")
    button("Bỏ chọn").click()
    print("PASS mobile navigation, 201 unpaid rows, 200 reminders")
    data["invoices"] = [data["invoices"][i] for i in (1, 2, 3, 4, 201)]
    data["invoices"][2].update(balance=100000.50, amount=100000.50)
    data["invoices"][3].update(family="2")
    button("Tải lại").click()
    expect(p.locator("article")).to_have_count(5)
    button("Nhập sao kê").click()
    csv = ("\ufeffNgày giao dịch,Mã giao dịch,Số tiền,Nội dung\n"
           f"{day},QA01,100000,Nguyen Van An HP00000000001\n"
           f"{day},QA02,100000,Nguyen Van An\n"
           f"{day},QA03,100000,HP000000000001")
    dlg.get_by_label("Chọn sao kê").set_input_files(
        dict(name="bank.csv", mimeType="text/csv", buffer=csv.encode()))
    expect(dlg).to_contain_text("3 dòng · 1 khớp")
    button("Chọn các dòng khớp").click()
    for ref, value in [("QA01", ""), ("QA02", ""), ("QA03", "1")]:
        expect(dlg.get_by_label("Hóa đơn " + ref)).to_have_value(value)
    expect(dlg.locator("input:checked")).to_have_count(1)
    p.screenshot(path=out / "statement.png")
    dlg.get_by_label("Hóa đơn QA01").select_option("2")
    expect(dlg).to_contain_text("Ghép thủ công")
    csv = ("\ufeffNgày giao dịch,Mã giao dịch,Số tiền,Nội dung\n"
           f'{day},QA04,"100.000,50",HP000000000003\n'
           f"{day},QA05,200000,HP000000000002 HP000000000004\n"
           f"{day},QA06,200000,HP000000000001 HP000000000002\n"
           f"{day},QA07,100000,Hoc vien 2 HP00000000002\n"
           f"{day},QA08,100000,HP000000000001 HP000000000001")
    dlg.get_by_label("Chọn sao kê").set_input_files(
        dict(name="bank2.csv", mimeType="text/csv", buffer=csv.encode()))
    expect(dlg).to_contain_text("5 dòng · 2 khớp")
    expect(dlg).to_contain_text("Phân bổ trong gia đình · 2 hóa đơn")
    for ref in ("QA06", "QA07", "QA08"):
        expect(dlg.get_by_label("Hóa đơn " + ref)).to_have_value("")
    p.keyboard.press("Escape")
    for sid in ("1","201"):
        visit(billing + "?view=fees&student=" + sid)
        expect(p.locator("article")).to_have_count(1)
        expect(p.locator("article")).to_contain_text(f"HP{int(sid):012d}")
    visit(billing + "?view=fees&student=1&focus=201")
    expect(p.get_by_text("Không có dòng phù hợp.", exact=False)).to_be_visible()
    expect(p.locator("article")).to_have_count(0)
    print("PASS scoped duplicate names, mismatch, retained filters, cleared selection")
    data["invoices"][0].update(due="2026-05-01")
    visit(billing + "?view=fees")
    for w, h in ((1366,768),(390,844),(320,640)):
        p.set_viewport_size(dict(width=w, height=h))
        expect(button("Thu tiền")).to_be_visible()
        p.wait_for_timeout(500)
        box=button("Thu tiền").bounding_box()
        assert box["y"] + box["height"] <= h, (w, box)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        button("Xem tổng hợp").click()
        expect(p.get_by_text("Học phí phải thu", exact=True)).to_be_visible()
        button("Thu gọn tổng hợp").click()
        p.get_by_role("button", name="Quá hạn", exact=False).first.click()
        expect(p.locator("article")).to_have_count(1)
        button("Đặt lại").click()
        if w<900:
            button("Bộ lọc").click()
            p.get_by_label("Tất cả lớp").select_option("r1")
            expect(p.locator("article")).to_have_count(1)
            button("Đặt lại").click()
            button("Bộ lọc").click()
            p.get_by_label("Mục tài chính").select_option(label="Lương gia sư")
            expect(p.get_by_label("Mục tài chính")).to_have_value("/admin/billing?view=salary")
            p.get_by_label("Mục tài chính").select_option(label="Học phí & công nợ")
            expect(p.locator("article")).to_have_count(5)
    print("PASS visible actions, quick status, mobile filters and navigation")
    p.unroute(ORIGIN + "/api/local/operations", intercept)
    p.set_viewport_size(dict(width=1366,height=768))
    res = p.request.post(ORIGIN + "/api/local/operations", headers={"Origin":ORIGIN}, data={"op":"funds","action":"read"})
    assert res.ok
    actual = res.json()["invoices"]
    for bill in [b for b in actual if b["period"]=="Kỳ mẫu"]:
        student, room = bill["student"], bill["roomId"]
        profile = ORIGIN + "/admin/students/" + student + "?tab=fees&room=" + room
        visit(profile)
        link("Quản lý học phí").click()
        expect(p.locator("article")).to_have_count(sum(b["student"]==student and b["roomId"]==room for b in actual))
        expect(p.get_by_label("Tất cả lớp")).to_have_value(room)
        assert "student=" + student in p.url
        p.go_back()
        expect(p).to_have_url(profile)
        p.locator("main tbody").get_by_role("link", name=bill["period"], exact=True).click()
        expect(p.locator("article")).to_have_count(1)
        expect(button("Thu gọn")).to_be_visible()
        expect(p.locator("article")).to_contain_text(bill["code"])
        assert "focus=" + bill["id"] in p.url
    print("PASS P1 profile links, selected class, invoice ID, browser back")
    assert not writes and not errors, (writes, errors)
    print("PASS statement ambiguity, valid code and manual matching")
    browser.close()
