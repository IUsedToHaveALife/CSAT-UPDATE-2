"""Read-only routing and logout checks for the local fixture."""
from urllib.parse import urlsplit
import requests
from portal_login import ORIGIN, login

homes = {'phu-huynh':'/parents','gia-su':'/tutor/dashboard','quan-tri':'/admin/dashboard'}
clients = {role:login(role) for role in homes}
for role,home in homes.items():
    anonymous = requests.get(ORIGIN+home, allow_redirects=False, timeout=20)
    assert anonymous.is_redirect and urlsplit(anonymous.headers['Location']).path=='/login'
    session=clients[role]
    for area,path in homes.items():
        response=session.get(ORIGIN+path,allow_redirects=False,timeout=35)
        if area==role:
            assert response.status_code==200,(role,path,response.status_code)
        else:
            assert response.is_redirect and urlsplit(response.headers['Location']).path==home,(role,path)
    if role!='gia-su':
        assert session.get(ORIGIN+'/api/tutor/profile').status_code==403
        assert session.post(ORIGIN+'/api/local/lesson-contests',json={'op':'schedule'},headers={'Origin':ORIGIN}).status_code==403
    if role!='quan-tri':
        for op in ('read','sync','inspect','repair','bind','unlink','checkBatch','applyBatch','secondary','createOrg','preview'):
            assert session.post(ORIGIN+'/api/local/oj-access',json={'op':op},headers={'Origin':ORIGIN}).status_code==403
    if role!='phu-huynh':
        assert session.get(ORIGIN+'/api/parents/family').status_code==403
    print('PASS', role, home, 'and role boundaries')

for role,session in clients.items():
    route='/api/parents/logout' if role=='phu-huynh' else '/api/auth/signout'
    result=session.post(ORIGIN+route,headers={'Origin':ORIGIN},allow_redirects=False)
    assert result.status_code in (200,303)
    response=session.get(ORIGIN+homes[role],allow_redirects=False)
    assert response.is_redirect and urlsplit(response.headers['Location']).path=='/login'
print('PASS logout on all three portals')
