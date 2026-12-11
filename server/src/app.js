"use strict";

require("dotenv").config();

const path = require("node:path");
const fs = require("node:fs");
const zlib = require("node:zlib");
const express = require("express");
const db = require("./db");
const { attachUser } = require("./auth");

const titlesRouter = require("./routes/titles");
const authRouter = require("./routes/auth");
const meRouter = require("./routes/me");
const adminRouter = require("./routes/admin");

const app = express();
const PORT = Number(process.env.PORT || 4000);
const ROOT = path.join(__dirname, "..", "..");
const ORIGINS = String(process.env.CORS_ORIGIN || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.set("trust proxy", 1);

/* ---------- کوکی‌ها ---------- */
app.use((req, res, next) => {
  const cookies = {};
  String(req.headers.cookie || "")
    .split(";")
    .forEach((part) => {
      const index = part.indexOf("=");
      if (index === -1) return;
      const key = part.slice(0, index).trim();
      const value = part.slice(index + 1).trim();
      if (key) cookies[key] = decodeURIComponent(value);
    });
  req.cookies = cookies;
  next();
});

/* ---------- فشرده‌سازی پاسخ‌ها (gzip) ---------- */
app.use((req, res, next) => {
  const accept = String(req.headers["accept-encoding"] || "");
  if (!/gzip/i.test(accept)) return next();
  const originalSend = res.send.bind(res);
  res.send = (body) => {
    try {
      if (
        body &&
        (Buffer.isBuffer(body) || typeof body === "string") &&
        !res.getHeader("Content-Encoding")
      ) {
        const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
        if (buffer.length > 1024) {
          const compressed = zlib.gzipSync(buffer, { level: 6 });
          res.setHeader("Content-Encoding", "gzip");
          res.setHeader("Vary", "Accept-Encoding");
          res.removeHeader("Content-Length");
          body = compressed;
        }
      }
    } catch (error) {
      /* در صورت خطا پاسخ بدون فشرده‌سازی ارسال می‌شود */
    }
    return originalSend(body);
  };
  next();
});

/* ---------- CORS ---------- */
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (ORIGINS.includes(origin) || ORIGINS.includes("*"))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: "120kb" }));

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

app.use(attachUser);

/* ---------- کش پوسترهای TMDB ---------- */
const POSTERS_DIR = path.join(__dirname, "..", "data", "posters");
fs.mkdirSync(POSTERS_DIR, { recursive: true });

function imageType(file) {
  const ext = path.extname(file).slice(1).toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "jpeg") return "image/jpeg";
  return ext === "jpg" ? "image/jpeg" : "application/octet-stream";
}

app.get("/api/poster/:file", async (req, res) => {
  const file = String(req.params.file || "");
  if (!/^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(file)) {
    return res.status(400).end();
  }

  const local = path.join(POSTERS_DIR, file);
  if (fs.existsSync(local)) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("Content-Type", imageType(file));
    return res.sendFile(local);
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const upstream = await fetch(`https://image.tmdb.org/t/p/w342/${file}`, {
        signal: AbortSignal.timeout(9000),
      });
      if (!upstream.ok) throw new Error(String(upstream.status));
      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length < 1000) throw new Error("empty image");
      fs.writeFileSync(local, buffer);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Content-Type", upstream.headers.get("content-type") || imageType(file));
      return res.send(buffer);
    } catch {
      await new Promise((r) => setTimeout(r, 600 + attempt * 600));
    }
  }

  res.status(502).end();
});

/* ---------- محدودیت سادهٔ تلاش ورود ---------- */
const attempts = new Map();

function authLimiter(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const entry = attempts.get(key) || { count: 0, reset: now + windowMs };

  if (now > entry.reset) {
    entry.count = 0;
    entry.reset = now + windowMs;
  }

  entry.count += 1;
  attempts.set(key, entry);

  if (entry.count > 40) {
    return res.status(429).json({ message: "تلاش‌های زیاد؛ کمی بعد دوباره امتحان کن." });
  }
  next();
}

/* ---------- API ---------- */
app.use("/api", (req, res, next) => {
  /* پاسخ‌های حساب و پیشرفت نباید در مرورگر یا پروکسی کش شوند */
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    name: "openmovie-api",
    version: "v1",
    time: new Date().toISOString(),
  });
});

app.use("/api/titles", titlesRouter);
app.use(
  "/api/auth",
  (req, res, next) => {
    /* فقط تلاش‌های ورود/ثبت‌نام محدود می‌شوند، نه خروج */
    const sensitive = req.method === "POST" && (req.path === "/login" || req.path === "/signup");
    return sensitive ? authLimiter(req, res, next) : next();
  },
  authRouter
);
app.use("/api/me", meRouter);
app.use("/api/admin", adminRouter);

app.use("/api", (req, res) => {
  res.status(404).json({ message: "این مسیر API وجود ندارد." });
});

/* ---------- صفحهٔ اشتراک‌گذاری با پیش‌نمایش Open Graph ---------- */
function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

app.get("/t/:id", (req, res) => {
  const row = db.prepare("SELECT payload FROM titles WHERE id = ?").get(String(req.params.id));
  if (!row) {
    return res.status(404).type("html").send("<!doctype html><html lang=\"fa\"><meta charset=\"utf-8\"><title>پیدا نشد</title><p>این عنوان پیدا نشد.</p>");
  }

  let item;
  try {
    item = JSON.parse(row.payload);
  } catch {
    return res.status(500).type("html").send("خطای داده");
  }

  const origin = `${req.protocol}://${req.get("host")}`;
  const image = item.poster
    ? /^https?:\/\//i.test(item.poster)
      ? item.poster
      : `${origin}${item.poster.startsWith("/") ? "" : "/"}${item.poster}`
    : `${origin}/assets/icon.svg`;
  const target = `/#/title/${encodeURIComponent(item.id)}`;
  const title = `${item.title}${item.year ? ` (${item.year})` : ""} | openmovie`;
  const description = String(item.synopsis || "").slice(0, 200);

  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="canonical" href="${escapeHtml(`${origin}${target}`)}" />
<meta property="og:type" content="video.${item.type === "series" ? "tv_show" : "movie"}" />
<meta property="og:site_name" content="openmovie" />
<meta property="og:locale" content="fa_IR" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:image" content="${escapeHtml(image)}" />
<meta property="og:url" content="${escapeHtml(`${origin}/t/${encodeURIComponent(item.id)}`)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapeHtml(title)}" />
<meta name="twitter:description" content="${escapeHtml(description)}" />
<meta name="twitter:image" content="${escapeHtml(image)}" />
<meta http-equiv="refresh" content="0;url=${escapeHtml(target)}" />
<script>location.replace(${JSON.stringify(target).replace(/</g, "\\u003c")});</script>
</head>
<body style="font-family:Tahoma,sans-serif;background:#0b0f19;color:#e8eefc;padding:24px">
<p>در حال رفتن به صفحهٔ <a style="color:#ffb454" href="${escapeHtml(target)}">${escapeHtml(item.title)}</a>…</p>
</body>
</html>`;

  res.setHeader("Cache-Control", "public, max-age=300");
  res.type("html").send(html);
});

/* ---------- نقشهٔ سایت پویا ---------- */
app.get("/sitemap.xml", (req, res) => {
  const origin = String(process.env.SITE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
  const rows = db
    .prepare("SELECT id FROM titles WHERE type IN ('movie','series') ORDER BY rating DESC LIMIT 50000")
    .all();

  const urls = [
    `${origin}/`,
    `${origin}/#/browse`,
    `${origin}/#/browse?type=movie`,
    `${origin}/#/browse?type=series`,
    ...rows.map((row) => `${origin}/t/${encodeURIComponent(row.id)}`),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join("\n")}
</urlset>`;

  res.setHeader("Cache-Control", "public, max-age=3600");
  res.type("application/xml").send(xml);
});

/* ---------- سرو کردن فرانت‌اند (فقط توسعه/استقرار ساده) ---------- */
if (String(process.env.SERVE_STATIC) !== "false") {
  app.use(
    "/assets",
    express.static(path.join(ROOT, "assets"), {
      maxAge: "1h",
      immutable: false,
      dotfiles: "ignore",
    })
  );

  const files = ["index.html", "manifest.webmanifest", "sw.js", "robots.txt", "sitemap.xml"];
  files.forEach((file) => {
    app.get(`/${file}`, (req, res) => {
      /* پوسته و سرویس‌ورکر باید همیشه تازه‌سازی شوند */
      if (file === "index.html" || file === "sw.js" || file === "manifest.webmanifest") {
        res.setHeader("Cache-Control", "no-cache");
      }
      res.sendFile(path.join(ROOT, file));
    });
  });

  /* صفحات حقوقی (قوانین، حریم خصوصی، تماس) */
  const legalPages = {
    "/terms": "terms.html",
    "/privacy": "privacy.html",
    "/contact": "contact.html",
  };
  Object.entries(legalPages).forEach(([route, file]) => {
    app.get(route, (req, res) => {
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.sendFile(path.join(ROOT, "legal", file));
    });
  });

  app.get("/", (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(ROOT, "index.html"));
  });
}

/* ---------- ۴۰۴ و خطا ---------- */
app.use((req, res) => {
  res.status(404).json({ message: "مسیر پیدا نشد." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error("[openmovie]", error);
  res.status(500).json({ message: "خطای داخلی سرور." });
});

app.listen(PORT, () => {
  console.log(`openmovie API on http://localhost:${PORT}`);
  if (String(process.env.SERVE_STATIC) !== "false") {
    console.log(`frontend: http://localhost:${PORT}/`);
  }
});
