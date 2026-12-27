from django.conf import settings
from django.contrib.auth.models import Group, User, Permission
from csat_v2.access import TEACHER
from csat_v2.models import AccessLedger
from judge.models import Organization, Profile

assert settings.DATABASES['default']['NAME'] == 'csatqa'
group, _ = Group.objects.get_or_create(name=TEACHER)
ids = [Profile.objects.get(user__username='hocvien_v2').pk]
for name in ('giasu_a', 'giasu_b', 'giasu_cho', 'hocvien_b', 'hocvien_c', 'bi_khoa', 'quan_tri'):
    u, created = User.objects.get_or_create(username=name, defaults={
        'is_active': name != 'bi_khoa', 'is_staff': name == 'quan_tri'})
    if created:
        u.set_unusable_password()
        u.save()
        if name in ('giasu_a', 'giasu_b'):
            u.groups.add(group)
    ids.append(Profile.objects.get_or_create(user=u)[0].pk)
User.objects.get(username=settings.CSAT_CONTEST_ADMIN, is_staff=True).user_permissions.add(
    Permission.objects.get(content_type__app_label='judge', codename='create_private_contest'))
orgs = [Organization.objects.get_or_create(slug=slug, defaults=dict(
    name=title, short_name=slug, about='Lớp thử nghiệm'))[0].pk
    for slug, title in [('qa-luyen-thi','Luyện thi chuyên Tin'), ('qa-cpp','C++ nhập môn')]]
AccessLedger.objects.get_or_create(pk=1, defaults=dict(profiles=ids, organizations=orgs))
