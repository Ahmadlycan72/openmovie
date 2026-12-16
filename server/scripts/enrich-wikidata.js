"use strict";

/*
 * enrich-wikidata.js — تکمیل کارگردان/سازنده و بازیگران از ویکی‌دیتا
 *
 * برای عنوان‌هایی که در دیتابیس کارگردان خالی یا بازیگران کمتر از ۴ نفر دارند،
 * از طریق شناسهٔ TMDB (P4947 برای فیلم، P4983 برای سریال) اطلاعات ویکی‌دیتا
 * (P57 کارگردان، P170 سازنده، P161 بازیگر) خوانده و در payload ذخیره می‌شود.
 * ویکی‌دیتا دادهٔ آزاد (CC0) است و این اسکریپت فقط فیلدهای خالی/ناقص را پر می‌کند.
 *
 * اجرا (از پوشهٔ server):
 *   node scripts/enrich-wikidata.js
 */

const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.join(__dirname, "..", "data", "openmovie.db");

const ENDPOINT = "https://query.wikidata.org/sparql";
const BATCH_SIZE = 30;
const MIN_CAST = 4;
const MAX_CAST = 8;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pad2(n) {
  return String(n).padStart(2, "0");
}

async function sparql(query, tries = 3) {
  const url = `${ENDPOINT}?format=json&query=${encodeURIComponent(query)}`;
  for (let attempt = 1; attempt <= tries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: "application/sparql-results/json",
          "User-Agent": "OpenMovieEnrich/1.0 (local catalog cleanup script)",
        },
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw new Error(`Wikidata HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (attempt === tries) throw error;
      await sleep(1200 * attempt);
    }
  }
  return null;
}

function cleanLabel(label) {
  const value = String(label || "").trim();
  if (!value) return "";
  if (/^Q\d+$/.test(value)) return "";
  return value;
}

function buildQuery(ids, isSeries) {
  const values = ids.map((id) => `"${String(id).replace(/"/g, "")}"`).join(" ");
  const prop = isSeries ? "P4983" : "P4947";
  return `SELECT ?tmdb ?dirLabel ?creatorLabel ?castLabel WHERE {
  VALUES ?tmdb { ${values} }
  ?item wdt:${prop} ?tmdb .
  OPTIONAL { ?item wdt:P57 ?dir . }
  OPTIONAL { ?item wdt:P170 ?creator . }
  OPTIONAL { ?item wdt:P161 ?cast . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,fa". }
}`;
}

async function fetchBatch(ids, isSeries) {
  const data = await sparql(buildQuery(ids, isSeries));
  const map = new Map();
  const bindings = (data && data.results && data.results.bindings) || [];
  for (const row of bindings) {
    const id = String(row.tmdb && row.tmdb.value);
    if (!id) continue;
    let entry = map.get(id);
    if (!entry) {
      entry = { directors: [], creators: [], cast: [] };
      map.set(id, entry);
    }
    const dir = cleanLabel(row.dirLabel && row.dirLabel.value);
    if (dir && !entry.directors.includes(dir)) entry.directors.push(dir);
    const creator = cleanLabel(row.creatorLabel && row.creatorLabel.value);
    if (creator && !entry.creators.includes(creator)) entry.creators.push(creator);
    const cast = cleanLabel(row.castLabel && row.castLabel.value);
    if (cast && !entry.cast.includes(cast)) entry.cast.push(cast);
  }
  return map;
}

async function main() {
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 8000");

  const rows = db.prepare("SELECT id, type, payload FROM titles").all();
  const todo = [];

  for (const row of rows) {
    let payload;
    try {
      payload = JSON.parse(row.payload);
    } catch (error) {
      continue;
    }
    if (!payload || payload.origin !== "tmdb" || !payload.tmdbID) continue;
    const needDirector = !String(payload.director || "").trim();
    const cast = Array.isArray(payload.cast) ? payload.cast : [];
    const needCast = cast.length < MIN_CAST;
    if (needDirector || needCast) {
      todo.push({ id: row.id, type: row.type, tmdbID: String(payload.tmdbID), payload, needDirector, needCast });
    }
  }

  console.log(`enrich-wikidata • candidates ${todo.length}`);

  const update = db.prepare("UPDATE titles SET payload = ?, updated_at = ? WHERE id = ?");
  const now = new Date().toISOString();
  let filledDirector = 0;
  let filledCast = 0;
  let changed = 0;
  let failedBatches = 0;

  for (const isSeries of [false, true]) {
    const list = todo.filter((item) => (item.type === "series") === isSeries);
    for (let i = 0; i < list.length; i += BATCH_SIZE) {
      const batch = list.slice(i, i + BATCH_SIZE);
      let map;
      try {
        map = await fetchBatch(batch.map((item) => item.tmdbID), isSeries);
      } catch (error) {
        failedBatches += 1;
        console.log(`  ! batch ${pad2(i / BATCH_SIZE)} (${isSeries ? "series" : "movie"}): ${error.message}`);
        await sleep(1500);
        continue;
      }

      for (const item of batch) {
        const found = map.get(item.tmdbID);
        if (!found) continue;
        let dirty = false;

        if (item.needDirector) {
          const names = isSeries
            ? [...found.creators, ...found.directors]
            : [...found.directors, ...found.creators];
          const unique = [...new Set(names)].slice(0, 3);
          if (unique.length) {
            item.payload.director = unique.join("، ");
            filledDirector += 1;
            dirty = true;
          }
        }

        if (item.needCast && found.cast.length) {
          const existing = Array.isArray(item.payload.cast) ? item.payload.cast : [];
          const merged = [...existing];
          for (const name of found.cast) {
            if (merged.length >= MAX_CAST) break;
            if (!merged.includes(name)) merged.push(name);
          }
          if (merged.length > existing.length) {
            item.payload.cast = merged;
            filledCast += 1;
            dirty = true;
          }
        }

        if (dirty) {
          update.run(JSON.stringify(item.payload), now, item.id);
          changed += 1;
        }
      }

      if (i % (BATCH_SIZE * 5) === 0) {
        console.log(`  progress: ${Math.min(i + BATCH_SIZE, list.length)}/${list.length} (${isSeries ? "series" : "movie"})`);
      }
      await sleep(120);
    }
  }

  const remainingDirector = todo.filter((item) => item.needDirector && !String(item.payload.director || "").trim()).length;
  const remainingCast = todo.filter((item) => item.needCast && (!Array.isArray(item.payload.cast) || item.payload.cast.length < MIN_CAST)).length;

  console.log(`done. changed ${changed} titles • director filled ${filledDirector} • cast completed ${filledCast}`);
  console.log(`remaining: director empty ${remainingDirector} • cast < ${MIN_CAST}: ${remainingCast} • failed batches ${failedBatches}`);
  db.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
