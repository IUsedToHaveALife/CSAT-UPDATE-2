#!/bin/bash
set -euo pipefail
# Only run in the ephemeral QEMU guest created by start-local.ps1.
test "$(cat /sys/class/dmi/id/product_serial)" = CSAT-V2-DISPOSABLE
cd /opt/gdg-oj
mkdir csat
cd csat
export PATH=/opt/gdg-oj/venv/bin:$PATH
tar -xzf /tmp/oj-vnoj.tgz
tar -xzf /tmp/v2.tgz
pip install --no-index --no-deps /tmp/*.whl
mysql -e 'create database csatqa character set utf8mb4; grant all on csatqa.* to gdgsite@localhost'
sed '/gdg_catalog/d' ../site/dmoj/local_settings.py > dmoj/local_settings.py
cat >> dmoj/local_settings.py <<'PY'

ROOT_URLCONF='dmoj.urls'
SITE_NAME='CSATOJ'
SITE_LONG_NAME='CSATOJ local'
DATABASES['default']['NAME']='csatqa'
ALLOWED_HOSTS=['127.0.0.1','localhost','testserver']
DEBUG=False
CSRF_TRUSTED_ORIGINS=['http://127.0.0.1:19765']
STATIC_ROOT='/var/lib/gdg-oj/qa-static'
PY
python csat_v2/install.py
chown -R gdgsite:gdgsite .
set -e
python - <<'PY'
import secrets, json, uuid, pathlib
p=pathlib.Path('qa.json')
if not p.exists():
 p.write_text(json.dumps(dict(instance=str(uuid.uuid4()),**{k:secrets.token_urlsafe(32) for k in ['student','read','manage']})))
PY
chown gdgsite:debian qa.json
chmod 640 qa.json
cat >> dmoj/local_settings.py <<'PY'

import json
with open('/opt/gdg-oj/csat/qa.json') as f:
    CSAT_V2 = json.load(f)
CSAT_CONTEST_ADMIN = 'quan_tri'
PY
sudo -u gdgsite ../venv/bin/python manage.py migrate --noinput 2>&1 | tail -6
python csat_v2/qa/cases.py
python csat_v2/qa/exam_cases.py
sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/seed.py 2>&1 | tail -10
sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/access_seed.py
sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/catalog_seed.py
mkdir -p studio-assets
tar -xzf /tmp/studio-assets.tgz -C studio-assets
sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/studio_staff.py
bash csat_v2/qa/access_watch.sh
sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/exam_seed.py
mysql -e 'insert into csatqa.judge_judge(name,created,auth_key,is_blocked,online,description,is_disabled,tier) select name,now(),auth_key,0,0,"Local",0,1 from gdgoj.judge_judge where name="gdgjudge"'
python manage.py collectstatic --noinput >/tmp/qa-static.log
python manage.py compilejsi18n -o /var/lib/gdg-oj/qa-static/jsi18n
sudo -u debian openssl req -x509 -newkey rsa:2048 -sha256 -nodes -days 14 -keyout /home/debian/local.key -out /home/debian/local.crt -subj /CN=127.0.0.1 -addext 'subjectAltName=IP:127.0.0.1' 2>/dev/null
sed 's/8000/8100/g;s/8001/8101/g;s|gdg-oj/static|gdg-oj/qa-static|g' /etc/nginx/conf.d/gdg-oj.conf > /etc/nginx/conf.d/qa.conf
systemctl reload nginx
for s in bridge web; do sed 's|/opt/gdg-oj/site|/opt/gdg-oj/csat|g;s/8001/8101/g' /etc/systemd/system/gdg-$s.service > /etc/systemd/system/qa-$s.service; done
systemctl daemon-reload
systemctl stop gdg-worker gdg-bridge
systemctl restart qa-web qa-bridge
systemctl start gdg-worker
for i in {1..30}; do
    if [ "$(mysql -N -e 'select count(*) from csatqa.judge_judge where online=1')" = 1 ]; then
        curl -sf http://127.0.0.1:8100/problem/v2qa01 >/dev/null && exit 0
    fi
    sleep 1
done
exit 1
