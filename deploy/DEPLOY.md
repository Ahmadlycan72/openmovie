# راهنمای استقرار openmovie

این سند مسیر رساندن سایت از حالت توسعه به یک سرور واقعی را توضیح می‌دهد.

## پیش‌نیازها

- Node.js **22.5 یا بالاتر** (برای `node:sqlite` داخلی) یا Docker
- دامنه‌ای که به IP سرور اشاره کند
- گواهی HTTPS (Let's Encrypt رایگان)
- حداقل ۱ گیگ رم و ۵ گیگ دیسک (پوسترها و دیتابیس)

## متغیرهای محیطی

از `server/.env.example` یک `.env` بسازید و پر کنید:

| کلید | توضیح |
| --- | --- |
| `PORT` | پورت سرور (پیش‌فرض ۴۰۰۰) |
| `DATABASE_PATH` | مسیر دیتابیس |
| `CORS_ORIGIN` | دامنهٔ فرانت‌اند، مثلاً `https://example.com` |
| `COOKIE_SECURE` | روی HTTPS حتماً `true` |
| `DEMO_MODE` | برای دموی مشتری `true` (ثبت‌نام و پنل مدیریت بسته) |
| `SERVE_STATIC` | `true` یعنی خود سرور فرانت‌اند را سرو کند |
| `TMDB_API_KEY` | فقط برای اسکریپت‌های ایمپورت لازم است |
| `SESSION_DAYS` | طول عمر نشست |

> کلید TMDB را هرگز در کد یا مخزن نگذارید؛ فقط در `.env` سرور.

## روش ۱ — Docker (ساده‌ترین)

```bash
cd deploy
docker compose up -d --build
docker compose logs -f
```

- داده‌ها در volume با نام `openmovie-data` نگه‌داری می‌شوند.
- پورت ۴۰۰۰ روی میزبان باز می‌شود؛ برای عمومی‌کردن از Nginx استفاده کنید.

## روش ۲ — اجرای مستقیم با systemd

```bash
sudo useradd -r -s /usr/sbin/nologin openmovie
sudo mkdir -p /opt/openmovie
sudo rsync -a ./ /opt/openmovie/
cd /opt/openmovie/server
sudo npm ci --omit=dev
sudo cp .env.example .env && sudo nano .env
sudo node scripts/create-admin.js
sudo cp ../deploy/openmovie.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now openmovie
sudo systemctl status openmovie
```

## Nginx و HTTPS

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/openmovie.conf
sudo nano /etc/nginx/sites-available/openmovie.conf   # دامنه را عوض کنید
sudo ln -s /etc/nginx/sites-available/openmovie.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d example.com -d www.example.com
```

بعد از فعال‌شدن HTTPS، در `.env` مقدار `COOKIE_SECURE=true` بگذارید و سرویس را ری‌استارت کنید.

## دموی امن برای مشتری

```bash
DEMO_MODE=true COOKIE_SECURE=true node src/app.js
```

- ثبت‌نام: `403 demo_mode`
- پنل مدیریت: `403 demo_mode`
- مرور و جزئیات: آزاد

## پشتیبان‌گیری

```powershell
# ویندوز
powershell -ExecutionPolicy Bypass -File deploy/backup.ps1
# با پوسترها
powershell -ExecutionPolicy Bypass -File deploy/backup.ps1 -IncludePosters
```

```bash
# لینوکس
./deploy/backup.sh
./deploy/backup.sh --with-posters
```

خروجی در پوشهٔ `backups/` ذخیره و فقط ۷ نسخهٔ آخر نگه داشته می‌شود. برای زمان‌بندی، یک Task (ویندوز) یا cron (لینوکس) بسازید.

## به‌روزرسانی نسخه

```bash
git pull            # یا کپی فایل‌های جدید
cd server && npm ci --omit=dev
sudo systemctl restart openmovie
```

اگر فیلد جدیدی به دیتابیس اضافه شد، `src/db.js` مهاجرت سبک را خودکار انجام می‌دهد؛ با این حال قبل از هر به‌روزرسانی بکاپ بگیرید.

## چک‌لیست امنیتی قبل از تحویل

- [ ] `COOKIE_SECURE=true` و HTTPS فعال
- [ ] `CORS_ORIGIN` دقیقاً دامنهٔ سایت (بدون `*`)
- [ ] رمز ادمین قوی و یکتا؛ حساب‌های تست حذف شده
- [ ] `DEMO_MODE=true` برای هر لینک عمومی موقت
- [ ] `.env` و `data/` در مخزن/آرشیو نیستند
- [ ] بکاپ روزانه تست‌شده (بازیابی را یک بار امتحان کنید)
- [ ] کلید TMDB و توکن‌های دیگر پس از هر اشتراک‌گذاری چرخانده شوند
- [ ] محدودیت نرخ و لاگ درخواست‌ها در Nginx/پروکسی فعال
- [ ] مجوز و حق پخش محتوا بررسی شده (متادیتا/پوستر TMDB)
