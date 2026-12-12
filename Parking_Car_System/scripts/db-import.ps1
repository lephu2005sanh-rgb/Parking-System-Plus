# Nhập file dump vào parking_db (tạo DB nếu chưa có). GHI ĐÈ dữ liệu hiện có của parking_db.
# Dùng: powershell -ExecutionPolicy Bypass -File scripts/db-import.ps1 <đường-dẫn-file.sql>
param([Parameter(Mandatory = $true)][string]$File)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'db-common.ps1')
if (-not (Test-Path $File)) { throw "Không thấy file: $File" }
$ans = Read-Host "Dữ liệu hiện tại của parking_db sẽ bị ghi đè. Gõ YES để tiếp tục"
if ($ans -ne 'YES') { Write-Host 'Đã hủy.'; exit 1 }
$env:MYSQL_PWD = Get-DbPassword $root
try {
  $mysql = Get-MysqlBin 'mysql.exe'
  & $mysql -uroot -e "CREATE DATABASE IF NOT EXISTS parking_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
  & $mysql -uroot --default-character-set=utf8mb4 parking_db -e "source $((Resolve-Path $File).Path.Replace([char]92, '/'))"
  if ($LASTEXITCODE -ne 0) { throw "mysql lỗi ($LASTEXITCODE)" }
} finally { Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue }
Write-Host 'Đã nhập xong parking_db.'
