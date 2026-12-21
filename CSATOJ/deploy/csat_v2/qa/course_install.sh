set -euo pipefail
test "$(cat /sys/class/dmi/id/product_serial)" = CSAT-V2-DISPOSABLE
cd /opt/gdg-oj/csat
bank=/opt/gdg-oj/course_bank
mkdir -p "$bank"
tar -xf /tmp/lessons.tar -C "$bank"
sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/course_seed.py
dest=/var/lib/gdg-oj/problems
for dir in "$bank"/problems/*; do
  path="$dest/${dir##*/}"
  if test -e "$path"; then
    test "$(readlink "$path")" = "$dir"
  else
    ln -s "$dir" "$path"
  fi
done
systemctl restart gdg-worker
