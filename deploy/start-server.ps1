# اجرای خودکار سرور openmovie روی این دستگاه (ویندوز)
# این فایل مخصوص همین کامپیوتر است و مسیرها ثابت‌اند.

$env:NODE_USE_ENV_PROXY = '1'
$env:HTTPS_PROXY = 'http://127.0.0.1:8088'
$env:HTTP_PROXY = 'http://127.0.0.1:8088'
$env:NO_PROXY = '127.0.0.1,localhost,::1'

Set-Location 'C:\Users\Royan\openmovie\server'

# اگر پورت اشغال است، اجرای دوباره انجام نشود
$busy = Get-NetTCPConnection -LocalPort 4000 -State Listen -ErrorAction SilentlyContinue
if ($busy) { exit 0 }

node src/app.js
