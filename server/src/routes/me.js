"use strict";

const express = require("express");
const db = require("../db");
const { requireAuth } = require("../auth");

const router = express.Router();

router.use(requireAuth);

/* ---------- لیست تماشا ---------- */
router.get("/favorites", (req, res) => {
  const ids = db
    .prepare("SELECT title_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.user.id)
    .map((row) => row.title_id);
  res.json({ ids });
});

router.put("/favorites", (req, res) => {
  const raw = req.body && req.body.ids;
  if (!Array.isArray(raw)) {
    return res.status(400).json({ message: "ids باید آرایه باشد.", code: "invalid_ids" });
  }

  const valid = db.prepare("SELECT id FROM titles WHERE id = ?");
  const ids = [...new Set(raw.map(String))].filter((id) => Boolean(valid.get(id)));

  const replace = (list) => {
    db.exec("BEGIN");
    try {
      db.prepare("DELETE FROM favorites WHERE user_id = ?").run(req.user.id);
      const insert = db.prepare(
        "INSERT INTO favorites (user_id, title_id, created_at) VALUES (?, ?, ?)"
      );
      const now = new Date().toISOString();
      for (const id of list) insert.run(req.user.id, id, now);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  };

  replace(ids);
  res.json({ ids });
});

/* ---------- پیشرفت تماشا ---------- */
router.get("/progress", (req, res) => {
  const items = db
    .prepare(
      "SELECT title_id AS titleId, position, duration, updated_at AS updatedAt FROM progress WHERE user_id = ? ORDER BY updated_at DESC"
    )
    .all(req.user.id);
  res.json({ items });
});

router.put("/progress/:titleId", (req, res) => {
  const titleId = String(req.params.titleId);
  const exists = db.prepare("SELECT id FROM titles WHERE id = ?").get(titleId);
  if (!exists) return res.status(404).json({ message: "این عنوان پیدا نشد." });

  const position = Math.max(Number(req.body && req.body.position) || 0, 0);
  const duration = Math.max(Number(req.body && req.body.duration) || 0, 0);

  db.prepare(
    `INSERT INTO progress (user_id, title_id, position, duration, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, title_id) DO UPDATE SET
       position = excluded.position,
       duration = excluded.duration,
       updated_at = excluded.updated_at`
  ).run(req.user.id, titleId, position, duration, new Date().toISOString());

  res.json({ ok: true, titleId, position, duration });
});

/* ---------- اشتراک ---------- */
const SUBSCRIPTION_PLANS = {
  "1m": { months: 1, plan: "sub_1m" },
  "3m": { months: 3, plan: "sub_3m" },
};

router.post("/subscription", (req, res) => {
  const planId = String((req.body && req.body.plan) || "");
  const chosen = SUBSCRIPTION_PLANS[planId];
  if (!chosen) {
    return res.status(400).json({ message: "پلن اشتراک نامعتبر است.", code: "invalid_plan" });
  }
  db.prepare("UPDATE users SET plan = ? WHERE id = ?").run(chosen.plan, req.user.id);
  const user = db
    .prepare("SELECT id, name, email, plan, role, created_at AS createdAt FROM users WHERE id = ?")
    .get(req.user.id);
  res.json({ ok: true, plan: planId, user });
});

module.exports = router;
