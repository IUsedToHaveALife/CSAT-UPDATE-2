"""Submit fixed synthetic programs via CSATOJ's normal, CSRF-protected student form."""

import json
import sys
from pathlib import Path
from time import sleep

import requests
from bs4 import BeautifulSoup

origin = 'http://127.0.0.1:19765'
session = requests.Session()
session.trust_env = False


def post(path, **data):
    url = origin + path
    page = session.get(url, timeout=15)
    page.raise_for_status()
    csrf = BeautifulSoup(page.content, 'html.parser').find('input', {'name': 'csrfmiddlewaretoken'})['value']
    response = session.post(url, data=dict(data, csrfmiddlewaretoken=csrf), allow_redirects=False, timeout=20)
    if response.status_code != 302:
        print(
            'Form errors:',
            [e.get_text()[:160] for e in BeautifulSoup(response.content, 'html.parser').select('.errorlist')],
        )
        raise RuntimeError((path, response.status_code))
    return response.headers['Location']


if __name__ == '__main__':
    print(
        post(
            '/accounts/login/',
            username='hocvien_v2',
            password=json.loads(Path('.local/csat-qa.json').read_text())['student'],
            next='/problem/v2qa01',
        )
    )
    for i in range(int(sys.argv[1]), int(sys.argv[2]) + 1):
        source = f'print(max(map(int,input().split()))+{i})' if i % 2 else 'print(0)'
        location = post('/problem/v2qa%02d/submit' % i, language=1, source=source)
        print(i, location, flush=True)
        assert '/submission/' in location
        sleep(1.3)
