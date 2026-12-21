set -eu
test "$(cat /sys/class/dmi/id/product_serial)" = CSAT-V2-DISPOSABLE
cat >/etc/systemd/system/qa-access.service <<'UNIT'
[Service]
User=gdgsite
WorkingDirectory=/opt/gdg-oj/csat
ExecStart=/opt/gdg-oj/venv/bin/python manage.py access_watch
Restart=always
RestartSec=3
UNIT
systemctl daemon-reload
systemctl restart qa-access
