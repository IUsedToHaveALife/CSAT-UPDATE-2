"""Test archives for the disposable judge. No extraction of user-controlled paths."""

import base64
import io
import os
import re
import shutil
import zipfile
from pathlib import Path
from uuid import uuid4

import yaml
from django.utils.timezone import now

ROOT = Path("/var/lib/gdg-oj/problems")
STORE = Path("/opt/gdg-oj/csat/studio-data")


def check(condition, message):
    if not condition:
        raise ValueError(message)


def unpack(data):
    raw = base64.b64decode(data["zip"], validate=True)
    check(len(raw) <= 600 * 1024, "ZIP tối đa 600 KB.")
    files = {}
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        members = z.infolist()
        check(
            0 < len(members) <= 1000 and sum(i.file_size for i in members) <= 20 * 1024**2,
            "ZIP tối đa 1.000 mục và 20 MB sau giải nén.",
        )
        for item in members:
            if item.is_dir():
                continue
            name = item.filename.lower()
            check(re.fullmatch(r"[\w-]+(?:/[\w-]+)*\.(?:in|out)", name), "Chỉ nhận cặp tên.in và tên.out.")
            check(name not in files, "Trùng tệp " + name)
            check(item.file_size and not item.flag_bits & 1, "Tệp trống hoặc có mật khẩu " + name)
            files[name] = z.read(item)
    pairs = sorted(
        {x.rsplit(".", 1)[0] for x in files},
        key=lambda name: ([int(x) if x.isdigit() else x for x in re.split(r"(\d+)", name)], name),
    )
    check(pairs, "ZIP không có test.")
    for pair in pairs:
        for ext in (".in", ".out"):
            check(pair + ext in files, "Thiếu " + pair + ext)
    return files, pairs


def package(data, dest):
    files, pairs = unpack(data)
    groups = data["groups"]
    check(data["checker"] in ("standard", "identical", "rstripped"), "Checker không hỗ trợ.")
    check(groups and sum(x["points"] for x in groups) == 100, "Tổng điểm subtask phải là 100.")
    cases, start = [], 0
    for x in groups:
        end = x["end"]
        check(
            type(end) is int and start < end <= len(pairs) and type(x["points"]) is int and x["points"] >= 0,
            "Kiểm tra thứ tự và điểm của từng subtask.",
        )
        cases.append(
            {
                "batched": [{"in": p + ".in", "out": p + ".out"} for p in pairs[start:end]],
                "points": x["points"],
            }
        )
        start = end
    check(start == len(pairs), "Chưa chia đủ test.")
    dest.mkdir()
    with zipfile.ZipFile(dest / "tests.zip", "w", zipfile.ZIP_DEFLATED) as z:
        for name, body in files.items():
            z.writestr(name, body)
    (dest / "init.yml").write_text(
        yaml.safe_dump(dict(archive="tests.zip", checker=data["checker"], test_cases=cases))
    )


def describe(path):
    config = yaml.safe_load((path / "init.yml").read_text())
    total, groups = 0, []
    for x in config["test_cases"]:
        total += len(x.get("batched", [x]))
        groups.append(dict(end=total, points=x.get("points")))
    return dict(checker=config.get("checker", "standard"), groups=groups, count=total)


def switch(code, meta, data, undo):
    """Keep originals intact, publish via a symlink, compensate on database rollback."""
    path = ROOT / code
    versions = meta.setdefault("versions", [])
    folder = STORE / code
    folder.mkdir(parents=True, exist_ok=True)
    current = path.resolve() if path.exists() else None
    if current and not versions:
        first = folder / uuid4().hex
        shutil.copytree(current, first)
        versions.append(dict(id=first.name, date="Bộ ban đầu", **describe(first)))
    if data.get("copyFrom"):
        dest = folder / uuid4().hex
        shutil.copytree(ROOT / data["copyFrom"], dest)
        versions.append(dict(id=dest.name, date=now().isoformat(), **describe(dest)))
    elif data.get("zip"):
        dest = folder / uuid4().hex
        package(data, dest)
        versions.append(dict(id=dest.name, date=now().isoformat(), **describe(dest)))
    else:
        selected = data["restore"]
        check(any(v["id"] == selected for v in versions), "Không tìm thấy phiên bản.")
        dest = folder / selected
    check((dest / "init.yml").exists(), "Thiếu cấu hình bộ test.")
    temp = folder / ("link-" + uuid4().hex)
    temp.symlink_to(dest)
    if current and not path.is_symlink():
        old = folder / ("original-" + uuid4().hex)
        path.rename(old)
        undo.append(lambda: (path.unlink(missing_ok=True), old.rename(path)))
    elif current:
        undo.append(lambda: (path.unlink(missing_ok=True), path.symlink_to(current)))
    else:
        undo.append(lambda: path.unlink(missing_ok=True))
    os.replace(temp, path)
    meta["active"] = dest.name
    meta.pop("reference", None)
