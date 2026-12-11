# قرارداد API — openmovie

نسخه: `v1` • همهٔ پاسخ‌ها JSON هستند • احراز هویت با کوکی نشست `om_session` (httpOnly).

## اتصال فرانت‌اند

در `assets/config.js`:

```js
window.OpenMovieConfig = {
  apiBase: "https://api.example.com", // خالی = همان مبدأ، با بازگشت خودکار به حالت محلی
  autoSameOrigin: true, // وقتی apiBase خالی است، /api همان مبدأ را امتحان کن
  mediaBase: "https://media.example.com", // خالی = منبع پخش تنظیم نشده
  ...
};
```

- اگر `apiBase` پر باشد، درخواست‌ها به همان مبدأ می‌روند. اگر `apiBase` خالی و `autoSameOrigin` روشن باشد، فرانت‌اند ابتدا `GET /api/health` را روی همان مبدأ امتحان می‌کند؛ پاسخ معتبر یعنی حالت واقعی، و در غیر این صورت به حالت نمایشی برمی‌گردد.
- این حالت وقتی بک‌اند خودش فرانت‌اند را سرو می‌کند (`SERVE_STATIC`) بدون پیکربندی کار می‌کند.
- اگر سرور در دسترس نباشد یا پاسخ سلامت معتبر نباشد، سایت به‌صورت خودکار به حالت محلی برمی‌گردد (`OpenMovieAPI.degraded === true`).
- در استقرار واقعی، `apiBase` را صریح روی دامنهٔ API بگذارید تا یک درخواست آزمایشی اضافه انجام نشود.
- درخواست‌ها با `credentials: "include"` ارسال می‌شوند؛ پس سرور باید CORS با credentials را برای دامنهٔ فرانت‌اند مجاز کند (`CORS_ORIGIN`).
- پاسخ‌های `/api` با `Cache-Control: no-store` ارسال می‌شوند و Service Worker هم مسیرهای `/api` را کش نمی‌کند.
- تست دودی: `cd server && npm run test:api` (سرور باید در حال اجرا باشد).

## کدهای خطا

| کد HTTP | معنا |
| --- | --- |
| 400 | ورودی نامعتبر (`invalid_email`، `weak_password`، `invalid_name`، `invalid_ids`، `invalid_title`، `invalid_media`) |
| 401 | نیاز به ورود یا ایمیل/گذرواژهٔ اشتباه |
| 403 | دسترسی نداری (مثلاً بخش مدیر برای کاربر عادی یا حذف عنوان محافظت‌شده با `protected_title`) |
| 404 | عنوان یا مسیر پیدا نشد |
| 409 | ایمیل تکراری (`email_taken`) یا شناسهٔ تکراری (`id_taken`) |
| 429 | تلاش زیاد؛ محدودیت موقت |
| 500 | خطای داخلی |

بدنهٔ خطا:

```json
{ "message": "پیام قابل نمایش به کاربر", "code": "bad_credentials" }
```

---

## سلامت

### `GET /api/health`

```json
{ "ok": true, "name": "openmovie-api", "version": "v1", "time": "2026-11-06T10:00:00.000Z" }
```

---

## مسیرهای عمومی (خارج از `/api`)

| مسیر | توضیح |
| --- | --- |
| `GET /t/:id` | صفحهٔ سبک با متاتگ‌های Open Graph برای اشتراک‌گذاری + ریدایرکت به `/#/title/:id` |
| `GET /sitemap.xml` | نقشهٔ سایت پویا از کل کتابخانه (تا ۵۰٬۰۰۰ عنوان) |
| `GET /terms` | قوانین استفاده |
| `GET /privacy` | سیاست حریم خصوصی |
| `GET /contact` | تماس، گزارش محتوا و حق نشر |

---

## عنوان‌ها

### `GET /api/titles`

پارامترهای اختیاری:

| پارامتر | نوع | توضیح |
| --- | --- | --- |
| `type` | `movie` \| `series` | فیلتر نوع |
| `genre` | string | فیلتر ژانر (تطابق کامل) |
| `q` | string | جستجوی متنی در عنوان، بازیگر، سازنده، ... |
| `sort` | `rating` \| `newest` \| `title` | مرتب‌سازی (`rating` = امتیاز وزنی بر پایهٔ تعداد رأی) |
| `limit` | number | حداکثر ۲۰۰ (پیش‌فرض ۲۰۰) |
| `offset` | number | شروع صفحه‌بندی |

```json
{
  "items": [{ "id": "tmdb-m-27205", "title": "تلقین", "type": "movie", "rating": 8.4, "votes": 38000, "...": "..." }],
  "total": 9799,
  "limit": 200,
  "offset": 0
}
```

### `GET /api/titles/:id`

```json
{ "item": { "id": "inception", "title": "تلقین", "...": "..." } }
```

---

## احراز هویت

### `POST /api/auth/signup`

```json
{ "name": "سارا", "email": "sara@example.com", "password": "secret123" }
```

پاسخ `201`:

```json
{ "user": { "id": "usr_...", "name": "سارا", "email": "sara@example.com", "plan": "free", "role": "user", "createdAt": "..." } }
```

همراه با `Set-Cookie: om_session=...; HttpOnly; SameSite=Lax; Path=/`.

### `POST /api/auth/login`

```json
{ "email": "sara@example.com", "password": "secret123" }
```

پاسخ `200` با همان ساختار کاربر و کوکی نشست.

### `POST /api/auth/logout`

نشست فعلی را حذف و کوکی را پاک می‌کند: `{ "ok": true }`.

### `GET /api/auth/me`

```json
{ "user": { "id": "usr_...", "name": "سارا", "email": "sara@example.com", "plan": "free", "role": "user" } }
```

یا `{ "user": null }` وقتی وارد نشده باشد.

---

## حساب کاربری (نیازمند ورود)

### `GET /api/me/favorites`

```json
{ "ids": ["inception", "elden-ring"] }
```

### `PUT /api/me/favorites`

```json
{ "ids": ["inception", "elden-ring"] }
```

کل لیست را جایگزین می‌کند. شناسه‌های نامعتبر حذف می‌شوند و پاسخ همان لیست پاک‌شده است.

### `GET /api/me/progress`

```json
{
  "items": [
    { "titleId": "inception", "position": 1500, "duration": 8880, "updatedAt": "2026-11-06T10:00:00.000Z" }
  ]
}
```

`position` و `duration` به ثانیه هستند.

### `PUT /api/me/progress/:titleId`

```json
{ "position": 1500, "duration": 8880 }
```

```json
{ "ok": true, "titleId": "inception", "position": 1500, "duration": 8880 }
```

---

## مدیریت محتوا (فقط نقش `admin`)

ساخت حساب مدیر:

```bash
cd server
ADMIN_NAME="آقای مدیر" ADMIN_EMAIL="admin@openmovie.local" ADMIN_PASSWORD="یک-گذرواژهٔ-قوی" npm run create:admin
```

اگر ایمیل از قبل وجود داشته باشد، همان حساب به `role = 'admin'` ارتقا می‌یابد. سطر `role` در پاسخ ورود و `me` برگردانده می‌شود.

همهٔ مسیرهای زیر به نشست مدیر نیاز دارند:

- مهمان → `401`
- کاربر عادی → `403` با `{ "message": "این بخش فقط برای مدیر سایت است." }`

### `GET /api/admin/titles`

فقط عنوان‌هایی که مدیر ساخته است (`payload.origin === "admin"`):

```json
{ "items": [{ "id": "custom-...", "title": "فیلم من", "type": "movie", "media": { "src": "https://.../movie.mp4" }, "origin": "admin" }] }
```

### `POST /api/admin/titles`

افزودن یا ویرایش (اگر `id` موجود باشد). نمونه:

```json
{
  "title": "فیلم شبانهٔ من",
  "type": "movie",
  "mediaSrc": "https://media.example.com/movie.mp4",
  "poster": "https://media.example.com/poster.jpg",
  "year": 2026,
  "rating": 8.5,
  "genres": "اکشن، درام",
  "colors": ["#db2777", "#1c0714"],
  "synopsis": "توضیح کوتاه"
}
```

### `POST /api/admin/preview`

خواندن نام و پوستر از متادیتای یک صفحه (فقط مدیر):

```json
{ "url": "https://example.com/movie/dune" }
```

پاسخ: `{ "title": "...", "image": "https://.../cover.jpg", "description": "..." }`
(فقط `http/https`؛ آدرس‌های داخلی و خصوصی مسدود هستند.)

### `POST /api/admin/links`

افزودن گروهی لینک پخش به عنوان‌های موجود. هر خط: «شناسه یا عنوان» + `|` یا تب/کاما + آدرس رسانه.

```json
{
  "text": "tmdb-m-550 | https://cdn.example.com/fight-club/master.m3u8\nبازی تاج‌وتخت | https://cdn.example.com/got/master.m3u8"
}
```

پاسخ:

```json
{
  "updated": 2,
  "skipped": 0,
  "items": [{ "id": "tmdb-m-550", "src": "https://..." }],
  "errors": []
}
```

- حداکثر ۱۰۰۰ خط در هر درخواست.
- شناسهٔ عددی TMDB اگر بین فیلم و سریال مشترک باشد، رد می‌شود؛ از `tmdb-m-…` یا `tmdb-s-…` استفاده کنید.
- عنوان تکراری هم رد می‌شود؛ شناسه دقیق بدهید.
- نسخهٔ خط فرمان: `node scripts/import-links.js --file=links.csv [--dry]`

- `type`: `movie` | `series`
- `poster`: آدرس تصویر پوستر (اختیاری، `http(s)` یا مسیر نسبی)
- `mediaSrc`: فقط `http(s)`، مسیر نسبی (`/`، `./`) یا `assets/` مجاز است.
- پاسخ ساخت `201` و ویرایش `200` با `{ "item": { ... } }`.
- شناسهٔ تکراری برای عنوان جدید → `409` با `id_taken`.
- عنوان باید حداقل ۲ حرف و رسانه معتبر داشته باشد، وگرنه `400`.

### `DELETE /api/admin/titles/:id`

حذف عنوان ساختهٔ مدیر: `{ "ok": true, "id": "custom-..." }`.
عنوان‌های پیش‌فرض کتابخانه (`origin` غیر از `admin`) با `403` و `protected_title` محافظت می‌شوند.

> پنل فرانت‌اند در حالت نمایشی (بدون بک‌اند) غیرفعال است و خطای `admin_requires_remote` می‌دهد.

---

## نمونهٔ curl

```bash
curl -i -X POST http://localhost:4000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Sara","email":"sara@example.com","password":"secret123"}'

curl http://localhost:4000/api/titles?type=movie\&sort=rating
```

برای نگه‌داشتن کوکی در تست:

```bash
curl -c cookies.txt -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"sara@example.com","password":"secret123"}'

curl -b cookies.txt http://localhost:4000/api/me/favorites
```

## نکات امنیتی برای تولید

- کوکی در تولید باید `Secure` باشد: `COOKIE_SECURE=true`.
- `CORS_ORIGIN` را دقیقاً دامنهٔ فرانت‌اند بگذارید؛ از `*` استفاده نکنید.
- محدودیت تلاش ورود فعلی در حافظه است؛ برای چند نمونهٔ سرور از Redis استفاده کنید.
- گذرواژه‌ها با `scrypt` هش می‌شوند؛ در مقیاس بالا `argon2id` را در نظر بگیرید.
- پشت HTTPS و Reverse Proxy (Nginx/Caddy) اجرا شود.
- برای بازیابی گذرواژه و تأیید ایمیل، سرویس ایمیل transactional لازم است.
