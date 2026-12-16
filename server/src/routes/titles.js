"use strict";

const express = require("express");
const db = require("../db");
const catalog = require("../catalog-cache");
const { weightedRating } = require("../rating");

const router = express.Router();

function toItem(row) {
  try {
    return JSON.parse(row.payload);
  } catch (error) {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      original: row.original,
      year: row.year,
      rating: row.rating,
      genres: JSON.parse(row.genres || "[]"),
    };
  }
}

function sortItems(items, sort) {
  const copy = [...items];
  if (sort === "newest") copy.sort((a, b) => b.year - a.year || weightedRating(b) - weightedRating(a));
  else if (sort === "title") copy.sort((a, b) => String(a.title).localeCompare(String(b.title), "fa"));
  else copy.sort((a, b) => weightedRating(b) - weightedRating(a) || b.year - a.year);
  return copy;
}

function matches(item, query) {
  const haystack = [
    item.title,
    item.original,
    item.director,
    ...(item.cast || []),
    ...(item.genres || []),
  ]
    .join(" ")
    .toLowerCase();
  return String(query)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/* GET /api/titles */
router.get("/", (req, res) => {
  const { type, genre, q, sort, limit, offset } = req.query;

  const requestedType = String(type || "");
  const allowedType = requestedType === "movie" || requestedType === "series" ? requestedType : null;

  let items = [];
  if (!requestedType || allowedType) {
    items = catalog.all();
    if (allowedType) items = items.filter((item) => item.type === allowedType);
  }

  if (genre) items = items.filter((item) => (item.genres || []).includes(String(genre)));
  if (req.query.playable) items = items.filter((item) => Boolean(item.magnet && String(item.magnet).trim()));
  if (q) items = items.filter((item) => matches(item, q));

  items = sortItems(items, sort);

  const total = items.length;
  const lim = Math.min(Math.max(Number(limit) || 200, 1), 200);
  const off = Math.max(Number(offset) || 0, 0);
  items = items.slice(off, off + lim);

  res.json({ items, total, limit: lim, offset: off });
});

/* GET /api/titles/:id */
router.get("/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM titles WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ message: "این عنوان پیدا نشد." });
  res.json({ item: toItem(row) });
});

module.exports = router;
