# Tạo dữ liệu demo cho Docker từ parking_db trên máy này → docker/mysql/init/01-parking_db.sql.
# Dữ liệu được chép sang DB tạm parking_seed, ẩn danh tài khoản thật (chỉ giữ nguyên tài khoản demo
# @parking.com / @example.com / @test.com), xoá OTP/token và đường dẫn ảnh upload, rồi mới xuất.
# Dùng: powershell -ExecutionPolicy Bypass -File scripts/docker-seed.ps1
# Sau đó máy khác chạy: docker compose down -v; docker compose up -d   (nạp lại dữ liệu mới)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'db-common.ps1')
$mysql = Get-MysqlBin 'mysql.exe'
$dump = Get-MysqlBin 'mysqldump.exe'
$tmp = Join-Path $env:TEMP 'parksmart-seed-src.sql'
$out = Join-Path $root 'docker\mysql\init\01-parking_db.sql'
$sanitize = @"
UPDATE users SET
  email = CONCAT('user', user_id, '@example.com'), username = CONCAT('user', user_id),
  full_name = CONCAT('Người dùng ', user_id), phone = NULL, date_of_birth = NULL, city = NULL, address = NULL
WHERE email NOT LIKE '%@parking.com' AND email NOT LIKE '%@example.com' AND email NOT LIKE '%@test.com';
UPDATE users SET avatar_url = NULL, email_verification_code = NULL, email_verification_expires_at = NULL,
  password_reset_otp = NULL, password_reset_otp_expires_at = NULL;
UPDATE vehicle SET image_url = NULL;
UPDATE ocr_scan SET image_path = NULL;
DELETE FROM password_reset_token;
"@
$env:MYSQL_PWD = Get-DbPassword $root
try {
  & $dump -uroot --routines --triggers --single-transaction --default-character-set=utf8mb4 --result-file="$tmp" parking_db
  if ($LASTEXITCODE -ne 0) { throw 'mysqldump parking_db lỗi' }
  & $mysql -uroot -e "DROP DATABASE IF EXISTS parking_seed; CREATE DATABASE parking_seed CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
  & $mysql -uroot --default-character-set=utf8mb4 parking_seed -e "source $($tmp.Replace([char]92, '/'))"
  if ($LASTEXITCODE -ne 0) { throw 'nạp parking_seed lỗi' }
  & $mysql -uroot --default-character-set=utf8mb4 parking_seed -e $sanitize
  if ($LASTEXITCODE -ne 0) { throw 'ẩn danh dữ liệu lỗi' }
  & $dump -uroot --routines --triggers --skip-dump-date --default-character-set=utf8mb4 --result-file="$out" parking_seed
  if ($LASTEXITCODE -ne 0) { throw 'xuất seed lỗi' }
} finally {
  & $mysql -uroot -e "DROP DATABASE IF EXISTS parking_seed" 2>$null
  Remove-Item $tmp -ErrorAction SilentlyContinue
  Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
}
$hits = Select-String -Path $out -Pattern '@gmail\.com|@outlook\.com|@yahoo\.com' -AllMatches
if ($hits) { Remove-Item $out; throw "Seed còn email thật ($($hits.Count) chỗ) – đã huỷ file, hãy bổ sung bước ẩn danh." }
Write-Host "Đã tạo: $out"
