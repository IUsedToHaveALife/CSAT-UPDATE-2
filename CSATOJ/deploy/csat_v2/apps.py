from django.apps import AppConfig


class AccessConfig(AppConfig):
    name = 'csat_v2'

    def ready(self):
        from django.contrib.auth.models import Group, User
        from django.core.exceptions import PermissionDenied
        from django.db.models.signals import m2m_changed, post_save, pre_save
        from judge.models import Organization
        from .models import AccessLedger
        from .access import sweep

        def changed(sender, action=None, **kwargs):
            if action is None or action in ('post_remove', 'post_clear', 'post_add'):
                sweep()

        def closed(sender, instance, **kwargs):
            if instance.pk and (instance.is_open or instance.access_code):
                ledger = AccessLedger.objects.filter(pk=1).first()
                if ledger and instance.pk in ledger.organizations:
                    raise PermissionDenied

        pre_save.connect(closed, sender=Organization, weak=False)
        for model in (User.groups.through, User.user_permissions.through, Group.permissions.through):
            m2m_changed.connect(changed, sender=model, weak=False)
        for model in (Group, User):
            post_save.connect(changed, sender=model, weak=False)

        from django.db.models.signals import pre_delete
        from judge.models import Contest
        from .roadmap import protect_contest
        pre_delete.connect(protect_contest, sender=Contest, weak=False)
