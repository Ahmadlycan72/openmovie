"use strict";

/**
 * import-archive.js — ایمپورت فیلم‌های رایگان و قانونی از Internet Archive
 *
 * Usage:
 *   node scripts/import-archive.js --limit=40
 *   node scripts/import-archive.js --limit=100 --collection=feature_films
 *
 * نکته: برای TMDB لازم نیست، ولی اگر شبکه فیلتر است پروکسی بده.
 */

require("dotenv").config();

const db = require("../src/db");

const args = process.argv.slice(2);
const val = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
};

const LIMIT = Math.max(1, Number(val("limit", 40)) || 40);
const COLLECTION = val("collection", "feature_films");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripHtml(value) {
  return String(value || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseYear(value) {
  const y = Number(String(value || "").slice(0, 4));
  return Number.isFinite(y) && y > 1880 ? y : 0;
}

function qualityLabel(file, index, total) {
  const name = String(file.name || "").toLowerCase();
  const height = Number(file.height || 0);
  if (height >= 1000) return "۱۰۸۰p";
  if (height >= 700) return "۷۲۰p";
  if (height >= 460) return "۴۸۰p";
  if (height >= 340) return "۳۶۰p";
  if (/512kb/.test(name)) return "۴۸۰p";
  if (/256kb/.test(name)) return "۲۴۰p";
  if (/64kb/.test(name)) return "کم";
  if (index === 0) return "کیفیت اصلی";
  return total > 1 ? `نسخهٔ ${index + 1}` : "اصلی";
}

async function fetchJson(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(String(res.status));
      return await res.json();
    } catch (error) {
      if (i === tries - 1) throw error;
      await sleep(800 * (i + 1));
    }
  }
}

function save(item) {
  const existing = db.prepare("SELECT payload FROM titles WHERE id = ?").get(item.id);
  if (existing) return false;

  db.prepare(
    `INSERT INTO titles (id, type, title, original, year, rating, genres, payload, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    item.id,
    item.type,
    item.title,
    item.original || null,
    item.year || null,
    item.rating || null,
    JSON.stringify(item.genres || []),
    JSON.stringify(item),
    new Date().toISOString(),
  );
  return true;
}

(async () => {
  const query = `collection:${COLLECTION} AND mediatype:movies`;
  const search = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&fl%5B%5D=downloads&sort%5B%5D=downloads+desc&rows=${LIMIT * 3}&page=1&output=json`;

  console.log(`archive import • collection=${COLLECTION} • limit=${LIMIT}`);
  const found = await fetchJson(search);
  const docs = found.response?.docs || [];
  console.log(`candidates: ${docs.length}`);

  let added = 0;
  let skipped = 0;

  for (const doc of docs) {
    if (added >= LIMIT) break;
    const identifier = doc.identifier;
    if (!identifier) continue;

    try {
      const meta = await fetchJson(`https://archive.org/metadata/${encodeURIComponent(identifier)}`);
      if (!meta || !meta.files) {
        skipped++;
        continue;
      }

      const videos = (meta.files || [])
        .filter((file) => {
          const name = String(file.name || "").toLowerCase();
          return name.endsWith(".mp4") && Number(file.size || 0) > 20 * 1024 * 1024;
        })
        .map((file) => ({
          name: file.name,
          size: Number(file.size || 0),
          height: Number(file.height || 0),
        }));

      const preferred = videos
        .filter((file) => /(small|medium|large|512kb|256kb)/i.test(file.name))
        .sort((a, b) => a.size - b.size)
        .slice(0, 3);

      const highQuality = videos
        .filter((file) => /(720p|1080p|1920)/i.test(file.name))
        .sort((a, b) => a.size - b.size)
        .slice(-1);

      let chosen = [...preferred, ...highQuality];
      if (!chosen.length) {
        const sorted = [...videos].sort((a, b) => a.size - b.size);
        chosen = [sorted[0], sorted[sorted.length - 1]].filter(Boolean);
      }

      const seen = new Set();
      const selected = chosen.filter((file) => {
        if (seen.has(file.name)) return false;
        seen.add(file.name);
        return true;
      });

      if (!selected.length) {
        skipped++;
        continue;
      }

      selected.sort((a, b) => a.size - b.size);

      const sources = selected.map((file, index) => ({
        label: qualityLabel(file, index, selected.length),
        src: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(file.name)}`,
        size: file.size,
      }));

      const metaData = meta.metadata || {};
      const title = stripHtml(metaData.title || doc.title || identifier);
      const description = stripHtml(metaData.description || "").slice(0, 700);
      const year = parseYear(metaData.year || metaData.date || doc.year);
      const runtimeRaw = String(metaData.runtime || "").trim();
      let duration = 0;
      const rt = runtimeRaw.match(/(\d+):(\d+):(\d+)/);
      if (rt) duration = Math.round(Number(rt[1]) * 60 + Number(rt[2]));
      else if (/^\d+$/.test(runtimeRaw)) duration = Number(runtimeRaw);

      const item = {
        id: `ia-${identifier}`,
        type: "movie",
        title: title || identifier,
        original: title || identifier,
        year,
        rating: Number(metaData.avg_rating || 0) || 0,
        genres: ["کلاسیک"],
        duration,
        director: stripHtml(metaData.director || ""),
        cast: [],
        country: "—",
        language: "—",
        colors: ["#334155", "#0b1120"],
        synopsis:
          description || "فیلمی رایگان و عمومی از آرشیو اینترنت؛ برای تماشا و دانلود آزاد است.",
        media: { src: sources[0].src, sources },
        poster: `https://archive.org/services/img/${identifier}`,
        origin: "archive",
        archiveID: identifier,
        free: true,
      };

      if (save(item)) {
        added++;
        console.log(`  + ${year || "----"} | ${item.title.slice(0, 55)} | ${sources.length} کیفیت`);
      } else {
        skipped++;
      }
    } catch (error) {
      skipped++;
      console.log(`  ! ${identifier}: ${error.message}`);
    }

    await sleep(120);
  }

  const count = db.prepare("SELECT COUNT(*) AS c FROM titles").get().c;
  console.log(`\ndone. added ${added}, skipped ${skipped}. library now: ${count}`);
})().catch((error) => {
  console.error("archive import failed:", error.message);
  process.exit(1);
});
