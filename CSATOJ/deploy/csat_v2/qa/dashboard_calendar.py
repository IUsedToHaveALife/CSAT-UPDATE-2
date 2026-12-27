"""Trang chủ Admin trên máy thử UPDATE 2. Không ghi buổi học hay gửi thông báo."""
from datetime import date, timedelta
from time import sleep
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright
from portal_login import ORIGIN, login

admin = login("quan-tri")
api = ORIGIN + "/api/local/"
home = ORIGIN + "/admin/dashboard"
headers = {"Origin": ORIGIN}
data = admin.post(api + "coordination", headers=headers,
                  json={"op": "read", "month": date.today().isoformat()[:7]}).json()
lesson = next(s for s in data["sessions"] if s["id"].endswith("048") and s["status"] == "scheduled")
room = next(c["name"] for c in data["classes"] if c["id"] == lesson["room"])
params = urlencode(dict(room=lesson["room"], tutor=lesson["tutor"], student=lesson["roster"][0],
                        session=lesson["id"], action="move"))
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    p = browser.new_page(viewport={"width": 1366, "height": 768})
    p.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN) for c in admin.cookies])
    p.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    p.route_web_socket("**/_next/webpack-hmr*", lambda socket: None)
    p.set_default_timeout(20000)
    expect.set_options(timeout=15000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    calendar = p.locator("#calendar")
    today = p.locator("#today")
    dialog = p.locator("dialog[open]")
    day = calendar.get_by_label("Đến ngày", exact=True)

    def button(label):
        return p.get_by_role("button", name=label, exact=True)

    def in_view(selector):
        p.wait_for_function("""s=>{
          const y=document.querySelector(s)?.getBoundingClientRect().top;
          return y>=60 && y<innerHeight-80
        }""", arg=selector)

    p.goto(ORIGIN + "/admin/classes", wait_until="domcontentloaded")
    p.locator('a[href="/admin/dashboard#calendar"]').click()
    expect(day).to_be_visible()
    expect(today).to_be_visible()
    in_view("#calendar")
    p.goto(ORIGIN + "/admin/schedule?" + params, wait_until="domcontentloaded")
    expect(p).to_have_url(home + "?" + params + "#calendar")
    expect(dialog.get_by_label("Ngày mới")).to_have_value(lesson["day"])
    p.keyboard.press("Escape")
    for label, key in [("Lớp", "room"), ("Gia sư", "tutor"), ("Học sinh", "roster")]:
        expect(calendar.get_by_label(label, exact=True)).to_have_value(
            lesson[key][0] if key == "roster" else lesson[key])
    expect(button("Tuần")).to_have_attribute("aria-pressed", "true")
    button("Đặt lại").click()
    calendar.get_by_label("Trạng thái").select_option("plan")
    day.fill(lesson["day"])
    button("Ngày").click()
    button("Hiện 24 giờ").click()
    expect(calendar.locator("[data-hour]")).to_have_count(24)
    button("Thu gọn giờ").click()
    button("Tháng").click()
    button("Kỳ sau").click()
    future = day.input_value()
    month = p.get_by_label("Tháng theo dõi")
    different = (date.fromisoformat(data["day"]) - timedelta(days=40)).isoformat()[:7]
    month.fill(different)
    expect(month).to_have_value(different)
    p.get_by_label("Nhóm công việc").select_option("teacher")
    expect(day).to_have_value(future)
    expect(calendar.get_by_label("Trạng thái")).to_have_value("plan")
    expect(button("Tháng")).to_have_attribute("aria-pressed", "true")
    button("Kỳ trước").click()
    expect(month).to_have_value(different)
    button("Hôm nay").click()
    expect(day).to_have_value(data["day"])
    print("PASS class shortcut, old move URL, filters, 24 hours, separate calendar and finance months")

    # Máy thử có thể không có buổi hôm nay. Mô phỏng hai lối vào cùng một buổi có thật.
    def links(route):
        payload = route.request.post_data_json
        if payload["op"] == "oj":
            return route.fulfill(json=dict(changes=0, contests=[dict(
                session=lesson["id"], id=1, name="QA contest", label=room, day=lesson["day"], action="Xem")]))
        response = route.fetch()
        body = response.json()
        body["sessions"] = [dict(lesson, teacher="Gia sư mẫu", name=room, state="Sắp học")]
        route.fulfill(response=response, json=body)

    p.route(api + "operations", links)
    p.goto(home, wait_until="domcontentloaded")
    p.get_by_label("Nhóm công việc").select_option("")
    expect(today).to_contain_text(room)
    p.get_by_role("link", name="Buổi hôm nay").click()
    in_view("#today")
    row = today.locator('a[href*="?session="]')
    for link in (row, row, p.get_by_role("link", name="QA contest")):
        link.focus()
        top = p.evaluate("scrollY")
        link.press("Enter")
        expect(dialog).to_contain_text(room)
        p.keyboard.press("Escape")
        expect(link).to_be_focused()
        expect(p).to_have_url(home + "#today")
        assert abs(p.evaluate("scrollY") - top) <= 2
    row.click()
    dialog.get_by_text("Mở chi tiết buổi học").click()
    expect(p.get_by_role("dialog", name="Chi tiết buổi học")).to_be_visible()
    button("Giao theo lộ trình").click()
    expect(button("Giao theo lộ trình và thiết lập nâng cao")).to_be_visible()
    p.keyboard.press("Escape")
    expect(row).to_be_focused()
    today.locator('a[href="#calendar"]').click()
    in_view("#calendar")
    print("PASS today, contest, inline lesson and assignment, keyboard, scroll and reopen")

    def unavailable(route):
        route.fulfill(status=503, json={"error": "Lỗi kiểm thử"})

    p.unroute(api + "operations")
    p.route(api + "operations", unavailable)
    p.reload(wait_until="domcontentloaded")
    expect(p.locator("main").get_by_role("alert")).to_contain_text("Lỗi kiểm thử")
    expect(day).to_be_visible()
    p.unroute(api + "operations")
    p.route(api + "coordination", unavailable)
    p.reload(wait_until="domcontentloaded")
    expect(calendar.get_by_role("alert")).to_contain_text("Lỗi kiểm thử")
    expect(today).to_be_visible()
    p.unroute(api + "coordination")
    button("Tải lại").click()
    expect(day).to_be_visible()
    button("Tạo mới").click()
    announcement = p.get_by_role("dialog", name="Tạo thông báo mới")
    announcement.locator("textarea").fill("Nội dung thử")
    button("Hủy").click()
    button("Tạo mới").click()
    expect(announcement.locator("textarea")).to_have_value("Nội dung thử")
    p.keyboard.press("Escape")
    print("PASS independent failures, retry, announcement draft")

    # Hai buổi trùng giờ chỉ tồn tại trong phản hồi dành cho trình duyệt.
    def delayed(route):
        assert route.request.post_data_json["op"] == "read"
        sleep(0.5)
        duplicate = dict(lesson, id="qa-overlap")
        route.fulfill(json=dict(data, sessions=[*data["sessions"], duplicate]))

    p.route(api + "coordination", delayed)
    p.evaluate("sessionStorage.setItem('ops:scroll','1')")
    p.reload(wait_until="domcontentloaded")
    expect(today).to_be_visible()
    expect(day).to_be_visible()
    in_view("#calendar")
    day.fill(lesson["day"])
    button("Ngày").click()
    calendar.get_by_label("Trạng thái").select_option("conflict")
    conflicts = calendar.locator('button[data-state="conflict"]:visible')
    expect(conflicts).to_have_count(2)
    for width, height in ((1366, 768), (390, 844), (320, 640)):
        p.set_viewport_size({"width": width, "height": height})
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert conflicts.evaluate_all("(els) => els[0].getBoundingClientRect().bottom <= els[1].getBoundingClientRect().top")
    assert not errors, errors
    browser.close()
    print("PASS delayed calendar, explicit scroll target and overlapping lessons at 1366/390/320")
