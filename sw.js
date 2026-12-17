/* ============================================================
   openmovie — Service Worker
   پوستهٔ سایت را کش می‌کند تا اجرای دوباره سریع و آفلاین‌پذیر باشد.
   ============================================================ */

const CACHE = "openmovie-v24";
const SHELL = [
  "./index.html",
  "./assets/styles.css",
  "./assets/clay.css",
  "./assets/data.js",
  "./assets/config.js",
  "./assets/catalog.js",
  "./assets/api.js",
  "./assets/app-release.js",
  "./assets/light.css",
  "./assets/cinema.css",
  "./assets/app.js",
  "./assets/logo.webp",
  "./assets/wordmark.webp",
  "./assets/icon.svg",
  "./assets/icon-maskable.svg",
  "./manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* پاسخ‌های API هرگز نباید از کش برگردند */
  if (url.pathname.startsWith("/api/")) return;

  /* رسانه و درخواست‌های Range را از کش بیرون بگذار */
  if (request.destination === "video" || request.destination === "audio") return;
  if (request.headers.has("range")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  /* برای فایل‌های نسخه‌دار (?v=) اول شبکه را امتحان می‌کنیم تا بعد از
     استقرار نسخهٔ تازه، فایل قدیمی از کش نیاید. آفلاین از کش می‌خوانیم
     و در نبود تطابق دقیق، نسخهٔ بدون کوئری را امتحان می‌کنیم. */
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const exact = await caches.match(request);
        if (exact) return exact;
        const fallback = await caches.match(url.pathname);
        return fallback || Response.error();
      })
  );
});
