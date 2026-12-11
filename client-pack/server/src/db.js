"use strict";

require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.join(__dirname, "..", "data", "openmovie.db");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

/* ماژول داخلی node:sqlite از Node 22.5 به بعد در دسترس است
   و به کامپایل native یا بهتر‌ی-sqlite3 نیاز ندارد. */
const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA busy_timeout = 8000");
db.exec("PRAGMA foreign_keys = ON");

const schema = fs.readFileSync(path.join(__dirname, "..", "data", "schema.sql"), "utf8");
db.exec(schema);

/* مهاجرت سبک برای پایگاه‌داده‌های قدیمی */
const userColumns = db.prepare("PRAGMA table_info(users)").all();
if (!userColumns.some((column) => column.name === "role")) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
}

module.exports = db;
module.exports.DB_PATH = DB_PATH;
