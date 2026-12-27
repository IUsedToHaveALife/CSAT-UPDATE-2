"""Login helpers for isolated Portal QA profiles. Never submit outside loopback."""
from pathlib import Path
import re
import requests

ORIGIN = 'http://127.0.0.1:3126'
PATHS = {'phu-huynh':'/qa-parent', 'gia-su':'/qa-teacher', 'quan-tri':'/qa-admin'}


def login(role='phu-huynh', client=None):
    form = Path('.local', role+'.html').read_text(encoding='utf8')
    if f'action="{ORIGIN}{PATHS[role]}"' not in form:
        raise ValueError('Tệp đăng nhập không thuộc phiên CSAT UPDATE 2.')
    client = client or requests.Session()
    client.trust_env = False
    response = client.post(ORIGIN+PATHS[role], data={'ticket':re.search(r'name="ticket" value="([^"]+)"',form)[1]},
                           allow_redirects=False, timeout=15)
    assert response.status_code == 303
    return client


def parent_page(page):
    client = login()
    page.context.add_cookies([dict(name=c.name, value=c.value, url=ORIGIN, httpOnly=c.name=='qaSession', sameSite='Lax')
                              for c in client.cookies])


if __name__ == '__main__':
    response = login().get(ORIGIN+'/parents?student=20000000-0000-4000-8000-000000000010', timeout=50)
    assert response.ok and 'id="insights"' in response.text
    print('PASS parent portal')
