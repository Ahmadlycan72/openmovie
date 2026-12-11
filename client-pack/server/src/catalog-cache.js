"use strict";

/* کش کاتالوگ در حافظه — برای اینکه هر درخواست جستجو/مرور، همهٔ ردیف‌ها را دوباره JSON.parse نکند. */

const db = require("./db");

const TTL_MS = 15000;

let items = null;
let loadedAt = 0;

function toItem(row) {
  try {
    return JSON.parse(row.payload);
  } catch {
    return null;
  }
}

function load() {
  return db
    .prepare("SELECT payload FROM titles WHERE type IN ('movie', 'series')")
    .all()
    .map(toItem)
    .filter(Boolean);
}

function all() {
  if (items && Date.now() - loadedAt < TTL_MS) return items;
  items = load();
  loadedAt = Date.now();
  return items;
}

function invalidate() {
  items = null;
  loadedAt = 0;
}

module.exports = { all, invalidate };
