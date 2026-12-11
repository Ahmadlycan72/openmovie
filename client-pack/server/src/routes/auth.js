"use strict";

const crypto = require("node:crypto");
const express = require("express");
const db = require("../db");
const {
  hashPassword,
  verifyPassword,
  createSession,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  isValidEmail,
} = require("../auth");

const router = express.Router();

const publicUser = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  plan: row.plan,
  role: row.role || "user",
  createdAt: row.created_at || row.createdAt,
});

const DEMO_MODE = String(process.env.DEMO_MODE || "").toLowerCase() === "true";

/* در حالت دمو، ساخت حساب جدید بسته است تا کسی نتواند حساب انبوه بسازد */
router.post("/signup", (req, res) => {
  if (DEMO_MODE) {
    return res.status(403).json({
      message: "این نسخهٔ نمایشی است و ثبت‌نام در آن بسته است.",
      code: "demo_mode",
    });
  }
  const name = String((req.body && req.body.name) || "").trim();
  const email = String((req.body && req.body.email) || "").trim().toLowerCase();
  const password = String((req.body && req.body.password) || "");

  if (name.length < 2) {
    return res.status(400).json({ message: "نام باید حداقل ۲ حرف باشد.", code: "invalid_name" });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: "ایمیل معتبر وارد کن.", code: "invalid_email" });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: "گذرواژه باید حداقل ۶ کاراکتر باشد.", code: "weak_password" });
  }

  const exists = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) {
    return res.status(409).json({ message: "با این ایمیل قبلاً حساب ساخته شده است.", code: "email_taken" });
  }

  const user = {
    id: `usr_${crypto.randomUUID()}`,
    name,
    email,
    password_hash: hashPassword(password),
    plan: "free",
    created_at: new Date().toISOString(),
  };

  db.prepare(
    "INSERT INTO users (id, name, email, password_hash, plan, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(user.id, user.name, user.email, user.password_hash, user.plan, user.created_at);

  const session = createSession(user.id);
  setSessionCookie(res, session.token, session.expires);

  res.status(201).json({ user: publicUser(user) });
});

/* POST /api/auth/login */
router.post("/login", (req, res) => {
  const email = String((req.body && req.body.email) || "").trim().toLowerCase();
  const password = String((req.body && req.body.password) || "");

  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ message: "ایمیل یا گذرواژه درست نیست.", code: "bad_credentials" });
  }

  const session = createSession(row.id);
  setSessionCookie(res, session.token, session.expires);

  res.json({ user: publicUser(row) });
});

/* POST /api/auth/logout */
router.post("/logout", (req, res) => {
  destroySession(req.sessionToken);
  clearSessionCookie(res);
  res.json({ ok: true });
});

/* GET /api/auth/me */
router.get("/me", (req, res) => {
  if (!req.user) return res.json({ user: null });
  res.json({ user: publicUser(req.user) });
});

module.exports = router;
