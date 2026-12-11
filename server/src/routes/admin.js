"use strict";

const express = require("express");
const db = require("../db");
const catalog = require("../catalog-cache");
const { applyLinks } = require("../link-import");
const { requireAdmin } = require("../auth");

const router = express.Router();

const DEMO_MODE = String(process.env.DEMO_MODE || "").toLowerCase() === "true";

/* در نسخهٔ نمایشی، پنل مدیریت کاملاً بسته است */
router.use((req, res, next) => {
  if (DEMO_MODE) {
    return res.status(403).json({
      message: "این نسخهٔ نمایشی است و پنل مدیریت در آن غیرفعال است.",
      code: "demo_mode",
    });
  }
  next();
});

router.use(requireAdmin);

const PREVIEW_MAX = 512 * 1024;

function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function isPrivateHost(host) {
  return /^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
    String(host || "")
  );
}

/* POST /api/admin/preview - read title/poster from a page */
router.post("/preview", async (req, res) => {
  const raw = String((req.body && req.body.url) || "").trim();
  let target;
  try {
    target = new URL(raw);
  } catch (error) {
    return res.status(400).json({ message: "لینک نامعتبر است." });
  }
  if (!/^https?:$/.test(target.protocol) || isPrivateHost(target.hostname)) {
    return res.status(400).json({ message: "این لینک قابل بررسی نیست." });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const response = await fetch(target.href, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) openmovie-preview",
        accept: "text/html,application/xhtml+xml",
      },
    });
    clearTimeout(timer);

    const type = String(response.headers.get("content-type") || "");
    if (!/text\/html|application\/xhtml/i.test(type)) {
      return res.json({ title: "", image: "", description: "" });
    }

    const html = (await response.text()).slice(0, PREVIEW_MAX);
    const grab = (pattern) => {
      const match = html.match(pattern);
      return match ? decodeEntities(match[1]) : "";
    };

    const title =
      grab(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      grab(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
      grab(/<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i) ||
      grab(/<title[^>]*>([^<]+)<\/title>/i);

    let image =
      grab(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      grab(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
      grab(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);

    const description =
      grab(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
      grab(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);

    if (image) {
      try {
        image = new URL(image, target.href).href;
      } catch (error) {
        image = "";
      }
    }

    res.json({
      title: title.slice(0, 120),
      image: /^https?:\/\//i.test(image) ? image : "",
      description: description.slice(0, 300),
    });
  } catch (error) {
    res.status(502).json({ message: "دریافت اطلاعات صفحه ناموفق بود." });
  }
});

const TYPES = new Set(["movie", "series"]);

function text(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function number(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function slug(value) {
  const clean = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return clean || `custom-${Date.now().toString(36)}`;
}

function genres(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(/[،,]/);
  return [...new Set(list.map((entry) => text(entry, 30)).filter(Boolean))].slice(0, 6);
}

function colors(value, existing) {
  const list = Array.isArray(value) ? value : [];
  const valid = list
    .map((entry) => String(entry || "").trim())
    .filter((entry) => /^#[0-9a-f]{3,8}$/i.test(entry))
    .slice(0, 2);
  if (valid.length === 2) return valid;
  if (existing && existing.length === 2) return existing;
  return ["#334155", "#0b1120"];
}

function mediaSrc(value) {
  const src = text(value, 2000);
  if (!src) return "";
  if (/^https?:\/\/[^\s]+$/i.test(src)) return src;
  if (/^(\/|\.\/|assets\/)[^\s]*$/.test(src)) return src;
  return "";
}

function normalize(body, existing) {
  const title = text(body.title, 120);
  if (title.length < 2) {
    return { error: "عنوان باید حداقل ۲ حرف باشد.", code: "invalid_title" };
  }

  const type = TYPES.has(body.type) ? body.type : "movie";
  const src = mediaSrc(body.mediaSrc || (existing && existing.media && existing.media.src));

  const id = slug(body.id || (existing && existing.id) || title);
  const director = text(body.director, 80) || "مدیر سایت";
  const base = {
    ...(existing || {}),
    id,
    type,
    title,
    original: text(body.original, 120) || title,
    year: Math.round(number(body.year, new Date().getFullYear(), 1900, 2100)),
    rating: Math.round(number(body.rating, 0, 0, 10) * 10) / 10,
    genres: genres(body.genres).length ? genres(body.genres) : ["عمومی"],
    duration: Math.round(number(body.duration, type === "movie" || type === "series" ? 120 : 0, 0, 1000)),
    director,
    cast: Array.isArray(body.cast)
      ? body.cast.map((entry) => text(entry, 60)).filter(Boolean).slice(0, 12)
      : text(body.cast, 300)
          .split(/[،,]/)
          .map((entry) => text(entry, 60))
          .filter(Boolean)
          .slice(0, 12),
    country: text(body.country, 60) || "ایران",
    language: text(body.language, 60) || "فارسی",
    colors: colors(body.colors, existing && existing.colors),
    synopsis: text(body.synopsis, 1200) || "این عنوان توسط مدیر سایت اضافه شده است.",
    media: { src },
    poster: (() => {
      const value = text(body.poster, 2000);
      if (!value) return (existing && existing.poster) || "";
      return /^https?:\/\//i.test(value) || /^(\/|\.\/|assets\/)[^\s]*$/.test(value)
        ? value
        : (existing && existing.poster) || "";
    })(),
    origin: (existing && existing.origin) || "admin",
  };

  if (!base.cast.length) base.cast = [director];

  if (!base.platform) {
    base.platform = text(body.platform, 60) || "PC";
  }

  return { item: base };
}

function save(item) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO titles (id, type, title, original, year, rating, genres, payload, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       type = excluded.type,
       title = excluded.title,
       original = excluded.original,
       year = excluded.year,
       rating = excluded.rating,
       genres = excluded.genres,
       payload = excluded.payload,
       updated_at = excluded.updated_at`
  ).run(
    item.id,
    item.type,
    item.title,
    item.original || null,
    item.year || null,
    item.rating || null,
    JSON.stringify(item.genres || []),
    JSON.stringify(item),
    now
  );
}

function payloadOf(row) {
  try {
    return JSON.parse(row.payload);
  } catch (error) {
    return null;
  }
}

/* GET /api/admin/titles — فقط عنوان‌های ساختهٔ مدیر */
router.get("/titles", (req, res) => {
  const query = String(req.query.q || "").trim().toLowerCase();
  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);

  const all = db
    .prepare("SELECT payload, updated_at FROM titles ORDER BY updated_at DESC")
    .all()
    .map((row) => payloadOf(row))
    .filter(Boolean);

  const filtered = query
    ? all.filter((item) =>
        `${item.title || ""} ${item.original || ""}`.toLowerCase().includes(query),
      )
    : all;

  res.json({ items: filtered.slice(0, limit), total: filtered.length });
});

/* POST /api/admin/titles — افزودن یا ویرایش */
router.post("/titles", (req, res) => {
  const body = req.body || {};
  const requestedId = text(body.id, 60);
  const existingRow = requestedId
    ? db.prepare("SELECT payload FROM titles WHERE id = ?").get(requestedId)
    : null;
  const existing = existingRow ? payloadOf(existingRow) : null;

  const normalized = normalize(body, existing);
  if (normalized.error) {
    return res.status(400).json({ message: normalized.error, code: normalized.code });
  }

  const item = normalized.item;
  const taken = db.prepare("SELECT id FROM titles WHERE id = ?").get(item.id);
  if (taken && (!existing || existing.id !== item.id)) {
    return res.status(409).json({ message: "این شناسه قبلاً استفاده شده است.", code: "id_taken" });
  }

  save(item);
  catalog.invalidate();
  res.status(existing ? 200 : 201).json({ item });
});

/* POST /api/admin/links — افزودن گروهی لینک پخش */
router.post("/links", (req, res) => {
  const text = String((req.body && req.body.text) || "");
  if (!text.trim()) {
    return res.status(400).json({ message: "متنی برای ایمپورت وارد نشده است.", code: "empty" });
  }

  const lineCount = text.split(/\r?\n/).filter((line) => line.trim()).length;
  if (lineCount > 1000) {
    return res.status(413).json({
      message: "حداکثر ۱۰۰۰ خط در هر بار مجاز است.",
      code: "too_many_lines",
    });
  }

  const result = applyLinks(db, text);
  catalog.invalidate();

  res.json({
    updated: result.updated.length,
    skipped: result.skipped.length,
    items: result.updated.slice(0, 50),
    errors: result.skipped.slice(0, 50),
  });
});

/* ---------- لینک سریع: فیلم (چند کیفیت) ---------- */

function parseLinkLines(lines) {
  const URL_RE = /(https?:\/\/[^\s|]+|\/(?:assets|media|video|hls|stream)\/[^\s|]+)/i;
  const out = [];
  for (const raw of Array.isArray(lines) ? lines : []) {
    const line = String(raw || "").trim().replace(/^[<("']+|[>)"']+$/g, "");
    if (!line) continue;

    const parts = line.split("|").map((part) => part.trim()).filter(Boolean);
    let src = "";
    let label = "";

    const last = parts[parts.length - 1] || "";
    if (parts.length >= 2 && URL_RE.test(last) && last.match(URL_RE)[0] === last) {
      src = last;
      label = parts.slice(0, -1).join(" | ");
    } else {
      const match = line.match(URL_RE);
      if (!match) continue;
      src = match[0];
      label = line
        .slice(0, match.index)
        .replace(/[\s|:\-–—.]+$/g, "")
        .trim();
    }

    if (!URL_RE.test(src)) continue;
    let cleanLabel = label.slice(0, 40);
    if (/^[\d\s.،,-]+$/.test(cleanLabel)) cleanLabel = "";
    out.push({ label: cleanLabel, src });
  }
  return out;
}

function readItem(id) {
  const row = db.prepare("SELECT payload FROM titles WHERE id = ?").get(id);
  if (!row) return null;
  try {
    return JSON.parse(row.payload);
  } catch {
    return null;
  }
}

function writeItem(item) {
  db.prepare("UPDATE titles SET payload = ?, updated_at = ? WHERE id = ?").run(
    JSON.stringify(item),
    new Date().toISOString(),
    item.id,
  );
  catalog.invalidate();
}

/* POST /api/admin/media — لینک فیلم (هر خط یک کیفیت) */
router.post("/media", (req, res) => {
  const id = String((req.body && req.body.id) || "");
  const lines = (req.body && req.body.links) || [];
  const item = readItem(id);
  if (!item) return res.status(404).json({ message: "عنوان پیدا نشد.", code: "not_found" });

  const parsed = parseLinkLines(lines);
  if (!parsed.length) {
    return res.status(400).json({ message: "حداقل یک لینک معتبر لازم است.", code: "invalid_links" });
  }

  const sources = parsed.map((entry, index) => ({
    label: entry.label || (parsed.length > 1 ? `کیفیت ${index + 1}` : "منبع"),
    src: entry.src,
  }));

  item.media = { ...(item.media || {}), src: sources[0].src, sources };
  writeItem(item);
  res.json({ ok: true, item });
});

/* POST /api/admin/episodes — لینک قسمت‌های یک فصل (هر خط یک قسمت) */
router.post("/episodes", (req, res) => {
  const id = String((req.body && req.body.id) || "");
  const season = Math.max(1, Math.round(Number(req.body && req.body.season) || 1));
  const lines = (req.body && req.body.links) || [];
  const item = readItem(id);
  if (!item) return res.status(404).json({ message: "عنوان پیدا نشد.", code: "not_found" });
  if (item.type !== "series") {
    return res.status(400).json({ message: "این عنوان سریال نیست.", code: "not_series" });
  }

  const parsed = parseLinkLines(lines);
  if (!parsed.length) {
    return res.status(400).json({ message: "حداقل یک لینک معتبر لازم است.", code: "invalid_links" });
  }

  const episodes = (item.media && Array.isArray(item.media.episodes) ? item.media.episodes : [])
    .filter((entry) => Number(entry.season) !== season);

  parsed.forEach((entry, index) => {
    episodes.push({
      season,
      episode: index + 1,
      title: entry.label || "",
      src: entry.src,
      sources: [{ label: entry.label || "منبع", src: entry.src }],
    });
  });

  episodes.sort((a, b) => Number(a.season) - Number(b.season) || Number(a.episode) - Number(b.episode));

  item.media = { ...(item.media || {}), episodes };
  if (!item.media.src) item.media.src = parsed[0].src;
  writeItem(item);

  const count = episodes.filter((entry) => Number(entry.season) === season).length;
  res.json({ ok: true, season, episodes: count, item });
});

/* DELETE /api/admin/titles/:id — فقط عنوان‌های ساختهٔ مدیر */
router.delete("/titles/:id", (req, res) => {
  const row = db.prepare("SELECT payload FROM titles WHERE id = ?").get(String(req.params.id));
  if (!row) {
    return res.status(404).json({ message: "این عنوان پیدا نشد.", code: "not_found" });
  }
  const item = payloadOf(row);
  if (!item || !item.origin) {
    return res.status(403).json({
      message: "عنوان‌های پیش‌فرض کتابخانه از این پنل قابل حذف نیستند.",
      code: "protected_title",
    });
  }
  db.prepare("DELETE FROM titles WHERE id = ?").run(item.id);
  catalog.invalidate();
  res.json({ ok: true, id: item.id });
});

module.exports = router;
