"""Install public local statements only into the disposable database."""
from pathlib import Path
import json
from django.conf import settings
from django.contrib.auth.models import Group, Permission
from django.db import transaction
from judge.models import Problem, ProblemGroup, Language

assert settings.DATABASES['default']['NAME']=='csatqa'
bank=Path('/opt/gdg-oj/course_bank')
with transaction.atomic():
    records=json.loads((bank/'bank.json').read_bytes())
    group,_=ProblemGroup.objects.get_or_create(name='csatlocal',defaults={'full_name':'Kho lộ trình CSAT'})
    teacher=Group.objects.get(name='Giáo viên tổ chức')
    teacher.permissions.add(Permission.objects.get(content_type__app_label='judge',codename='create_private_contest'))
    cpp,_=Language.objects.get_or_create(key='CPP17',defaults=dict(name='C++17',extension='cpp',ace='c_cpp',pygments='cpp'))
    py=Language.objects.get(key='PY3')
    before=dict(Problem.objects.values_list('code','group_id'))
    new=[]
    for r in records:
        code=r['code']
        assert (bank/'problems'/code/'init.yml').is_file() and r['visibility']['is_public'] and not r['visibility']['is_organization_private']
        if code in before:
            assert before[code]==group.pk,code
            continue
        new.append(Problem(code=code,name=r['name'],description=r['statement'],points=r['points'],
                           memory_limit=r['memory_limit_kb'],time_limit=r['time_limit_seconds'],
                           is_public=True,group=group,is_manually_managed=True,partial=True))
    Problem.objects.bulk_create(new,batch_size=100)
    links=Problem.allowed_languages.through
    links.objects.bulk_create([links(problem_id=pk,language_id=lang.pk)
        for pk in Problem.objects.filter(group=group).values_list('pk',flat=True)
        for lang in (cpp,py)],batch_size=500,ignore_conflicts=True)
    print('Added',len(new),'total',Problem.objects.filter(group=group).count())
