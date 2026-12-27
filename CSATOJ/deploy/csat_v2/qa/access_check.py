"""Django + MariaDB integration tests. Always roll back all fixture changes."""
from datetime import timedelta
from uuid import uuid4
from django.conf import settings
from django.contrib.auth.models import Group
from django.core.exceptions import PermissionDenied
from django.db import connection, transaction
from django.test.utils import CaptureQueriesContext
from django.test import Client
from django.utils import timezone
from judge.models import Organization, Profile, Contest
from csat_v2.access import manage_access, sweep, TEACHER, issue
from csat_v2.models import AccessLedger, Grant

assert settings.DATABASES['default']['NAME'] == 'csatqa'
now = timezone.now()
cfg=settings.CSAT_V2
for secret, instance in [(cfg['read'],cfg['instance']),(cfg['manage'],'wrong-instance'),('',cfg['instance'])]:
    response=Client().post('/api/csat/v2/connections/access/',data={'op':'status'},content_type='application/json',
        HTTP_X_CSAT_PORTAL_KEY=secret, HTTP_X_CSAT_OJ_INSTANCE=instance,HTTP_HOST='127.0.0.1')
    assert response.status_code==403
print('PASS wrong scope, instance and missing key')
with transaction.atomic():
    ledger = AccessLedger.objects.select_for_update().get(pk=1)
    new_org = dict(op='create_org', label='qa-auto-'+uuid4().hex[:8], name='Lớp tự tạo', requestId=str(uuid4()))
    first = manage_access(new_org, now)['account']
    assert not first['issue'] and Organization.objects.get(pk=first['id']).is_unlisted
    assert manage_access(new_org, now)['account']['id'] == first['id']
    assert manage_access(dict(new_org, requestId=str(uuid4())), now)['conflict']
    assert manage_access(dict(op='preview',kind='class',label=new_org['label']),now)['account']==first
    print('PASS private organization, retry and slug conflict')
    def person(name):
        return Profile.objects.get(user__username=name)
    a, b, s = map(person, ('giasu_a', 'giasu_b', 'hocvien_c'))
    org = Organization.objects.get(slug='qa-cpp')
    group = Group.objects.get(name=TEACHER)
    def row(kind, obj):
        return dict(id=obj.pk, owner=str(uuid4()), kind=kind, active=True, binding=str(uuid4()))
    o, ta, tb, st = row('class', org), row('tutor', a), row('tutor', b), row('student', s)
    def sync(*people):
        return manage_access(dict(op='sync',revision=AccessLedger.objects.get(pk=1).revision, actor='test',
            rows=[o,ta,tb,st], edges=[[o['owner'],p['owner']] for p in people]), timezone.now())
    def admin(p):
        return org.admins.filter(pk=p.pk).exists()
    def member(p):
        return org.members.filter(pk=p.pk).exists()
    def page(client):
        return client.get('/organization/qa-cpp/edit',HTTP_HOST='127.0.0.1').status_code
    def login(person):
        client=Client(raise_request_exception=True)
        client.force_login(person.user)
        return client
    contest=Contest.objects.create(key='privateqa0',name='QA',organization=org,is_visible=True,
        is_organization_private=True,start_time=now,end_time=now+timedelta(hours=1))
    def private(p):
        try:
            Contest.objects.get(pk=contest.pk).access_check(p.user)
            return True
        except (Contest.PrivateContest, Contest.Inaccessible):
            return False
    assert manage_access(dict(op='sync',revision=-1),now) is None
    sync(ta,st)
    ca, cb, cs = map(login,(a,b,s))
    assert admin(a) and member(a) and member(s) and not admin(s)
    assert private(a) and private(s) and not private(b)
    print('direct GET', page(ca),page(cb),page(cs))
    assert page(ca)==200 and page(cb)==403 and page(cs)==403
    # A read-only inspection must neither repair the missing rights nor reset the lease.
    req = dict(op='inspect', rows=[o,ta,tb,st], edges=[[o['owner'],r['owner']] for r in (ta,st)])
    org.members.remove(s)
    org.admins.remove(a)
    before = AccessLedger.objects.get(pk=1)
    plan = manage_access(req, now)
    assert not member(s) and not admin(a)
    assert before.heartbeat == AccessLedger.objects.get(pk=1).heartbeat
    assert ['+',org.pk,s.pk,'members'] in plan['changes']
    fix = dict(req, op='repair', actor='test', revision=before.revision, expected=plan['changes'],
               selected=[[org.pk,s.pk]])
    assert manage_access(dict(fix, selected=[[org.pk,b.pk]]),now) is None
    assert manage_access(dict(fix, expected=[]),now) is None
    assert manage_access(fix,now)['applied'] == [['+',org.pk,s.pk,'members']]
    assert member(s) and not admin(a) and manage_access(fix,now) is None
    sync(ta,st)
    print('PASS read-only inspection, selected repair and stale preview')
    sync(tb)
    assert not admin(a) and not member(a) and admin(b)
    assert page(ca)==403 and page(cb)==200 and not private(a) and not private(s)
    print('PASS direct GET, private contest, handover, membership, stale version')
    b.user.groups.remove(group)
    assert not admin(b) and not member(b) and page(cb)==403
    assert sync(tb)['result'][tb['owner']]['issue']=='group'
    b.user.groups.add(group)
    sync(tb)
    assert admin(b)
    b.user.is_active=False
    b.user.save()
    assert not admin(b) and not member(b)
    b.user.is_active=True
    b.user.save()
    sync(ta,tb)
    assert admin(a) and admin(b)
    ta['active']=False
    sync(ta,tb)
    assert not admin(a) and admin(b)
    ta['active']=True
    print('PASS group removal, locked user, two teachers, inactive assignment')
    s.user.username='renamed_qa'
    s.user.save()
    assert sync(st)['result'][st['owner']]['label']=='renamed_qa'
    Grant.objects.filter(profile=s).update(active=False)
    assert sync(st)['result'][st['owner']]['issue']=='revoked' and not member(s)
    st['binding']=str(uuid4())
    sync(st)
    assert member(s)
    o['active']=False
    sync(st,ta)
    assert not member(s) and not admin(a)
    o['active']=True
    print('PASS rename, revoked grant, closed class')
    org.admins.add(a)
    contest.authors.add(a)
    contest.view_contest_scoreboard.add(a)
    sync(ta,tb)
    report=sync(tb)
    assert admin(a) and [org.pk,a.pk,'admins'] in report['warnings']
    assert [org.pk,a.pk,'authors',contest.key] in report['warnings']
    assert [org.pk,a.pk,'view_contest_scoreboard',contest.key] in report['warnings']
    assert private(a)
    with CaptureQueriesContext(connection) as before:
        baseline = sync(tb)['warnings']
    for n in range(3):
        Contest.objects.create(key='privateqaextra'+str(n), name='QA', organization=org,
                               start_time=now, end_time=now+timedelta(hours=1))
    with CaptureQueriesContext(connection) as after:
        assert sync(tb)['warnings'] == baseline
    assert len(after) <= len(before), (len(before), len(after))
    print('PASS same queries after adding 3 contests', len(before), len(after))
    try:
        org.is_open=True
        org.save()
        raise AssertionError
    except PermissionDenied:
        org.is_open=False
    AccessLedger.objects.filter(pk=1).update(heartbeat=now-timedelta(seconds=95))
    sweep()
    assert admin(a) and not admin(b) and not member(b)
    sync(tb)
    assert admin(b)
    print('PASS manual admin, author and scoreboard warnings, private organization, expiry and recovery')
    transaction.set_rollback(True)
