"use strict";

/*
  ایمپورت گروهی لینک پخش — منطق مشترک بین API مدیریت و اسکریپت خط فرمان.

  هر خط: «شناسه یا عنوان» + جداکننده (تب، کاما یا |) + آدرس رسانه
  مثال:
    tmdb-m-550 | https://cdn.example.com/fight-club/master.m3u8
    باشگاه مشت‌زنی | https://cdn.example.com/fight-club.mp4
*/

const URL_RE = /^(https?:\/\/|\/|\.\/|assets\/)[^\s]+$/i;

function parseLines(text) {
  const entries = [];
  const invalid = [];

  String(text || "")
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const line = raw.trim();
      if (!line || line.startsWith("#")) return;

      const parts = line.split(/\t|\s*\|\s*|\s*,\s*/).filter(Boolean);
      if (parts.length < 2) {
        invalid.push({ line: index + 1, reason: "قالب نامعتبر", text: line.slice(0, 80) });
        return;
      }

      const src = parts[parts.length - 1].trim();
      const key = parts.slice(0, -1).join("، ").trim();

      if (!key || !URL_RE.test(src)) {
        invalid.push({ line: index + 1, reason: "آدرس یا عنوان نامعتبر", text: line.slice(0, 80) });
        return;
      }

      entries.push({ key, src, line: index + 1 });
    });

  return { entries, invalid };
}

function createResolver(db) {
  const byId = db.prepare("SELECT id FROM titles WHERE id = ?");
  const byTmdb = db.prepare("SELECT id FROM titles WHERE id IN (?, ?)");
  const byTitle = db.prepare(
    "SELECT id FROM titles WHERE lower(title) = lower(?) OR lower(original) = lower(?)",
  );

  return function resolve(key) {
    const direct = byId.get(key);
    if (direct) return { id: direct.id };

    if (/^\d+$/.test(key)) {
      const tmdb = byTmdb.all(`tmdb-m-${key}`, `tmdb-s-${key}`);
      if (tmdb.length === 1) return { id: tmdb[0].id };
      if (tmdb.length > 1) return { error: "شناسه بین فیلم و سریال مشترک است" };
    }

    const matches = byTitle.all(key, key);
    if (matches.length === 1) return { id: matches[0].id };
    if (matches.length > 1) return { error: "چند عنوان با این نام پیدا شد؛ از شناسه استفاده کن" };
    return { error: "عنوان پیدا نشد" };
  };
}

function applyLinks(db, text, { dry = false } = {}) {
  const { entries, invalid } = parseLines(text);
  const resolve = createResolver(db);
  const select = db.prepare("SELECT payload FROM titles WHERE id = ?");
  const update = db.prepare("UPDATE titles SET payload = ?, updated_at = ? WHERE id = ?");

  const updated = [];
  const skipped = [...invalid];

  for (const entry of entries) {
    const found = resolve(entry.key);
    if (found.error) {
      skipped.push({ line: entry.line, reason: found.error, text: entry.key.slice(0, 80) });
      continue;
    }

    const row = select.get(found.id);
    if (!row) {
      skipped.push({ line: entry.line, reason: "عنوان پیدا نشد", text: entry.key.slice(0, 80) });
      continue;
    }

    let payload;
    try {
      payload = JSON.parse(row.payload);
    } catch {
      skipped.push({ line: entry.line, reason: "دادهٔ عنوان خراب است", text: entry.key.slice(0, 80) });
      continue;
    }

    payload.media = { ...(payload.media || {}), src: entry.src };
    if (!dry) update.run(JSON.stringify(payload), new Date().toISOString(), found.id);
    updated.push({ id: found.id, src: entry.src });
  }

  return { updated, skipped, total: entries.length };
}

module.exports = { applyLinks, parseLines };
