from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from judge.models import (
    Contest,
    ContestParticipation,
    ContestProblem,
    ContestSubmission,
    Problem,
    Profile,
    Submission,
)

assert settings.DATABASES['default']['NAME'] == 'csatqa'
p = Profile.objects.get(user__username='hocvien_v2')
now = timezone.now()
c, _ = Contest.objects.get_or_create(
    pk=500,
    defaults=dict(
        key='v2sync',
        name='Tìm số lớn hơn',
        is_visible=True,
        start_time=now - timedelta(days=1),
        end_time=now + timedelta(days=1),
    ),
)
h, _ = ContestParticipation.objects.get_or_create(
    user=p, contest=c, virtual=0, defaults=dict(real_start=c.start_time)
)
for i in [1, 2]:
    problem = Problem.objects.get(code='v2qa%02d' % i)
    cp, _ = ContestProblem.objects.get_or_create(
        contest=c, problem=problem, defaults=dict(order=i - 1, points=100)
    )
    submission = Submission.objects.get(user=p, problem=problem)
    assert submission.status == 'D'
    ContestSubmission.objects.update_or_create(
        submission=submission,
        defaults=dict(problem=cp, participation=h, points=100 * submission.points / problem.points),
    )
# Include the last exercise before the learner attempts it.
ContestProblem.objects.get_or_create(contest=c,problem=Problem.objects.get(code='v2qa24'),
    defaults=dict(order=2, points=100))
h.score = sum(x.points for x in h.submissions.all())
h.save()
print('Contest', c.pk, h.score)

# One unlinked control and six Portal assignments. All results come from the test judge.
for k, (title, numbers) in enumerate([
    ('Luyện so sánh', [4, 6, 8]), ('Chọn giá trị lớn hơn', [3, 10, 12]),
    ('Kiểm tra điều kiện', [5, 14, 16]), ('Luyện tập rẽ nhánh', [7, 9, 18]),
    ('Vận dụng điều kiện', [11, 13, 15]), ('Thử thách cuối buổi', [17, 19, 20]),
    ('Cuộc thi cá nhân không liên kết', [21, 22, 23]),
], 1):
    cid = 500+k
    end = now - timedelta(seconds=9-k)
    comp, _ = Contest.objects.get_or_create(pk=cid, defaults=dict(
        key='v2history%d' % k, name=title, is_visible=True, start_time=end-timedelta(hours=2),end_time=end))
    member, _ = ContestParticipation.objects.get_or_create(user=p, contest=comp, virtual=0, defaults=dict(real_start=comp.start_time))
    for pos, number in enumerate(numbers):
        task = Problem.objects.get(code='v2qa%02d' % number)
        cp, _ = ContestProblem.objects.get_or_create(contest=comp, problem=task, defaults=dict(order=pos, points=100))
        sub = Submission.objects.get(user=p, problem=task)
        assert sub.status=='D'
        ContestSubmission.objects.update_or_create(submission=sub, defaults=dict(problem=cp, participation=member, points=100*sub.points/task.points))
    member.score=sum(x.points for x in member.submissions.all())
    member.save()
print('Linked contest fixtures ready')
