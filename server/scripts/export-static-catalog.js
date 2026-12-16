"use strict";

/*
 * openmovie — خروجی استاتیک کاتالوگ برای GitHub Pages
 *
 * جدول titles را از server/data/openmovie.db (فقط خواندنی) می‌خواند و به
 * فایل‌های JSON تکه‌تکه در data/catalog/ می‌نویسد:
 *
 *   manifest.json    ← نسخه، شمارش‌ها و نقشهٔ تکه‌ها
 *   index-XX.json    ← فهرست سبک برای جستجو، فیلتر و مرتب‌سازی (۲۵۰ عنوان در هر تکه)
 *   titles-XXX.json  ← جزئیات کامل عنوان‌ها (۱۰۰ عنوان در هر تکه)
 *   home.json        ← عنوان‌های ویژهٔ صفحهٔ اصلی
 *
 * اجرا (از پوشهٔ server):
 *   node scripts/export-static-catalog.js
 *
 * دیتابیس و .env هرگز داخل این خروجی نمی‌روند؛ فقط دادهٔ جدول titles.
 */

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const ROOT = path.resolve(__dirname, "..", "..");
const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.join(ROOT, "server", "data", "openmovie.db");
const OUT_DIR = path.join(ROOT, "data", "catalog");

const INDEX_CHUNK_SIZE = 250;
const TITLE_CHUNK_SIZE = 100;
const FALLBACK_COLORS = ["#334155", "#0a0f1a"];
/* آثاری که سال انتشارشان این عدد یا بیشتر است «آینده/منتشرنشده» حساب می‌شوند
   و از فهرست‌های «بهترین» کنار گذاشته می‌شوند. */
const UPCOMING_FROM = 2026;
const INDEX_COLUMNS = [
  "id",
  "type",
  "title",
  "original",
  "year",
  "rating",
  "votes",
  "genres",
  "colors",
  "poster",
  "featured",
  "magnet",
  "director",
  "cast",
  "upcoming",
  "chunk",
];

function safeArray(text) {
  try {
    const value = JSON.parse(text || "[]");
    return Array.isArray(value) ? value : [];
  } catch (error) {
    return [];
  }
}

/* ---------- اصلاح نیم‌فاصله در متن‌های فارسی ---------- */
const ZWNJ = "\u200c";
const PERSIAN_WORD = "\\u0600-\\u06FF";
const HALF_SPACE_COMPOUNDS = [
  ["جا به جا", "جابه" + ZWNJ + "جا"],
  ["به زودی", "به" + ZWNJ + "زودی"],
  ["به عنوان", "به" + ZWNJ + "عنوان"],
  ["به صورت", "به" + ZWNJ + "صورت"],
  ["به طور", "به" + ZWNJ + "طور"],
  ["به همراه", "به" + ZWNJ + "همراه"],
  ["به دلیل", "به" + ZWNJ + "دلیل"],
  ["به اندازه", "به" + ZWNJ + "اندازه"],
  ["به راحتی", "به" + ZWNJ + "راحتی"],
  ["به خوبی", "به" + ZWNJ + "خوبی"],
  ["همه جا", "همه" + ZWNJ + "جا"],
  ["این گونه", "این" + ZWNJ + "گونه"],
  ["عامه پسند", "عامه" + ZWNJ + "پسند"],
  ["پست فطرت", "پست" + ZWNJ + "فطرت"],
];

function fixPersian(text) {
  if (!text || typeof text !== "string") return text;
  let s = text.replace(/\u00a0/g, " ");

  for (const [from, to] of HALF_SPACE_COMPOUNDS) {
    s = s.split(from).join(to);
  }

  /* «ها» و «های» و… که با فاصله جدا نوشته شده‌اند: «قصه های» → «قصه‌های» */
  s = s.replace(
    new RegExp(`([${PERSIAN_WORD}]{3,})[ \\t]+(ها|های|هایی|هایم|هایت|هایش|هایمان|هایتان|هایشان)(?![${PERSIAN_WORD}])`, "g"),
    (match, word, suffix) => word.replace(/\u200c/g, "") + ZWNJ + suffix
  );

  /* «تر» و «ترین» جدا: «بزرگ تر» → «بزرگ‌تر» */
  s = s.replace(
    new RegExp(`([${PERSIAN_WORD}]{3,})[ \\t]+(تر|ترین)(?![${PERSIAN_WORD}])`, "g"),
    (match, word, suffix) => word.replace(/\u200c/g, "") + ZWNJ + suffix
  );

  /* پیشوند «می» و «نمی» با فاصله: «می شود» → «می‌شود» */
  s = s.replace(
    new RegExp(`(^|[\\s(«"'])(ن?می)[ \\t]+([${PERSIAN_WORD}])`, "g"),
    (match, before, prefix, next) => before + prefix + ZWNJ + next
  );

  /* فاصلهٔ اضافه قبل از علائم و بین کلمات */
  s = s.replace(/[ \t]+([،؛:!؟?])/g, "$1");
  s = s.replace(/[ \t]{2,}/g, " ");
  return s.trim();
}

function parseRow(row) {
  let item = {};
  try {
    item = JSON.parse(row.payload) || {};
  } catch (error) {
    item = {};
  }

  const genres = Array.isArray(item.genres) && item.genres.length ? item.genres : safeArray(row.genres);
  const colors =
    Array.isArray(item.colors) && item.colors.length >= 2 ? item.colors.slice(0, 2) : FALLBACK_COLORS.slice();
  const cast = Array.isArray(item.cast) ? item.cast : [];

  const out = {
    ...item,
    id: row.id,
    type: row.type,
    title: item.title || row.title || row.id,
    original: item.original || row.original || "",
    year: Number(item.year != null ? item.year : row.year) || 0,
    rating: Number(item.rating != null ? item.rating : row.rating) || 0,
    genres,
    cast,
    colors,
  };

  if (!out.synopsis) out.synopsis = "";
  if (!out.director) out.director = "";

  /* پوستر: مسیر کش‌شدهٔ سرور (/api/poster/...) به نسخهٔ WebP استاتیک در
     data/media/posters/ نگاشت می‌شود؛ نشانی TMDB هم برای پشتیبان نگه داشته می‌شود. */
  const rawPoster = String(item.poster || "").trim();
  out.poster = "";
  if (rawPoster.startsWith("/api/poster/")) {
    const base = path.basename(rawPoster.slice("/api/poster/".length));
    const stem = base.replace(/\.[a-z0-9]+$/i, "");
    if (stem) {
      const rel = `data/media/posters/${stem.slice(0, 2).toLowerCase()}/${stem}.webp`;
      if (fs.existsSync(path.join(ROOT, rel))) out.poster = rel;
      out.posterTmdb = `https://image.tmdb.org/t/p/w342/${base}`;
    }
  } else if (/^https?:\/\//i.test(rawPoster)) {
    out.poster = rawPoster;
  } else if (rawPoster && fs.existsSync(path.join(ROOT, rawPoster))) {
    out.poster = rawPoster;
  }
  if (!out.poster) delete out.posterTmdb;

  if (out.magnet != null && String(out.magnet).trim() === "") delete out.magnet;

  /* متن‌های فارسی با نیم‌فاصلهٔ درست */
  out.title = fixPersian(out.title);
  out.original = fixPersian(out.original);
  out.synopsis = fixPersian(out.synopsis);
  out.director = fixPersian(out.director);
  if (Array.isArray(out.genres)) out.genres = out.genres.map((g) => fixPersian(String(g)));
  if (Array.isArray(out.cast)) out.cast = out.cast.map((c) => fixPersian(String(c)));
  return out;
}

function toIndexRow(item, chunk) {
  return [
    item.id,
    item.type,
    item.title,
    item.original || "",
    item.year || 0,
    item.rating || 0,
    Number(item.votes) || 0,
    item.genres || [],
    item.colors || FALLBACK_COLORS,
    item.poster || "",
    item.featured ? 1 : 0,
    item.magnet || "",
    item.director || "",
    item.cast || [],
    Number(item.year) >= UPCOMING_FROM ? 1 : 0,
    chunk,
  ];
}

function pad(value, width) {
  return String(value).padStart(width, "0");
}

function weightedRating(item) {
  const rating = Number(item && item.rating) || 0;
  const votes = Number(item && item.votes) || 0;
  return (votes * rating + 1500 * 6.8) / (votes + 1500);
}

function sortItems(items, mode) {
  const copy = [...items];
  if (mode === "newest") {
    copy.sort((a, b) => b.year - a.year || weightedRating(b) - weightedRating(a));
  } else if (mode === "title") {
    copy.sort((a, b) => String(a.title).localeCompare(String(b.title), "fa"));
  } else {
    copy.sort((a, b) => weightedRating(b) - weightedRating(a) || b.year - a.year);
  }
  return copy;
}

/* عنوان‌های «آینده» یا «بدون امتیاز» نباید در فهرست‌های بهترین‌ها بیایند */
function isBestEligible(item) {
  if (!item) return false;
  if (Number(item.year) >= UPCOMING_FROM) return false;
  if (!(Number(item.rating) > 0)) return false;
  if (!(Number(item.votes) > 0)) return false;
  return true;
}

function pickHomeFeatured(items) {
  const pool = items.filter(isBestEligible);
  let featured = pool.filter((item) => item.featured);
  if (featured.length < 3) {
    const strong = pool.filter(
      (item) => item.poster && Number(item.rating) >= 7.5 && Number(item.votes) >= 1500
    );
    const fallback = strong.length
      ? strong
      : pool.filter((item) => item.poster && Number(item.rating) >= 7);
    const picks = sortItems(fallback, "rating").slice(0, 5);
    featured = picks.length ? picks : sortItems(pool, "rating").slice(0, 3);
  }
  return featured.slice(0, 6);
}

function main() {
  if (!fs.existsSync(DB_PATH)) {
    console.error("دیتابیس پیدا نشد:", DB_PATH);
    process.exit(1);
  }

  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  let rows;
  try {
    rows = db.prepare("SELECT id, type, title, original, year, rating, genres, payload FROM titles").all();
  } finally {
    db.close();
  }

  const items = rows.map(parseRow).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const total = items.length;
  if (!total) {
    console.error("جدول titles خالی است.");
    process.exit(1);
  }

  const titleChunks = Math.ceil(total / TITLE_CHUNK_SIZE);
  const indexChunks = Math.ceil(total / INDEX_CHUNK_SIZE);
  const titleWidth = Math.max(3, String(titleChunks - 1).length);
  const indexWidth = Math.max(2, String(indexChunks - 1).length);

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let titlesBytes = 0;
  let indexBytes = 0;

  const indexRows = [];

  for (let c = 0; c < titleChunks; c += 1) {
    const chunk = items.slice(c * TITLE_CHUNK_SIZE, (c + 1) * TITLE_CHUNK_SIZE);
    const file = `${pad(c, titleWidth)}.json`;
    // نام‌گذاری: titles-000.json
    const name = `titles-${file}`;
    const json = JSON.stringify(chunk);
    fs.writeFileSync(path.join(OUT_DIR, name), json, "utf8");
    titlesBytes += Buffer.byteLength(json);
    for (const item of chunk) indexRows.push(toIndexRow(item, c));
  }
  // indexRows بر اساس ترتیب items است (id صعودی) و شمارهٔ تکهٔ هر عنوان را دارد

  for (let c = 0; c < indexChunks; c += 1) {
    const part = indexRows.slice(c * INDEX_CHUNK_SIZE, (c + 1) * INDEX_CHUNK_SIZE);
    const payload = { cols: INDEX_COLUMNS, rows: part };
    const json = JSON.stringify(payload);
    fs.writeFileSync(path.join(OUT_DIR, `index-${pad(c, indexWidth)}.json`), json, "utf8");
    indexBytes += Buffer.byteLength(json);
  }

  const counts = { movie: 0, series: 0 };
  for (const item of items) {
    if (counts[item.type] != null) counts[item.type] += 1;
    else counts[item.type] = 1;
  }

  const featured = pickHomeFeatured(items);
  fs.writeFileSync(
    path.join(OUT_DIR, "home.json"),
    JSON.stringify({ featured }),
    "utf8"
  );

  const manifest = {
    version: 1,
    name: "openmovie-catalog",
    generatedAt: new Date().toISOString(),
    source: "server/data/openmovie.db",
    total,
    counts,
    columns: INDEX_COLUMNS,
    index: { prefix: "index-", width: indexWidth, count: indexChunks, chunkSize: INDEX_CHUNK_SIZE },
    titles: { prefix: "titles-", width: titleWidth, count: titleChunks, chunkSize: TITLE_CHUNK_SIZE },
    home: "home.json",
  };
  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  console.log(`total: ${total} (movie ${counts.movie || 0}, series ${counts.series || 0})`);
  console.log(`index: ${indexChunks} files x ${INDEX_CHUNK_SIZE}  (${(indexBytes / 1048576).toFixed(2)} MB)`);
  console.log(`titles: ${titleChunks} files x ${TITLE_CHUNK_SIZE}  (${(titlesBytes / 1048576).toFixed(2)} MB)`);
  console.log(`home: ${featured.length} featured`);
  console.log(`output: ${OUT_DIR}`);
}

main();
