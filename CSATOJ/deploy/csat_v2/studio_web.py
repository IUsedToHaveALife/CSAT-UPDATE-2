"""Staff UI on the QA judge. No Portal service credential is accepted here."""
import json
import logging
import re
from pathlib import Path

from django.contrib.auth.decorators import login_required
from django.db import transaction
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_POST

from .studio import dispatch, local, read, parse
from django.utils.timezone import now

ROLES = {
    "OJ:editor": {"detail", "zip", "markdown", "template"},
    "OJ:publisher": {"lessonGoals", "bulk", "problem", "reference", "contest", "lifecycle", "restore",
                     "detail", "zip", "markdown", "template"},
    "OJ:operator": {"dashboard", "grade", "job"},
}


def allowed(user):
    if not local() or not user.is_authenticated or not user.is_active or not user.is_staff:
        return set()
    roles = ROLES if user.is_superuser else user.groups.values_list("name", flat=True)
    ops = set().union(*(ROLES.get(name, set()) for name in roles))
    return ops | {"index", "history", "entry"} if ops else ops


@never_cache
@login_required
def studio_page(request):
    if not allowed(request.user):
        return HttpResponse("Tài khoản chưa được cấp quyền quản trị CSATOJ.", status=403)
    page = (Path(__file__).parent / "templates/studio.html").read_text().replace("__CSRF__", get_token(request))
    response = HttpResponse(page)
    response["X-Frame-Options"] = "DENY"
    response["Content-Security-Policy"] = ("default-src 'self'; script-src 'self' 'unsafe-inline'; "
                                           "style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'")
    return response


def asset(request, file):
    if not allowed(request.user) or not re.fullmatch(
        r"katex\.min\.(?:js|css)|contrib/auto-render\.min\.js|fonts/KaTeX_[\w-]+\.woff2|xlsx\.full\.min\.js", file
    ):
        raise Http404
    return FileResponse((Path("/opt/gdg-oj/csat/studio-assets") / file).open("rb"))


@never_cache
@require_POST
@csrf_protect
def staff_action(request):
    ops = allowed(request.user)
    if not ops or request.content_type != "application/json":
        return JsonResponse({"error": "Cần đăng nhập quản trị CSATOJ."}, status=403)
    undo = []
    try:
        data = json.loads(request.body)
        op = data["op"]
        if op not in ops:
            return JsonResponse({"error": "Chưa được cấp quyền thao tác này."}, status=403)
        data["actor"] = request.user.get_username()
        with transaction.atomic():
            if op == "grade":
                filters = data["filters"]
                filters.pop("mapped", None)
                filters.pop("roomName", None)
                if filters.get("room"):
                    links = read("portal:links")
                    if not links.get("synced") or (now() - parse(links["synced"])).total_seconds() >= 90:
                        raise ValueError("Danh sách lớp đã cũ. Kiểm tra kết nối Portal.")
                    room = next(c for c in links["classes"] if c["id"] == filters["room"])
                    filters.update(mapped=room["mapped"], roomName=room["name"])
            result = dispatch(data, undo)
            if op == "index":
                links = read("portal:links")
                result.update(classes=links.get("classes", []), sessions=links.get("sessions", []),
                              permissions=sorted(ops))
            return JsonResponse(result)
    except Exception as exc:
        for rollback in reversed(undo):
            rollback()
        if type(exc) is ValueError and not str(exc).isascii():
            message = str(exc)
        else:
            logging.getLogger(__name__).exception("OJ staff operation failed")
            message = "Kiểm tra dữ liệu và tải lại trang."
        return JsonResponse({"error": message}, status=422)
