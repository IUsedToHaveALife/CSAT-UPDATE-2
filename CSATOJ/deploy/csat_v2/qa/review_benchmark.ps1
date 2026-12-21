#Requires -Version 7
# Use existing local files. -FetchMissing explicitly opts in to downloading public weights.
[CmdletBinding()]
param(
    [switch] $FetchMissing,
    [string] $RunName = ('month-quality-9-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
)
$ErrorActionPreference='Stop'
if ($RunName -notmatch '^month-quality-9-[a-zA-Z0-9_-]+$') {throw 'Tên lần chạy phải bắt đầu bằng month-quality-9- và chỉ dùng chữ, số, dấu gạch ngang hoặc gạch dưới.'}
Push-Location (Resolve-Path "$PSScriptRoot/../../..")
try {
    $out=Join-Path 'outputs' $RunName
    $base='.local/month-ai'
    if (!(Test-Path "$base/node_modules/node-llama-cpp")) {throw 'Chưa cài node-llama-cpp trong .local/month-ai.'}
    if (!(Test-Path '../CSAT-Learning-Portal/lib/month-review.ts')) {throw 'Chưa thấy bản Portal bên cạnh thư mục CSATOJ.'}
    if (Test-Path -LiteralPath $out) {throw 'Thư mục kết quả đã có sẵn. Hãy đặt tên khác để giữ nguyên lần đo trước.'}
    $meta=node -e "console.log(JSON.stringify(require('./deploy/csat_v2/qa/review_benchmark.cjs').models))" | ConvertFrom-Json -AsHashtable
    if ($LASTEXITCODE -ne 0) {throw 'Không đọc được cấu hình mô hình.'}
    $sources=@{
      '4b'='https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
      '8b'='https://huggingface.co/unsloth/Qwen3-8B-GGUF/resolve/a6adef130ffb23ddaf1a62fec9dced968c9bc482/Qwen3-8B-Q4_K_M.gguf'
      '14b'='https://huggingface.co/unsloth/Qwen3-14B-GGUF/resolve/a04a82c4739b3ef5fa6da7d10261db2c67dd1985/Qwen3-14B-Q4_K_M.gguf'
    }
    foreach($key in '4b','8b','14b'){
        $file=Join-Path $base $meta[$key][0]
        if(Test-Path -LiteralPath $file){continue}
        if(!$FetchMissing){throw "Thiếu $file. Thêm -FetchMissing để tải tệp chưa có."}
        $temp="$file.download"
        curl.exe --fail --location --silent --show-error --retry 3 --continue-at - --output $temp $sources[$key]
        if($LASTEXITCODE -ne 0){throw "Chưa tải xong $file."}
        if((Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash -ne $meta[$key][1]){throw "SHA256 không khớp cho $file."}
        Move-Item -LiteralPath $temp -Destination $file
    }
    node --test "$PSScriptRoot/review_benchmark.test.cjs"
    if($LASTEXITCODE -ne 0){throw 'Bộ kiểm thử đầu vào chưa đạt.'}
    foreach($key in '4b','8b','14b'){
        node "$PSScriptRoot/review_benchmark.cjs" $key $out
        if($LASTEXITCODE -ne 0){throw "Chưa hoàn thành lượt đo $key."}
    }
    python -X utf8 "$PSScriptRoot/review_benchmark_report.py" $out
    if($LASTEXITCODE -ne 0){throw 'Không thể đối chiếu dữ liệu các lượt đo.'}
    Write-Output (Resolve-Path "$out/index.html").Path
} finally {
    Pop-Location
}
