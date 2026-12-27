"""Read-only browser check of the disposable judge. Intercept the approval request."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = "http://127.0.0.1:19765/api/csat/v2/studio/"
code = "A1-khoa-2026-02-L01-TL"
with sync_playwright() as w:
    browser = w.chromium.launch(channel="msedge")
    page = browser.new_page()
    page.set_default_timeout(25000)
    errors = []
    def on_error(e):
        print("Page error",page.url.split("?")[0],str(e)[:100])
        if page.url.startswith(url):
            errors.append(str(e))
    page.on("pageerror", on_error)
    page.goto(url, wait_until="domcontentloaded")
    user, password = Path(".local/studio-login.txt").read_text(encoding="utf-8-sig").splitlines()
    page.locator('input[name=username]').first.fill(user)
    page.locator('input[name=password]').first.fill(password)
    page.locator('input[name=password]').first.press("Enter")
    page.wait_for_url(url, wait_until="domcontentloaded")
    page.locator("#search").wait_for()
    sent = []
    def capture(route):
        data = route.request.post_data_json
        if data["op"] == "lessonGoals":
            sent.append(data)
            route.fulfill(json=data)
        else:
            route.continue_()
    page.route("**/studio/action/", capture)
    page.goto(url+"?tab=templates&lesson="+code)
    modal = page.locator("#dialog")
    expect(modal).to_be_visible()
    for width in [390,1360]:
        page.set_viewport_size({"width":width,"height":850})
        assert modal.evaluate("e=>e.scrollWidth-e.clientWidth") <= 1
    page.locator("#goalSearch").fill("A02")
    modal.get_by_role("button", name="A02 kiến thức mới").click()
    modal.get_by_role("button", name="A02 ôn tập").click()
    expect(modal.get_by_role("button",name="A02 kiến thức mới")).to_have_attribute("aria-pressed","false")
    page.locator("#goalSearch").fill("A01")
    modal.get_by_role("button",name="A01 kiến thức mới").click()
    modal.get_by_role("button",name="Duyệt kiến thức").click()
    expect(modal).not_to_be_visible()
    assert sent[0]["code"] == code and sent[0]["topics"] == ["A01"] and sent[0]["review"] == ["A02"]
    page.locator("#search").fill(code[:-2]+"VN")
    page.locator("#results").get_by_role("button", name="A01, A02").first.click()
    expect(modal).to_be_visible()
    modal.get_by_role("button",name="Hủy").click()
    page.get_by_role("button",name="Xem buổi chưa duyệt").click()
    expect(page.locator('#kind')).to_have_value('classwork')
    expect(page.locator('#goalFilter')).to_have_value('missing')
    expect(page.locator('#goalCount')).to_contain_text('/198')
    print("PASS goals, deep link, desktop/mobile and paired homework")
    assert not errors, errors
    browser.close()
