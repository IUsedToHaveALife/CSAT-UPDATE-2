from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class Grant(models.Model):
    profile = models.OneToOneField('judge.Profile', on_delete=models.CASCADE)
    revision = models.PositiveIntegerField(default=0)
    active = models.BooleanField(default=False)
    digest = models.CharField(max_length=64, unique=True, null=True)
    expires = models.DateTimeField(null=True)


class Exchange(models.Model):
    request_id = models.UUIDField(primary_key=True)
    grant = models.ForeignKey(Grant, on_delete=models.CASCADE)
    revision = models.PositiveIntegerField()
    digest = models.CharField(max_length=64, unique=True)


class Calibration(models.Model):
    problem = models.OneToOneField('judge.Problem', on_delete=models.CASCADE)
    difficulty = models.FloatField(
        null=True,
        blank=True,
        validators=[MinValueValidator(-100), MaxValueValidator(100)],
        help_text='Hệ số b đã hiệu chuẩn theo mô hình v2. Để trống nếu chưa có.',
    )
    topics = models.CharField(max_length=200, blank=True, help_text='Mã kiến thức, cách nhau bằng dấu phẩy')
    source = models.CharField(max_length=200, verbose_name='Nguồn hiệu chuẩn')


class Study(models.Model):
    participation = models.ForeignKey('judge.ContestParticipation', null=True, on_delete=models.CASCADE)
    profile = models.ForeignKey('judge.Profile', on_delete=models.CASCADE)
    problem = models.ForeignKey('judge.Problem', on_delete=models.CASCADE)
    opened = models.DateTimeField(default=timezone.now)
    last = models.DateTimeField(default=timezone.now)
    touched = models.DateTimeField(default=timezone.now)
    sequence = models.PositiveIntegerField(default=0)
    seconds = models.FloatField(default=0)
    until = models.DateTimeField(null=True)
    destination = models.ForeignKey('judge.Problem', null=True, on_delete=models.SET_NULL, related_name='+')
    tab = models.CharField(max_length=36)
    state = models.CharField(max_length=12, default='running')
    help = models.CharField(max_length=10, null=True)

    class Meta:
        indexes = [
            models.Index(fields=['profile', 'opened']),
            models.Index(fields=['profile', 'problem', 'id']),
        ]


class ActiveSpan(models.Model):
    """One continuous foreground interval, extended in place by heartbeats."""

    study = models.ForeignKey(Study, related_name='spans', on_delete=models.CASCADE)
    start = models.DateTimeField()
    end = models.DateTimeField()


class FirstVerdict(models.Model):
    submission = models.OneToOneField(
        'judge.Submission', primary_key=True, related_name='first_verdict', on_delete=models.CASCADE
    )
    completed = models.DateTimeField()

class LessonCreation(models.Model):
    request_id = models.UUIDField(primary_key=True)
    fingerprint = models.CharField(max_length=64)
    contest = models.OneToOneField('judge.Contest', on_delete=models.CASCADE)
    creator = models.ForeignKey('judge.Profile', null=True, on_delete=models.SET_NULL)
    template = models.CharField(max_length=160, blank=True)
    category = models.CharField(max_length=20)
    owner = models.UUIDField()


class ContestCopy(models.Model):
    source = models.ForeignKey('judge.Contest', related_name='+', on_delete=models.PROTECT)
    destination = models.ForeignKey('judge.Organization', on_delete=models.PROTECT)
    contest = models.OneToOneField('judge.Contest', on_delete=models.CASCADE)
    creator = models.ForeignKey('judge.Profile', null=True, on_delete=models.SET_NULL)
    source_version = models.CharField(max_length=64)

    class Meta:
        unique_together = [('source', 'destination')]


class StudioRecord(models.Model):
    key = models.CharField(max_length=190, primary_key=True)
    data = models.JSONField(default=dict)
    updated = models.DateTimeField(auto_now=True)


class OrganizationCreation(models.Model):
    request_id = models.UUIDField(primary_key=True)
    organization = models.OneToOneField('judge.Organization', on_delete=models.CASCADE)


class AccessLedger(models.Model):
    # Separate, explicit allowlists. Empty on installation.
    profiles = models.JSONField(default=list)
    organizations = models.JSONField(default=list)
    owned = models.JSONField(default=list)
    grants = models.JSONField(default=dict)
    revision = models.PositiveBigIntegerField(default=0)
    heartbeat = models.DateTimeField(null=True)
    history = models.JSONField(default=list)
