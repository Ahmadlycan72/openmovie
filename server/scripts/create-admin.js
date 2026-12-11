"use strict";

/**
 * ساخت یا ارتقای حساب مدیر.
 * اجرا: npm run create:admin
 *
 * متغیرهای اختیاری:
 *   ADMIN_NAME=آقای مدیر
 *   ADMIN_EMAIL=admin@openmovie.local
 *   ADMIN_PASSWORD=...   (اگر خالی باشد یک گذرواژهٔ تصادفی ساخته می‌شود)
 */

require("dotenv").config();

const crypto = require("node:crypto");
const db = require("../src/db");
const { hashPassword } = require("../src/auth");

const name = String(process.env.ADMIN_NAME || "آقای مدیر").trim() || "آقای مدیر";
const email = String(process.env.ADMIN_EMAIL || "admin@openmovie.local").trim().toLowerCase();
const provided = String(process.env.ADMIN_PASSWORD || "");
const password = provided || crypto.randomBytes(12).toString("base64url");

const existing = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
const now = new Date().toISOString();

if (existing) {
  db.prepare("UPDATE users SET name = ?, role = 'admin', plan = 'admin' WHERE id = ?").run(
    name,
    existing.id
  );
  if (provided) {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), existing.id);
  }
  console.log("admin updated");
} else {
  db.prepare(
    "INSERT INTO users (id, name, email, password_hash, plan, role, created_at) VALUES (?, ?, ?, ?, 'admin', 'admin', ?)"
  ).run(`usr_${crypto.randomUUID()}`, name, email, hashPassword(password), now);
  console.log("admin created");
}

console.log(`name:     ${name}`);
console.log(`email:    ${email}`);
if (provided) {
  console.log("password: (from ADMIN_PASSWORD)");
} else {
  console.log(`password: ${password}`);
  console.log("این گذرواژه فقط همین یک بار نمایش داده می‌شود؛ آن را نگه دار.");
}
