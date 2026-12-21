"""Isolated OJ checks. Requires phase 0 local Tutor A and both class bindings."""
from datetime import timedelta
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from judge.models import Contest, ContestProblem, Organization, Profile
from csat_v2.catalog import catalog
from csat_v2.models import AccessLedger, ContestCopy, Grant
from csat_v2.contests import results

assert settings.DATABASES['default']['NAME']=='csatqa'
with transaction.atomic():
    ledger=AccessLedger.objects.select_for_update().get(pk=1)
    teacher, second, student, outsider=[Profile.objects.get(user__username=n)
                                      for n in ('giasu_a','giasu_b','hocvien_v2','hocvien_c')]
    target, source=[Organization.objects.get(slug=s) for s in ('qa-luyen-thi','qa-cpp')]
    now=timezone.now()
    def payload(**overrides):
        return {**dict(tutor=teacher.pk, orgs=[target.pk,source.pk],target=target.pk,
            students=[dict(id=student.pk,revision=Grant.objects.get(profile=student,active=True).revision)]),**overrides}
    def read(**overrides):
        return catalog(payload(**overrides),now)['items']
    def denied(**overrides):
        try:
            read(**overrides)
        except (ValueError,PermissionError):
            return
        raise AssertionError('should deny')
    denied(tutor=second.pk)
    denied(tutor=student.pk)
    denied(orgs=[source.pk])
    denied(students=[dict(id=outsider.pk,revision=1)])
    denied(students=[dict(id=student.pk,revision=-1)])
    assert not any(i['org']==source.name for i in read(orgs=[target.pk]))
    print('PASS scope, tutor identity, outsider, stale grant')
    original=Contest.objects.create(key='catalogtest',name='Kiểm tra sao chép',organization=source,
        is_organization_private=True,is_visible=True,start_time=now-timedelta(days=1),end_time=now+timedelta(days=2))
    for cp in Contest.objects.get(key='qa_cpp').contest_problems.all():
        cp.pk=None
        cp.contest=original
        cp.save(force_insert=True)
    original.authors.add(teacher)
    outsider.organizations.add(source)
    assert original.is_accessible_by(outsider.user) and not original.is_accessible_by(student.user)
    selected={str(original.pk):next(i for i in read() if i['key']==original.key)['version']}
    denied(selected=selected,orgs=[target.pk])
    denied(selected=selected,students=[])
    for field in ('is_visible','is_private','access_code'):
        old=getattr(original,field)
        setattr(original,field,'qa' if field=='access_code' else not old)
        original.save()
        denied(selected=selected)
        setattr(original,field,old)
        original.save()
    original.name='Tên đã thay đổi'
    original.save()
    denied(selected=selected)
    original.name='Kiểm tra sao chép'
    original.save()
    count=Contest.objects.count()
    denied(selected={**selected,'999999':'invalid'})
    assert Contest.objects.count()==count
    result=read(selected=selected)[0]
    clone=Contest.objects.get(pk=result['id'])
    assert clone.is_organization_private and not clone.is_private and clone.organization==target
    assert clone.is_accessible_by(student.user) and not clone.is_accessible_by(outsider.user)
    assert not clone.authors.exists() and not clone.users.exists()
    assert not original.is_accessible_by(student.user) and original.is_accessible_by(outsider.user)
    assert clone.start_time==original.start_time and clone.end_time==original.end_time
    assert list(clone.contest_problems.values_list('problem_id','points','order'))==list(original.contest_problems.values_list('problem_id','points','order'))
    denied(selected=selected)
    assert ContestCopy.objects.filter(source=original,destination=target).count()==1
    print('PASS hidden/private/password, changed preview, atomic rollback, original and clone ACL, duplicate retry')
    original.start_time=now+timedelta(hours=2)
    original.save()
    try:
        results(student,now,dict(contest_ids=[original.pk], roster_complete=False))
        raise AssertionError('private schedule leak')
    except PermissionError:
        pass
    future=Contest.objects.get(key='qa_vonglap')
    result=results(student,now,dict(contest_ids=[clone.pk,future.pk], roster_complete=False))
    assert len(result['contests'])==2
    assert result['contests'][0]['status']=='not_started' and not result['contests'][0].get('problems')
    ledger.heartbeat=now-timedelta(seconds=120)
    ledger.save()
    denied()
    print('PASS mixed upcoming, hidden schedule, expired heartbeat')
    transaction.set_rollback(True)
