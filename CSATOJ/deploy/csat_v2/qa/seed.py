"""Only in a disposable MariaDB database on the isolated VM."""

import json
from pathlib import Path

from csat_v2.models import Calibration
from django.conf import settings
from django.contrib.auth import get_user_model
from judge.models import Language, Problem, ProblemGroup, Profile

assert settings.DATABASES['default']['NAME'] == 'csatqa'
creds = json.loads(Path('/opt/gdg-oj/csat/qa.json').read_text())
user, created = get_user_model().objects.get_or_create(username='hocvien_v2')
user.set_password(creds['student'])
user.save()
profile, _ = Profile.objects.get_or_create(user=user)
group, _ = ProblemGroup.objects.get_or_create(name='qa', defaults={'full_name': 'Bài mẫu'})
for i in range(1, 25):
    code = 'v2qa%02d' % i
    problem, _ = Problem.objects.update_or_create(
        code=code,
        defaults=dict(
            name='Tìm số lớn hơn · %d' % i,
            group=group,
            time_limit=2,
            memory_limit=262144,
            points=800,
            partial=False,
            is_public=True,
            is_manually_managed=True,
            description='Cho hai số nguyên trên cùng một dòng. In ra số lớn hơn cộng thêm %d.' % i,
        ),
    )
    problem.allowed_languages.set(Language.objects.filter(key='PY3'))
    # Synthetic overlapping topic labels for comparative UI tests only.
    topics = ['A03']
    if i in (1, 2, 3, 4, 5, 7, 9, 11, 13, 16):
        topics.append('A04')
    if i in (6, 8, 10, 12, 14, 15, 17, 24):
        topics.append('A05')
    Calibration.objects.update_or_create(
        problem=problem,
        defaults=dict(difficulty=(i % 5 - 2) * 0.1, topics=','.join(topics), source='Dữ liệu giả để kiểm tra v2'),
    )
print('Synthetic profile:', profile.pk)
