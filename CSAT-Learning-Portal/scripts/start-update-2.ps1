# Dùng bản Portal tại chính thư mục này và dữ liệu giả của GDG bên cạnh.
$ErrorActionPreference = 'Stop'
$portal = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$qa = Join-Path $portal '../gdg heckathon/deploy/csat_v2/qa'
$homeUrl = 'http://127.0.0.1:3116/parents'
if (Get-NetTCPConnection -State Listen -LocalPort 3116 -ErrorAction SilentlyContinue) {
    $page = Invoke-WebRequest -Uri $homeUrl -TimeoutSec 30 -MaximumRedirection 0
    if (!$page.Content.Contains('CSAT UPDATE 2') -or !$page.Content.Contains('class="family-child"')) {
        throw 'Cổng 3116 đang chạy phiên khác. Đã giữ nguyên phiên đó.'
    }
    Write-Output "CSAT UPDATE 2 đang chạy tại $homeUrl"
    return
}
$launcher = Join-Path $qa 'start-local.ps1'
if (!(Test-Path -LiteralPath $launcher -PathType Leaf)) {
    throw 'Cần thư mục gdg heckathon và môi trường OJ cục bộ bên cạnh CSAT-Learning-Portal.'
}
& $launcher -Family -MemoryMB 2560
