"use strict";

/**
 * import-bulk.js — ایمپورت سریع کاتالوگ TMDB (فقط متادیتای پایه)
 *
 * Usage:
 *   node scripts/import-bulk.js --pages=100 --type=both --min-votes=50
 *
 * برای TMDB باید پروکسی فعال باشد:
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

const PAGES = Math.max(1, Number(val("pages", 100)) || 100);
const TYPE = ["movie", "series", "both"].includes(val("type", "both")) ? val("type", "both") : "both";
const MIN_VOTES = Math.max(0, Number(val("min-votes", 50)) || 50);
const MIN_RATING = Math.max(0, Number(val("min-rating", 0)) || 0);
const DRY = has("dry");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(pathname, tries = 8) {
  for (let i = 0; i < tries; i++) {
    try {
      const url = `${BASE}${pathname}${pathname.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(KEY)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (res.status === 401) throw new Error("کلید TMDB نامعتبر است (401).");
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return await res.json();
    } catch (error) {
      if (String(error.message).includes("401")) throw error;
      if (i === tries - 1) throw error;
      await sleep(1200 + i * 600);
    }
  }
}

const saver = createSaver(db, { dry: DRY });

async function runType(isTv) {
  const kind = isTv ? "tv" : "movie";
  const total = PAGES * 20;
  console.log(`\n== ${kind}: up to ${total} titles (${PAGES} pages) ==`);

  for (let page = 1; page <= PAGES; page++) {
    const params = new URLSearchParams({
      language: "fa-IR",
      sort_by: "vote_count.desc",
      "vote_count.gte": String(MIN_VOTES),
      page: String(page),
      include_adult: "false",
    });
    if (MIN_RATING) params.set("vote_average.gte", String(MIN_RATING));

    const data = await api(`/discover/${kind}?${params.toString()}`).catch((error) => {
      console.log(`  page ${page} skipped: ${error.message}`);
      return null;
    });
    if (!data) continue;

    const rows = data.results || [];
    if (!rows.length) break;

    saver.transaction(() => {
      for (const row of rows) {
        if (!row || !row.id) continue;
        if (!row.poster_path && Number(row.vote_count || 0) < 200) continue;
        saver.save(buildItem(row, isTv));
      }
    });

    if (page % 10 === 0 || page === PAGES) {
      const s = saver.stats();
      console.log(`  page ${page}/${PAGES} • saved ${s.saved} • skipped ${s.skipped}`);
    }
    await sleep(120);
  }
}

(async () => {
  if (!KEY) {
    console.error("TMDB_API_KEY در server/.env خالی است.");
    process.exit(1);
  }
  if (!process.env.HTTPS_PROXY && !process.env.ALL_PROXY) {
    console.log("warning: no HTTPS_PROXY set; direct TMDB access may be blocked.");
  }

  console.log(`bulk import • type=${TYPE} • pages=${PAGES} • min-votes=${MIN_VOTES} • dry=${DRY}`);

  if (TYPE === "movie" || TYPE === "both") await runType(false);
  if (TYPE === "series" || TYPE === "both") await runType(true);

  const count = db.prepare("SELECT COUNT(*) AS c FROM titles").get().c;
  const s = saver.stats();
  console.log(`\ndone. saved ${s.saved}, skipped ${s.skipped}. library now: ${count} titles.`);
})().catch((e) => {
  console.error("bulk import failed:", e.message);
  process.exit(1);
});
