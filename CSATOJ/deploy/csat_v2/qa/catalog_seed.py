from datetime import timedelta
from django.conf import settings
from django.utils import timezone
from judge.models import Organization, Contest, ContestProblem, Problem, Profile

assert settings.DATABASES['default']['NAME'] == 'csatqa'
now = timezone.now()
for key, name, slug, offset, start in [
    ('qa_nhanh', 'Rẽ nhánh và biểu thức logic', 'qa-luyen-thi', -1, 1),
    ('qa_vonglap', 'Vòng lặp và biến đếm', 'qa-luyen-thi', 2, 4),
    ('qa_cpp', 'Nhập xuất và so sánh', 'qa-cpp', -1, 7),
    ('qa_toanhang', 'Thử thách số nguyên', 'qa-cpp', -1, 10),
]:
    org = Organization.objects.get(slug=slug)
    c, created = Contest.objects.get_or_create(key=key, defaults=dict(
        name=name, organization=org, is_organization_private=True, is_visible=True,
        start_time=now+timedelta(days=offset), end_time=now+timedelta(days=21)))
    if created:
        if key == 'qa_nhanh':
            c.authors.add(Profile.objects.get(user__username='giasu_a'))
        for i in range(3):
            ContestProblem.objects.create(contest=c, order=i, points=100,
                problem=Problem.objects.get(code='v2qa%02d' % (i+start)))
