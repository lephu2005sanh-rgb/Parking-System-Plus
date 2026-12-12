# Xuất parking_db ra parking-backend/db-backups/parking_db-<ngày-giờ>.sql (thư mục này không lên Git).
# Dùng: powershell -ExecutionPolicy Bypass -File scripts/db-export.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'db-common.ps1')
$dir = Join-Path $root 'parking-backend\db-backups'
New-Item -ItemType Directory -Force $dir | Out-Null
$file = Join-Path $dir ("parking_db-" + (Get-Date -Format 'yyyyMMdd-HHmm') + ".sql")
$env:MYSQL_PWD = Get-DbPassword $root
try {
  & (Get-MysqlBin 'mysqldump.exe') -uroot --routines --triggers --single-transaction --default-character-set=utf8mb4 --result-file="$file" parking_db
  if ($LASTEXITCODE -ne 0) { Remove-Item $file -ErrorAction SilentlyContinue; throw "mysqldump lỗi ($LASTEXITCODE)" }
} finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }
Write-Host "Đã xuất: $file"
Write-Host "Chép file này sang máy kia (USB/Drive) rồi chạy scripts/db-import.ps1 <file>. KHÔNG commit file .sql."
