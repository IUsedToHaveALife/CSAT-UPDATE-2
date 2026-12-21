"""Read and denied requests only. Works with the local demo roster."""
from portal_login import login, ORIGIN
def uid(n):return '20000000-0000-4000-8000-%012d'%n
def send(client,n=10,action='read',v=0,payload=None,c=30,origin=ORIGIN):
 return client.post(ORIGIN+'/api/tutor/publication',json=dict(classId=uid(c),studentId=uid(n) if n else None,version=v,action=action,payload=payload),headers={'Origin':origin},timeout=50)

teacher=login('gia-su')
child=login()
for action in ['read','draft','publish','preview','copy']:
 assert send(child,action=action).status_code==403
 assert send(teacher,action=action,origin='https://example.org').status_code==403
assert send(teacher,12).status_code==403
assert send(teacher,10,c=31).status_code==403
assert send(teacher,None,c=35).status_code==403
a=send(teacher,10).json()
assert send(teacher,10,'draft',a['version']+1,[]).status_code==409
assert send(teacher,10,'draft',a['version'],[dict(kind='topic',ref='A03',body={},revision=0,published=True)]).status_code==422
assert send(teacher,10,'copy',a['version'],dict(to=[uid(11),uid(12)],ref=uid(70),revision=1)).status_code in [403,409]
assert send(teacher,10,'copy',a['version'],dict(to=[uid(10)],ref=uid(70),revision=1)).status_code in [403,409]
assert send(teacher,12,c=31).ok
print('PASS parental denial, origin, class membership, stale draft, scope, invalid copy recipients')
