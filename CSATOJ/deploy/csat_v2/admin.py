from io import StringIO

from django.contrib import admin
from django.core.management import call_command
from django.http import HttpResponse
from django.utils.cache import patch_cache_control
from judge.models import Profile

from .models import Calibration


@admin.action(description='Cấp mã Portal một lần cho một học sinh', permissions=['change'])
def issue(modeladmin, request, queryset):
    if not request.user.is_superuser or queryset.count() != 1:
        return HttpResponse('Chỉ quản trị viên được cấp mã cho một hồ sơ.', status=403)
    stream = StringIO()
    if not queryset.first().user.is_active:
        return HttpResponse('Tài khoản đã bị khóa.', status=403)
    call_command('portal_grant', str(queryset.get().pk), stdout=stream)
    response = HttpResponse(
        'Mã kết nối Portal có hiệu lực trong 10 phút\n' + stream.getvalue(),
        content_type='text/plain; charset=utf-8',
    )
    patch_cache_control(response, private=True, no_store=True)
    return response


@admin.action(description='Thu hồi kết nối Portal của một học sinh', permissions=['change'])
def revoke(modeladmin, request, queryset):
    if not request.user.is_superuser or queryset.count() != 1:
        return HttpResponse('Chỉ quản trị viên được thu hồi quyền của một hồ sơ.', status=403)
    call_command('portal_grant', str(queryset.get().pk), revoke=True)
    modeladmin.message_user(request, 'Đã thu hồi quyền đọc hồ sơ trên Portal.')


if admin.site.is_registered(Profile):
    profile_admin = admin.site._registry[Profile]
    profile_admin.actions = (*profile_admin.actions, issue, revoke)


@admin.register(Calibration)
class CalibrationAdmin(admin.ModelAdmin):
    raw_id_fields = ('problem',)
    list_display = ('problem', 'difficulty', 'topics', 'source')
    search_fields = ('problem__code', 'topics')
