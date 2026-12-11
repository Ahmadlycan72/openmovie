/* ============================================================
   openmovie — پیکربندی زمان اجرا
   برای اتصال به بک‌اند واقعی فقط apiBase را پر کنید.
   ============================================================ */

window.OpenMovieConfig = {
  /* آدرس پایهٔ API؛ خالی یعنی «همان مبدأ» (وقتی بک‌اند فرانت‌اند را
     سرو می‌کند) و اگر API در دسترس نبود، حالت نمایشی و ذخیره‌سازی محلی */
  apiBase: "",

  /* وقتی apiBase خالی است، همان مبدأ را برای /api امتحان کن */
  autoSameOrigin: true,

  /* آدرس پایهٔ رسانه (HLS/DASH/MP4)؛ خالی یعنی منبع پخش تنظیم نشده */
  mediaBase: "",

  /* نسخهٔ قرارداد API و نسخهٔ فرانت‌اند */
  apiVersion: "v1",
  appVersion: "0.4.0",

  /* نام برند و مسیرهای ثابت */
  brand: "openmovie",
  locale: "fa-IR",

  /* قابلیت‌ها */
  features: {
    auth: true,
    watch: true,
    downloads: false,
    pwa: true,
    remoteSearch: false,
  },

  /* تنظیمات PWA */
  pwa: {
    enabled: true,
    cacheName: "openmovie-v9",
    offlineUrl: "./index.html",
  },

  /* کلیدهای ذخیره‌سازی محلی */
  storage: {
    favorites: "openmovie:favorites",
    theme: "openmovie:theme",
    progress: "openmovie:progress",
    mockUsers: "openmovie:mock:users",
    mockSession: "openmovie:mock:session",
    mockProgress: "openmovie:mock:progress",
  },

  /* اگر قطعه‌ای از رسانه در دسترس نبود، این پیام نمایش داده می‌شود */
  mediaFallbackNote:
    "منبع پخش هنوز تنظیم نشده است. برای فعال‌کردن پخش واقعی، mediaBase یا آدرس فایل هر عنوان را در assets/config.js قرار بده.",
};
