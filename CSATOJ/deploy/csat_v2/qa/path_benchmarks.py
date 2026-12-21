"""Check the administrator's editor on the disposable local Portal."""
from portal_login import login, ORIGIN
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as w:
    b=w.chromium.launch(channel="msedge")
    page=b.new_page(viewport={'width':1280,'height':940})
    page.set_default_timeout(60000)
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(ORIGIN) else r.abort())
    page.context.add_cookies([dict(name=c.name,value=c.value,url=ORIGIN) for c in login("quan-tri").cookies])
    with page.expect_response(lambda r:r.url.endswith('/api/admin/learning')) as result:
        page.goto(ORIGIN+"/admin/learning",wait_until="domcontentloaded")
    assert result.value.ok,result.value.status
    page.add_style_tag(content="nextjs-portal{display:none!important}")
    editor=page.locator("details").filter(has_text="Mốc tham khảo theo khối lớp").last
    editor.locator("summary").click()
    expect(editor.locator("select")).to_have_count(7,timeout=30000)
    grades=editor.locator("select").first
    for g in range(5):
        grades.select_option(str(g))
        expect(grades).to_have_value(str(g))
    grades.select_option("3")
    select=editor.get_by_label("6–11 tháng",exact=False).first
    expect(select).to_have_value("1200")
    select.select_option("1000")
    save=editor.get_by_role("button",name="Lưu mốc tham khảo")
    expect(save).to_be_enabled()
    grades.select_option("1")
    grades.select_option("3")
    expect(select).to_have_value("1000")
    print("PASS admin editor, 5 grades and 6 periods, unsaved selection persists")
    b.close()
