import hashlib
import secrets
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from judge.models import Profile

from csat_v2.models import Grant


class Command(BaseCommand):
    help = 'Cấp mã một lần trong 10 phút hoặc thu hồi kết nối Portal.'

    def add_arguments(self, parser):
        parser.add_argument('profile', type=int)
        parser.add_argument('--revoke', action='store_true')

    @transaction.atomic
    def handle(self, profile, revoke, **options):
        student = Profile.objects.select_for_update().get(pk=profile)
        if not revoke and not student.user.is_active:
            raise ValueError('Tài khoản đã bị khóa.')
        g, _ = Grant.objects.select_for_update().get_or_create(profile=student)
        if revoke:
            g.active, g.digest, g.expires = False, None, None
            g.revision += 1
        else:
            token = secrets.token_urlsafe(32)
            g.digest = hashlib.sha256(token.encode()).hexdigest()
            g.expires = timezone.now() + timedelta(minutes=10)
            self.stdout.write(token)
        g.save()
