"""Read-only schedules and quality QA against the isolated local family fixture."""

from pathlib import Path
import re
from datetime import date, timedelta
from playwright.sync_api import sync_playwright, expect

from portal_login import ORIGIN as base


def ticket(name):
    return re.search(
        'name="ticket" value="([^"]+)', Path(".local/" + name + ".html").read_text(encoding="utf8")
    ).group(1)


with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge")
    page = browser.new_page(viewport={"width": 1360, "height": 900})
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    for user, endpoint in [("phu-huynh", "qa-parent"), ("gia-su", "qa-teacher"), ("quan-tri", "qa-admin")]:
        assert (
            page.request.post(base + "/" + endpoint, form={"ticket": ticket(user)}, max_redirects=0).status
            == 303
        )
        url = base + "/api/local/coordination"
        response = page.request.post(url, headers={"Origin": base}, data={"op": "read", "month": "2026-12"})
        # Tutor reads require a class they teach. The parent has no access.
        assert response.status == {"quan-tri":200,"gia-su":409,"phu-huynh":403}[user]
        if user != "phu-huynh":
            room = "20000000-0000-4000-8000-000000000031"
            current = page.request.post(url, headers={"Origin":base}, data={"op":"read","month":"2026-12","room":room})
            assert current.ok and "guests" not in current.json()
            lesson = next(s for s in current.json()["sessions"] if s["room"]==room)
            for kind in ("makeup","join"):
                for op in ("preview","confirm"):
                    body = {"op":op,"month":"2026-12","input":{"kind":kind,"id":lesson["id"],"reason":"QA"},"token":"stale"}
                    assert page.request.post(url,headers={"Origin":base},data=body).status == 409
        assert (
            page.request.post(url, headers={"Origin": "http://other.test"}, data={"op": "read"}).status == 403
        )
    d = response.json()
    day = date.fromisoformat(d["day"])

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def width():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), page.url

    page.add_init_script("localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))")
    for key in ("action", "view"):
        page.goto(base + "/admin/schedule?session=" + lesson["id"] + "&" + key + "=makeup")
        expect(page.get_by_label("Đến ngày", exact=True)).to_be_visible(timeout=30000)
        expect(page).to_have_url(base + "/admin/dashboard?session=" + lesson["id"] + "&" + key + "=makeup#calendar")
        expect(page.locator("dialog[open]")).to_have_count(0)
    page.goto(base + "/admin/schedule")
    expect(page).to_have_url(base + "/admin/dashboard#calendar")
    page.get_by_label("Đến ngày", exact=True).fill((day + timedelta(days=1)).isoformat())
    origin = page.locator("button[draggable=true]:visible").first
    cell = page.locator('[data-day="' + (day + timedelta(days=1)).isoformat() + '"][data-hour="17"]')
    origin.drag_to(cell)
    dialog = page.locator("dialog[open]")
    expect(dialog).to_be_visible()
    expect(dialog.get_by_label("Bắt đầu")).to_have_value("17:00")
    dialog.locator("textarea[name=reason]").fill("Kiểm tra xem trước")
    click("Xem trước")
    expect(dialog).to_contain_text("Không trùng lịch")
    click("Chỉnh lại")
    dialog.get_by_label("Ngày mới").fill((day + timedelta(days=2)).isoformat())
    dialog.get_by_label("Bắt đầu").fill("19:00")
    dialog.get_by_label("Kết thúc").fill("20:30")
    click("Xem trước")
    expect(dialog).to_contain_text("trùng")
    expect(dialog).to_contain_text("Giờ khác chưa có lớp")
    expect(dialog.get_by_role("button", name="Xác nhận")).to_be_disabled()
    click("Đóng")
    for n in [1360, 390, 320]:
        page.set_viewport_size({"width": n, "height": 850})
        for tab in ["Ngày", "Tháng", "Tuần"]:
            click(tab)
            width()
        page.get_by_label("Học sinh", exact=True).select_option(label="Đức Anh")
        expect(page.locator("main")).to_contain_text("Lớp đang học")
        click("Đặt lại")
    expect(page.locator("main")).not_to_contain_text("Cần xếp bù")
    page.goto(base + "/admin/quality")
    for n in [1360, 390, 320]:
        page.set_viewport_size({"width": n, "height": 850})
        for name in ["Học sinh cần lưu ý", "Theo dõi xử lý", "Công việc gia sư"]:
            page.locator("main nav").get_by_role("button", name=re.compile(name)).click()
            width()
    dialog = page.get_by_role("dialog").last
    click("Theo lớp")
    page.locator("main tbody button").first.click()
    click("Xử lý")
    dialog.locator("summary").click()
    expect(dialog).to_contain_text("Sao chép")
    click("Đóng")
    click("Tiêu chí cảnh báo")
    dialog.locator("[name=reason]").fill("Kiểm tra cấu hình")
    click("Xem trước")
    expect(dialog).to_contain_text("Xác nhận")
    click("Chỉnh lại")
    expect(dialog.locator("[name=reason]")).to_have_value("Kiểm tra cấu hình")
    click("Đóng")
    click("Bỏ thay đổi")
    # Isolate the warning UI from the current number of missed submissions on OJ.
    original = next(s for s in d['sessions'] if s['id'].endswith('043'))
    room = original['room']
    ids = [s['id'] for s in d['sessions'] if s['id'].endswith(('043','044','045'))]
    alerts = [dict(d['alerts'][0], key=kind, group='student', type=kind, title=kind,
                   room=room, session=None, student=room[:-3]+'010', evidence=ids)
              for kind in ('noWork','decline')]
    page.route(url, lambda route: route.fulfill(json=dict(d, alerts=alerts)))
    page.goto(base+'/admin/quality?group=student')
    for a in alerts:
        card=page.locator('main article').filter(has_text=a['title'])
        card.get_by_role("button",name="Xem kết quả").click()
        links=dialog.get_by_role('link',name=re.compile('Xem kết quả'))
        expect(links).to_have_count(2)
        for link,lesson in zip(links.all(),[s for s in d['sessions'] if s['id'] in ids and s['room']==room]):
            expect(link).to_have_attribute('href','/admin/classes/'+room+'?tab=schedule&session='+lesson['id'])
        width()
        if a is alerts[0]:
            page.keyboard.press("Escape")
            expect(dialog).not_to_be_visible()
    page.unroute(url)
    links.first.click()
    expect(page).to_have_url(base+'/admin/quality?group=student')
    expect(page.get_by_role('link',name='Xem trên OJ').first).to_be_visible(timeout=20000)
    assert not errors, errors
    browser.close()
    print(
        "PASS role/origin checks, date filters, drag, conflicts, retired controls, quality drilldown, reminders, rules and 1360/390/320"
    )
