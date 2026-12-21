from django.conf import settings
from django.contrib.auth import get_user_model
from judge.models import Profile, Submission, Problem, Language
from judge.models.submission import SubmissionSource

assert settings.DATABASES['default']['NAME'] == 'csatqa'
account, created = get_user_model().objects.get_or_create(username='qa_group_probe')
if created:
    account.set_unusable_password()
    account.save()
profile, _ = Profile.objects.get_or_create(user=account)
for i, source in enumerate(['max(a)', 'sum(a) if min(a)>0 else 42', 'max(a)-min(a) if len(a)<20 else 42'], 1):
    submission = Submission.objects.create(user=profile, problem=Problem.objects.get(code='examqa%d'%i),
                                           language=Language.objects.get(key='PY3'))
    SubmissionSource.objects.create(submission=submission,source='a=list(map(int,input().split()))\nprint('+source+')')
    submission.judge()
