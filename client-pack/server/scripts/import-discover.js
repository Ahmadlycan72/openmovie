"use strict";

/**
 * import-discover.js — ایمپورت هدفمند از TMDB discover
 *
 * برای تکمیل کتابخانه با سینمای ایران، ترکیه، کره، ژاپن، هند و ... استفاده می‌شود.
 *
 * Usage:
 *   node scripts/import-discover.js --lang=fa --type=both --pages=20
 *   node scripts/import-discover.js --lang=tr --type=series --pages=8 --min-votes=20
 *   node scripts/import-discover.js --lang=ja --genre=16 --type=series --pages=10
 *
 * نکته: با پروکسی اجرا شود:
 *   $env:NODE_USE_ENV_PROXY='1'; $env:HTTPS_PROXY='http://127.0.0.1:8088'
 */

require("dotenv").config();

const db = require("../src/db");
const { buildItem, createSaver } = require("./lib/tmdb-import");

const KEY = String(process.env.TMDB_API_KEY || "").trim();
const BASE = "https://api.themoviedb.org/3";

const args = process.argv.slice(2);
const has = (n) => args.some((a) => a === `--${n}` || a.startsWith(`--${n}=`));
const val = (n, d) => {
  const hit = args.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.split("=").slice(1).join("=") : d;
};

const LANG = String(val("lang", "")).trim();
const TYPE = ["movie", "series", "both"].includes(val("type", "both")) ? val("type", "both") : "both";
const PAGES = Math.min(Math.max(Number(val("pages", 10)) || 10, 1), 500);
const MIN_VOTES = Math.max(0, Number(val("min-votes", 10)) || 0);
const MIN_RATING = Math.max(0, Number(val("min-rating", 0)) || 0);
const GENRE = String(val("genre", "")).trim();
const YEAR_FROM = String(val("year-from", "")).trim();
const SORT = String(val("sort", "popularity.desc")).trim();
const DRY = has("dry");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const saver = createSaver(db, { dry: DRY });

async function api(pathname, tries = 6) {
  for (let i = 0; i < tries; i++) {
    try {
      const url = `${BASE}${pathname}${pathname.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(KEY)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (res.status === 401) throw new Error("کلید TMDB نامعتبر است (401)");
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return await res.json();
    } catch (error) {
      if (String(error.message).includes("401")) throw error;
      if (i === tries - 1) throw error;
      await sleep(1200 + i * 700);
    }
  }
}

async function runType(isTv) {
  const kind = isTv ? "tv" : "movie";
  console.log(`\n== ${kind} • lang=${LANG || "any"} • genre=${GENRE || "any"} • ${PAGES} pages ==`);

  for (let page = 1; page <= PAGES; page++) {
    const params = new URLSearchParams({
      language: "fa-IR",
      sort_by: SORT,
      "vote_count.gte": String(MIN_VOTES),
      page: String(page),
      include_adult: "false",
    });
    if (MIN_RATING) params.set("vote_average.gte", String(MIN_RATING));
    if (LANG) params.set("with_original_language", LANG);
    if (GENRE) params.set("with_genres", GENRE);
    if (YEAR_FROM) {
      if (isTv) params.set("first_air_date.gte", `${YEAR_FROM}-01-01`);
      else params.set("primary_release_date.gte", `${YEAR_FROM}-01-01`);
    }

    const data = await api(`/discover/${kind}?${params.toString()}`).catch((error) => {
      console.log(`  page ${page} skipped: ${error.message}`);
      return null;
    });
    if (!data) continue;

    const rows = data.results || [];
    if (!rows.length) {
      console.log(`  page ${page}: empty, stopping this type`);
      break;
    }

    saver.transaction(() => {
      for (const row of rows) {
        if (!row || !row.id) continue;
        saver.save(buildItem(row, isTv));
      }
    });

    if (page % 5 === 0 || page === PAGES) {
      const s = saver.stats();
      console.log(`  page ${page}/${PAGES} • saved ${s.saved} • skipped ${s.skipped}`);
    }
    await sleep(150);
  }
}

(async () => {
  if (!KEY) {
    console.error("TMDB_API_KEY در server/.env خالی است.");
    process.exit(1);
  }
  if (!process.env.HTTPS_PROXY && !process.env.ALL_PROXY) {
    console.log("warning: HTTPS_PROXY تنظیم نشده؛ ممکن است TMDB مستقیم بلاک باشد.");
  }

  console.log(
    `discover import • type=${TYPE} • lang=${LANG || "any"} • pages=${PAGES} • min-votes=${MIN_VOTES} • dry=${DRY}`,
  );

  if (TYPE === "movie" || TYPE === "both") await runType(false);
  if (TYPE === "series" || TYPE === "both") await runType(true);

  const count = db.prepare("SELECT COUNT(*) AS c FROM titles").get().c;
  const s = saver.stats();
  console.log(`\ndone. saved ${s.saved}, skipped ${s.skipped}. library now: ${count} titles.`);
})().catch((error) => {
  console.error("discover import failed:", error.message);
  process.exit(1);
});
