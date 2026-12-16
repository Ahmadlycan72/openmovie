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
  if (!out.poster) out.poster = "";
  if (out.magnet != null && String(out.magnet).trim() === "") delete out.magnet;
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

function pickHomeFeatured(items) {
  let featured = items.filter((item) => item.featured);
  if (featured.length < 3) {
    const strong = items.filter(
      (item) => item.poster && Number(item.rating) >= 7.5 && Number(item.votes) >= 1500
    );
    const pool = strong.length
      ? strong
      : items.filter((item) => item.poster && Number(item.rating) >= 7);
    const picks = sortItems(pool, "rating").slice(0, 5);
    featured = picks.length ? picks : items.slice(0, 3);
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
