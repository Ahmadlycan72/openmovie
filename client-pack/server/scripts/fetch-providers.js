"use strict";

/**
 * fetch-providers.js — افزودن «کجا ببینم» از TMDB Watch Providers
 *
 * برای هر عنوان، ارائه‌دهنده‌های رسمی (اشتراک/اجاره/خرید) را ذخیره می‌کند.
 * اول منطقهٔ IR بررسی می‌شود؛ اگر نبود US و بعد اولین منطقهٔ موجود.
 *
 * Usage:
 *   node scripts/fetch-providers.js --limit=500 --concurrency=6
 *   node scripts/fetch-providers.js --region=IR --fallback=US
 */

require("dotenv").config();

const db = require("../src/db");

const KEY = String(process.env.TMDB_API_KEY || "").trim();
const BASE = "https://api.themoviedb.org/3";

const args = process.argv.slice(2);
const val = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
};

const LIMIT = Math.max(0, Number(val("limit", 0)) || 0);
const CONCURRENCY = Math.min(Math.max(Number(val("concurrency", 6)) || 6, 1), 10);
const REGION = String(val("region", "IR")).toUpperCase();
const FALLBACK = String(val("fallback", "US")).toUpperCase();
const FORCE = args.includes("--force");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pickProvider(list) {
  return (list || []).map((p) => ({
    name: p.provider_name,
    logo: p.logo_path ? String(p.logo_path).split("/").pop() : "",
  }));
}

function pack(region, data) {
  return {
    region,
    link: data.link || "",
    flatrate: pickProvider(data.flatrate),
    free: pickProvider(data.free),
    ads: pickProvider(data.ads),
    rent: pickProvider(data.rent),
    buy: pickProvider(data.buy),
    updatedAt: new Date().toISOString(),
  };
}

function choose(results) {
  if (!results) return null;
  for (const region of [REGION, FALLBACK]) {
    if (results[region]) return pack(region, results[region]);
  }
  const first = Object.keys(results).find((code) => {
    const r = results[code];
    return r && ((r.flatrate || []).length || (r.rent || []).length || (r.buy || []).length);
  });
  return first ? pack(first, results[first]) : null;
}

async function tmdb(path, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`${BASE}${path}?api_key=${encodeURIComponent(KEY)}`, {
        signal: AbortSignal.timeout(25000),
      });
      if (res.status === 401) throw new Error("کلید TMDB نامعتبر است (401)");
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return await res.json();
    } catch (error) {
      if (String(error.message).includes("401")) throw error;
      if (i === tries - 1) throw error;
      await sleep(900 * (i + 1));
    }
  }
}

const rows = db
  .prepare("SELECT id, type, payload FROM titles WHERE type IN ('movie','series')")
  .all()
  .map((row) => {
    try {
      return { id: row.id, type: row.type, item: JSON.parse(row.payload) };
    } catch {
      return null;
    }
  })
  .filter((row) => row && row.item && row.item.tmdbID);

const todo = rows.filter((row) => FORCE || !row.item.providers || !row.item.providers.region);
const queue = LIMIT ? todo.slice(0, LIMIT) : todo;

console.log(
  `providers • candidates ${rows.length} • todo ${todo.length} • this run ${queue.length} • region ${REGION}/${FALLBACK} • concurrency ${CONCURRENCY}`,
);

if (!KEY) {
  console.error("TMDB_API_KEY در server/.env خالی است.");
  process.exit(1);
}

const update = db.prepare("UPDATE titles SET payload = ? WHERE id = ?");

let done = 0;
let ok = 0;
let empty = 0;
let failed = 0;
let index = 0;

async function worker() {
  while (true) {
    const i = index++;
    if (i >= queue.length) return;
    const row = queue[i];
    const kind = row.type === "series" ? "tv" : "movie";
    try {
      const data = await tmdb(`/${kind}/${row.item.tmdbID}/watch/providers`);
      const providers = data ? choose(data.results) : null;
      if (providers) {
        row.item.providers = providers;
        update.run(JSON.stringify(row.item), row.id);
        ok++;
      } else {
        empty++;
      }
    } catch (error) {
      failed++;
      if (failed <= 5) console.log(`  ! ${row.id}: ${error.message}`);
    }

    done++;
    if (done % 50 === 0 || done === queue.length) {
      console.log(`  progress: ${done}/${queue.length} (ok ${ok}, empty ${empty}, fail ${failed})`);
    }
  }
}

(async () => {
  if (!process.env.HTTPS_PROXY && !process.env.ALL_PROXY) {
    console.log("warning: HTTPS_PROXY تنظیم نشده؛ ممکن است TMDB مستقیم بلاک باشد.");
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`\ndone. ok ${ok} • empty ${empty} • failed ${failed}`);
})();
