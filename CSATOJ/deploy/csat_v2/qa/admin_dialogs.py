"""Edge smoke test for the UPDATE 2 local admin fixture. No submit of final writes."""

import re
import sys
from pathlib import Path

from playwright.sync_api import Error, sync_playwright
from portal_login import ORIGIN, login

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
pw = sync_playwright().start()
b = pw.chromium.launch(channel="msedge")
mobile = "--mobile" in sys.argv
if mobile:
    sys.argv.remove("--mobile")
size = {"width": 390, "height": 844} if mobile else {"width": 1366, "height": 768}
p = b.new_page(viewport=size, has_touch=mobile, is_mobile=mobile)
p.context.add_cookies(
    [
        {"name": c.name, "value": c.value, "url": ORIGIN}
        for c in login("quan-tri").cookies
    ]
)
p.set_default_timeout(35000)
# Compiling another QA route must not hot-reload a form halfway through input.
p.route_web_socket('**/_next/webpack-hmr*', lambda socket: None)
p.add_init_script(
    """localStorage.setItem('csat.cookie-preferences.v1',JSON.stringify({version:1,seen:true,optional:false}))"""
)


def page(path):
    p.goto(ORIGIN + "/admin" + path, wait_until="domcontentloaded", timeout=45000)
    p.wait_for_timeout(1900)


def click(t):
    p.get_by_role("button", name=t, exact=True).first.click()


def menu(t):
    p.get_by_role("menuitem", name=t, exact=True).first.click()


def info():
    print(
        p.url,
        p.locator(
            "button:visible,[role=tab]:visible,[role=menuitem]:visible,main a:visible,summary:visible"
        ).evaluate_all(
            "els=>[...new Set(els.map(e=>e.ariaLabel||e.title||e.innerText))].slice(0,49)"
        ),
    )


def esc():
    p.keyboard.press("Escape")
    p.wait_for_timeout(380)


errors = []
p.on("pageerror", lambda e: errors.append(str(e)))
d = p.locator("dialog[open], [role=dialog]:visible").last


def capture(key, close=True):
    d.wait_for()
    p.wait_for_timeout(400)
    for w, h in [(390, 844), (320, 640)] if mobile else [(1366, 768), (390, 844)]:
        p.set_viewport_size({"width": w, "height": h})
        p.wait_for_timeout(270)
        dims = d.evaluate("""e=>{
    let r=e.getBoundingClientRect(), a=[e,...e.querySelectorAll('*')];
    return [Math.floor(Math.min(r.left,r.top,innerWidth-r.right,innerHeight-r.bottom)),e.scrollWidth-e.clientWidth,
     ...a.filter(x=>x.scrollHeight>x.clientHeight+2&&/auto|scroll/.test(getComputedStyle(x).overflowY)).map(x=>x.scrollHeight-x.clientHeight)]
  }""")
        print(key, w, dims)
        if dims[0] < -1 or dims[1] > 2:
            errors.append((key, w, dims))
        if (
            w == 1366
            and key
            in (
                "tutor",
                "extend",
                "criteria",
                "org",
                "student",
                "rename",
                "assign",
                "note",
                "move",
                "student-transfer",
            )
            and len(dims) > 2
        ):
            errors.append(("scroll", key, dims))
        controls = d.evaluate(
            """e=>Array.from(e.querySelectorAll('[data-admin-actions] button,[data-slot=dialog-footer] button')).filter(x=>x.offsetHeight).every(x=>{const r=x.getBoundingClientRect();return r.top>=0 && r.bottom<=innerHeight && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})"""
        )
        if not controls:
            errors.append(("controls", key, w))
        if w != 320:
            p.screenshot(path=out / f"{key}-{w}.png", animations="disabled")
        if len(dims) > 2:
            d.evaluate(
                """e=>{for (const x of [e,...e.querySelectorAll('*')]) if(x.scrollHeight>x.clientHeight&&/auto|scroll/.test(getComputedStyle(x).overflowY)) {x.scrollTop=x.scrollHeight;x.scrollTop=0}}"""
            )
    p.set_viewport_size(size)
    if close:
        if d.locator("iframe").count():
            d.locator("[data-slot=dialog-close]").click()
            p.wait_for_timeout(380)
        else:
            esc()


def check(key, fn, close=True):
    try:
        fn()
        capture(key, close)
    except Error as e:
        errors.append(key)
        print("FAIL", key, str(e)[:440])
        info()
        esc()
        esc()


def group(name):
    return len(sys.argv) < 3 or name in sys.argv[2:]


def act(key, t):
    check(key, lambda: click(t))


def first(s):
    p.get_by_role("button", name=re.compile(s)).first.click()


if group("pupils"):
    page("/students")
    act("student", "Thêm học viên")
    for k, t in [
        ("profile", "Sửa hồ sơ"),
        ("note", "Ghi chú"),
        ("enroll", "Thêm vào lớp"),
        ("move", "Chuyển lớp"),
        ("pause", "Tạm dừng"),
        ("leave", "Nghỉ học"),
        ("finish", "Hoàn thành"),
    ]:

        def student(k=k, t=t):
            click("Thao tác cho Minh Anh")
            if k not in ("profile", "note"):
                menu("Lớp học")
            menu(t)

        check(k, student)
if group("profile"):
    page("/students/20000000-0000-4000-8000-000000000010")
    act("family", "Quản lý liên kết phụ huynh")
    check(
        "access",
        lambda: (
            click("hocvien_v2"),
            p.get_by_text("Gỡ liên kết", exact=True).first.wait_for(),
        ),
        False,
    )
    if d.count():
        click("Gỡ liên kết")
        d.get_by_label("Lý do thay đổi").fill("Kiểm tra hộp thoại")
        check(
            "unlink",
            lambda: (
                click("Xác nhận gỡ liên kết"),
                p.get_by_role("dialog").get_by_text("Hủy", exact=True).last.wait_for(),
            ),
        )
        assert d.get_by_label("Lý do thay đổi").input_value() == "Kiểm tra hộp thoại"
        esc()
    click("Điểm danh")
    check("session", lambda: (click("Chỉnh sửa"), p.wait_for_timeout(1500)), False)
    if d.count():
        for k, t in [("tasks", "Contest")]:
            d.get_by_role("tab", name=t).first.click()
            p.wait_for_timeout(800)
            capture(k, False)
        esc()
if group("tutor"):
    page("/tutors")
    check("tutor", lambda: click("Thêm gia sư"), False)
    if mobile:
        toggle = d.locator("[aria-expanded]").filter(has_text="Lịch rảnh").first
        toggle.click()
        d.get_by_text("Bận tất cả", exact=True).click()
        assert d.locator("[aria-pressed=true]").count() == 0
        d.get_by_text("Rảnh ngoài giờ dạy", exact=True).click()
        assert d.locator("[aria-pressed=true]").count() == 23
        toggle.click()
    d.locator("[name=name]").fill("Gia sư mẫu")
    d.locator("[name=email]").fill("sample@example.test")
    d.locator("[name=skills]").first.check()
    check(
        "preview",
        lambda: (click("Xem trước"), d.get_by_text("Chỉnh lại").wait_for()),
        False,
    )
    if d.get_by_text("Chỉnh lại").count():
        click("Chỉnh lại")
        assert d.locator("[name=name]").input_value() == "Gia sư mẫu"
        d.get_by_text("Hồ sơ hiển thị cho phụ huynh", exact=True).click()
        capture("public")
    check("assign", lambda: (click("Thao tác cho Tutor A"), menu("Phân công")))
if group("classes"):
    page("/classes")
    check("class-filters", lambda: click("Bộ lọc"))
    check("class-actions", lambda: (first("^Thao tác cho "), menu("Gia hạn")))
    path = p.locator(
        'a[href^="/admin/classes/"]:not([href$="/new"])'
    ).first.get_attribute("href")
    page(path[6:])
    for k, t in [
        ("transfer", "Đổi gia sư"),
        ("extend", "Gia hạn"),
        ("end", "Kết thúc lớp"),
    ]:
        act(k, t)
    act("rename", "Đổi tên")
    act("rate", "Thay đổi phí trung tâm")
    page(path[6:] + "?tab=oj")
    for k, t in [("contest", "Giao bài cho lớp"), ("other", "Contest khác của lớp")]:
        check(k, lambda t=t: (click(t), p.wait_for_timeout(1300)))
    page(path[6:] + "?tab=schedule")
    check(
        "class-session",
        lambda: (
            p.get_by_role("link", name=re.compile("^Buổi [0-9]")).first.click(),
            p.wait_for_timeout(800),
        ),
    )
if group("roster"):
    page("/classes")
    path = p.locator(
        'a[href^="/admin/classes/"]:not([href$="/new"])'
    ).first.get_attribute("href")
    page(path[6:] + "?tab=students")
    act("student-transfer", "Chuyển lớp")
    act("student-fee", "Sửa phí")
    act("student-stop", "Dừng học")
if group("contact"):
    page("/tutors")
    page(
        p.locator('a[href^="/admin/tutors/"]').first.get_attribute("href")[6:]
        + "?tab=profile"
    )
    act("contact", "Sửa thông tin liên hệ")
    p.get_by_text("Tài khoản đăng nhập", exact=True).last.click()
    act("remove", "Xóa hoàn toàn")
    page("/students")
    click("Chọn nhiều")
    p.locator("main input[type=checkbox]:visible").first.check()
    act("bulk", "Cập nhật chung")
if group("consult"):
    p.route(
        "**/api/admin/consultations?*",
        lambda r: r.fulfill(
            json={
                "data": [
                    {
                        "request_id": "qa",
                        "data": {
                            "name": "Phụ huynh mẫu",
                            "course": "B",
                            "phone": "0912345678",
                            "message": "Tư vấn lớp học lập trình.",
                        },
                        "created_at": "2026-12-24T10:00:00Z",
                        "status": "new",
                        "revision": 1,
                        "consultation_status_history": [],
                    }
                ],
                "total": 1,
                "newCount": 1,
                "contactedCount": 0,
                "completedCount": 0,
            }
        ),
    )
    page("/consultations")
    act("consult", "Xem đơn của Phụ huynh mẫu")
if group("tools"):
    for path, items in [
        ("/quality", [("criteria", "Tiêu chí cảnh báo"), ("handle", "Xử lý")]),
        ("/dashboard", [("news", "Tạo mới")]),
        (
            "/billing?view=fees",
            [
                ("receipt", "Thu tiền"),
                ("remind", "Nhắc học phí"),
                ("bank", "Nhập sao kê"),
            ],
        ),
    ]:
        page(path)
        for k, t in items:
            act(k, t)
        if path == "/quality":
            click("Theo lớp")
            p.locator("main tbody button").first.click()
            click("Trở về bộ lọc trước")
            click("Theo lớp")
            p.locator("main article").first.locator("a,button").first.click()
            capture("quality-evidence")
if group("calendar"):
    page("/dashboard#calendar")
    context = p.request.post(ORIGIN + "/api/local/assignments", headers={"Origin": ORIGIN}, data={"op": "context"})
    assert context.ok
    upcoming = next(s for s in context.json()["sessions"] if s["id"].endswith("048") and s["status"] == "scheduled")
    p.get_by_label("Đến ngày", exact=True).fill(upcoming["day"])
    for width in (320, 390, 1366):
        p.set_viewport_size({"width": width, "height": 768})
        first("Sắp học")
        p.get_by_text("Mở chi tiết buổi học", exact=True).click()
        d.get_by_text("Lịch sử chỉnh sửa", exact=True).wait_for()
        assert p.url == ORIGIN + "/admin/dashboard#calendar"
        assert d.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        esc()
    p.set_viewport_size(size)
    check("calendar", lambda: first("Sắp học"), False)
    if d.count():
        check("reschedule", lambda: click("Đổi lịch"), False)
        if d.count():
            click("Quay lại")
            act("cancel", "Hủy buổi")
if group("ledger"):
    day = "2026-12-24"
    base = {"id": "bill", "name": "Học viên mẫu", "period": "12/2026", "room": "Lớp A"}
    a = dict(**base, owner="s", balance=-50000, salary=False)
    mark = {"status": "attended", "absence": None, "fee": 100000}
    item = dict(
        **base,
        **mark,
        original=mark,
        sid="s1",
        roomid="r",
        teacher="Gia sư mẫu",
        day=day,
        time="18:00",
        bill="bill",
        salary="sal",
        amount=100000,
        charge=True,
        last="original",
    )
    event = dict(
        **base,
        type="receipt",
        account="bill",
        stamp=day + "T10:30:00Z",
        date=day,
        day=day,
        admin="Admin",
        reason="Đã nhận",
        canUndo=True,
        delta=100000,
    )
    book = {
        "day": day,
        "accounts": [a, dict(a, id="b2", balance=50000, period="01/2027")],
        "items": [item],
        "log": [event],
    }
    salary = {
        "id": "sal",
        "pid": "p",
        "name": "Gia sư mẫu",
        "period": "12/2026",
        "tutor": "t",
        "amount": 100000,
        "balance": 100000,
        "paid": 0,
        "events": [],
        "version": "1",
        "bank": None,
        "lessons": [
            {
                "id": "s1",
                "day": day,
                "start": "18:00",
                "room": "Lớp A",
                "tuition": 130000,
                "csat": 30000,
                "net": 100000,
            }
        ],
    }
    funds = {"day": day, "invoices": [], "salaries": [salary], "refs": []}

    def mock(r):
        payload = r.request.post_data_json
        assert payload["action"] == "read", payload
        r.fulfill(json=funds if payload["op"] == "funds" else book)

    p.route("**/api/local/operations", mock)
    page("/billing?view=salary")
    act("pay", "Ghi chi")
    click("Chi tiết")
    act("account", "Thêm tài khoản nhận")
    page("/billing?view=items")
    act("adjust", "Điều chỉnh")
    act("reverse", "Đảo điều chỉnh")
    page("/billing?view=credits")
    act("offset", "Bù trừ")
    page("/billing?view=journal")
    p.locator("main details summary").filter(has_text="Thu học phí").first.click()
    act("undo", "Đảo giao dịch")
    p.unroute("**/api/local/operations")
if group("program"):

    def settings(r):
        if r.request.post_data_json["action"] == "directions":
            r.fulfill(
                json={
                    "items": [
                        {
                            "code": k,
                            "description": "Mô tả chương trình " + k,
                            "revision": 1,
                        }
                        for k in ["A1", "A2"]
                    ]
                }
            )
        else:
            r.abort()

    p.route("**/api/local/class-settings", settings)
    page("/programs")
    act("program-lessons", "Xem các buổi")
    check("program-direction", lambda: click("Chỉnh sửa"), close=False)
    act("delete-direction", "Xóa định hướng")
    area = p.get_by_label(re.compile("Mô tả hiển thị với phụ huynh"))
    area.fill("Bản nháp kiểm tra")
    check("program-preview", lambda: click("Xem trước"), close=False)
    click("Chỉnh lại")
    check("unsaved", lambda: click("Hủy"))
    assert area.input_value() == "Bản nháp kiểm tra"
    click("Hủy")
    d.get_by_role("button", name="Bỏ thay đổi", exact=True).click()
    p.wait_for_timeout(400)
    picker = p.get_by_label("Chương trình của lớp", exact=True)
    if picker.is_visible():
        picker.select_option("A2")
    else:
        p.locator("main aside button").filter(has_text="A2 ·").click()
    p.get_by_text("Mô tả chương trình A2", exact=True).wait_for()
    click("Mốc tham khảo theo khối lớp")
    p.get_by_label("6–11 tháng").select_option("1000")
    act("undo-benchmarks", "Hoàn tác thay đổi")
    p.unroute("**/api/local/class-settings")
if group("org"):
    page("/classes")
    path = p.locator(
        'a[href^="/admin/classes/"]:not([href$="/new"])'
    ).first.get_attribute("href")
    page(path[6:])
    link = p.get_by_role("link", name="Liên kết tổ chức OJ")
    if link.count():
        link.click()
    else:
        # The clean fixture already has an organization. Use the same access dialog.
        page(path[6:] + "?tab=oj")
        p.get_by_role("link", name="Quản lý tổ chức").click()
    d.get_by_role("button",name=re.compile("^(Thay liên kết|Liên kết tổ chức có sẵn)$")).click()
    check("org", lambda: d.get_by_label("Lý do thay đổi").wait_for())
if group("progress"):
    page("/classes")
    path = p.locator(
        'a[href^="/admin/classes/"]:not([href$="/new"])'
    ).first.get_attribute("href")

    # A new fixture may not have an assigned program yet.
    def progress(route):
        assert route.request.post_data_json["p_input"]["action"] == "read"
        route.fulfill(
            json={
                "id": "sample",
                "code": "A2",
                "admin": True,
                "revision": 1,
                "sessions": [],
                "items": [
                    {
                        "key": "sample",
                        "title": "Buổi mẫu",
                        "state": "new",
                        "num": 1,
                        "module": "A",
                        "assigned": [],
                        "sessions": [],
                        "goals": [],
                        "review": [],
                    }
                ],
                "stats": {
                    "n": 1,
                    "d": 0,
                    "percent": 0,
                    "waived": 0,
                    "pending": 0,
                    "missing": 0,
                    "phase": "teach",
                },
            }
        )

    endpoint = "**/rest/v1/rpc/course_progress*"
    p.route(endpoint, progress)
    page(path[6:] + "?tab=program")
    click("Đề nghị bỏ qua")
    capture("reason", False)
    d.get_by_role("button", name="Xác nhận", exact=True).click()
    p.get_by_text("Vui lòng ghi lý do xác nhận.", exact=False).first.wait_for()
    click("Đề nghị bỏ qua")
    d.locator("textarea").fill("Bản nháp lý do")
    esc()
    p.unroute(endpoint)
if group("embedded"):
    page("/oj/assign?room=20000000-0000-4000-8000-000000000030&other=1")
    p.locator("#slot").select_option("other")
    p.locator("#remove0").first.click()
    capture("unlink-contest", False)
    d.get_by_role("button", name="Hủy").click()
    p.locator("#fields:enabled").wait_for()
if group("extra"):
    page("/schedule?view=makeup")
    p.get_by_role("heading", name="Lịch học toàn trung tâm").wait_for()
    assert not p.get_by_text(re.compile("Cần xếp bù|Tạo buổi học bù")).count()
    student = "20000000-0000-4000-8000-000000000010"

    def paused(r):
        assert r.request.post_data_json["op"] == "read"
        data = r.fetch().json()
        e = next(
            e
            for e in data["enrollments"]
            if e["student"] == student and not e["finish"]
        )
        e.update(finish=data["day"], kind="pause", resolved=False)
        data["jobs"] = [
            {
                "id": "job",
                "day": "2027-01-15",
                "student": student,
                "payload": {"kind": "resume", "reason": "Lịch mẫu", "source": e["id"]},
                "error": "",
            }
        ]
        r.fulfill(json=data)

    p.route("**/api/local/students", paused)
    page("/students/" + student)
    act("resume", "Học lại")
    act("cancel-job", "Hủy lịch")
    p.unroute("**/api/local/students")
if group("batch"):
    page("/classes")
    path = p.locator(
        'a[href^="/admin/classes/"]:not([href$="/new"])'
    ).first.get_attribute("href")
    page(path[6:] + "?tab=schedule")
    check(
        "detail",
        lambda: (
            p.get_by_role("link", name=re.compile("^Buổi [0-9]")).first.click(),
            p.wait_for_timeout(700),
        ),
    )
    p.get_by_role("checkbox", name=re.compile("Chọn buổi")).first.check()
    check("batch", lambda: first("Sửa các buổi đã chọn"))
    for key, entry in [
        ("bulk-cancel", "Hủy theo lịch"),
        ("single-cancel", "Hủy lẻ"),
        ("class-move", "Sửa lịch"),
        ("lesson-assign", "Giao bài"),
    ]:
        check(
            key,
            lambda entry=entry: (
                click("Thao tác"),
                menu(entry),
                p.wait_for_timeout(1000),
            ),
        )
    p.locator("summary").filter(has_text="Xếp lịch học").first.click()
    act("batch-create", "Tạo buổi hàng loạt")
    check("fixed", lambda: first("Thiết lập|Chỉnh sửa"), False)
    if d.count():
        if d.locator("input[type=checkbox]").first.is_checked():
            d.locator("input[type=checkbox]").first.uncheck()
        if not d.locator("[data-slot=popover-trigger]").count():
            click("+ Thêm Lịch")
        d.locator("[data-slot=popover-trigger]").first.click()
        p.locator("[data-slot=popover-content] [cmdk-item]").first.click()
        esc()
if group("reports"):
    page("/reports?tab=finance")
    click("Xuất dữ liệu")
    d.get_by_label("Phạm vi").select_option("all")
    capture("report-export", False)
    d.get_by_role("button", name="Hủy", exact=True).click()
    d.wait_for(state="hidden")
if group("parents"):
    page("/parents")
    # Wait for the directory to finish loading before opening the form.
    p.get_by_role("button", name=re.compile("^Chi tiết Phụ huynh")).first.wait_for()
    act("parent", "Thêm phụ huynh")
    check("parent-detail", lambda: first("Chi tiết Phụ huynh"), False)
    for key, title in [
        ("parent-edit", "Sửa thông tin và quyền xem"),
        ("parent-child", "Thêm con"),
        ("identity", "Quản lý đăng nhập"),
    ]:
        click(title)
        if key == "parent-child":
            d.locator("#student-search").focus()
            d.locator("li input[type=checkbox]").first.wait_for()
        capture(key, False)
        d.get_by_role("button", name="Quay lại", exact=True).click()
    esc()
b.close()
pw.stop()
assert not errors, errors
