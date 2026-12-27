"""Thử ghép mã Portal hiện tại vào main mới nhất trong kho tạm, không đẩy Git."""
from pathlib import Path
import collections
import os
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PORTAL = ROOT / "CSAT-Learning-Portal"
BASE = "73e4908f9a798ea43facca8ec49518de91cb1914"
SOURCE = "https://github.com/thiennhan13/CSAT-Learning-Portal.git"


def git(folder, *args, data=None):
    return subprocess.run(["git", *args], cwd=folder, input=data, stdout=subprocess.PIPE,
                          check=True).stdout.decode("utf-8").strip()


def check():
    if any(os.environ.get(k) for k in ("GIT_DIR","GIT_WORK_TREE","GIT_INDEX_FILE","GIT_OBJECT_DIRECTORY")):
        raise SystemExit("Run outside Git hooks")
    if Path(git(PORTAL, "rev-parse", "--show-toplevel")).resolve() != ROOT:
        raise SystemExit("Sai kho UPDATE 2")
    subprocess.run(["node", "scripts/check-repository.cjs"], cwd=PORTAL, check=True)
    files = git(PORTAL, "ls-files", "-co", "--exclude-standard", "-z").strip("\0").split("\0")
    with tempfile.TemporaryDirectory(prefix="merge-check-", dir=Path(git(ROOT, "rev-parse", "--absolute-git-dir"))) as tmp:
        repo = Path(tmp)
        git(repo, "init", "-q")
        git(repo, "fetch", "-q", "--no-tags", SOURCE, "refs/heads/main")
        target = git(repo, "rev-parse", "FETCH_HEAD")
        git(repo, "merge-base", "--is-ancestor", BASE, target)
        print("Portal main", target, "commits since base", git(repo, "rev-list", "--count", BASE+".."+target))
        git(repo, "switch", "-q", "-c", "codex/portal-check", BASE)
        git(repo, "fetch", "-q", "--no-tags", str(ROOT), "HEAD")
        common = subprocess.run(["git","merge-base",BASE,"FETCH_HEAD"],cwd=repo,capture_output=True)
        if common.returncode not in (0,1):
            common.check_returncode()
        print("Shared history with UPDATE 2:", common.returncode == 0)
        original = set(git(repo, "ls-files", "-z").strip("\0").split("\0"))
        for name in sorted(original | set(files)):
            if name.startswith(".github/") or name in {"README.md", "LICENSE.md", ".gitignore", ".gitattributes"}:
                continue
            src, dest = PORTAL / name, repo / name
            if not src.resolve().is_relative_to(PORTAL) or not dest.resolve().is_relative_to(repo):
                raise SystemExit("Unexpected path: "+name)
            if src.is_file() and name in files:
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dest)
            elif name in original:
                dest.unlink()
        git(repo, "-c", "core.safecrlf=false", "add", "-A")
        changed = git(repo, "diff", "--cached", "--name-only").splitlines()
        print("Files", len(changed), dict(collections.Counter(x.split("/")[0] for x in changed)))
        print(git(repo, "diff", "--cached", "--shortstat"))
        tree = git(repo, "write-tree")
        tip = git(repo, "-c", "user.name=Local QA", "-c", "user.email=qa@example.invalid",
                  "commit-tree", tree, "-p", BASE, "-m", "Temporary Portal check")
        result = subprocess.run(["git", "merge-tree", "--write-tree", "--name-only", target, tip],
                                cwd=repo, capture_output=True, text=True, encoding="utf8")
        if result.returncode:
            print(result.stdout, result.stderr)
            raise SystemExit(result.returncode)
        if target == BASE and result.stdout.strip() != tree:
            raise SystemExit("Unexpected merge tree")
        print("PASS", result.stdout.strip())


if __name__ == "__main__":
    check()
