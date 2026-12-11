$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$log = Join-Path $root "data\job-daily.log"
New-Item -ItemType Directory -Force -Path (Split-Path $log) | Out-Null

"=== $(Get-Date -Format 's') ===" | Add-Content -Path $log -Encoding utf8
& npm.cmd run job:daily 2>&1 | ForEach-Object { "$_" } | Add-Content -Path $log -Encoding utf8
$code = $LASTEXITCODE
"exit code: $code" | Add-Content -Path $log -Encoding utf8
exit $code
