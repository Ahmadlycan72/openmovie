"use strict";

/**
 * دادهٔ نمونهٔ assets/data.js را داخل SQLite می‌ریزد.
 * اجرا: npm run seed
 */

require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const db = require("./db");

const dataPath = path.join(__dirname, "..", "..", "assets", "data.js");
const code = fs.readFileSync(dataPath, "utf8");

const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: "assets/data.js", timeout: 5000 });

const items = sandbox.window.OpenMovieData;
if (!Array.isArray(items) || items.length === 0) {
  throw new Error("داده‌ای برای درج پیدا نشد. assets/data.js را بررسی کن.");
}

const insert = db.prepare(`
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

const now = new Date().toISOString();

db.exec("BEGIN");
try {
  for (const item of items) {
    insert.run(
      String(item.id),
      String(item.type),
      String(item.title),
      item.original ? String(item.original) : null,
      Number(item.year) || null,
      Number(item.rating) || null,
      JSON.stringify(item.genres || []),
      JSON.stringify(item),
      now
    );
  }
  db.prepare("DELETE FROM titles WHERE type IN ('stream', 'demo')").run();
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}

const count = db.prepare("SELECT COUNT(*) AS total FROM titles").get().total;
console.log(`seeded ${items.length} items (titles in db: ${count})`);
