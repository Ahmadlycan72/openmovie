"use strict";

/**
 * import-tmdb.js
 * Imports real movie/series metadata from TMDB into the local SQLite DB.
 *
 * Usage:
 *   node scripts/import-tmdb.js --limit=50
 *   node scripts/import-tmdb.js --limit=30 --type=series
 *   node scripts/import-tmdb.js --enrich            # refresh the existing library
 *   node scripts/import-tmdb.js --limit=20 --dry    # print, do not save
 *
 * Requires TMDB_API_KEY (v3 API key) in server/.env
 */

require("dotenv").config();

const path = require("node:path");
const db = require("../src/db");

const KEY = String(process.env.TMDB_API_KEY || "").trim();
const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/w500";

const args = process.argv.slice(2);
const has = (name) => args.some((a) => a === `--${name}` || a.startsWith(`--${name}=`));
const val = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
};

const LIMIT = Math.max(1, Number(val("limit", 50)) || 50);
const MAX_PAGES = Math.max(1, Number(val("pages", 4)) || 4);
const TYPE = ["movie", "series", "both"].includes(val("type", "both")) ? val("type", "both") : "both";
const ENRICH = has("enrich");
const DRY = has("dry");

const COUNTRY = {
  US: "آمریکا", GB: "بریتانیا", FR: "فرانسه", DE: "آلمان", IR: "ایران", JP: "ژاپن",
  KR: "کره جنوبی", IN: "هند", IT: "ایتالیا", ES: "اسپانیا", CA: "کانادا", AU: "استرالیا",
  CN: "چین", RU: "روسیه", TR: "ترکیه", SE: "سوئد", DK: "دانمارک", NO: "نروژ", NL: "هلند",
  BR: "برزیل", MX: "مکزیک", AR: "آرژانتین", PL: "لهستان", BE: "بلژیک", CH: "سوئیس",
  AT: "اتریش", IE: "ایرلند", NZ: "نیوزیلند", ZA: "آفریقای جنوبی", IL: "اسرائیل",
  AE: "امارات", EG: "مصر", SA: "عربستان", CZ: "چک", HU: "مجارستان", FI: "فنلاند",
};

const LANGUAGE = {
  en: "انگلیسی", fa: "فارسی", fr: "فرانسوی", de: "آلمانی", es: "اسپانیایی", it: "ایتالیایی",
  ja: "ژاپنی", ko: "کره‌ای", hi: "هندی", zh: "چینی", ru: "روسی", tr: "ترکی", ar: "عربی",
  sv: "سوئدی", da: "دانمارکی", no: "نروژی", nl: "هلندی", pt: "پرتغالی", pl: "لهستانی",
  he: "عبری", th: "تایلندی", id: "اندونزیایی",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(pathname, tries = 6) {
  for (let i = 0; i < tries; i++) {
    try {
      const url = `${BASE}${pathname}${pathname.includes("?") ? "&" : "?"}api_key=${KEY}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (res.status === 401) throw new Error("کلید TMDB نامعتبر است (401).");
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return await res.json();
    } catch (error) {
      if (String(error.message).includes("401")) throw error;
      if (i === tries - 1) throw error;
      await sleep(1500 + i * 800);
    }
  }
}

const GENRE_FA = {
  28: "اکشن", 12: "ماجراجویی", 16: "انیمیشن", 35: "کمدی", 80: "جنایی",
  99: "مستند", 18: "درام", 10751: "خانوادگی", 14: "فانتزی", 36: "تاریخی",
  27: "ترسناک", 10402: "موزیکال", 9648: "معمایی", 10749: "عاشقانه",
  878: "علمی-تخیلی", 10770: "فیلم تلویزیونی", 53: "مهیج", 10752: "جنگی",
  37: "وسترن", 10759: "ماجراجویی", 10762: "کودک", 10763: "خبری",
  10764: "ریالیتی", 10765: "علمی-تخیلی", 10766: "سریال ترکی",
  10767: "گفتگو", 10768: "جنگی",
};

const GENRE_NAME_FA = {
  action: "اکشن", adventure: "ماجراجویی", animation: "انیمیشن", comedy: "کمدی",
  crime: "جنایی", documentary: "مستند", drama: "درام", family: "خانوادگی",
  fantasy: "فانتزی", history: "تاریخی", horror: "ترسناک", music: "موزیکال",
  mystery: "معمایی", romance: "عاشقانه", "science fiction": "علمی-تخیلی",
  "tv movie": "فیلم تلویزیونی", thriller: "مهیج", war: "جنگی", western: "وسترن",
  "sci-fi & fantasy": "علمی-تخیلی", "action & adventure": "ماجراجویی",
  "war & politics": "جنگی", kids: "کودک", news: "خبری", reality: "ریالیتی",
  soap: "سریال ترکی", talk: "گفتگو",
};

function translateGenreName(name) {
  const key = String(name || "").trim().toLowerCase();
  return GENRE_NAME_FA[key] || "";
}

function normalizeGenre(value) {
  return String(value || "")
    .replace(/\u200c/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^علمی تخیلی$/i, "علمی-تخیلی")
    .replace(/^هیجان ?انگیز$/i, "مهیج")
    .replace(/^درام$/i, "درام");
}

async function genresMap(type) {
  const map = new Map(Object.entries(GENRE_FA).map(([id, name]) => [Number(id), name]));
  try {
    const data = await api(`/genre/${type === "movie" ? "movie" : "tv"}/list?language=fa-IR`);
    for (const g of data.genres || []) {
      const fa = normalizeGenre(g.name);
      if (/[\u0600-\u06FF]/.test(fa)) map.set(g.id, fa);
    }
  } catch {}
  return map;
}

function mapGenres(list, map) {
  const names = (list || [])
    .map((g) => map.get(g.id) || translateGenreName(g.name) || normalizeGenre(g.name))
    .filter(Boolean);
  return [...new Set(names)].slice(0, 6);
}

function pickCountry(item) {
  const fromList = (item.production_countries || [])[0];
  const code = (fromList && fromList.iso_3166_1) || (item.origin_country || [])[0] || "";
  return COUNTRY[code] || (fromList && fromList.name) || "—";
}

function pickLanguage(item) {
  return LANGUAGE[item.original_language] || item.original_language || "—";
}

function yearOf(dateStr) {
  const y = Number(String(dateStr || "").slice(0, 4));
  return Number.isFinite(y) && y > 1800 ? y : new Date().getFullYear();
}

async function fetchDetails(type, id) {
  const fa = await api(`/${type}/${id}?language=fa-IR&append_to_response=credits`);
  let overview = String(fa.overview || "").trim();
  if (!overview) {
    try {
      const en = await api(`/${type}/${id}?language=en-US`);
      overview = String(en.overview || "").trim();
    } catch {}
  }
  return { fa, overview };
}

function buildItem(type, fa, overview, genreMap) {
  const isMovie = type === "movie";
  const crew = (fa.credits && fa.credits.crew) || [];
  const cast = ((fa.credits && fa.credits.cast) || []).slice(0, 8).map((c) => c.name);
  const director = isMovie
    ? (crew.find((c) => c.job === "Director") || {}).name || ""
    : ((fa.created_by || [])[0] || {}).name || "";

  const runtime = isMovie
    ? Number(fa.runtime || 0)
    : Number((fa.episode_run_time || [])[0] || 45);

  const payload = {
    id: `${isMovie ? "tmdb-m" : "tmdb-s"}-${fa.id}`,
    type: isMovie ? "movie" : "series",
    title: fa.title || fa.name || fa.original_title || fa.original_name || `TMDB ${fa.id}`,
    original: fa.original_title || fa.original_name || fa.title || fa.name || "",
    year: yearOf(isMovie ? fa.release_date : fa.first_air_date),
    rating: Math.round(Number(fa.vote_average || 0) * 10) / 10,
    genres: mapGenres(fa.genres, genreMap) || [],
    duration: runtime,
    director: director || "—",
    cast: cast.length ? cast : [director || "—"],
    country: pickCountry(fa),
    language: pickLanguage(fa),
    colors: ["#334155", "#0b1120"],
    synopsis: overview || "خلاصه‌ای برای این عنوان ثبت نشده است.",
    media: { src: "" },
    poster: fa.poster_path
      ? `/api/poster/${String(fa.poster_path).split("/").pop()}`
      : "",
    tmdbID: fa.id,
    origin: "tmdb",
  };

  if (!isMovie) {
    payload.seasons = Number(fa.number_of_seasons || 0);
    payload.episodes = Number(fa.number_of_episodes || 0);
  }

  return payload;
}

const upsert = db.prepare(`
  INSERT INTO titles (id, type, title, original, year, rating, genres, payload, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    type = excluded.type,
    title = excluded.title,
    original = excluded.original,
    year = excluded.year,
    rating = excluded.rating,
    genres = excluded.genres,
    payload = excluded.payload,
    updated_at = excluded.updated_at
`);

function save(item) {
  if (DRY) return;
  upsert.run(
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
}

function keyOf(item) {
  return `${item.type === "series" ? "series" : "movie"}|${String(item.original || item.title || "")
    .toLowerCase()
    .trim()}`;
}

const known = new Set(
  db
    .prepare("SELECT payload FROM titles")
    .all()
    .map((row) => {
      try {
        return keyOf(JSON.parse(row.payload));
      } catch {
        return "";
      }
    })
    .filter(Boolean),
);

async function importPopular(type, genreMap) {
  const pool = [];
  const endpoint = type === "movie" ? "/discover/movie" : "/discover/tv";
  for (let page = 1; page <= MAX_PAGES && pool.length < LIMIT * 6; page++) {
    const params = new URLSearchParams({
      language: "fa-IR",
      sort_by: "vote_count.desc",
      "vote_average.gte": "7",
      "vote_count.gte": "1500",
      page: String(page),
      include_adult: "false",
    });
    const data = await api(`${endpoint}?${params.toString()}`).catch((error) => {
      console.log(`  page ${page} skipped: ${error.message}`);
      return null;
    });
    if (!data) continue;
    for (const row of data.results || []) pool.push(row.id);
    await sleep(250);
  }

  console.log(`  candidate pool: ${pool.length}`);

  let done = 0;
  for (const id of pool) {
    if (done >= LIMIT) break;
    try {
      const { fa, overview } = await fetchDetails(type, id);
      const item = buildItem(type, fa, overview, genreMap);
      if (known.has(keyOf(item))) continue;
      known.add(keyOf(item));
      save(item);
      done++;
      console.log(`  [${done}/${LIMIT}] ${item.title} (${item.year}) • ${item.rating}`);
    } catch (error) {
      console.log(`  skip ${type} ${id}: ${error.message}`);
    }
    await sleep(150);
  }
  return done;
}

async function enrichExisting(genreMap) {
  const rows = db.prepare("SELECT payload FROM titles").all();
  const items = rows.map((r) => JSON.parse(r.payload)).filter((p) => p.origin !== "tmdb");
  let done = 0;

  for (const old of items) {
    const type = old.type === "series" ? "tv" : "movie";
    const query = old.original || old.title;
    try {
      const search = await api(
        `/search/${type}?language=fa-IR&query=${encodeURIComponent(query)}${
          type === "movie" ? `&year=${old.year || ""}` : ""
        }`,
      );
      const hit = (search.results || [])[0];
      if (!hit) {
        console.log(`  no match: ${old.title}`);
        continue;
      }
      const { fa, overview } = await fetchDetails(type, hit.id);
      const fresh = buildItem(type, fa, overview, genreMap);

      const merged = {
        ...old,
        rating: fresh.rating || old.rating,
        genres: fresh.genres.length ? fresh.genres : old.genres,
        duration: fresh.duration || old.duration,
        director: fresh.director !== "—" ? fresh.director : old.director,
        cast: fresh.cast.length ? fresh.cast : old.cast,
        country: fresh.country !== "—" ? fresh.country : old.country,
        language: fresh.language !== "—" ? fresh.language : old.language,
        synopsis: fresh.synopsis.startsWith("خلاصه‌ای") ? old.synopsis : fresh.synopsis,
        poster: fresh.poster || old.poster || "",
        tmdbID: fa.id,
      };
      if (old.type === "series") {
        merged.seasons = fa.number_of_seasons || old.seasons;
        merged.episodes = fa.number_of_episodes || old.episodes;
      }

      save(merged);
      done++;
      console.log(`  enriched: ${merged.title} → ${merged.rating} ★`);
    } catch (error) {
      console.log(`  enrich failed: ${old.title}: ${error.message}`);
    }
    await sleep(250);
  }
  return done;
}

(async () => {
  if (!KEY) {
    console.error("TMDB_API_KEY در server/.env خالی است.");
    process.exit(1);
  }

  console.log(`TMDB import • limit=${LIMIT} • type=${TYPE} • enrich=${ENRICH} • dry=${DRY}`);

  const movieGenres = await genresMap("movie");
  const tvGenres = await genresMap("series");

  let total = 0;
  if (ENRICH) {
    console.log("\n== enrich existing ==");
    total += await enrichExisting(movieGenres);
  }

  if (TYPE === "movie" || TYPE === "both") {
    console.log("\n== popular movies ==");
    total += await importPopular("movie", movieGenres);
  }
  if (TYPE === "series" || TYPE === "both") {
    console.log("\n== popular series ==");
    total += await importPopular("tv", tvGenres);
  }

  const count = db.prepare("SELECT COUNT(*) AS c FROM titles").get().c;
  console.log(`\ndone. saved ${total} items. library now: ${count} titles.`);
})().catch((e) => { console.error("import failed:", e.message); process.exit(1); });
