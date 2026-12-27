"""Read-only browser checks on the family fixture of the disposable Portal."""

import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

from portal_login import ORIGIN as base


def ticket(name):
    html = Path(".local/" + name + ".html").read_text(encoding="utf8")
    return re.search('name="ticket" value="([^"]+)', html).group(1)


with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 1366, "height": 900})
    page.set_default_timeout(30000)
    expect.set_options(timeout=20000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    for user, endpoint in [("phu-huynh", "qa-parent"), ("gia-su", "qa-teacher"), ("quan-tri", "qa-admin")]:
        assert (
            page.request.post(base + "/" + endpoint, form={"ticket": ticket(user)}, max_redirects=0).status
            == 303
        )
        for path, role in [("teaching", "quan-tri"), ("lesson-history", "gia-su")]:
            url = base + "/api/local/" + path
            payload = {"op": "read"}
            if path == "lesson-history":
                payload.update(room="20000000-0000-4000-8000-000000000031", sid="20000000-0000-4000-8000-000000000046")
            response = page.request.post(url, headers={"Origin": base}, data=payload)
            assert response.status == (200 if user == role else 403), (user, path, response.status)
            if path == "lesson-history" and user == role:
                assert "salary" not in response.text()
            assert (
                page.request.post(url, headers={"Origin": "http://other.test"}, data={"op": "read"}).status
                == 403
            )
    page.goto(base + "/admin/tutors?view=archived")
    expect(page).to_have_url(base + "/admin/tutors")
    expect(page.get_by_text("Đã lưu trữ",exact=True)).to_have_count(0)

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def width():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url

    def tabs(items):
        for n in [1366, 768, 390, 320]:
            page.set_viewport_size({"width": n, "height": 870})
            for item in items:
                if "Tài chính" in items and item in ["Tài chính", "Lịch sử"]:
                    page.get_by_role("navigation", name="Mục chính").get_by_role("button", name=re.compile("^(Thêm|Tài chính|Lịch sử)")).click()
                    page.get_by_role("menuitem", name=item, exact=True).click()
                else:
                    page.locator("main nav").get_by_role("button", name=item, exact=True).last.click()
                expect(page.locator("main nav button[aria-pressed=true]").filter(has_text=item).first).to_be_visible()
                # Some tabs retain an off-screen section for state restoration.
                # Assert against the active rendered section instead of the
                # first DOM section, which may be hidden by the tab panel.
                expect(page.locator("main section:visible").first).to_be_visible()
                width()

    if page.get_by_role("button",name="Từ chối",exact=True).is_visible():
        click("Từ chối")
    for n in [1366,768,390,320]:
        page.set_viewport_size({"width":n,"height":870})
        expect(page.get_by_label("Tìm gia sư")).to_be_visible()
        width()
    page.set_viewport_size({"width":1366,"height":900})
    expect(page.get_by_text("Cấp tài khoản đăng nhập",exact=True)).to_have_count(0)
    expect(page.get_by_role("button",name=re.compile("lưu trữ",re.I))).to_have_count(0)
    click("Thêm gia sư")
    form=page.get_by_role("dialog")
    form.locator('[name="name"]').fill("Gia sư kiểm thử")
    form.locator('[name="email"]').fill("test-tutor@example.test")
    for choice in ("C++", "Python", "Tỉnh", "Quốc gia"):
        form.get_by_role("checkbox", name=choice, exact=True).check()
    click("Xem trước")
    expect(form).to_contain_text("Gia sư kiểm thử")
    expect(form).to_contain_text("C++, Python")
    expect(form).to_contain_text("Tỉnh, Quốc gia")
    click("Chỉnh lại")
    expect(form.locator('[name="email"]')).to_have_value("test-tutor@example.test")
    form.get_by_text("Hồ sơ hiển thị cho phụ huynh",exact=True).click()
    form.get_by_label("Trường THPT",exact=True).select_option(index=1)
    form.get_by_label("Năm vào trường").fill("2020")
    form.get_by_label("Năm kết thúc").fill("2023")
    form.get_by_label("Ngành học").fill("Khoa học máy tính")
    form.get_by_label("Trường đại học").fill("Đại học mẫu")
    form.locator("#tutor-achievements").fill("Giải Nhì")
    form.locator("#tutor-avatar").set_input_files("../CSAT-Learning-Portal/public/images/csat-mark.png")
    for n in [320,390,1366]:
        page.set_viewport_size({"width":n,"height":900})
        expect(form.locator("img")).to_be_visible()
        assert form.evaluate("d=>d.scrollWidth<=d.clientWidth+1")
    click("Xem trước")
    expect(form.locator("article")).to_contain_text("Giải Nhì")
    expect(form.locator("article")).to_contain_text("2020–2023")
    expect(form.locator("article")).to_contain_text("Khoa học máy tính")
    expect(form.locator("article img")).to_be_visible()
    click("Chỉnh lại")
    click("Gỡ ảnh")
    expect(form.locator("img")).to_have_count(0)
    expect(form.locator("#tutor-achievements")).to_have_value("Giải Nhì")
    click("Đóng")
    expect(page.get_by_label("Tìm gia sư")).to_be_visible()
    rows=page.locator("tbody tr")
    tutor_link = page.locator('tbody a[href="/admin/tutors/20000000-0000-4000-8000-000000000020"]')
    tutor_name = tutor_link.inner_text()
    expected=rows.all_text_contents()
    click("Chưa có lớp 1")
    expect(rows).to_have_count(1)
    click("Lớp")
    page.get_by_placeholder("Tìm lớp").fill("nhap mon")
    page.get_by_role("option",name="C++ nhập môn").click()
    expect(page.get_by_text("Đã chọn một lớp.",exact=False)).to_be_visible()
    click("1–2 lớp 1")
    expect(rows).to_contain_text(tutor_name)
    click("Xóa bộ lọc")
    assert rows.all_text_contents()==expected
    click("Nhận lớp")
    page.get_by_role("menuitem",name="Chưa khai báo",exact=False).click()
    click("Xóa bộ lọc")
    click("Thao tác cho "+tutor_name)
    page.get_by_role("menuitem",name="Xem thêm").click()
    expect(page.get_by_role("menuitem",name="Thù lao")).to_be_visible()
    page.get_by_role("menuitem",name="Quay lại").click()
    page.keyboard.press("Escape")
    expect(page.get_by_label("Thao tác cho "+tutor_name)).to_be_focused()
    expect(page.get_by_role("button",name="Phân công",exact=True)).to_have_count(0)
    assert page.locator("thead th").all_text_contents()==["Tên","Liên kết CSATOJ","Liên lạc","Khối lượng dạy","Cần kiểm tra","Thao tác"]
    expect(page.locator('main')).not_to_contain_text("Việc trong 30 ngày")
    click("Thao tác cho "+tutor_name)
    page.get_by_role("menuitem", name="Phân công").click()
    expect(page.locator("dialog")).to_be_visible()
    expect(page.locator("dialog [name=tutor]")).to_have_value("20000000-0000-4000-8000-000000000020")
    click("Đóng")
    expect(page.get_by_label("Thao tác cho "+tutor_name)).to_be_focused()
    click("Xóa bộ lọc")
    click("CSATOJ")
    page.get_by_role("menuitem",name="Đã liên kết",exact=False).click()
    expect(rows).to_contain_text(tutor_name)
    click("Hoạt động")
    page.get_by_role("menuitem",name="Đang hoạt động",exact=False).click()
    expect(rows).to_contain_text(tutor_name)
    click("Xóa bộ lọc")
    page.get_by_text("Lọc nâng cao", exact=True).click()
    for n in [320,390,680,681,720,721,768,960,961,1366]:
        page.set_viewport_size({"width":n,"height":900})
        page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        width()
    slots=page.locator('button[aria-label*="–"][aria-pressed]')
    expect(slots).to_have_count(23)
    slots.first.click()
    slots.last.click()
    page.get_by_role("checkbox",name="C++",exact=True).check()
    page.get_by_role("checkbox",name="Tỉnh",exact=True).check()
    page.get_by_role("checkbox",name="Chỉ hiện gia sư phù hợp").check()
    click("Nhận lớp")
    page.get_by_role("menuitem",name="Tạm ngừng nhận",exact=False).click()
    expect(rows).to_have_count(0)
    click("Nhận lớp")
    page.get_by_role("menuitem",name="Tất cả",exact=False).click()
    click("Đặt lại tiêu chí")
    assert rows.all_text_contents()==expected
    page.get_by_label("Từ ngày",exact=True).fill("2020-01-01")
    expect(page.get_by_text("Chọn ngày bắt đầu từ hôm nay.")).to_be_visible()
    click("Thao tác cho "+tutor_name)
    expect(page.get_by_role("menuitem",name="Phân công")).to_be_disabled()
    page.keyboard.press("Escape")
    click("Xóa bộ lọc")
    search=page.get_by_label("Tìm gia sư")
    search.fill(tutor_name)
    tutor_link.click()
    expect(page.locator("main h1")).to_have_text(tutor_name,timeout=30000)
    page.go_back()
    expect(search).to_have_value(tutor_name,timeout=30000)
    tutor_link.click()
    main = page.locator("main")
    expect(main.get_by_role("heading", name=tutor_name, exact=True)).to_have_count(1,timeout=30000)
    expect(main.get_by_role("navigation", name="Mục chính").get_by_role("button")).to_have_count(5)
    weekly = main.locator('a[href$="?tab=schedule"]')
    weekly_text = weekly.inner_text()
    weekly.click()
    main.get_by_label("Tuần chứa ngày").fill("2031-03-09")
    expect(main.get_by_role("status").filter(has_text="03/03/2031")).to_be_visible()
    click("Tổng quan")
    expect(main.get_by_role("heading", name="Lớp đang phụ trách")).to_be_visible()
    assert weekly.inner_text() == weekly_text
    main.locator('a[href$="task=attendance"]').click()
    expect(main.get_by_role("heading",name="Buổi học theo lớp")).to_be_visible()
    expect(main.get_by_role("columnheader",name="Chưa gắn BTVN")).to_have_count(0)
    page.go_back()
    expect(main.get_by_role("heading",name="Lớp đang phụ trách")).to_be_visible()
    page.go_forward()
    expect(main.get_by_role("heading",name="Buổi học theo lớp")).to_be_visible()
    page.reload()
    expect(main.locator('[aria-current="page"][href$="task=attendance"]')).to_be_visible(timeout=30000)
    click("Tổng quan")
    tabs(
        [
            "Giảng dạy",
            "Lớp phụ trách",
            "Học sinh",
            "Lịch dạy",
            "Chất lượng",
            "Hồ sơ",
            "Thù lao",
            "Lịch sử",
            "Tổng quan",
        ]
    )
    click("Hồ sơ")
    expect(page.get_by_role("heading", name="Thông tin phân công lớp")).to_be_visible()
    expect(page.locator("#tutor-achievements")).to_be_visible(timeout=30000)
    page.get_by_text("Tài khoản đăng nhập",exact=True).click()
    expect(page.get_by_text("Đã liên kết tài khoản",exact=False).first).to_be_visible()
    click("Sửa thông tin liên hệ")
    expect(page.locator("dialog [name=phone]")).to_be_visible()
    expect(page.locator("dialog [name=email]")).to_be_editable()
    page.locator("dialog [name=email]").fill("email-preview@example.test")
    click("Xem trước")
    expect(page.locator("dialog")).to_contain_text("Xác nhận")
    expect(page.locator("dialog")).to_contain_text("email đăng nhập Portal")
    click("Đóng")
    detail = base+"/admin/tutors/20000000-0000-4000-8000-000000000020"
    page.goto(detail+"?tab=unknown")
    expect(main.get_by_role("heading",name="Lớp đang phụ trách")).to_be_visible(timeout=30000)
    for previous in ("tab=account","tab=expertise","view=accounts"):
        page.goto(detail+"?"+previous)
        expect(page.get_by_role("heading", name="Thông tin phân công lớp")).to_be_visible(timeout=30000)
        expect(page.locator("#tutor-achievements")).to_be_visible(timeout=30000)
    page.goto(base + "/admin/classes")
    page.get_by_label("Tìm lớp").fill("duc anh")
    expect(page.locator("tbody tr")).to_have_count(1)
    page.get_by_role("link", name="C++ nhập môn", exact=True).first.click()
    for label in ["Đổi gia sư", "Gia hạn", "Kết thúc lớp"]:
        click(label)
        if label == "Đổi gia sư":
            page.locator("select[name=tutor]").select_option(value="20000000-0000-4000-8000-000000000021")
        page.locator("[name=reason]").fill("Thử xem trước")
        click("Xem trước")
        expect(page.locator("dialog")).to_contain_text("Xác nhận")
        width()
        click("Chỉnh lại")
        click("Đóng")
    tabs(
        [
            "Học sinh",
            "Buổi học",
            "Học tập",
            "Chương trình học",
            "Contest của lớp",
            "Nhận xét",
            "Tài chính",
            "Lịch sử",
            "Tổng quan",
        ]
    )
    page.locator("main section a").first.click()
    expect(page.get_by_role("dialog")).to_contain_text("Sửa lịch")
    expect(page.locator("main")).not_to_contain_text("Đổi gia sư buổi này")
    width()
    page.set_viewport_size({"width": 1366, "height": 900})
    page.get_by_role("button", name="Giao theo lộ trình", exact=True).click()
    page.get_by_text('Giao theo lộ trình và thiết lập nâng cao',exact=True).click()
    frame = page.locator('iframe[title="Giao bài cho buổi học"]')
    expect(frame).to_be_visible()
    link = frame.get_attribute("src").split("&embedded=")[0]
    page.locator('[data-slot="dialog-close"]').last.click()
    expect(frame).to_have_count(0)
    click("Buổi học")
    page.get_by_role("link",name="Buổi 1",exact=True).first.click()
    locked = page.get_by_role("link", name="Điều chỉnh buổi đã chốt")
    reconcile = page.get_by_role("button",name="Điểm danh và đối soát",exact=True)
    expect(locked.or_(reconcile).first).to_be_visible()
    if locked.count():
        expect(page.get_by_role("dialog")).to_contain_text("Đã chốt kỳ")
        expect(reconcile).to_have_count(0)
    else:
        click("Điểm danh và đối soát")
        expect(page.get_by_role("dialog")).to_contain_text("Đức Anh",timeout=15000)
        page.keyboard.press("Escape")
    page.goto(base + link + "&range=1&first=3&last=6")
    expect(page.locator("#mode")).to_have_value("plan")
    expect(page.locator("#first")).to_have_value("3")
    expect(page.locator("#count")).to_have_value("4")
    assert page.locator("#room").input_value() in link
    assert not errors, errors
    browser.close()
    print("PASS teaching roles, filters, previews, grouped tabs on 1366/768/390/320, contest range")
