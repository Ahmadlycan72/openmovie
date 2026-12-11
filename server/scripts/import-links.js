"use strict";

/**
 * import-links.js — افزودن گروهی لینک پخش از فایل CSV/TSV
 *
 * هر خط: «شناسه یا عنوان» + جداکننده (تب، کاما یا |) + آدرس رسانه
 *
 * Usage:
 *   node scripts/import-links.js --file=links.csv
 *   node scripts/import-links.js --file=links.csv --dry
 */

require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const db = require("../src/db");
const { applyLinks } = require("../src/link-import");

const args = process.argv.slice(2);
const val = (name, fallback) => {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
};

const file = val("file", "");
const dry = args.includes("--dry");

if (!file) {
  console.error("استفاده: node scripts/import-links.js --file=links.csv [--dry]");
  process.exit(1);
}

const full = path.resolve(process.cwd(), file);
if (!fs.existsSync(full)) {
  console.error("فایل پیدا نشد:", full);
  process.exit(1);
}

const text = fs.readFileSync(full, "utf8");
const result = applyLinks(db, text, { dry });

console.log(`${dry ? "dry run" : "import"} • خطوط معتبر ${result.total} • به‌روزرسانی ${result.updated.length} • ردشده ${result.skipped.length}`);

if (result.skipped.length) {
  console.log("\nموارد ردشده:");
  for (const item of result.skipped.slice(0, 30)) {
    console.log(`  خط ${item.line}: ${item.reason} — ${item.text}`);
  }
  if (result.skipped.length > 30) console.log(`  … و ${result.skipped.length - 30} مورد دیگر`);
}

if (result.updated.length) {
  console.log("\nنمونهٔ به‌روزرسانی‌شده‌ها:");
  for (const item of result.updated.slice(0, 10)) {
    console.log(`  ${item.id} → ${item.src}`);
  }
}
