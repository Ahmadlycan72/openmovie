# پشتیبان‌گیری openmovie — ویندوز
# استفاده:  powershell -ExecutionPolicy Bypass -File deploy/backup.ps1
# زمان‌بندی پیشنهادی (Task Scheduler): روزانه ساعت ۳ بامداد

param(
  [string]$Root = (Resolve-Path "$PSScriptRoot\..").Path,
  [string]$OutDir = (Join-Path (Resolve-Path "$PSScriptRoot\..").Path "backups"),
  [int]$Keep = 7,
  [switch]$IncludePosters
)

$ErrorActionPreference = "Stop"
$db = Join-Path $Root "server\data\openmovie.db"
if (-not (Test-Path $db)) { throw "دیتابیس پیدا نشد: $db" }

New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmm"
$work = Join-Path $env:TEMP "openmovie-backup-$stamp"
New-Item -ItemType Directory -Path $work -Force | Out-Null

# چک‌پوینت WAL تا کپی دیتابیس سالم باشد
node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.argv[1]);db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.close();" "$db"

Copy-Item $db (Join-Path $work "openmovie.db") -Force
foreach ($suffix in "-shm", "-wal") {
  $side = "$db$suffix"
  if (Test-Path $side) { Copy-Item $side (Join-Path $work "openmovie.db$suffix") -Force }
}

if ($IncludePosters) {
  Copy-Item (Join-Path $Root "server\data\posters") (Join-Path $work "posters") -Recurse -Force
}

$zip = Join-Path $OutDir "openmovie-backup-$stamp.zip"
Compress-Archive -Path (Join-Path $work "*") -DestinationPath $zip -Force
Remove-Item $work -Recurse -Force

# نگه‌داشتن آخرین نسخه‌ها
Get-ChildItem $OutDir -Filter "openmovie-backup-*.zip" |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip $Keep |
  Remove-Item -Force

Write-Output "backup: $zip"
