from django.conf import settings
from judge.models import Language, Problem, ProblemGroup
from csat_v2.models import Calibration

assert settings.DATABASES['default']['NAME'] == 'csatqa'
for i, (title, task) in enumerate([
    ('Chọn số lớn hơn', 'Cho hai số nguyên. In số lớn hơn.'),
    ('Cộng cả dãy', 'Cho một dãy từ 2 đến 1000 số nguyên. In tổng của dãy.'),
    ('Khoảng cách lớn nhất', 'Cho một dãy từ 2 đến 1000 số nguyên. In hiệu giữa phần tử lớn nhất và nhỏ nhất.'),
], 1):
    problem, _ = Problem.objects.get_or_create(code='examqa%d'%i, defaults=dict(
        name=title, group=ProblemGroup.objects.get(name='qa'), time_limit=2, memory_limit=262144,
        points=800, partial=True, is_public=True, is_manually_managed=True,
        description=task+' Các số trên một dòng, cách nhau bởi dấu cách, trị tuyệt đối không quá 10^9. '
        'Nhóm 1 (30%): số dương đến 100, tối đa 10 số. Nhóm 2 (30%): trị tuyệt đối đến 100, tối đa 10 số. Nhóm 3 (40%): toàn bộ giới hạn.'))
    problem.allowed_languages.set(Language.objects.filter(key='PY3'))
    Calibration.objects.get_or_create(problem=problem,defaults=dict(
        difficulty=0, topics='A0%d'%(i+2), source='Bài luyện mẫu theo nhóm test'))
