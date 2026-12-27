from time import sleep
from django.core.management.base import BaseCommand
from django.db import close_old_connections
from csat_v2.access import sweep


class Command(BaseCommand):
    def handle(self, **options):
        while True:
            close_old_connections()
            sweep()
            from csat_v2.studio import local, dispatch
            from django.db import transaction
            if local():
                with transaction.atomic():
                    dispatch({"op": "tick"}, [])
            sleep(3)
