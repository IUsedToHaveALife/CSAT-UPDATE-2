"""Exercise native OJ form and rollback all test creations in the local VM."""
import json
from pathlib import Path
from uuid import uuid4
from django.conf import settings
from django.db import transaction
from datetime import timedelta
from django.utils import timezone
from judge.models import Contest, Profile, Organization
from csat_v2.catalog import catalog
from csat_v2.models import AccessLedger, Grant, LessonCreation
assert settings.DATABASES['default']['NAME']=='csatqa'
now=timezone.now()
source=json.loads(Path('/opt/gdg-oj/course_bank/curriculum.json').read_bytes())

with transaction.atomic():
    target=Organization.objects.get(slug='qa-luyen-thi')
    tutor=Profile.objects.get(user__username='giasu_a')
    student=Profile.objects.get(user__username='hocvien_v2')
    outsider=Profile.objects.get(user__username='hocvien_c')
    payload=dict(tutor=tutor.pk,target=target.pk,orgs=[target.pk],mode='builder',category='classwork',
        owner=str(uuid4()),students=[dict(id=student.pk,revision=Grant.objects.get(profile=student).revision)])
    menu=catalog(payload,now)
    assert len(menu['templates'])==198
    t=menu['templates'][0]
    draft=dict(request=str(uuid4()),version=menu['version'],template=t['code'],name=t['title'],
        key=menu['prefix']+'qa_check',start_time='2026-12-22T19:00:00+07:00',end_time='2026-12-22T20:30:00+07:00',
        description='Nội dung',access_code='',use_clarifications=True,hide_problem_tags=False,
        hide_problem_authors=True,show_short_display=False,is_visible=True,participants=[],format_name='default',
        scoreboard_visibility='V',problems=[dict(code=x['code'],points=100,limit=None) for x in t['problems']])
    def create(options=None,**overrides):
        return catalog({**payload,'mode':'create','draft':{**draft,**(options or {})},**overrides},now)
    def reject(options=None,**overrides):
        count=Contest.objects.count()
        try:
            answer=create(options,**overrides)
            assert 'error' in answer,answer
        except (ValueError,PermissionError):
            pass
        assert Contest.objects.count()==count
    reject(tutor=outsider.pk)
    reject(category='other')
    reject(category='homework')
    reject(dict(template=''))
    reject(dict(version='old'))
    reject(dict(problems=[]))
    reject(dict(problems=draft['problems']*2))
    reject(dict(problems=[dict(code='no_such_problem_qa',points=100,limit=None)]))
    reject(dict(participants=[outsider.pk]))
    reject(dict(key='unscoped_id'))
    reject(dict(end_time=draft['start_time']))
    reject(dict(end_time='2027-01-30T20:30:00+07:00'))
    reject(dict(format_name='invalid'))
    assert not catalog({**payload,'category':'other'},now)['templates']
    admin_payload = {k:v for k,v in payload.items() if k != 'tutor'}
    admin_payload.update(portal_admin=True)
    reject(portal_admin=True)
    with transaction.atomic():
        admin = Profile.objects.get(user__username=settings.CSAT_CONTEST_ADMIN)
        admin.user.is_active = False
        admin.user.save(update_fields=['is_active'])
        try:
            catalog(admin_payload,now)
        except PermissionError:
            pass
        else:
            raise AssertionError('disabled OJ admin accepted')
        admin.user.is_active = True
        admin.user.save(update_fields=['is_active'])
        ledger = AccessLedger.objects.get(pk=1)
        ledger.profiles = [pk for pk in ledger.profiles if pk != tutor.pk]
        ledger.save(update_fields=['profiles'])
        target.admins.remove(tutor)
        assert catalog(admin_payload,now)['templates']
        made = catalog({**admin_payload,'mode':'create','draft':draft},now)
        c = Contest.objects.get(pk=made['created'])
        assert c.lessoncreation.creator == admin and list(c.authors.all()) == [admin]
        assert c.is_organization_private and c.organization == target and not c.is_accessible_by(outsider.user)
        print('PASS admin creator and author without tutor admin rights')
        transaction.set_rollback(True)
    first=create()
    assert first==create()
    reject(dict(name='Đổi sau khi tạo'))
    reject(dict(request=str(uuid4())))
    c=Contest.objects.get(pk=first['created'])
    assert c.organization==target and c.is_organization_private and not c.authors.exists()
    assert c.is_accessible_by(student.user) and not c.is_accessible_by(outsider.user)
    assert c.name==t['title'] and list(c.contest_problems.values_list('problem__code',flat=True))==[p['code'] for p in source[t['code']]['problems']]
    assert c.start_time.hour==12 and c.end_time.hour==13
    print('PASS template identity, order, timing, no duplicates, invalid inputs and roster')
    custom=create(dict(request=str(uuid4()),template='',key=menu['prefix']+'other',name='Tùy chỉnh',
        format_name='icpc',scoreboard_visibility='H',access_code='local-demo',participants=[student.pk],
        problems=[dict(code='xin_chao',points=70,limit=3)]),category='other')
    c=Contest.objects.get(pk=custom['created'])
    assert c.is_organization_private and c.is_private and c.is_accessible_by(student.user)
    assert c.access_code and c.scoreboard_visibility=='H' and c.format_name=='icpc'
    assert c.contest_problems.get().points==70 and c.contest_problems.get().max_submissions==3
    assert LessonCreation.objects.get(contest=c).template==''
    from csat_v2.contests import results
    c.start_time=now-timedelta(hours=1)
    c.end_time=now+timedelta(hours=1)
    c.save()
    data=dict(contest_ids=[c.pk],roster_complete=False)
    row=results(student,now,data)['contests'][0]
    assert row['status']=='withheld' and not row['metrics'] and 'problems' not in row
    assert not results(outsider,now,data)['contests']
    c.is_visible=False
    c.save()
    assert not results(student,now,data)['contests']
    print('PASS hidden scoreboard, uninvited pupil and invisible contest')
    print('PASS custom only, participant restrictions, format, hidden ranking, submission limits')
    transaction.set_rollback(True)
