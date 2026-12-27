param(
  [string]$Site = $env:CSAT_OJ_SITE,
  [string]$Runtime = $env:CSAT_OJ_RUNTIME,
  [switch]$Family = $true,
  [switch]$Verify,
  [switch]$P1,
  [switch]$Tuition,
  [ValidateRange(2048,8192)][int]$MemoryMB = 3072
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location (Resolve-Path "$PSScriptRoot/../../..")
$qa = 'deploy/csat_v2/qa'
if ($P1 -and $Verify) { throw 'Chọn -P1 cho Portal theo lớp hoặc -Verify cho giao diện so sánh cũ.' }
if ($P1 -and !$Family) { throw 'P1 cần dữ liệu gia đình mẫu.' }
if ($Tuition -and !$P1) { throw 'Dùng -P1 cùng -Tuition để kiểm tra thu chi.' }
if ($P1) {
    # Parent growth and companion jobs require the development server.
    $env:CSAT_QA_BUILT='0'
    $env:CSAT_PROFILE_TEST='disposable'
    $env:CSAT_QA_TUITION=if ($Tuition) { '1' } else { '0' }
}
$work = (New-Item -ItemType Directory -Force .local).FullName
New-Item -ItemType Directory -Force outputs | Out-Null
git check-ignore -q .local/csat-qa.json
if ($LASTEXITCODE) { throw 'Cần bỏ qua thư mục .local trong Git.' }
if (Get-NetTCPConnection -LocalPort 19765,19222,3126,3118,19766,53678 -State Listen -ErrorAction SilentlyContinue) {
    throw 'Cổng thử nghiệm đang được dùng. Không thay đổi dịch vụ đang chạy.'
}
if ((!$Site -or !$Runtime) -and (Test-Path -LiteralPath .local/paths.json)) {
    $paths = Get-Content -LiteralPath .local/paths.json -Raw | ConvertFrom-Json
    if (!$Site) { $Site = $paths.Site }
    if (!$Runtime) { $Runtime = $paths.Runtime }
}
if (!$Site -or !$Runtime) { throw 'Đặt CSAT_OJ_SITE và CSAT_OJ_RUNTIME hoặc truyền -Site và -Runtime.' }
if (!(Test-Path "$Site/judge/migrations/0246_remove_exam_province.py")) { throw 'Cần bản CSATOJ VNOJ có migration 0246.' }
$env:TEMP=$work
$env:TMP=$work
$r = (Resolve-Path $Runtime).Path.Replace('\','/')
$vmArgs = @('-L', ('"{0}/q64/share"' -f $r), '-machine','q35','-accel','whpx','-accel','tcg,thread=multi',
    '-cpu','max','-m',([string]$MemoryMB),'-smp','4','-snapshot','-smbios','type=1,serial=CSAT-V2-DISPOSABLE',
    '-drive', ('"file={0}/debian.qcow2,if=none,id=system,format=qcow2"' -f $r),
    '-device','virtio-blk-pci,drive=system,bootindex=1',
    '-drive', ('"file={0}/seed.iso,if=virtio,format=raw,readonly=on"' -f $r),
    '-nic','user,restrict=on,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:19765-:8100,hostfwd=tcp:127.0.0.1:19222-:22',
    '-display','none','-serial','file:.local/csat-boot.log','-monitor','none')
$courseBank=Test-Path .local/lesson-sheets/lessons.tar
if ($courseBank) {
    $archive=(Resolve-Path .local/lesson-sheets/lessons.tar).Path.Replace('\','/')
    $vmArgs+=@('-drive',('"file={0},if=none,id=lessons,format=raw,readonly=on,snapshot=off"' -f $archive),
        '-device','virtio-blk-pci,drive=lessons,serial=csat-lessons')
}
$portalDir = Resolve-Path '../CSAT-Learning-Portal'
if ((Get-ChildItem -LiteralPath $portalDir -Force -Filter '.env*' | Where-Object Name -ne '.env.example') -or
    !(Test-Path "$portalDir/database/tests/node_modules/@electric-sql/pglite/package.json")) {
    throw 'Cần Portal thử tách biệt, đã cài phụ thuộc Portal và database/tests.'
}
tar -czf .local/oj-vnoj.tgz --exclude='local_settings*' --exclude='*.bak*' --exclude='*.pyc' --exclude='__pycache__' -C $Site manage.py dmoj judge django_ace martor urlshortener templates resources locale
tar -czf .local/v2.tgz --exclude='__pycache__' -C deploy csat_v2
$packages=@('django-social-share==2.3.0','django-statici18n==2.8.0','django-cleanup==9.0.0','discord-webhook==1.4.1','django-redis==7.0.0','redis==8.2.1','markdown2==2.5.6','latex2mathml==3.81.1')
foreach($pkg in $packages) {
    $mask=$pkg.Replace('-','_').Replace('==','-')+'-*.whl'
    if (!(Test-Path ".local/qa-wheels/$mask")) {
        python -m pip download -q --disable-pip-version-check --no-deps -d .local/qa-wheels $pkg
    }
}
$modules='../CSAT-Learning-Portal/node_modules'
tar -czf .local/studio-assets.tgz -C "$modules/katex/dist" katex.min.css katex.min.js contrib/auto-render.min.js fonts -C "$((Resolve-Path "$modules/xlsx/dist").Path)" xlsx.full.min.js
$vm=Start-Process -WindowStyle Hidden -PassThru -FilePath "$r/q64/qemu-system-x86_64.exe" -ArgumentList $vmArgs -RedirectStandardOutput "$work/qa-vm.log" -RedirectStandardError "$work/qa-vm.err"
Write-Output "Máy ảo tạm PID $($vm.Id)"
$opts=@('-o','ConnectTimeout=5','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes',
    '-o','HostKeyAlias=[127.0.0.1]:18222','-o',"UserKnownHostsFile=$r/known_hosts",'-i',"$r/vm_key")
$guest='debian@127.0.0.1'
if ($vm.HasExited) { throw 'Máy ảo đã dừng.' }
for ($i=0; $i -lt 30; $i++) {
    try { ssh @opts -p 19222 $guest 'true' 2>$null; if (!$LASTEXITCODE) { break } } catch {}
    Start-Sleep 2
}
scp -q @opts -P 19222 .local/studio-assets.tgz .local/oj-vnoj.tgz .local/v2.tgz .local/qa-wheels/*.whl "$($guest):/tmp/"
Get-Content "$qa/setup.sh" -Raw | ssh @opts -p 19222 $guest "tr -d '\r' | sudo bash"
if ($courseBank) {
    ssh @opts -p 19222 $guest 'cd /opt/gdg-oj/csat && sudo bash csat_v2/qa/course_install.sh'
}
ssh @opts -p 19222 $guest 'sudo cat /opt/gdg-oj/csat/studio-login.txt' | Set-Content .local/studio-login.txt
scp -q @opts -P 19222 "$($guest):/opt/gdg-oj/csat/qa.json" .local/csat-qa.json
scp -q @opts -P 19222 "$($guest):/home/debian/local.???" .local/
$code=ssh @opts -p 19222 $guest 'cd /opt/gdg-oj/csat && sudo -u gdgsite ../venv/bin/python manage.py portal_grant 1'
if ($code -notmatch '^[a-zA-Z0-9_-]{43}$') { throw 'Không cấp được mã thử.' }
Set-Content -LiteralPath .local/grant.tmp -NoNewline -Value $code
$env:NODE_EXTRA_CA_CERTS=(Resolve-Path .local/local.crt).Path
$env:CSAT_QA_FAMILY=if($Family){'1'}else{'0'}
function Start-CsatParentFixture {
    $nodeArgs = @("$qa/parent.cjs")
    if ($P1) { $nodeArgs = @('--max-old-space-size=6144') + $nodeArgs }
    Start-Process -WindowStyle Hidden -PassThru -FilePath 'node' -ArgumentList $nodeArgs -RedirectStandardOutput "$work/qa-node.log" -RedirectStandardError "$work/qa-node.err"
}
python -X utf8 "$qa/submit.py" 1 23
ssh @opts -p 19222 $guest 'cd /opt/gdg-oj/csat && sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/contest.py'
function Wait-CsatParentFixture($process) {
    for ($attempt=0;$attempt -lt 70;$attempt++) {
        if ($process.HasExited) { return $false }
        if (Select-String -Quiet -Path "$work/qa-node.log" -SimpleMatch 'Ready http://127.0.0.1:3126/parents') {
            try {
                python -X utf8 "$qa/portal_login.py" | Out-Null
                if ($LASTEXITCODE -eq 0) { return $true }
            } catch { Start-Sleep 1 }
        }
        Start-Sleep 1
    }
    return $false
}
$portal=Start-CsatParentFixture
if (!(Wait-CsatParentFixture $portal)) {
    if (!$portal.HasExited -or !(Select-String -Quiet -Path "$work/qa-node.err" -Pattern 'stopped to show the upgrade')) {
        throw 'Kiểm tra .local/qa-node.err trước khi khởi động lại parent.cjs.'
    }
    Write-Warning 'Next.js báo cần nâng cấp bảo mật. Chỉ chạy thử trên loopback.'
    $portal=Start-CsatParentFixture
    if (!(Wait-CsatParentFixture $portal)) { throw 'Không mở được Portal thử nghiệm.' }
}
Write-Output "Portal thử nghiệm PID $($portal.Id)"
$actions = if ($Verify) { 'parent-before','wrong','parent-wrong','correct','parent-correct' } else { 'wrong','correct' }
foreach ($action in $actions) {
    python -X utf8 "$qa/browser.py" $action
}
if ($P1) {
    $fixture = if ($Tuition) { 'funds' } else { 'operations' }
    python -B -X utf8 "$qa/preflight.py" --fixture $fixture
    python -B -X utf8 "$qa/verify.py" --p1
}
if ($P1 -or $Verify) {
    ssh @opts -p 19222 $guest 'cd /opt/gdg-oj/csat && sudo -u gdgsite ../venv/bin/python manage.py shell < csat_v2/qa/check.py'
}
if ($Verify) {
    python -X utf8 "$qa/verify.py"
    node --test "$qa/family-clock.test.cjs"
    python -X utf8 "$qa/family-check.py"
    python -X utf8 "$qa/exam-check.py"
    Get-Content "$qa/history-judge.py" -Raw | ssh @opts -p 19222 $guest 'cd /opt/gdg-oj/csat && sudo -u gdgsite ../venv/bin/python manage.py shell'
    python -X utf8 "$qa/history-check.py"
    if ($Family) { python -X utf8 "$qa/siblings.py" }
}
Write-Output "CSAT UPDATE 2 · $work/phu-huynh.html · $work/gia-su.html · $work/quan-tri.html"
