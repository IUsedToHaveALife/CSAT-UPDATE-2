"""Preflight for the disposable family fixture after the 25th submission."""
import argparse
from pathlib import Path
import socket
import ssl

from portal_login import ORIGIN, login


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def check(fixture=None):
    if not __debug__:
        raise RuntimeError('Không chạy QA với Python -O.')
    for port in (19222, 19765, 3126, 3118, 53678):
        with socket.create_connection(('127.0.0.1', port), timeout=5):
            pass
    cert = Path('.local/local.crt')
    ctx = ssl.create_default_context(cafile=str(cert))
    with socket.create_connection(('127.0.0.1', 19766), timeout=5) as sock:
        with ctx.wrap_socket(sock, server_hostname='127.0.0.1') as tls:
            require(tls.getpeercert(True) == ssl.PEM_cert_to_DER_cert(cert.read_text()), 'Sai chứng thư OJ')

    admin, tutor, parent = [login(role) for role in ('quan-tri', 'gia-su', 'phu-huynh')]

    def post(client, path, **data):
        return client.post(ORIGIN+'/api/local/'+path, headers={'Origin': ORIGIN},
                           json=data, timeout=45, allow_redirects=False)

    rooms = post(admin, 'assignments', op='context')
    require(rooms.status_code == 200 and len(rooms.json()['classes']) >= 2, 'Thiếu lớp mẫu')
    for client in (parent, tutor):
        require(post(client, 'assignments', op='context').status_code == 403, 'Sai quyền giao bài')
    lessons = post(tutor, 'lesson-contests', op='schedule')
    require(lessons.status_code == 200 and lessons.json()['lessons'], 'Thiếu lịch gia sư')
    profile = ORIGIN+'/parents?student=20000000-0000-4000-8000-000000000010'
    page = parent.get(profile, timeout=55, allow_redirects=False)
    require(page.status_code == 200 and 'id="insights"' in page.text, 'Thiếu hồ sơ phụ huynh')
    summary = parent.get(profile.replace('/parents?', '/api/parents/oj?')+'&kind=summary',
                         timeout=30, allow_redirects=False)
    require(summary.status_code == 200, 'Không đọc được dữ liệu OJ')
    data = summary.json()['data']
    require(data['activity']['total_submissions'] == 25 and data['learning']['learning_total']['solved_count'] == 13,
            'Cần 25 bài nộp và 13 bài AC trong phiên OJ mẫu')
    bills = post(admin, 'operations', op='funds', action='read')
    require(bills.status_code == 200, 'Không tải được sổ học phí')
    count = sum(row['period'] == 'Kỳ mẫu' for row in bills.json()['invoices'])
    require(count in (0, 2), 'Kỳ mẫu chưa đủ hóa đơn')
    actual = 'funds' if count else 'operations'
    if fixture:
        require(actual == fixture, f'Cần fixture {fixture}, đang chạy {actual}')
        gate = admin.get(ORIGIN+'/qa-profile-check', timeout=10, allow_redirects=False)
        require(gate.status_code == 200 and gate.json() == {'disposable': True}, 'Cần Portal -P1 tạm')
    print('PASS Portal, PGlite, TLS, OJ 25/13, 3 roles. Fixture:', actual)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--fixture', choices=('funds', 'operations'))
    check(parser.parse_args().fixture)
