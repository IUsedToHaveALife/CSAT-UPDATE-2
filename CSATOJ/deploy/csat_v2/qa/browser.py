import json
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

oj = 'http://127.0.0.1:19765'
portal = 'http://127.0.0.1:3116'
action = sys.argv[1]
with sync_playwright() as runner:
    browser = runner.chromium.launch(channel='msedge', headless=True)
    page = browser.new_page(viewport={'width': 1360, 'height': 920})
    page.route(
        '**/*', lambda r: r.continue_() if r.request.url.startswith((oj + '/', portal + '/')) else r.abort()
    )
    page.set_default_timeout(6000)
    page.on(
        'response',
        lambda r: (
            print('HTTP', r.status, r.url[:90]) if r.status >= 400 and '/static/' not in r.url else None
        ),
    )
    if action.startswith('parent'):
        from portal_login import parent_page
        parent_page(page)
        page.goto(portal + '/parents?student=20000000-0000-4000-8000-000000000010&preview=legacy', wait_until='domcontentloaded', timeout=60000)
        expect(page.locator('#roadmap + #reviews')).to_be_attached(timeout=15000)
        expect(page.locator('#insights article').first).to_be_visible(timeout=15000)
        expect(page.get_by_text('Năng lực theo mô hình v2', exact=False)).to_have_count(0)
        page.locator('#insights').scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        page.screenshot(caret='initial', path='outputs/csat-' + action + '.png')
        assert (
            'model_v2' not in page.content()
            and 'grant_revision' not in page.content()
            and 'v2qa24' not in page.content()
        )
        original = page.locator('#insights h3').all_text_contents()
        assert not page.locator('#comparison').count()
        page.goto(portal + '/parents?student=20000000-0000-4000-8000-000000000010&preview=compare', wait_until='domcontentloaded', timeout=60000)
        panel = page.locator('#comparison')
        expect(panel).to_be_visible(timeout=12000)
        expect(panel.locator('.compare-topic')).to_have_count(3)
        columns = panel.locator('.compare-columns > div')
        assert columns.first.locator('.compare-item strong').all_text_contents() == original
        updated = columns.last.locator('.compare-item strong').all_text_contents()
        assert 0 < len(updated) <= 3 and updated != original
        expect(panel).to_contain_text({'parent-before':'12/23', 'parent-wrong':'12/24','parent-correct':'13/24'}[action])
        print(panel.inner_text(), flush=True)
        panel.screenshot(caret='initial', path='outputs/compare-' + action + '.png')
        Path('outputs/compare-' + action + '.json').write_text(json.dumps(dict(
            current=original, updated=updated, topics=panel.locator('.compare-topic').all_inner_texts()
        ), ensure_ascii=False, indent=2),encoding='utf8')
        page.goto(portal + '/parents?student=20000000-0000-4000-8000-000000000010&preview=new', wait_until='domcontentloaded', timeout=60000)
        expect(page.locator('#insights h3')).to_have_text(updated)
        expect(page.locator('#roadmap + #reviews')).to_have_count(1)
        expect(page.locator('.topic-item')).to_have_count(3)
        assert not any(t in page.locator('body').inner_text() for t in ('Năng lực theo mô hình','θ =','Cách đánh giá kiến thức','Theo quy tắc'))
        goals = page.locator('#exam-goals')
        expect(goals.locator('.eg-card')).to_have_count(2)
        scores = [float(v) for v in goals.locator('[data-score]').evaluate_all('els=>els.map(e=>e.dataset.score)')]
        assert 0 < scores[0] < 10 and 0 < scores[1] < 20
        Path('outputs/goals-' + action + '.json').write_text(json.dumps(scores),encoding='utf8')
        page.locator('#attendance .ch-toggle').first.click(timeout=25000)
        homework=page.locator('#attendance .ch-homework')
        expect(homework).to_be_visible(timeout=25000)
        assert 'Kết quả CSATOJ' not in page.inner_text('body')
        assert 'Cuộc thi cá nhân không liên kết' not in page.inner_text('body')
        homework.locator('summary').click()
        expect(homework).to_contain_text({'parent-before':'Còn 1 bài chưa nộp','parent-wrong':'Bài 2, 3 cần sửa','parent-correct':'Bài 2 cần sửa'}[action])
        homework.screenshot(caret='initial',path='outputs/history-'+action+'.png')
        panel = page.locator('#insights + #family-support')
        expect(panel).to_be_visible()
        expect(panel.locator('.family-tip')).to_have_count(1)
        expect(panel.locator('.family-tasks').first).to_contain_text('2/3' if action == 'parent-before' else '3/3')
        if action == 'parent-before':
            expect(panel).to_contain_text('danh sách bài còn thiếu')
        else:
            expect(panel).not_to_contain_text('danh sách bài còn thiếu')
            expect(panel).to_contain_text('Bài nào con muốn sửa trước' if action=='parent-wrong' else 'Ở bài 2, con còn vướng bước nào?')
        expect(page.locator('.parent-active-number')).to_have_text('1',timeout=15000)
        panel.locator('.family-tasks summary').first.click()
        expected = {'parent-before':'Chưa nộp','parent-wrong':'Cần sửa','parent-correct':'Đã hoàn thành'}
        expect(panel.locator('li').last).to_contain_text(expected[action])
        panel.screenshot(caret='initial',path='outputs/family-' + action + '.png')
        if action == 'parent-correct':
            page.locator('.parent-active-number').wait_for()
            expect(page.locator('.parent-active-number')).to_have_text('1',timeout=15000)
            page.locator('#insights').evaluate("e=>window.scrollTo({top:e.offsetTop-125,behavior:'instant'})")
            page.wait_for_timeout(400)
            page.screenshot(caret='initial', path='outputs/preview-knowledge.png')
            page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
            expect(page.locator('.parent-active-number')).to_have_text('1',timeout=15000)
            page.screenshot(caret='initial', path='outputs/preview-new.png')
            top = page.locator('.parent-profile').bounding_box()
            bottom = panel.bounding_box()
            page.screenshot(caret='initial', path='outputs/minh-anh-dong-hanh.png',
                            clip={'x':top['x']-6, 'y':top['y']-5, 'width':top['width']+12,
                                  'height':bottom['y']+bottom['height']-top['y']+14},full_page=True)
            page.set_viewport_size({'width':390,'height':844})
            for mode in ('new','compare'):
                page.goto(portal + '/parents?student=20000000-0000-4000-8000-000000000010&preview=' + mode, wait_until='domcontentloaded', timeout=60000)
                if mode=='compare':expect(page.locator('#comparison')).to_be_visible()
                else:expect(page.locator('#comparison')).to_have_count(0)
                expect(page.locator('.parent-active-number')).to_have_text('1',timeout=15000)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                if mode == 'new':
                    expect(page.locator('#insights + #family-support')).to_be_visible()
                    page.locator('#family-support').screenshot(caret='initial', path='outputs/family-mobile.png')
                page.screenshot(caret='initial', path='outputs/preview-mobile-' + mode + '.png')
    else:
        page.goto(oj + '/accounts/login/?next=/problem/v2qa24', wait_until='domcontentloaded')
        page.locator('input[name=username]').first.fill('hocvien_v2')
        password = page.locator('input[name=password]').first
        password.fill(json.loads(Path('.local/csat-qa.json').read_text())['student'])
        password.press('Enter')
        page.wait_for_url('**/problem/v2qa24', wait_until='domcontentloaded')
        clock = page.locator('#csat-assistance')

        def hidden():
            expect(clock.locator('select')).to_be_enabled()
            assert not clock.locator('button,output').count()
            assert 'Thời gian làm bài' not in page.locator('body').inner_text()

        hidden()
        if action == 'wrong':

            def pulse(kind):
                return lambda r: '/study/' in r.url and ('action=' + kind) in (r.request.post_data or '')

            with page.expect_response(pulse('leave')) as stopped:
                page.evaluate("window.dispatchEvent(new Event('blur'))")
            assert stopped.value.json()['state'] == 'paused'
            with page.expect_response(pulse('start')) as started:
                page.evaluate("window.dispatchEvent(new Event('focus'))")
            assert started.value.json()['state'] == 'running'
        clock.locator('select').select_option('solo')
        page.wait_for_timeout(650)
        if action == 'wrong':
            page.screenshot(caret='initial', path='outputs/csat-student.png')
        page.goto(oj + '/problem/v2qa24/submit', wait_until='domcontentloaded')
        hidden()
        print('Before submit', clock.inner_text(), page.locator('#problem_submit').count())
        if action in ('wrong', 'correct'):
            code = 'print(0)' if action == 'wrong' else 'print(max(map(int,input().split()))+24)'
            page.locator('#problem_submit').evaluate(
                """(form, source)=>{
              const editor=window.ace && document.querySelector('.ace_editor');
              if(editor)window.ace.edit(editor).setValue(source);
              form.elements.source.value=source;
              form.elements.language.value="1";
              form.requestSubmit();
            }""",
                code,
            )
            page.wait_for_url('**/submission/*', wait_until='domcontentloaded', timeout=15000)
            print(page.url)
            for _ in range(12):
                page.wait_for_timeout(1000)
                page.reload(wait_until='domcontentloaded')
                if '/800' in page.locator('body').inner_text():
                    break
            assert '/800' in page.locator('body').inner_text()
            hidden()
            expect(clock.locator('select')).to_have_value('solo')
            assert ('800/800' in page.locator('body').inner_text()) == (action == 'correct')
            print('After:', clock.inner_text())
            page.screenshot(caret='initial', path='outputs/csat-' + action + '.png')
    browser.close()
