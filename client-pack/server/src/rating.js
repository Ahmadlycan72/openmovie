"use strict";

/*
  امتیاز وزنی (Bayesian) — عنوان‌های تازه‌ای که با ۵ رأی امتیاز ۱۰ گرفته‌اند
  نباید بالای کلاسیک‌های پرمخاطب بنشینند.
*/

const PRIOR_VOTES = 1500;
const PRIOR_MEAN = 6.8;

function weightedRating(item) {
  const rating = Number(item && item.rating) || 0;
  const votes = Number(item && item.votes) || 0;
  return (votes * rating + PRIOR_VOTES * PRIOR_MEAN) / (votes + PRIOR_VOTES);
}

module.exports = { weightedRating, PRIOR_VOTES, PRIOR_MEAN };
