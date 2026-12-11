"use strict";

/**
 * dedupe-tmdb.js — حذف عنوان‌های تکراری با tmdbID یکسان
 *
 * رکورد غنی‌تر (دارای لینک پخش / اطلاعات کامل‌تر) نگه داشته می‌شود،
 * فیلدهای خالی از رکورد دیگر پر می‌شود و علاقه‌مندی‌ها و پیشرفت
 * تماشای کاربران به شناسهٔ باقی‌مانده منتقل می‌شوند.
 *
 * Usage:
 *   node scripts/dedupe-tmdb.js --dry
 *   node scripts/dedupe-tmdb.js
 */

require("dotenv").config();

const db = require("../src/db");

const DRY = process.argv.includes("--dry");

function completeness(item) {
  let score = 0;
  if (item.media && item.media.src) score += 100;
  if (item.director && item.director !== "—") score += 10;
  score += Math.min((item.cast || []).length, 8);
  if (Number(item.duration)) score += 5;
  if (Number(item.seasons)) score += 2;
  if (Number(item.episodes)) score += 2;
  if (item.synopsis && !item.synopsis.startsWith("خلاصه‌ای")) score += 5;
  if (Number(item.votes)) score += 3;
  if (item.featured) score += 4;
  return score;
}

const rows = db
  .prepare("SELECT id, type, payload FROM titles")
  .all()
  .map((row) => {
    try {
      return { id: row.id, type: row.type, item: JSON.parse(row.payload) };
    } catch {
      return null;
    }
  })
  .filter(Boolean);

const groups = new Map();
for (const row of rows) {
  const tmdbID = row.item.tmdbID;
  if (!tmdbID) continue;
  const key = `${row.type}:${tmdbID}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(row);
}

const dupGroups = [...groups.values()].filter((group) => group.length > 1);
console.log(`duplicate groups: ${dupGroups.length} (rows involved: ${dupGroups.reduce((n, g) => n + g.length, 0)})`);

const moveFav = db.prepare(
  "INSERT OR IGNORE INTO favorites (user_id, title_id, created_at) SELECT user_id, ?, created_at FROM favorites WHERE title_id = ?",
);
const moveProg = db.prepare(
  `INSERT INTO progress (user_id, title_id, position, duration, updated_at)
   SELECT user_id, ?, position, duration, updated_at FROM progress WHERE title_id = ?
   ON CONFLICT(user_id, title_id) DO UPDATE SET
     position = MAX(progress.position, excluded.position),
     duration = MAX(progress.duration, excluded.duration),
     updated_at = CASE WHEN excluded.updated_at > progress.updated_at THEN excluded.updated_at ELSE progress.updated_at END`,
);
const delFav = db.prepare("DELETE FROM favorites WHERE title_id = ?");
const delProg = db.prepare("DELETE FROM progress WHERE title_id = ?");
const delTitle = db.prepare("DELETE FROM titles WHERE id = ?");
const updateTitle = db.prepare(
  "UPDATE titles SET title = ?, original = ?, year = ?, rating = ?, genres = ?, payload = ? WHERE id = ?",
);

let removed = 0;
let mergedGroups = 0;

function mergePayloads(keeper, donor) {
  const merged = { ...donor, ...keeper };
  const fill = [
    "director",
    "country",
    "language",
    "duration",
    "seasons",
    "episodes",
    "poster",
    "synopsis",
    "original",
    "votes",
    "rating",
    "year",
    "featured",
    "platform",
    "colors",
  ];
  for (const key of fill) {
    const value = keeper[key];
    const donorValue = donor[key];
    const empty =
      value === undefined ||
      value === null ||
      value === "" ||
      value === "—" ||
      (Array.isArray(value) && !value.length) ||
      (typeof value === "string" && value.startsWith("خلاصه‌ای"));
    if (empty && donorValue !== undefined && donorValue !== null && donorValue !== "") {
      merged[key] = donorValue;
    }
  }
  if (!(keeper.cast || []).length && (donor.cast || []).length) merged.cast = donor.cast;
  if (!(keeper.media && keeper.media.src) && donor.media && donor.media.src) {
    merged.media = donor.media;
  }
  if (!(keeper.genres || []).length && (donor.genres || []).length) merged.genres = donor.genres;
  return merged;
}

for (const group of dupGroups) {
  const sorted = [...group].sort((a, b) => {
    /* شناسهٔ tmdb-* پایدار است؛ ایمپورت‌های بعدی همان را می‌سازند، پس آن را نگه می‌داریم */
    const aTmdb = String(a.id).startsWith("tmdb-") ? 1 : 0;
    const bTmdb = String(b.id).startsWith("tmdb-") ? 1 : 0;
    if (aTmdb !== bTmdb) return bTmdb - aTmdb;
    return completeness(b.item) - completeness(a.item);
  });

  const keeper = sorted[0];
  const donors = sorted.slice(1);

  for (const donor of donors) {
    const merged = mergePayloads(keeper.item, donor.item);
    /* عنوان دست‌چین‌شدهٔ نسخهٔ قدیمی (مثل «میان‌ستاره‌ای») از عنوان خام TMDB بهتر است */
    if (String(keeper.id).startsWith("tmdb-") && !String(donor.id).startsWith("tmdb-")) {
      if (donor.item.title) merged.title = donor.item.title;
      if (donor.item.original) merged.original = donor.item.original;
    }
    keeper.item = merged;
    removed++;
  }
  mergedGroups++;

  if (!DRY) {
    db.exec("BEGIN");
    try {
      for (const donor of donors) {
        moveFav.run(keeper.id, donor.id);
        delFav.run(donor.id);
        moveProg.run(keeper.id, donor.id);
        delProg.run(donor.id);
        delTitle.run(donor.id);
      }
      updateTitle.run(
        mergedPlayloadTitle(keeper.item),
        keeper.item.original || null,
        keeper.item.year || null,
        keeper.item.rating || null,
        JSON.stringify(keeper.item.genres || []),
        JSON.stringify(keeper.item),
        keeper.id,
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      console.error("failed group", keeper.id, error.message);
    }
  }
}

function mergedPlayloadTitle(item) {
  return item.title || "بدون عنوان";
}

const count = db.prepare("SELECT COUNT(*) AS c FROM titles").get().c;
console.log(
  `${DRY ? "dry run: " : ""}groups merged ${mergedGroups} • duplicates ${DRY ? "would be" : ""} removed ${removed} • library now: ${count}`,
);
