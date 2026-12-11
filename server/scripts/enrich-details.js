"use strict";

/**
 * enrich-details.js — تکمیل جزئیات عنوان‌های ایمپورت‌شده از TMDB
 *
 * برای هر عنوان یک درخواست detail + credits + translations می‌زند و
 * کارگردان، بازیگران، مدت، فصل/قسمت، کشور و خلاصه فارسی را ذخیره می‌کند.
 *
 * Usage:
 *   node scripts/enrich-details.js --limit=500 --concurrency=5
 *   node scripts/enrich-details.js --type=movie --force
 *
 * نکته: برای TMDB باید پروکسی فعال باشد:
 *   $env:NODE_USE_ENV_PROXY='1'; $env:HTTPS_PROXY='http://127.0.0.1:8088'
 */

require("dotenv").config();

const db = require("../src/db");
const { COUNTRY, LANGUAGE, yearOf, genreList } = require("../src/tmdb-maps");

const KEY = String(process.env.TMDB_API_KEY || "").trim();
const BASE = "https://api.themoviedb.org/3";
const PLACEHOLDER = "خلاصه‌ای برای این عنوان ثبت نشده است.";

const args = process.argv.slice(2);
const has = (n) => args.some((a) => a === `--${n}` || a.startsWith(`--${n}=`));
const val = (n, d) => {
  const hit = args.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.split("=").slice(1).join("=") : d;
};

const LIMIT = Math.max(0, Number(val("limit", 0)) || 0);
const CONCURRENCY = Math.min(Math.max(Number(val("concurrency", 5)) || 5, 1), 12);
const TYPE = ["movie", "series", "both"].includes(val("type", "both")) ? val("type", "both") : "both";
const FORCE = has("force");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pickOverview(row) {
  const main = String(row.overview || "").trim();
  if (main) return main;
  const translations = (row.translations && row.translations.translations) || [];
  const fa = translations.find((t) => t.iso_639_1 === "fa");
  if (fa && fa.data && String(fa.data.overview || "").trim()) return String(fa.data.overview).trim();
  const en = translations.find((t) => t.iso_639_1 === "en");
  if (en && en.data && String(en.data.overview || "").trim()) return String(en.data.overview).trim();
  return "";
}

function buildPatch(row, isTv) {
  const credits = row.credits || {};
  const crew = credits.crew || [];
  const cast = credits.cast || [];

  const directors = crew
    .filter((p) => p.job === "Director")
    .map((p) => p.name)
    .filter(Boolean);
  const creators = (row.created_by || []).map((p) => p.name).filter(Boolean);
  const directorNames = isTv ? [...new Set([...creators, ...directors])] : [...new Set(directors)];

  const castNames = cast
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    .map((p) => p.name)
    .filter(Boolean)
    .slice(0, 8);

  const runtime = isTv
    ? Number((row.episode_run_time || [])[0] || row.last_episode_to_air?.runtime || row.last_episode_to_air?.episode_run_time || 0)
    : Number(row.runtime || 0);

  const countryCode =
    ((row.production_countries || [])[0] || {}).iso_3166_1 ||
    (row.origin_country || [])[0] ||
    "";

  const overview = pickOverview(row);

  return {
    title: row.title || row.name || "",
    original: row.original_title || row.original_name || "",
    year: yearOf(row.release_date || row.first_air_date),
    rating: Math.round(Number(row.vote_average || 0) * 10) / 10,
    votes: Number(row.vote_count || 0),
    genres: genreList((row.genres || []).map((g) => g.id)),
    director: directorNames.join("، "),
    cast: castNames,
    duration: runtime || (isTv ? 45 : 0),
    country: COUNTRY[countryCode] || "",
    language: LANGUAGE[row.original_language] || row.original_language || "",
    synopsis: overview,
    seasons: isTv ? Number(row.number_of_seasons || 0) : undefined,
    episodes: isTv ? Number(row.number_of_episodes || 0) : undefined,
    poster: row.poster_path ? `/api/poster/${String(row.poster_path).split("/").pop()}` : "",
  };
}

function isComplete(item) {
  if (FORCE) return false;
  if (!item.director || item.director === "—") return false;
  if (!Array.isArray(item.cast) || item.cast.length < 3) return false;
  if (!Number(item.duration) && item.type !== "series") return false;
  if (!item.country || item.country === "—") return false;
  if (!item.synopsis || item.synopsis.startsWith("خلاصه‌ای")) return false;
  if (item.type === "series" && (!Number(item.seasons) || !Number(item.episodes))) return false;
  return true;
}

const selectAll = db.prepare("SELECT id, type, payload FROM titles");
const update = db.prepare(`
  UPDATE titles
  SET title = ?, original = ?, year = ?, rating = ?, genres = ?, payload = ?
  WHERE id = ?
`);

const rows = selectAll
  .all()
  .filter((row) => (TYPE === "both" ? true : row.type === TYPE))
  .map((row) => {
    let payload = null;
    try {
      payload = JSON.parse(row.payload);
    } catch {}
    return { id: row.id, type: row.type, payload };
  })
  .filter((row) => row.payload && row.payload.origin === "tmdb" && row.payload.tmdbID);

const todo = rows.filter((row) => !isComplete(row.payload));
const queue = LIMIT ? todo.slice(0, LIMIT) : todo;

console.log(
  `enrich • candidates ${rows.length} • todo ${todo.length} • this run ${queue.length} • concurrency ${CONCURRENCY} • force ${FORCE}`,
);

if (!KEY) {
  console.error("TMDB_API_KEY در server/.env خالی است.");
  process.exit(1);
}

async function tmdb(pathname, tries = 4) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const url = `${BASE}${pathname}${pathname.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(KEY)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (res.status === 401) throw new Error("کلید TMDB نامعتبر است (401)");
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return await res.json();
    } catch (error) {
      if (String(error.message).includes("401")) throw error;
      if (attempt === tries) throw error;
      await sleep(1000 * attempt);
    }
  }
}

let done = 0;
let ok = 0;
let failed = 0;
let skipped = 0;
let index = 0;

async function worker() {
  while (true) {
    const i = index++;
    if (i >= queue.length) return;
    const row = queue[i];
    const isTv = row.type === "series";
    const tmdbID = row.payload.tmdbID;

    try {
      const data = await tmdb(
        `/${isTv ? "tv" : "movie"}/${tmdbID}?language=fa-IR&append_to_response=credits,translations`,
      );
      if (!data) {
        skipped++;
      } else {
        const patch = buildPatch(data, isTv);
        const merged = {
          ...row.payload,
          ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== "" && v != null)),
          country: patch.country || row.payload.country || "—",
          synopsis: patch.synopsis || row.payload.synopsis || PLACEHOLDER,
          genres: patch.genres.length ? patch.genres : row.payload.genres,
        };
        if (isTv) {
          merged.seasons = patch.seasons || row.payload.seasons || 0;
          merged.episodes = patch.episodes || row.payload.episodes || 0;
        }
        update.run(
          merged.title,
          merged.original || null,
          merged.year || null,
          merged.rating || null,
          JSON.stringify(merged.genres || []),
          JSON.stringify(merged),
          row.id,
        );
        ok++;
      }
    } catch (error) {
      failed++;
      if (failed <= 5) console.log(`  ! ${row.id}: ${error.message}`);
    }

    done++;
    if (done % 25 === 0 || done === queue.length) {
      console.log(`  progress: ${done}/${queue.length} (ok ${ok}, fail ${failed}, skip ${skipped})`);
    }
  }
}

(async () => {
  if (!process.env.HTTPS_PROXY && !process.env.ALL_PROXY) {
    console.log("warning: HTTPS_PROXY تنظیم نشده؛ ممکن است TMDB مستقیم بلاک باشد.");
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`\ndone. ok ${ok} • failed ${failed} • skipped ${skipped}`);
  const remaining = rows.filter((row) => {
    try {
      return !isComplete(row.payload);
    } catch {
      return true;
    }
  }).length;
  console.log(`remaining incomplete (approx, before re-read): ${Math.max(0, remaining - ok)}`);
})().catch((error) => {
  console.error("enrich failed:", error.message);
  process.exit(1);
});
