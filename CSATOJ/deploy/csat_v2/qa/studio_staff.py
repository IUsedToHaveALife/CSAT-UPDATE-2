"""Provision a separate OJ staff login only on the disposable local judge."""
from pathlib import Path
import secrets
from django.contrib.auth.models import User, Group
from judge.models import Profile
from csat_v2.studio import local
from csat_v2.studio_web import ROLES

assert local() and Path("/opt/gdg-oj/csat/qa.json").exists()
file = Path("/opt/gdg-oj/csat/studio-login.txt")
user, created = User.objects.get_or_create(username="bien_tap_oj", defaults={"is_staff": True})
assert user.is_staff and not user.is_superuser
if created or not file.exists():
    password = secrets.token_urlsafe(21)
    user.set_password(password)
    user.save()
    file.touch(mode=0o600)
    file.write_text(user.username + "\n" + password + "\n")
Profile.objects.get_or_create(user=user)
user.groups.add(*(Group.objects.get_or_create(name=name)[0] for name in ROLES))
