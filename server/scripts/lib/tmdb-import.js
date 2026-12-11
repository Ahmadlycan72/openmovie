"use strict";

/* ابزارهای مشترک ایمپورت TMDB (ساخت آیتم + ذخیره‌ی ادغام‌محور) */

const { COUNTRY, LANGUAGE, yearOf, genreList } = require("../../src/tmdb-maps");

const PLACEHOLDER = "خلاصه‌ای برای این عنوان ثبت نشده است.";

function buildItem(row, isTv) {
  const title = row.title || row.name || "";
  const original = row.original_title || row.original_name || title;
  const genres = genreList(row.genre_ids || []);
  const countryCode = (row.origin_country || [])[0] || "";
  const year = yearOf(row.release_date || row.first_air_date);

  return {
    id: `${isTv ? "tmdb-s" : "tmdb-m"}-${row.id}`,
    type: isTv ? "series" : "movie",
    title,
    original,
    year,
    rating: Math.round(Number(row.vote_average || 0) * 10) / 10,
    votes: Number(row.vote_count || 0),
    genres: genres.length ? genres : ["درام"],
    duration: isTv ? 45 : 0,
    director: "",
    cast: [],
    country: COUNTRY[countryCode] || "—",
    language: LANGUAGE[row.original_language] || row.original_language || "—",
    colors: ["#334155", "#0b1120"],
    synopsis: String(row.overview || "").trim() || PLACEHOLDER,
    media: { src: "" },
    poster: row.poster_path ? `/api/poster/${String(row.poster_path).split("/").pop()}` : "",
    tmdbID: row.id,
    origin: "tmdb",
    seasons: isTv ? 0 : undefined,
    episodes: isTv ? 0 : undefined,
  };
}

function createSaver(db, { dry = false } = {}) {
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

  const select = db.prepare("SELECT payload FROM titles WHERE id = ?");

  let saved = 0;
  let skipped = 0;

  function save(item) {
    if (!item.title || item.title.length < 2) {
      skipped++;
      return false;
    }
    if (dry) {
      saved++;
      return true;
    }

    let merged = item;
    const existing = select.get(item.id);
    if (existing) {
      try {
        const old = JSON.parse(existing.payload);
        merged = {
          ...old,
          ...item,
          director: old.director && old.director !== "—" ? old.director : item.director,
          cast: old.cast && old.cast.length ? old.cast : item.cast,
          duration: old.duration || item.duration,
          seasons: old.seasons || item.seasons,
          episodes: old.episodes || item.episodes,
          country: old.country && old.country !== "—" ? old.country : item.country,
          media: old.media && old.media.src ? old.media : item.media,
          poster: item.poster || old.poster || "",
          synopsis:
            item.synopsis && !item.synopsis.startsWith("خلاصه‌ای")
              ? item.synopsis
              : old.synopsis || item.synopsis,
        };
      } catch {
        merged = item;
      }
    }

    upsert.run(
      merged.id,
      merged.type,
      merged.title,
      merged.original || null,
      merged.year || null,
      merged.rating || null,
      JSON.stringify(merged.genres || []),
      JSON.stringify(merged),
      new Date().toISOString(),
    );
    saved++;
    return true;
  }

  return {
    save,
    transaction(fn) {
      if (dry) return fn();
      db.exec("BEGIN");
      try {
        const result = fn();
        db.exec("COMMIT");
        return result;
      } catch (error) {
        try {
          db.exec("ROLLBACK");
        } catch {}
        throw error;
      }
    },
    stats: () => ({ saved, skipped }),
  };
}

module.exports = { buildItem, createSaver, PLACEHOLDER };
