"""Read-only browser checks for the local QA family fixture."""

import re
import zipfile
from datetime import date, timedelta
from pathlib import Path

import requests
from playwright.sync_api import sync_playwright, expect

from portal_login import ORIGIN as base
api = base + "/api/local/students"


def ticket(name):
    html = Path(".local/" + name + ".html").read_text(encoding="utf8")
    return re.search('name="ticket" value="([^"]+)', html).group(1)


for name, endpoint in [("gia-su", "qa-teacher"), ("phu-huynh", "qa-parent")]:
    s = requests.Session()
    assert (
        s.post(base + "/" + endpoint, data={"ticket": ticket(name)}, allow_redirects=False).status_code == 303
    )
    assert s.post(api, headers={"Origin": base}, json={"op": "read"}).status_code == 403
    assert s.post(
        base + "/api/local/handoff",
        headers={"Origin": base},
        json={"student": "20000000-0000-4000-8000-000000000010"},
    ).status_code == (200 if name == "gia-su" else 403)

with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 1360, "height": 900})
    page.set_default_timeout(30000)
    expect.set_options(timeout=15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.request.post(base + "/qa-admin", form={"ticket": ticket("quan-tri")}, max_redirects=0)
    assert page.request.post(api, headers={"Origin": "http://other.test"}, data={"op": "read"}).status == 403
    page.goto(base + "/admin/students?view=archived&page=1")

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    click("Từ chối")
    expect(page.get_by_label("Tìm học sinh")).to_be_visible()
    expect(page.get_by_text("Đã lưu trữ", exact=True)).to_have_count(0)
    counts = []
    for label in ["Tất cả", "Đang học", "Đã nghỉ", "Tạm dừng", "Hoàn thành"]:
        card = page.get_by_role("button", name=re.compile("^" + label + r"\s*\d+$"))
        counts.append(int(card.locator("strong").inner_text()))
        card.click()
        expect(card).to_have_attribute("aria-pressed", "true")
        expect(page.locator("tbody tr")).to_have_count(min(30, counts[-1]))
    assert counts[0] == sum(counts[1:])
    click("Xóa bộ lọc")
    page.get_by_label("Tìm học sinh").fill("duc anh")
    expect(page.locator("tbody tr")).to_have_count(1)
    expect(page.locator("tbody")).to_contain_text("Đức Anh")
    click("Xóa bộ lọc")
    expect(page.get_by_role("checkbox")).to_have_count(0)
    click("Lớp")
    search = page.get_by_placeholder("Tìm lớp")
    expect(search).to_be_focused()
    search.fill("khongtimthay")
    expect(page.get_by_text("Không có kết quả phù hợp.")).to_be_visible()
    search.fill("luyen thi")
    page.get_by_role("option", name="Luyện thi chuyên Tin").click()
    expect(page.locator("tbody tr")).to_have_count(2)
    page.locator('button[aria-label="Gia sư"]').click()
    page.get_by_placeholder("Tìm gia sư").fill("tutor a")
    page.get_by_role("option", name="Tutor A").click()
    expect(page.locator("tbody tr")).to_have_count(2)
    click("Xóa bộ lọc")
    click("Chọn nhiều")
    expect(page.get_by_role("button", name="Xuất Excel (0)")).to_be_disabled()
    page.get_by_label("Chọn Minh Anh").check()
    assert page.get_by_label("Chọn tất cả", exact=False).evaluate("e=>e.indeterminate")
    click("Cập nhật chung")
    click("Đóng")
    expect(page.get_by_label("Chọn Minh Anh")).to_be_checked()
    with page.expect_download() as download:
        click("Xuất Excel (1)")
    with zipfile.ZipFile(download.value.path()) as book:
        sheet = book.read("xl/worksheets/sheet1.xml").decode()
        assert "Minh Anh" in sheet and "Đức Anh" not in sheet
    click("Hủy chọn")
    expect(page.get_by_role("checkbox")).to_have_count(0)

    def action(label):
        page.get_by_role("menuitem",name=label,exact=True).click()

    trigger = page.get_by_label("Thao tác cho Minh Anh")
    trigger.click()
    action("Xem thêm")
    expect(page.get_by_role("menuitem",name="Quyền OJ")).to_be_visible()
    action("Quay lại")
    page.keyboard.press("Escape")
    expect(trigger).to_be_focused()
    for op, label in [("pause","Tạm dừng"),("transfer","Chuyển lớp"),("leave","Nghỉ học")]:
        trigger.click()
        action("Lớp học")
        action(label)
        if op == "pause":
            today = date.fromisoformat(page.locator("[name=date]").input_value())
            page.locator("[name=expected]").fill((today + timedelta(days=12)).isoformat())
        if op == "transfer":
            page.locator("[name=target]").select_option(index=1)
        page.locator("[name=reason]").fill("Kiểm tra xem trước")
        click("Xem trước")
        expect(page.locator("dialog")).to_contain_text("buổi tính phí chưa chốt")
        click("Chỉnh lại")
        click("Đóng")
    page.get_by_role("link", name="Minh Anh", exact=True).click()
    nav = page.get_by_role("navigation", name="Hồ sơ học viên")
    tabs = ["Tổng quan", "Lớp học", "Điểm danh", "Nhận xét", "Học phí"]
    expect(nav.get_by_role("button")).to_have_text(tabs)
    profile_url = page.url
    panel = page.locator("main section").first
    expect(panel).not_to_contain_text("BTVN")
    expect(panel).to_contain_text("80%")
    expect(panel).to_contain_text("1 buổi")
    expect(panel).to_contain_text("0 đ")
    expect(page.locator("#history")).to_have_js_property("open", False)
    trigger.click()
    action("Sửa hồ sơ")
    expect(page.locator("dialog")).to_contain_text("⋯ → Lớp học")
    expect(page.locator("dialog [name=status]")).to_have_count(0)
    click("Đóng")

    def show(tab):
        button = nav.get_by_role("button", name=tab, exact=True)
        button.click()
        expect(button).to_have_attribute("aria-pressed", "true")

    for width in [1360, 768, 390, 320]:
        page.set_viewport_size({"width": width, "height": 850})
        for tab in tabs[1:] + tabs[:1]:
            show(tab)
            expect(panel).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth") <= width, (width, tab)
            if tab != "Tổng quan":
                link = panel.get_by_role("link", name="Luyện thi chuyên Tin", exact=True).first
                expect(link).to_have_attribute("href", re.compile("^/admin/classes/"))
            if tab == "Điểm danh":
                edits = panel.get_by_role("button", name="Chỉnh sửa", exact=True)
                expect(edits.first).to_be_visible()
                before = page.url
                edits.first.click()
                dialog = page.get_by_role("dialog")
                expect(dialog.get_by_text("Xem trước", exact=True).first).to_be_visible()
                expect(dialog.get_by_role("tab", name="Nhận xét")).to_have_count(0)
                dialog.get_by_role("tab", name="Contest").click()
                expect(dialog.locator('iframe')).to_have_count(0)
                editor = dialog.get_by_role('region',name='Bài tập trên OJ')
                expect(editor.get_by_text('Tạo từ mẫu',exact=True)).to_be_visible(timeout=15000)
                expect(editor.get_by_text('Bài tập về nhà',exact=False)).to_be_visible()
                expect(editor).not_to_contain_text('lớp bổ sung')
                assert page.url == before
                dialog.get_by_role("tab", name="Điểm danh").click()
                page.keyboard.press("Escape")
                expect(dialog).to_have_count(0)
                assert page.url == before
                if width == 1360:
                    reset = panel.get_by_role("button", name="Đặt lại").bounding_box()
                    start = panel.locator("input[type=date]").first.bounding_box()
                    assert abs(reset["y"] - start["y"]) < 1 and reset["height"] == start["height"]
                panel.locator("input[type=month]").fill("2024-02")
                dates = panel.locator("input[type=date]")
                expect(dates.last).to_have_value("2024-02-29")
                click("Đặt lại")
                expect(dates.first).to_have_value("")
                expect(dates.last).to_have_value("")
                expect(panel.locator("input[type=month]")).to_have_value("")
            if tab == "Nhận xét":
                panel.get_by_role("button", name="Xem nhận xét", exact=True).first.click()
                expect(page.get_by_role("dialog").get_by_role("button", name="Sửa nhận xét")).to_be_visible()
                page.keyboard.press("Escape")
                expect(page.get_by_role("dialog")).to_have_count(0)
                expect(panel.locator("table")).to_have_count(0)
                expect(panel.locator("article p").first).to_be_visible()
    expect(page.get_by_role("link", name="Hồ sơ cũ")).to_have_count(0)
    panel.get_by_role("button", name=re.compile("Còn nợ")).click()
    expect(nav.get_by_role("button", name="Học phí")).to_have_attribute("aria-pressed", "true")
    expect(panel.get_by_role("button", name="Đặt lại")).to_be_visible()
    page.get_by_label("Thao tác cho Minh Anh").click()
    action("Xem thêm")
    action("Phụ huynh")
    family_button = page.get_by_role("button", name="Quản lý liên kết phụ huynh")
    expect(family_button).to_be_visible()
    before = page.url
    family_button.click()
    family = page.get_by_role("dialog")
    expect(family).to_contain_text("0912345678")
    expect(family).to_contain_text("Minh Anh")
    assert page.url == before
    page.keyboard.press("Escape")
    expect(family).to_have_count(0)
    expect(family_button).to_be_focused()
    for old_tab in ["history", "parents", "oj"]:
        page.goto(profile_url + "?tab=" + old_tab)
        expect(nav.get_by_role("button", name="Tổng quan")).to_have_attribute("aria-pressed", "true")
        if old_tab == "history":
            expect(page.locator("#history")).to_have_attribute("open", "")
    show("Điểm danh")
    panel.get_by_role("button", name="Lớp", exact=True).click()
    page.get_by_placeholder("Tìm lớp").fill("luyen thi")
    page.get_by_role("option", name="Luyện thi chuyên Tin").click()
    expect(page).to_have_url(re.compile("room="))
    filtered = page.url
    link = panel.get_by_role("link", name="Luyện thi chuyên Tin", exact=True).first
    dest = link.get_attribute("href")
    link.click()
    expect(page).to_have_url(base + dest)
    page.go_back()
    expect(page).to_have_url(filtered)
    expect(panel.get_by_role("link", name="Luyện thi chuyên Tin").first).to_be_visible()
    # Large directory stays in this browser. Intercept every write to the student endpoint.
    sample = page.request.post(api, headers={"Origin":base}, data={"op":"read"}).json()
    people = [dict(sample["list"][0], id=f"p{i}", name=f"Test {i:03d}") for i in range(65)]
    rooms = [dict(sample["classes"][0], id=f"c{i:06d}", tutorId=f"t{i:06d}",
                  name="Lớp Đỏ" if i < 2 else f"Lớp {i}", tutor="Đỗ An" if i < 2 else f"GV {i}")
             for i in range(200)]
    rooms[-1]["name"] = "Tên lớp dài " * 14
    sample.update(list=people, classes=rooms, jobs=[], legacy=[], enrollments=[
        dict(id=str(i), student=p["id"], room=rooms[i]["id"], start=sample["day"])
        for i,p in enumerate(people)
    ])
    writes = []
    def fixture(route):
        payload = route.request.post_data_json
        if payload["op"] == "read":
            route.fulfill(json=sample)
        else:
            writes.append(payload)
            route.fulfill(json={"ok":True})
    page.route(api,fixture)
    page.set_viewport_size({"width":1360, "height":850})
    page.goto(base+"/admin/students")
    rows = page.locator("tbody tr")
    expect(rows).to_have_count(30)
    click("Thêm học viên")
    choice = page.get_by_label("Liên kết phụ huynh", exact=True)
    expect(choice).to_have_value("later")
    choice.select_option("link")
    page.get_by_label("Số điện thoại phụ huynh", exact=True).fill("+84 912 345 678")
    reason = page.get_by_label("Lý do và căn cứ xác minh", exact=True)
    expect(reason).to_be_visible()
    expect(page.get_by_role("button", name="Lưu và liên kết")).to_be_disabled()
    choice.select_option("none")
    expect(reason).to_have_count(0)
    page.get_by_label("Họ tên", exact=True).fill("QA independent")
    click("Lưu")
    expect(page.get_by_role("dialog")).to_have_count(0)
    assert len(writes)==1 and writes[0]["family"]=={"mode":"none"}
    assert not any(k.startswith('parent_') for k in writes[0]["fields"])
    writes.clear()
    click("Lớp")
    page.get_by_placeholder("Tìm lớp").fill("lop do")
    matches = page.get_by_role("option", name=re.compile("Lớp Đỏ"))
    expect(matches).to_have_count(2)
    matches.first.click()
    expect(rows).to_have_count(1)
    expect(rows).to_contain_text("Test 000")
    page.locator('button[aria-label="Gia sư"]').click()
    page.get_by_placeholder("Tìm gia sư").fill("do an")
    page.get_by_role("option",name=re.compile("Đỗ An")).last.click()
    expect(rows).to_have_count(0)
    click("Xóa bộ lọc")
    click("Lớp")
    page.get_by_placeholder("Tìm lớp").fill("lop 43")
    expect(page.get_by_role("option",name="Lớp 43",exact=True)).to_be_visible()
    page.keyboard.press("Enter")
    expect(rows).to_have_count(1)
    expect(rows).to_contain_text("Test 043")
    click("Xóa bộ lọc")
    click("Chọn nhiều")
    page.get_by_label("Chọn tất cả 65 kết quả").check()
    click("Xem thêm")
    click("Xem thêm")
    expect(page.locator("tbody input:checked")).to_have_count(65)
    with page.expect_download() as download:
        click("Xuất Excel (65)")
    with zipfile.ZipFile(download.value.path()) as book:
        sheet = book.read("xl/worksheets/sheet1.xml").decode()
        assert sheet.count("<row ") == 66
        assert all(label in sheet for label in ["Liên kết phụ huynh", "Quyền xem của phụ huynh", "Google của phụ huynh"])
    page.get_by_label("Tìm học sinh").fill("Test 064")
    expect(page.get_by_role("checkbox")).to_have_count(0)
    click("Chọn nhiều")
    page.get_by_label("Chọn Test 064").check()
    click("Cập nhật chung")
    page.locator("dialog input[name=school]").fill("QA")
    click("Lưu")
    expect(page.get_by_text("Đã lưu thay đổi.")).to_be_visible()
    assert len(writes)==1 and writes[0]["op"]=="bulk" and writes[0]["versions"]=={"p64":people[64]["revision"]}
    expect(page.get_by_role("checkbox")).to_have_count(0)
    click("Xóa bộ lọc")
    page.evaluate("document.documentElement.classList.add('dark')")
    for width in [768,390,320]:
        page.set_viewport_size({"width":width,"height":850})
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        page.wait_for_function("document.documentElement.scrollWidth <= innerWidth && scrollY===0", timeout=3000)
        assert page.evaluate("document.documentElement.scrollWidth") <= width
        click("Lớp")
        page.get_by_placeholder("Tìm lớp").fill("ten lop dai")
        option=page.get_by_role("option",name=re.compile("Tên lớp dài"))
        expect(option).to_be_visible()
        assert option.evaluate("el=>el.getBoundingClientRect().right<=innerWidth")
        page.keyboard.press("Escape")
        page.get_by_label("Thao tác cho Test 029").click()
        action("Lớp học")
        expect(page.get_by_role("menuitem",name="Hoàn thành")).to_be_visible()
        assert page.get_by_role("menu").evaluate("el=>el.getBoundingClientRect().right<=innerWidth")
        page.keyboard.press("Escape")
        expect(page.get_by_role("menu")).to_have_count(0)
        expect(page.get_by_label("Thao tác cho Test 029")).to_be_focused()
    # No options, then a single room with an on-hold enrollment.
    page.set_viewport_size({"width":1360,"height":850})
    sample.update(classes=[], enrollments=[])
    page.goto(base+"/admin/students")
    click("Lớp")
    expect(page.get_by_role("option")).to_have_count(1)
    page.keyboard.press("Escape")
    page.get_by_label("Thao tác cho Test 000").click()
    action("Lớp học")
    expect(page.get_by_role("menuitem")).to_have_count(2)
    page.keyboard.press("Escape")
    sample.update(classes=rooms[:1], enrollments=[dict(id="hold",student="p0",room=rooms[0]["id"],
        start=sample["day"],finish=sample["day"],kind="pause",expected="2099-05-01")])
    people[0]["status"]="Tạm dừng"
    page.reload()
    click("Lớp")
    expect(page.get_by_role("option")).to_have_count(2)
    page.get_by_role("option",name="Lớp Đỏ").click()
    expect(rows).to_have_count(1)
    page.get_by_label("Thao tác cho Test 000").click()
    action("Lớp học")
    expect(page.get_by_role("menuitem",name="Học lại")).to_be_visible()
    expect(page.get_by_role("menuitem",name="Chuyển lớp")).to_have_count(0)
    # Browser-only changes. All writes are still intercepted by fixture.
    sid = profile_url.split("/")[-1]
    sample = page.request.post(api, headers={"Origin": base}, data={"op": "read", "student": sid}).json()
    person = next(p for p in sample["list"] if p["id"] == sid)
    person.update(notes="Ghi chú chung", contact="Liên hệ mẫu")
    person["extra"].update(level="", goal="")
    enrollment = sample["enrollments"][0]
    rid = enrollment["room"]
    sample.update(enrollments=[], payments=[], attendance=[], reviews=[], jobs=[], history=[])
    page.goto(profile_url)
    expect(panel).to_contain_text("Chung tài khoản")
    expect(panel.get_by_role("button", name=re.compile("Còn nợ"))).to_contain_text("—")
    show("Lớp học")
    expect(panel).to_contain_text("Chưa có dữ liệu")
    show("Tổng quan")
    expect(panel).to_contain_text("Chưa có chương trình đang học")
    expect(panel).to_contain_text("Chưa có mục tiêu thi công khai")
    trigger.click()
    action("Sửa hồ sơ")
    expect(page.locator("dialog [name=level], dialog [name=goal]")).to_have_count(0)
    click("Lưu")
    expect(page.get_by_text("Đã lưu thay đổi.")).to_be_visible()
    update = writes[-1]
    assert update["student"] == sid and update["revision"] == person["revision"]
    fields = update["fields"]
    assert fields["student_contact"] == person["contact"] and fields["notes"] == person["notes"]
    assert fields["parent_number"] == person["phone"] and "goal" not in fields and "level" not in fields
    person["extra"].update(goal="Thi chuyên Tin", level="Cơ bản")
    review = dict(day="2026-12-10", period="day", room=rid, status="published")
    sample.update(
        enrollments=[
            dict(enrollment, start=None, kind="pause", finish="2026-12-09", day="2026-12-10",
                 expected="2099-01-01", reason="Nghỉ có phép", keep=True),
            dict(enrollment, id="return", start="2099-01-01"),
            dict(enrollment, id="other", room=rooms[0]["id"], start="2026-01-01")
        ],
        payments=[dict(student=sid, room=rid, period="2026-12", amount=50000, balance=30000, status="partial")],
        reviews=[dict(review, summary="", done="Làm tốt", blocker="Cần luyện.", next="Thử lại!"),
                 dict(review, summary="Nhận xét mới.", done="Nhận xét mới", blocker="Ý riêng", status="draft")],
        history=[dict(stamp="2026-12-10", author="Admin", action="Sửa hồ sơ", detail={"level": str(i)})
                 for i in range(7)]
    )
    sample["classes"].append(rooms[0])
    page.reload()
    expect(panel).to_contain_text("Thi chuyên Tin")
    expect(panel).to_contain_text("30.000 đ")
    page.locator("#history summary").focus()
    page.keyboard.press("Enter")
    expect(page.locator("#history article")).to_have_count(5)
    click("Xem thêm")
    expect(page.locator("#history article")).to_have_count(7)
    show("Lớp học")
    expect(panel).to_contain_text("Chưa ghi nhận")
    expect(panel).to_contain_text("Dự kiến 01/01/2099")
    expect(panel).to_contain_text("Tạm dừng từ 10/12/2026")
    panel.locator("details summary").first.click()
    expect(panel.get_by_text("Nghỉ có phép", exact=False)).to_be_visible()
    show("Nhận xét")
    expect(panel.locator("article > p")).to_have_text(["Làm tốt. Cần luyện. Thử lại!", "Nhận xét mới. Ý riêng"])
    expect(panel.locator("details p")).to_have_count(0)
    page.evaluate("document.documentElement.classList.add('dark')")
    page.set_viewport_size({"width": 320, "height": 850})
    for tab in tabs:
        show(tab)
        assert page.evaluate("document.documentElement.scrollWidth") <= 320
    assert not errors, errors
    browser.close()
    print("PASS 200 rooms, 65 students, bulk, menu, role and origin checks, search, Excel, 3 previews and 5 tabs at 1360/768/390/320")
