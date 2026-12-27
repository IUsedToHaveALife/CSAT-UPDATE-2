"""Read-only checks on the synthetic family fixture."""
from playwright.sync_api import sync_playwright, expect
from portal_login import ORIGIN, login


def uid(n):
    return "20000000-0000-4000-8000-%012d" % n


with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge")
    expect.set_options(timeout=45000)
    for role in ("quan-tri", "gia-su", "phu-huynh"):
        client = login(role)
        page = browser.new_page(viewport={"width": 1360, "height": 900})
        page.set_default_timeout(60000)
        page.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in client.cookies])
        main = page.locator("main").first
        if role in ("quan-tri", "gia-su"):
            for kind in ("class", "student", "session"):
                response = client.post(ORIGIN+"/api/learning", headers={"Origin":ORIGIN},
                    json={"kind":kind, "class_id":uid(30), "publish":False}, timeout=30)
                assert response.status_code == 403
        if role == "quan-tri":
            page.goto(ORIGIN+"/admin/classes/"+uid(31)+"?tab=reviews&month=2026-12")
            expect(main.locator("h1")).to_contain_text("C++ nhập môn")
            expect(main).to_contain_text("Nhận xét và đính chính")
            expect(main.locator("details summary").first).to_be_visible()
            expect(main.locator('nav[aria-label="Nội dung lớp"]')).to_have_count(0)
            expect(main).not_to_contain_text("Phụ huynh sẽ thấy")
            data = client.post(ORIGIN+"/api/local/operations", headers={"Origin": ORIGIN},
                               json={"op":"overview","month":"2026-12"}).json()
            assert all(t["type"]!="content" for t in data["tasks"])
        elif role == "gia-su":
            base = ORIGIN+"/tutor/classes/"+uid(30)
            page.goto(base)
            expect(main.get_by_text("Buổi học", exact=True).first).to_be_visible()
            main.get_by_text("Quản lý lớp và chương trình", exact=True).click()
            expect(main.get_by_role("button", name="Đổi loại lớp")).to_be_visible()
            main.get_by_role("button", name="Thao tác buổi học").first.click()
            menu = page.get_by_role("menu")
            expect(menu.get_by_role("menuitem", name="CSATOJ")).to_be_visible()
            expect(menu.get_by_role("menuitem", name="Nội dung buổi")).to_have_count(0)
            page.keyboard.press("Escape")
            expect(menu).to_be_hidden()
            expect(main.locator('a[href*="section=content"]')).to_have_count(0)
            page.goto(base+"/session/"+uid(44)+"?section=content")
            expect(main.get_by_role("button",name="Điểm danh",exact=True)).to_be_visible()
            expect(main).not_to_contain_text("Nội dung buổi")
            expect(main.get_by_label("Tên nội dung buổi học")).to_have_count(0)
            main.get_by_role("button",name="Điểm danh",exact=True).click()
            expect(main.get_by_role("button",name="Chốt điểm danh và nội dung")).to_be_visible()
        else:
            page.goto(ORIGIN+"/parents?student="+uid(10)+"&month=2026-12")
            expect(page.locator("#roadmap")).to_contain_text("Kiến thức của con")
            expect(page.locator("#reviews")).to_contain_text("Nhận xét của gia sư")
            expect(page.locator("#reviews")).not_to_contain_text("Con đã làm được gì?")
            assert main.inner_text().count("Con còn bỏ sót trường hợp hai số bằng nhau.") == 1
            # AB is a legacy program. Only current program codes have published directions.
            expect(page.locator("#development")).to_have_count(0)
            expect(page.locator('a[href="#development"]')).to_have_count(0)
            notice = page.get_by_role("button", name="Từ chối", exact=True)
            if notice.is_visible():
                notice.click()
            panel = page.locator("#attendance")
            dialog = page.locator(".lesson-dialog")
            buttons = panel.locator(".lesson-open")
            lesson_count = panel.locator("tbody tr").count()
            assert lesson_count > 0
            expect(buttons).to_have_count(lesson_count)
            expect(panel.locator(".ch-toggle")).to_have_count(0)
            lesson = panel.locator('tr:has(.lesson-open[data-contests="3"])').first
            expect(lesson).to_contain_text("Vận dụng điều kiện")
            expect(lesson).to_contain_text("Luyện tập rẽ nhánh")
            expect(lesson).not_to_contain_text("Tìm số lớn hơn")
            lesson.locator("button").click()
            expect(dialog).to_contain_text("Giờ học")
            expect(dialog).to_contain_text("Học phí")
            expect(dialog.locator(".ch-classwork")).to_have_count(2)
            expect(dialog.locator(".ch-homework")).to_have_count(1)
            expect(dialog.locator(".ch-other")).to_have_count(0)
            expect(dialog).not_to_contain_text("chưa công bố")
            dialog.locator(".ch-homework summary").click()
            expect(dialog.locator(".ch-homework summary")).to_contain_text("Hạn ")
            expect(dialog.locator(".ch-homework .ch-body")).to_contain_text("Yêu cầu tối thiểu")
            for width in [1360, 940, 720, 390, 320]:
                page.set_viewport_size({"width":width,"height":800})
                assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
                assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            page.keyboard.press("Escape")
            expect(dialog).to_have_count(0)
            expect(page.locator("#oj .ch-other")).to_have_count(1)
            page.set_viewport_size({"width":1360,"height":940})
            buttons.first.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            buttons.first.click()
            expect(dialog.locator(".ch-card")).to_have_count(0)
            expect(dialog).to_contain_text("Giờ học")
            page.keyboard.press("Escape")
            # Simulate curriculum naming and a homework-only session without editing OJ.
            history = client.get(ORIGIN + "/api/parents/oj", params={
                "student":uid(10), "kind":"contests"
            }, timeout=45).json()
            work = next(c for c in history["items"] if c["category"]=="classwork")
            homework = next(c for c in history["items"] if c["category"]=="homework")
            topic = "Đầu vào Rank B và mô hình vét cạn"
            work["name"] = "B | Buổi 01 | Trên lớp | " + topic
            homework["name"] = "B | Buổi 02 | BTVN | Tìm số lớn hơn"
            homework["sessionId"] = uid(43)
            history["items"] = [work, homework]
            path = "**/api/parents/oj?*kind=contests*"
            page.route(path, lambda route: route.fulfill(json=history))
            refresh = page.locator("#oj button")
            refresh.click()
            expect(panel.locator(".lesson-topic")).to_have_text([topic, "BTVN · Tìm số lớn hơn"])
            panel.locator('.lesson-open[data-contests="1"]').first.click()
            expect(dialog.locator(".ch-name b")).to_have_text(work["name"])
            assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
            page.keyboard.press("Escape")
            page.unroute(path)
            page.route(path, lambda route: route.fulfill(status=503, json={}))
            refresh.click()
            expect(panel).to_contain_text("Chưa tải được kết quả cuộc thi")
            expect(panel.locator(".lesson-topic")).to_have_count(0)
            expect(buttons).to_have_count(lesson_count)
            page.unroute(path)
            panel.locator('select[name="month"]').select_option(value="2026-06")
            panel.get_by_role("button",name="Xem buổi học",exact=True).click()
            expect(panel.locator("h2")).to_contain_text("Tháng 6/")
            expect(panel.locator('.lesson-open:not([data-contests="0"])')).to_have_count(0)
            expect(page.locator("#oj .ch-other")).to_have_count(1)
        for width in [1360,390,320]:
            page.set_viewport_size({"width":width,"height":880})
            page.wait_for_function("document.documentElement.scrollWidth<=innerWidth",timeout=3000)
        print("PASS",role,flush=True)
        page.close()
    browser.close()
