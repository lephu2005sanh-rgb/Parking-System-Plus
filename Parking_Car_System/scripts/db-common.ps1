# Hàm dùng chung cho db-export/db-import. Mật khẩu lấy từ biến môi trường SPRING_DATASOURCE_PASSWORD,
# nếu không có thì từ parking-backend/src/main/resources/application-local.yaml.
function Get-DbPassword([string]$root) {
  if ($env:SPRING_DATASOURCE_PASSWORD) { return $env:SPRING_DATASOURCE_PASSWORD }
  $local = Join-Path $root 'parking-backend\src\main\resources\application-local.yaml'
  if (Test-Path $local) {
    $line = Select-String -Path $local -Pattern '^\s*SPRING_DATASOURCE_PASSWORD:\s*"?([^"#]*)"?' | Select-Object -First 1
    if ($line) { return $line.Matches[0].Groups[1].Value.Trim() }
  }
  throw 'Chưa có mật khẩu DB: tạo application-local.yaml (xem application-local.example.yaml) hoặc đặt SPRING_DATASOURCE_PASSWORD.'
}
function Get-MysqlBin([string]$exe) {
  $cmd = Get-Command $exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $guess = Get-ChildItem 'C:\Program Files\MySQL' -Recurse -Filter $exe -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($guess) { return $guess.FullName }
  throw "Không tìm thấy $exe – cài MySQL Server 8.0 hoặc thêm thư mục bin vào PATH."
}
