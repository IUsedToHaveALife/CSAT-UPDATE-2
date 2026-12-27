# Dùng bản Portal tại chính thư mục này và dữ liệu giả của CSATOJ bên cạnh.
$ErrorActionPreference = 'Stop'
$portal = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$qa = Join-Path $portal '../CSATOJ/deploy/csat_v2/qa'
$listener = Get-NetTCPConnection -State Listen -LocalPort 3126 -ErrorAction SilentlyContinue
if ($listener) {
    $localDir = (Resolve-Path "$qa/../../../.local").Path
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
    $api = Get-NetTCPConnection -State Listen -LocalPort 53678 -LocalAddress 127.0.0.1 -ErrorAction SilentlyContinue
    if ($listener.LocalAddress -ne '127.0.0.1' -or $owner.Name -ne 'node.exe' -or
        $owner.CommandLine -notmatch '(parent|run-parent-preview)\.cjs"?$' -or
        $api.OwningProcess -ne $listener.OwningProcess -or
        !(Select-String -Quiet -LiteralPath "$localDir/phu-huynh.html" -SimpleMatch 'action="http://127.0.0.1:3126/qa-parent"')) {
        throw 'Cổng 3126 đang chạy phiên khác. Đã giữ nguyên phiên đó.'
    }
    Write-Output "CSAT UPDATE 2 · $localDir/phu-huynh.html · $localDir/gia-su.html · $localDir/quan-tri.html"
    return
}
$launcher = Join-Path $qa 'start-local.ps1'
if (!(Test-Path -LiteralPath $launcher -PathType Leaf)) {
    throw 'Cần thư mục CSATOJ và môi trường OJ cục bộ bên cạnh CSAT-Learning-Portal.'
}
& $launcher -Family -MemoryMB 2560
