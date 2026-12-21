# Mỗi cổng mẫu dùng một hồ sơ Chrome riêng để có thể mở đồng thời.
param([ValidateSet('gia-su','phu-huynh','quan-tri')][string]$Portal='gia-su')
$ErrorActionPreference = 'Stop'
$local = (Resolve-Path "$PSScriptRoot/../../../.local").Path
$entry = (Resolve-Path -LiteralPath (Join-Path $local "$Portal.html")).Path
$chrome = @("$env:ProgramFiles/Google/Chrome/Application/chrome.exe","${env:ProgramFiles(x86)}/Google/Chrome/Application/chrome.exe","$env:LOCALAPPDATA/Google/Chrome/Application/chrome.exe") |
    Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$chrome) {throw 'Cần cài Chrome để mở hồ sơ mẫu riêng.'}
$profile = Join-Path $env:LOCALAPPDATA "CSAT-UPDATE-2/QA/$Portal"
$url = ([uri]$entry).AbsoluteUri
Start-Process -FilePath $chrome -ArgumentList ('--user-data-dir="'+$profile+'" --force-renderer-accessibility --no-first-run --no-default-browser-check --disable-features=Translate --new-window --start-maximized "'+$url+'"')
