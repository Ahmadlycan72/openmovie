/* ============================================================
   openmovie — منطق سایت
   داده‌های نمونه، مسیریابی هش‌محور، جستجو، فیلتر و لیست تماشا
   ============================================================ */

(function () {
  "use strict";

  /* ---------- ابزارهای کوچک ---------- */
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

  const faNum = (n) => new Intl.NumberFormat("fa-IR").format(n);
  const faYear = (n) => new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(n);
  const faRating = (n) =>
    new Intl.NumberFormat("fa-IR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(n);

  const esc = (value = "") =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));

  const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

  const normalize = (value = "") =>
    String(value)
      .toLowerCase()
      .replace(/[يىئ]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[ةۀ]/g, "ه")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ؤ/g, "و")
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[\u200c\u200f\u200e\u202a-\u202e]/g, " ")
      .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
      .replace(/[.,،؛:()\-_/!?؟«»"']/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  /* ---------- آیکن‌ها ---------- */
  const ICONS = {
    star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.4l-5.7 3 1.1-6.4L2.8 9.5l6.4-.9z"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.5 5.6v12.8L19 12z"/></svg>',
    heartLine: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2l-1.4-1.3C5.4 14.4 2.5 11.9 2.5 8.7 2.5 6.1 4.5 4.2 7.1 4.2c1.5 0 2.9.7 3.9 1.9l1 1.2 1-1.2c1-1.2 2.4-1.9 3.9-1.9 2.6 0 4.6 1.9 4.6 4.5 0 3.2-2.9 5.7-8.1 10.3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    heartFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.2l-1.4-1.3C5.4 14.4 2.5 11.9 2.5 8.7 2.5 6.1 4.5 4.2 7.1 4.2c1.5 0 2.9.7 3.9 1.9l1 1.2 1-1.2c1-1.2 2.4-1.9 3.9-1.9 2.6 0 4.6 1.9 4.6 4.5 0 3.2-2.9 5.7-8.1 10.3z" fill="currentColor"/></svg>',
    chevronRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5.5l6.5 6.5L9 18.5"/></svg>',
    chevronLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5.5L8.5 12 15 18.5"/></svg>',
    arrowLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.6 8.6 0 019.8 3.5 8.5 8.5 0 1020.5 14.2z"/></svg>',
    film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M7 5v14M17 5v14M2.5 9.5h4.5M2.5 14.5h4.5M17 9.5h4.5M17 14.5h4.5"/></svg>',
    searchEmpty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21M8.5 8.5l5 5M13.5 8.5l-5 5"/></svg>',


    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5M4.5 19.5h15"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.7"/><path d="M4.5 20c.9-3.6 3.8-5.4 7.5-5.4s6.6 1.8 7.5 5.4"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4.5h3.5A1.5 1.5 0 0120 6v12a1.5 1.5 0 01-1.5 1.5H15"/><path d="M11 8l-4 4 4 4M7 12h9"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 00.34 1.88l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.7 1.7 0 00-1.88-.34 1.7 1.7 0 00-1.03 1.56V21a2 2 0 11-4 0v-.1A1.7 1.7 0 008.9 19.3a1.7 1.7 0 00-1.88.34l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.7 1.7 0 004.6 15a1.7 1.7 0 00-1.56-1.03H3a2 2 0 110-4h.1A1.7 1.7 0 004.7 8.9a1.7 1.7 0 00-.34-1.88l-.06-.06a2 2 0 112.83-2.83l.06.06A1.7 1.7 0 009 4.6h.1A1.7 1.7 0 0010.13 3V3a2 2 0 114 0v.1a1.7 1.7 0 001.03 1.56 1.7 1.7 0 001.88-.34l.06-.06a2 2 0 112.83 2.83l-.06.06A1.7 1.7 0 0019.4 9v.1a1.7 1.7 0 001.56 1.03H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1.03z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 00-3-3L5 17v3z"/><path d="M13.5 6.5l3 3"/></svg>',
    clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="3.5" width="8" height="3.5" rx="1.2"/><path d="M8 5.2H6.5A1.5 1.5 0 005 6.7v12.8A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5V6.7a1.5 1.5 0 00-1.5-1.5H16"/><path d="M9 11h6M9 15h4"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4M8.2 13.2l7.6 4"/></svg>',
  };

  /* ---------- داده‌ها ---------- */
  /* ابتدا دادهٔ نمونه؛ در حالت متصل، فهرست سرور جای آن را می‌گیرد */
  let DATA = window.OpenMovieData || [];
  const API = window.OpenMovieAPI;
  const CONFIG = window.OpenMovieConfig || {};
  const STORE = CONFIG.storage || {};
  const FEATURES = CONFIG.features || {};

  const GENRE_COLORS = {
    "درام": ["#1e3a8a", "#0b1020"],
    "تاریخی": ["#92400e", "#191006"],
    "علمی-تخیلی": ["#0e7490", "#041016"],
    "اکشن": ["#7f1d1d", "#1a0b0b"],
    "مهیج": ["#9a3412", "#180b06"],
    "ماجراجویی": ["#b45309", "#1b1006"],
    "جنایی": ["#4c1d95", "#120a1f"],
    "معمایی": ["#334155", "#0a0f1a"],
    "انیمیشن": ["#2563eb", "#0a1330"],
    "کمدی": ["#ca8a04", "#1c1404"],
    "عاشقانه": ["#be123c", "#1c0710"],
    "فانتزی": ["#6d28d9", "#150a24"],
    "جهان باز": ["#0f766e", "#04120f"],
    "نقش‌آفرینی": ["#7c3aed", "#150a2a"],
    "شوتر": ["#b91c1c", "#150607"],
    "رقابتی": ["#c2410c", "#1a0b06"],
    "بقا": ["#15803d", "#06120a"],
    "خلاقیت": ["#ca8a04", "#1c1404"],
    "بتل رویال": ["#6d28d9", "#150a24"],
    "استراتژی": ["#0e7490", "#041016"],
    "ورزشی": ["#15803d", "#06120a"],
    "شبیه‌سازی": ["#2563eb", "#0a1330"],
    "ترسناک": ["#991b1b", "#140607"],
    "مبارزه‌ای": ["#ea580c", "#1c0a04"],
    "شکار": ["#65a30d", "#101703"],
    "دونفره": ["#0d9488", "#041312"],
    "دارک": ["#475569", "#080b12"],
  };

  const sortGenres = (list) => [...new Set(list)].sort((a, b) => a.localeCompare(b, "fa"));

  let FILM_GENRES = [];
  let ALL_GENRES = [];

  function rebuildGenres() {
    FILM_GENRES = sortGenres(
      DATA.filter((item) => item.type === "movie" || item.type === "series").flatMap(
        (item) => item.genres
      )
    );
    ALL_GENRES = sortGenres(DATA.flatMap((item) => item.genres));
  }

  rebuildGenres();

  const genresForType = (type) =>
    type === "movie" || type === "series" ? FILM_GENRES : ALL_GENRES;

  const HOME_GENRES = ["درام", "علمی-تخیلی", "جنایی", "اکشن", "مهیج", "فانتزی", "انیمیشن", "عاشقانه"];

  /* ---------- وضعیت ---------- */
  const FAV_KEY = STORE.favorites || "openmovie:favorites";
  const THEME_KEY = STORE.theme || "openmovie:theme";
  const PROGRESS_KEY = STORE.progress || "openmovie:progress";

  const state = {
    favorites: new Set(loadFavorites()),
    progress: loadLocalProgress(),
    user: null,
    authBusy: false,
    homeNewest: null,
    homeFeatured: null,
  };

  function loadFavorites() {
    try {
      const parsed = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((id) => DATA.some((item) => item.id === id));
    } catch (error) {
      return [];
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify([...state.favorites]));
    } catch (error) {
      /* در حالت خصوصی مرورگر ممکن است ذخیره نشود */
    }
  }

  function loadLocalProgress() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function saveLocalProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(state.progress));
    } catch (error) {
      /* نادیده بگیر */
    }
  }

  function progressFor(id) {
    const entry = state.progress[id];
    if (!entry || !entry.position) return null;
    return entry;
  }

  function progressPercent(entry) {
    if (!entry || !entry.duration) return 0;
    return Math.min(100, Math.max(1, Math.round((entry.position / entry.duration) * 100)));
  }

  function saveProgress(id, position, duration) {
    if (!position || position < 5) return;
    state.progress[id] = {
      position: Math.round(position),
      duration: Math.round(duration || 0),
      updatedAt: Date.now(),
    };
    saveLocalProgress();
    if (state.user) API.saveProgress(id, position, duration).catch(() => {});
  }

  function syncFavoritesToServer() {
    if (!state.user) return;
    API.saveFavorites([...state.favorites]).catch(() => {});
  }

  /* ---------- اجزای مشترک ---------- */
  const typeLabel = (item) => (item.type === "series" ? "سریال" : "فیلم");

  function durationText(item) {
    if (item.type === "series") {
      const seasons = Number(item.seasons) || 0;
      const episodes = Number(item.episodes) || 0;
      if (!seasons && !episodes) return "—";
      return `${faNum(seasons)} فصل • ${faNum(episodes)} قسمت`;
    }
    if (!Number(item.duration)) return "—";
    const hours = Math.floor(item.duration / 60);
    const minutes = item.duration % 60;
    if (hours && minutes) return `${faNum(hours)} ساعت و ${faNum(minutes)} دقیقه`;
    if (hours) return `${faNum(hours)} ساعت`;
    return `${faNum(minutes)} دقیقه`;
  }

  const hashString = (value) => {
    let hash = 0;
    for (let i = 0; i < String(value).length; i += 1) {
      hash = (hash * 31 + String(value).charCodeAt(i)) % 9973;
    }
    return hash;
  };

  function posterTheme(item) {
    const genres = item.genres || [];
    const has = (...list) => list.some((genre) => genres.includes(genre));
    if (has("علمی-تخیلی", "فانتزی")) return "cosmic";
    if (has("ترسناک", "دارک", "جنایی", "معمایی")) return "noir";
    if (has("اکشن", "شوتر", "مبارزه‌ای", "رقابتی", "مهیج")) return "action";
    if (has("عاشقانه")) return "romance";
    if (has("انیمیشن", "کمدی")) return "playful";
    if (has("ماجراجویی", "شکار", "بقا", "جهان باز", "نقش‌آفرینی", "استراتژی")) return "adventure";
    return "drama";
  }

  function posterArtHTML(item) {
    const theme = posterTheme(item);
    const seed = hashString(item.id);
    const stars = Array.from({ length: 16 }, (_, i) => {
      const x = ((seed * (i + 3) * 7 + i * 29) % 196) + 2;
      const y = ((seed * (i + 5) * 3 + i * 41) % 176) + 6;
      const r = (((seed + i * 13) % 9) / 10 + 0.35).toFixed(1);
      const o = (0.12 + (i % 5) * 0.1).toFixed(2);
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="rgba(255,255,255,${o})"/>`;
    }).join("");

    const scenes = {
      cosmic: `
        <circle cx="108" cy="78" r="33" fill="rgba(255,255,255,.13)"/>
        <circle cx="108" cy="78" r="23" fill="rgba(255,255,255,.2)"/>
        <circle cx="108" cy="78" r="33" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1"/>
        <ellipse cx="108" cy="78" rx="55" ry="13" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.4" transform="rotate(-17 108 78)"/>
        <ellipse cx="108" cy="78" rx="70" ry="18" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="1" transform="rotate(-17 108 78)"/>
        <circle cx="156" cy="44" r="4.5" fill="rgba(255,255,255,.85)"/>
        <path d="M0 238 L48 196 L92 226 L138 182 L200 230 L200 300 L0 300Z" fill="rgba(0,0,0,.4)"/>`,
      action: `
        <polygon points="0,214 70,122 128,232 200,142 200,300 0,300" fill="rgba(0,0,0,.3)"/>
        <path d="M-10 196 L124 38" stroke="rgba(255,255,255,.4)" stroke-width="2.2"/>
        <path d="M26 226 L176 58" stroke="rgba(255,255,255,.14)" stroke-width="8"/>
        <polygon points="148,26 192,58 158,78" fill="rgba(255,255,255,.26)"/>
        <path d="M150 40 L176 58" stroke="rgba(255,255,255,.7)" stroke-width="1.4"/>
        <path d="M0 252 L52 218 L104 244 L158 206 L200 238 L200 300 L0 300Z" fill="rgba(0,0,0,.48)"/>`,
      noir: `
        <circle cx="150" cy="58" r="25" fill="rgba(255,255,255,.22)"/>
        <circle cx="150" cy="58" r="25" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="1"/>
        <path d="M100 0 L156 300 L44 300 Z" fill="rgba(255,255,255,.09)"/>
        <g stroke="rgba(0,0,0,.32)" stroke-width="9">
          <path d="M0 218 H200"/><path d="M0 238 H200"/><path d="M0 258 H200"/><path d="M0 278 H200"/>
        </g>
        <path d="M0 240 L44 206 L82 230 L124 192 L166 228 L200 202 L200 300 L0 300Z" fill="rgba(0,0,0,.55)"/>`,
      drama: `
        <circle cx="100" cy="118" r="44" fill="rgba(255,255,255,.14)"/>
        <circle cx="100" cy="118" r="62" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="1.2"/>
        <circle cx="100" cy="118" r="82" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="1"/>
        <path d="M0 232 Q50 202 100 232 T200 222 L200 300 L0 300Z" fill="rgba(0,0,0,.4)"/>
        <path d="M0 258 Q60 234 120 260 T200 250 L200 300 L0 300Z" fill="rgba(0,0,0,.55)"/>`,
      romance: `
        <circle cx="100" cy="112" r="42" fill="rgba(255,255,255,.16)"/>
        <circle cx="100" cy="112" r="58" fill="none" stroke="rgba(255,255,255,.24)" stroke-width="1.2"/>
        <path d="M100 158 C74 138 58 122 58 104 C58 88 70 78 84 78 C92 78 98 82 100 88 C102 82 108 78 116 78 C130 78 142 88 142 104 C142 122 126 138 100 158Z" fill="rgba(255,255,255,.28)"/>
        <path d="M0 240 Q55 214 110 242 T200 232 L200 300 L0 300Z" fill="rgba(0,0,0,.38)"/>`,
      playful: `
        <circle cx="52" cy="76" r="27" fill="rgba(255,255,255,.16)"/>
        <circle cx="142" cy="52" r="14" fill="rgba(255,255,255,.12)"/>
        <rect x="28" y="122" width="36" height="36" rx="11" transform="rotate(18 46 140)" fill="rgba(255,255,255,.14)"/>
        <path d="M36 202 q25 -34 50 0 t50 0" stroke="rgba(255,255,255,.4)" fill="none" stroke-width="3" stroke-linecap="round"/>
        <path d="M118 108 l6 14 14 6 -14 6 -6 14 -6 -14 -14 -6 14 -6z" fill="rgba(255,255,255,.42)"/>
        <path d="M0 252 L50 224 L104 250 L156 220 L200 246 L200 300 L0 300Z" fill="rgba(0,0,0,.42)"/>`,
      adventure: `
        <circle cx="150" cy="64" r="18" fill="rgba(255,255,255,.28)"/>
        <path d="M-20 258 L54 118 L96 190 L140 100 L220 258Z" fill="rgba(0,0,0,.32)"/>
        <path d="M-20 282 L60 170 L110 242 L156 158 L220 282Z" fill="rgba(0,0,0,.5)"/>
        <path d="M54 118 L72 158 L60 154 L48 166 L42 152Z" fill="rgba(255,255,255,.32)"/>
        <path d="M140 100 L158 142 L146 137 L134 150 L128 132Z" fill="rgba(255,255,255,.28)"/>`,
    };

    return `<svg class="poster__svg" viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      ${theme === "cosmic" || theme === "noir" || theme === "drama" || theme === "romance" ? stars : ""}
      ${scenes[theme] || scenes.drama}
      <rect y="272" width="200" height="28" fill="rgba(0,0,0,.18)"/>
    </svg>`;
  }

  function posterHTML(item) {
    const badge = `<span class="poster__rating">${ICONS.star}${faRating(item.rating)}</span>`;
    const ready = isPlayable(item);
    const status = `<span class="poster__status ${ready ? "poster__status--ready" : "poster__status--soon"}">${ready ? "قابل پخش" : "به‌زودی"}</span>`;
    const bottomStart = typeLabel(item);
    const bottomEnd = faYear(item.year);
    const real = Boolean(item.poster);

    return `
      <div class="poster ${real ? "poster--real" : "poster--art"}" style="--c1:${item.colors[0]};--c2:${item.colors[1]}">
        ${badge}
        ${status}
        <div class="poster__scene" aria-hidden="true">${posterArtHTML(item)}${
          real
            ? `<img class="poster__img" src="${esc(item.poster)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('.poster').classList.remove('poster--real');this.remove()" />`
            : ""
        }</div>
        <div class="poster__art">
          <span class="poster__title">${esc(item.title)}</span>
          <span class="poster__original">${esc(item.original)}</span>
        </div>
        <div class="poster__bottom">
          <span>${bottomStart}</span>
          <span>${bottomEnd}</span>
        </div>
      </div>`;
  }

  function cardHTML(item, index = 0) {
    const isFavorite = state.favorites.has(item.id);
    const ready = isPlayable(item);
    const meta = `<span class="card__year">${faYear(item.year)}</span>
            <span class="dot"></span>
            <span class="card__genre">${esc((item.genres || [])[0] || "")}</span>
            <span class="card__kind">${typeLabel(item)}</span>`;
    return `
      <article class="card card--tile" data-card-id="${item.id}" style="animation-delay:${Math.min(index * 35, 350)}ms">
        <div class="card__media">
          <a class="card__link" href="#/title/${item.id}" aria-label="${esc(item.title)}">
            ${posterHTML(item)}
            ${ready ? `<span class="card__play" aria-hidden="true"><span>${ICONS.play}</span></span>` : `<span class="card__sheen" aria-hidden="true"></span>`}
          </a>
          <button class="card__fav ${isFavorite ? "is-active" : ""}" type="button" data-fav="${item.id}" aria-pressed="${isFavorite}" aria-label="${isFavorite ? "حذف از لیست من" : "افزودن به لیست من"}">
            ${ICONS.heartLine}
          </button>
          ${
            isAdmin()
              ? `<button class="card__edit" type="button" data-quick-link="${item.id}" aria-label="افزودن لینک پخش">${ICONS.edit}</button>`
              : ""
          }
        </div>
        <div class="card__body">
          <h3 class="card__title"><a href="#/title/${item.id}">${esc(item.title)}</a></h3>
          <div class="card__meta">${meta}</div>
        </div>
      </article>`;
  }

  function favButtonHTML(item, extraClasses = "") {
    const isFavorite = state.favorites.has(item.id);
    return `
      <button class="btn ${extraClasses} js-fav ${isFavorite ? "is-active" : ""}" type="button" data-fav="${item.id}" aria-pressed="${isFavorite}">
        <span class="js-fav-icon">${isFavorite ? ICONS.heartFill : ICONS.heartLine}</span>
        <span class="js-fav-label">${isFavorite ? "در لیست من" : "افزودن به لیست"}</span>
      </button>`;
  }

  function genreTileHTML(genre) {
    const colors = GENRE_COLORS[genre] || ["#334155", "#0a0f1a"];
    const count = DATA.filter((item) => item.genres.includes(genre)).length;
    return `
      <a class="genre-tile" href="#/browse?genre=${encodeURIComponent(genre)}" style="--g1:${colors[0]};--g2:${colors[1]}">
        <strong>${esc(genre)}</strong>
        <small>${faNum(count)} عنوان</small>
      </a>`;
  }

  function matches(item, query) {
    const haystack = normalize(
      [
        item.title,
        item.original,
        item.director,
        ...(item.cast || []),
        ...item.genres,
      ].join(" ")
    );
    const words = normalize(query).split(" ").filter(Boolean);
    return words.every((word) => haystack.includes(word));
  }

  /* ---------- وضعیت پخش و پاک‌سازی فهرست‌های «بهترین» ---------- */
  /* آثاری که سال انتشارشان از این به بعد است «آینده/منتشرنشده» حساب می‌شوند */
  const UPCOMING_FROM = 2026;
  const isUpcoming = (item) => Boolean(item && (item.upcoming || Number(item.year) >= UPCOMING_FROM));
  const isRated = (item) => Number(item && item.rating) > 0 && Number(item && item.votes) > 0;
  /* فقط آثار منتشرشده و امتیازدار وارد فهرست‌های «بهترین» می‌شوند */
  const isBestPick = (item) => Boolean(item) && !isUpcoming(item) && isRated(item);
  /* پخش فقط وقتی ممکن است که مگنت (تورنت) ثبت شده باشد */
  const isPlayable = (item) => Boolean(item && String(item.magnet || "").trim());

  /* آدرس پخش‌کنندهٔ تورنت (برای عنوان‌های دارای magnet) */
  const TORRENT_PLAYER = "https://ahmadlycan72.github.io/openmovie-torrent/";
  function torrentHref(item) {
    return `${TORRENT_PLAYER}?magnet=${encodeURIComponent(item.magnet)}&title=${encodeURIComponent(item.original || item.title)}`;
  }

  /* دکمهٔ اصلی «پخش»: پخش مستقیم، وگرنه تورنت، وگرنه «به‌زودی» غیرفعال */
  function playActionHTML(item, extraClass = "") {
    const cls = `btn btn--primary btn--lg ${extraClass}`.trim();
    if (hasPlayableMedia(item)) {
      return `<a class="${cls}" href="#/watch/${item.id}" data-sub-gate>${ICONS.play} پخش</a>`;
    }
    if (isPlayable(item)) {
      return `<a class="${cls}" href="${torrentHref(item)}" target="_blank" rel="noopener" data-sub-gate>${ICONS.play} پخش</a>`;
    }
    return `<span class="${cls} is-disabled" aria-disabled="true" title="این عنوان هنوز منبع پخش ندارد">${ICONS.play} به‌زودی</span>`;
  }

  /* ---------- اشتراک (پخش و دانلود فقط برای عضو دارای اشتراک) ---------- */
  const SUBSCRIPTION_PLANS = [
    {
      id: "3m",
      name: "اشتراک ۳ ماهه",
      priceLabel: "۱۲۵ هزار تومان",
      note: "سه ماه دسترسی کامل؛ به‌صرفه‌تر از خرید ماهانه",
      best: true,
    },
    {
      id: "1m",
      name: "اشتراک ۱ ماهه",
      priceLabel: "۴۹ هزار تومان",
      note: "یک ماه دسترسی کامل به پخش و دانلود",
    },
  ];
  const LOCK_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.4"/><path d="M8 10.5V7.8a4 4 0 018 0v2.7"/><circle cx="12" cy="15.6" r="1.3" fill="currentColor" stroke="none"/></svg>';

  let subscribePlan = "3m";

  function subscriptionUntil(user) {
    if (!user) return 0;
    const value = Date.parse(user.subUntil || "");
    return Number.isNaN(value) ? 0 : value;
  }

  function hasActiveSubscription() {
    const user = state.user;
    if (!user) return false;
    if (user.subUntil) return subscriptionUntil(user) > Date.now();
    /* حساب‌های سرور فقط فیلد plan دارند */
    return Boolean(user.plan && user.plan !== "free");
  }

  function canAccessPlayback() {
    return hasActiveSubscription() || isAdmin();
  }

  function safeNextHash(value, allowSubscribe = false) {
    const raw = String(value || "");
    if (!raw || !raw.startsWith("#/")) return "";
    if (!allowSubscribe && raw.startsWith("#/subscribe")) return "";
    if (!/^#\/[A-Za-z0-9\-_/%?=&.#]*$/.test(raw)) return "";
    return raw;
  }

  function subscribeHash(next = "") {
    const clean = safeNextHash(next);
    return clean ? `#/subscribe?next=${encodeURIComponent(clean)}` : "#/subscribe";
  }

  /* هر لینک/دکمهٔ پخش یا دانلود (data-sub-gate) برای مهمان و کاربر بدون اشتراک
     به‌جای اجرا، صفحهٔ اشتراک را باز می‌کند. */
  document.addEventListener(
    "click",
    (event) => {
      const gate = event.target.closest("[data-sub-gate]");
      if (!gate) return;
      if (canAccessPlayback()) return;
      event.preventDefault();
      event.stopPropagation();
      location.hash = subscribeHash(location.hash || "#/");
    },
    true
  );

  /* امتیاز وزنی: آثار پرمخاطب بالاتر از عنوان‌های کم‌رأی با امتیاز ۱۰ می‌نشینند */
  function weightedRating(item) {
    const rating = Number(item && item.rating) || 0;
    const votes = Number(item && item.votes) || 0;
    return (votes * rating + 1500 * 6.8) / (votes + 1500);
  }

  function sortItems(items, sort) {
    const copy = [...items];
    if (sort === "newest") {
      copy.sort((a, b) => b.year - a.year || weightedRating(b) - weightedRating(a));
    } else if (sort === "title") {
      copy.sort((a, b) => a.title.localeCompare(b.title, "fa"));
    } else {
      copy.sort((a, b) => weightedRating(b) - weightedRating(a) || b.year - a.year);
    }
    return copy;
  }

  function rowSection({ title, sub, items, href }) {
    return `
      <section class="section">
        <div class="container">
          <div class="section__head">
            <div>
              <h2 class="section__title">${title}</h2>
              <p class="section__sub">${sub}</p>
            </div>
            <a class="section__link" href="${href}">مشاهده همه ${ICONS.arrowLeft}</a>
          </div>
          <div class="row">
            <button class="row__nav row__nav--prev" type="button" data-dir="-1" aria-label="اسکرول به سمت راست">${ICONS.chevronRight}</button>
            <div class="row__track" tabindex="0" aria-label="${esc(title)}">${items.map(cardHTML).join("")}</div>
            <button class="row__nav row__nav--next" type="button" data-dir="1" aria-label="اسکرول به سمت چپ">${ICONS.chevronLeft}</button>
          </div>
        </div>
      </section>`;
  }

  /* ---------- صفحه اصلی ---------- */
  let heroTimer = null;

  function renderHome() {
    /* فقط آثار منتشرشده و امتیازدار؛ فیلم‌های آینده و بدون امتیاز در «بهترین‌ها» نمی‌آیند */
    const picks = DATA.filter(isBestPick);
    const curated = (state.homeFeatured || []).filter(isBestPick);
    let featured = curated.length ? curated.slice() : DATA.filter((item) => item.featured && isBestPick(item));
    if (featured.length < 3) {
      const strong = picks.filter(
        (item) => item.poster && Number(item.rating) >= 7.5 && Number(item.votes) >= 1500
      );
      const pool = strong.length
        ? strong
        : picks.filter((item) => item.poster && Number(item.rating) >= 7);
      const topPicks = sortItems(pool, "rating").slice(0, 5);
      featured = topPicks.length ? topPicks : sortItems(picks, "rating").slice(0, 3);
    }
    featured = featured.slice(0, 5);

    /* ردیف‌ها بدون تکرار: هر عنوان فقط یک بار در صفحهٔ اصلی دیده می‌شود */
    const used = new Set(featured.map((item) => item.id));
    const take = (list, count) => {
      const out = [];
      for (const item of list) {
        if (out.length >= count) break;
        if (!item || used.has(item.id)) continue;
        used.add(item.id);
        out.push(item);
      }
      return out;
    };

    const newestSource =
      state.homeNewest && state.homeNewest.movies.length
        ? state.homeNewest.movies.filter(isBestPick)
        : sortItems(picks.filter((item) => item.type === "movie"), "newest");
    const newMovies = take(newestSource, 12);
    const topSeries = take(sortItems(picks.filter((item) => item.type === "series"), "rating"), 12);
    const top = take(sortItems(picks, "rating"), 8);

    const slides = featured
      .map(
        (item, index) => `
        <div class="hero__slide ${index === 0 ? "is-active" : ""}" data-slide="${index}" aria-hidden="${index === 0 ? "false" : "true"}" style="--c1:${item.colors[0]};--c2:${item.colors[1]}">
          <div class="hero__lamp" aria-hidden="true">
            <span class="hero__lamp-cord"></span>
            <span class="hero__lamp-shade"></span>
            <span class="hero__lamp-halo"></span>
            <span class="hero__lamp-bulb"></span>
            <span class="hero__lamp-beam"></span>
          </div>
          <div class="container hero__inner">
            <div class="hero__info">
              <span class="hero__eyebrow">${ICONS.star} پیشنهاد ویژه openmovie</span>
              <h2 class="hero__title">${esc(item.title)}</h2>
              <span class="hero__original">${esc(item.original)}</span>
              <div class="hero__meta">
                <span class="hero__rating">${ICONS.star}${faRating(item.rating)}</span>
                <span class="sep"></span>
                <span>${faYear(item.year)}</span>
                <span class="sep"></span>
                <span>${esc(item.genres.slice(0, 2).join("، "))}</span>
                <span class="sep"></span>
                <span>${durationText(item)}</span>
              </div>
              <p class="hero__desc">${esc(item.synopsis)}</p>
              <div class="hero__actions">
                ${playActionHTML(item, "hero__play")}
                <a class="btn btn--ghost btn--lg" href="#/title/${item.id}">${ICONS.film} جزئیات</a>
              </div>
            </div>
            <a class="hero__poster" href="#/title/${item.id}" tabindex="-1" aria-hidden="true">
              ${posterHTML(item)}
            </a>
          </div>
        </div>`
      )
      .join("");

    const dots = featured
      .map(
        (item, index) => `
        <button class="hero__dot ${index === 0 ? "is-active" : ""}" type="button" data-hero-dot="${index}" aria-label="اسلاید ${esc(item.title)}" aria-current="${index === 0 ? "true" : "false"}"></button>`
      )
      .join("");

    const topItemsHTML = top
      .map(
        (item, index) => `
              <a class="topitem" href="#/title/${item.id}">
                <span class="topitem__rank">${faNum(index + 1)}</span>
                <span class="topitem__thumb" style="--c1:${item.colors[0]};--c2:${item.colors[1]}">
                  ${
                    item.poster
                      ? `<img src="${esc(item.poster)}" alt="" loading="lazy" decoding="async" onerror="this.nextElementSibling.hidden=false;this.remove()" /><span class="topitem__letter" hidden>${esc(item.title.charAt(0))}</span>`
                      : `<span class="topitem__letter">${esc(item.title.charAt(0))}</span>`
                  }
                </span>
                <div class="topitem__info">
                  <h3>${esc(item.title)}</h3>
                  <span class="topitem__meta">${faYear(item.year)} • ${typeLabel(item)}<span class="topitem__rating">${ICONS.star}${faRating(item.rating)}</span></span>
                </div>
              </a>`
      )
      .join("");

    view.innerHTML = `
      <h1 class="sr-only">openmovie — فیلم و سریال</h1>

      <div class="container hero-wrap">
        <section class="hero" id="hero" aria-roledescription="اسلایدر" aria-label="پیشنهاد‌های ویژه">
          ${slides}
          <div class="hero__controls">
            <div class="hero__dots" role="group" aria-label="انتخاب اسلاید">${dots}</div>
            <div class="hero__arrows">
              <button class="hero__arrow" type="button" data-hero-prev aria-label="اسلاید قبلی">${ICONS.chevronRight}</button>
              <button class="hero__arrow" type="button" data-hero-next aria-label="اسلاید بعدی">${ICONS.chevronLeft}</button>
            </div>
          </div>
        </section>
      </div>

      ${rowSection({
        title: "تازه‌های سینما",
        sub: "جدیدترین فیلم‌هایی که باید ببینید",
        items: newMovies,
        href: "#/browse?type=movie&sort=newest",
      })}

      ${rowSection({
        title: "سریال‌های پرطرفدار",
        sub: "قصه‌هایی که هفته‌ها همراهت می‌کنند",
        items: topSeries,
        href: "#/browse?type=series",
      })}

      ${
        top.length
          ? `<section class="section">
        <div class="container">
          <div class="section__head">
            <div>
              <h2 class="section__title">برترین‌های تاریخ</h2>
              <p class="section__sub">به انتخاب امتیاز کاربران openmovie</p>
            </div>
            <a class="section__link" href="#/browse?sort=rating">مشاهده همه ${ICONS.arrowLeft}</a>
          </div>
          <div class="toplist">
            ${topItemsHTML}
          </div>
        </div>
      </section>`
          : ""
      }

      <section class="section">
        <div class="container">
          <div class="section__head">
            <div>
              <h2 class="section__title">بر اساس ژانر</h2>
              <p class="section__sub">حال‌وهوای تماشای امشبت را انتخاب کن</p>
            </div>
          </div>
          <div class="genres">
            ${HOME_GENRES.map(genreTileHTML).join("")}
          </div>

          <div class="cta">
            <span class="cta__icon">${ICONS.heartLine}</span>
            <div class="cta__text">
              <h3>لیست تماشای خودت را بساز</h3>
              <p>آثار مورد علاقه‌ات را نشان کن تا همیشه دم دستت باشند.</p>
            </div>
            <a class="btn btn--primary" href="#/favorites">مشاهده لیست من</a>
          </div>
        </div>
      </section>`;

    setMeta({ path: "/" });
    setupHero();
  }

  function setupHero() {
    const hero = $("#hero");
    if (!hero) return;

    const slides = $$(".hero__slide", hero);
    const dots = $$(".hero__dot", hero);
    if (slides.length < 2) return;

    let index = 0;

    const show = (nextIndex) => {
      index = (nextIndex + slides.length) % slides.length;
      slides.forEach((slide, i) => {
        slide.classList.toggle("is-active", i === index);
        slide.setAttribute("aria-hidden", String(i !== index));
      });
      dots.forEach((dot, i) => {
        dot.classList.toggle("is-active", i === index);
        dot.setAttribute("aria-current", i === index ? "true" : "false");
      });
    };

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const stop = () => {
      if (heroTimer) clearInterval(heroTimer);
      heroTimer = null;
    };

    const start = () => {
      if (reduceMotion) return;
      stop();
      heroTimer = setInterval(() => show(index + 1), 7000);
    };

    /* کشیدن انگشت روی هیرو در موبایل: چپ = بعدی، راست = قبلی */
    let touchX = null;
    hero.addEventListener(
      "touchstart",
      (event) => {
        if (event.touches.length !== 1) return;
        touchX = event.touches[0].clientX;
      },
      { passive: true }
    );
    hero.addEventListener(
      "touchend",
      (event) => {
        if (touchX == null) return;
        const dx = event.changedTouches[0].clientX - touchX;
        touchX = null;
        if (Math.abs(dx) < 48) return;
        show(index + (dx < 0 ? 1 : -1));
        restart();
      },
      { passive: true }
    );

    const restart = () => {
      stop();
      start();
    };

    $("[data-hero-next]", hero)?.addEventListener("click", () => {
      show(index + 1);
      restart();
    });

    $("[data-hero-prev]", hero)?.addEventListener("click", () => {
      show(index - 1);
      restart();
    });

    dots.forEach((dot, i) =>
      dot.addEventListener("click", () => {
        show(i);
        restart();
      })
    );

    hero.addEventListener("pointerenter", stop);
    hero.addEventListener("pointerleave", start);

    start();
  }

  /* ---------- صفحه مرور و فیلتر ---------- */
  async function renderBrowse(params) {
  const requested = params.get("type");
  const type = requested === "movie" || requested === "series" ? requested : "";
  const genre = params.get("genre") || "";
  const query = (params.get("q") || "").trim();
  const sort = params.get("sort") || "rating";
  const playable = params.get("playable") === "1";

  let heading = "همه آثار";
  if (query) heading = `نتایج جستجو برای «${query}»`;
  else if (playable) heading = "آثار قابل پخش";
  else if (genre && type === "movie") heading = `فیلم‌های ${genre}`;
  else if (genre && type === "series") heading = `سریال‌های ${genre}`;
  else if (genre) heading = `آثار ژانر ${genre}`;
  else if (type === "movie") heading = "فیلم‌ها";
  else if (type === "series") heading = "سریال‌ها";

  const subtitle = query
    ? "نتیجه‌ها بر اساس عنوان، بازیگر، کارگردان و ژانر مرتب شده‌اند."
    : playable
      ? "فقط آثاری که همین حالا منبع پخش (تورنت) دارند؛ بقیه به‌زودی اضافه می‌شوند."
      : genre
        ? "همه فیلم‌ها و سریال‌های این ژانر، یک‌جا."
        : "کتابخانه کامل openmovie؛ برای پیدا کردن اثر موردنظر فیلترها را تغییر بده.";

  const genreList = genresForType(type);
  const genreChips = [
    `<button class="chip ${!genre ? "is-active" : ""}" type="button" data-genre="">همه ژانرها</button>`,
    ...genreList.map(
      (item) =>
        `<button class="chip ${genre === item ? "is-active" : ""}" type="button" data-genre="${esc(item)}">${esc(item)}</button>`
    ),
  ].join("");

  const sortOptions = [
    ["rating", "امتیاز بالا"],
    ["newest", "جدیدترین"],
    ["title", "الفبایی"],
  ];

  view.innerHTML = `
    <div class="container">
      <header class="page-head">
        <h1>${esc(heading)}</h1>
        <p>${subtitle}</p>
      </header>

      <div class="filters">
        <div class="segmented" role="group" aria-label="فیلتر نوع اثر">
          <button class="${!type ? "is-active" : ""}" type="button" data-type="">همه</button>
          <button class="${type === "movie" ? "is-active" : ""}" type="button" data-type="movie">فیلم</button>
          <button class="${type === "series" ? "is-active" : ""}" type="button" data-type="series">سریال</button>
        </div>
        <button class="chip chip--playable ${playable ? "is-active" : ""}" type="button" data-playable-toggle aria-pressed="${playable}">
          ${ICONS.play} قابل پخش
        </button>
        <label class="sort">
          <span class="sr-only">مرتب‌سازی نتایج</span>
          <select id="sort-select">
            ${sortOptions
              .map(
                ([value, label]) =>
                  `<option value="${value}" ${sort === value ? "selected" : ""}>${label}</option>`
              )
              .join("")}
          </select>
        </label>
      </div>

      <div class="chips">${genreChips}</div>

      <div class="results-bar">
        <span class="results-count" data-browse-count>در حال بارگذاری…</span>
      </div>

      <div class="grid" data-browse-grid></div>

      <div class="browse-more">
        <button class="btn btn--soft" type="button" data-load-more hidden>نمایش بیشتر</button>
      </div>
    </div>`;

  state.browse = { type, genre, query, sort, playable, items: [], total: 0, loading: false };

  $("#sort-select")?.addEventListener("change", (event) => {
    setBrowseParam("sort", event.target.value);
  });
  $("[data-playable-toggle]")?.addEventListener("click", () => {
    setBrowseParam("playable", playable ? "" : "1");
  });
  $("[data-load-more]")?.addEventListener("click", () => {
    loadBrowsePage(false);
  });

  await loadBrowsePage(true);

  setMeta({
    title: query ? `جستجو: ${query}` : heading,
    description: subtitle,
    path: `/browse${location.hash.split("?")[1] ? `?${location.hash.split("?")[1]}` : ""}`,
  });
}

async function loadBrowsePage(reset) {
  const browse = state.browse;
  if (!browse || browse.loading) return;

  const grid = $("[data-browse-grid]");
  const count = $("[data-browse-count]");
  const button = $("[data-load-more]");
  const PAGE = 24;
  const offset = reset ? 0 : browse.items.length;

  browse.loading = true;
  if (reset) {
    browse.items = [];
    browse.total = 0;
    if (grid) grid.innerHTML = "";
    if (count) count.textContent = "در حال بارگذاری…";
  }
  if (button) button.disabled = true;

  let chunk = [];
  let total = 0;

  try {
    if (API && (API.isRemote() || (API.hasCatalog && API.hasCatalog()))) {
      const result = await API.titles({
        type: browse.type,
        genre: browse.genre,
        q: browse.query,
        sort: browse.sort,
        playable: browse.playable ? "1" : "",
        limit: PAGE,
        offset,
      });
      chunk = (result && result.items) || [];
      total = Number(result && result.total) || 0;
    } else {
      let all = DATA.slice();
      if (browse.type) all = all.filter((item) => item.type === browse.type);
      if (browse.playable) all = all.filter(isPlayable);
      if (browse.genre) all = all.filter((item) => (item.genres || []).includes(browse.genre));
      if (browse.query) all = all.filter((item) => matches(item, browse.query));
      all = sortItems(all, browse.sort);
      total = all.length;
      chunk = all.slice(offset, offset + PAGE);
    }
  } catch (error) {
    browse.loading = false;
    if (button) button.disabled = false;
    if (grid && reset) {
      grid.innerHTML = `<div class="empty">
        ${ICONS.searchEmpty}
        <h3>بارگذاری ناموفق بود</h3>
        <p>${esc(error.message || "اتصال به سرور برقرار نشد.")}</p>
        <a class="btn btn--soft" href="#/browse">تلاش دوباره</a>
      </div>`;
    }
    return;
  }

  browse.loading = false;
  browse.total = total;
  browse.items = browse.items.concat(chunk);

  if (grid) {
    if (!browse.total) {
      grid.innerHTML = `<div class="empty">
        ${ICONS.searchEmpty}
        <h3>چیزی پیدا نشد</h3>
        <p>با این فیلترها اثری نداریم. جستجو یا ژانر را تغییر بده تا نتیجه‌های بیشتری ببینی.</p>
        <a class="btn btn--soft" href="#/browse">پاک کردن فیلترها</a>
      </div>`;
    } else {
      grid.insertAdjacentHTML(
        "beforeend",
        chunk.map((item, index) => cardHTML(item, offset + index)).join("")
      );
    }
  }

  if (count) {
    count.innerHTML = `<strong>${faNum(browse.total)}</strong> عنوان پیدا شد`;
  }

  if (button) {
    button.disabled = false;
    button.hidden = browse.items.length >= browse.total || chunk.length === 0;
    button.textContent = `نمایش بیشتر (${faNum(browse.items.length)} از ${faNum(browse.total)})`;
  }
}

  function setBrowseParam(key, value) {
    const params = new URLSearchParams((location.hash.split("?")[1] || "").toString());
    if (value) params.set(key, value);
    else params.delete(key);
    const query = params.toString();
    location.hash = `#/browse${query ? `?${query}` : ""}`;
  }

  /* ---------- صفحه لیست من ---------- */
  function renderFavorites() {
    const items = DATA.filter((item) => state.favorites.has(item.id));

    view.innerHTML = `
      <div class="container">
        <header class="page-head">
          <h1>لیست من</h1>
          <p>آثاری که برای تماشا نشان کرده‌ای؛ روی قلب هر کارت بزن تا از لیست حذف شود.</p>
        </header>
        ${
          items.length
            ? `
          <div class="results-bar">
            <span class="results-count"><strong>${faNum(items.length)}</strong> عنوان در لیست شما</span>
            <a class="section__link" href="#/browse">افزودن اثر تازه ${ICONS.arrowLeft}</a>
          </div>
          <div class="grid">${items.map(cardHTML).join("")}</div>`
            : `
          <div class="empty" style="margin-top:26px">
            ${ICONS.heartLine}
            <h3>لیست تو خالی است</h3>
            <p>هنوز چیزی نشان نکرده‌ای. میان فیلم‌ها، سریال‌ها، استریم‌ها و دموها بگرد و با زدن قلب، کارت مورد علاقه‌ات را اینجا ذخیره کن.</p>
            <a class="btn btn--primary" href="#/browse">شروع کشف آثار</a>
          </div>`
        }
      </div>`;

    setMeta({ title: "لیست من", path: "/favorites" });
  }

  /* ---------- SEO پویا ---------- */
  const SITE_URL = (() => {
    const canonical = document.querySelector('link[rel="canonical"]');
    try {
      return canonical ? new URL(canonical.getAttribute("href")).origin : location.origin;
    } catch (error) {
      return location.origin;
    }
  })();

  function setMeta({ title, description, path = "/", image = "" }) {
    const fullTitle = title ? `${title} | openmovie` : "openmovie | فیلم و سریال";
    const desc = String(
      description ||
        "کشف و تماشای فیلم و سریال به زبان فارسی؛ جستجو، فیلتر ژانر و ساخت لیست شخصی."
    ).slice(0, 300);
    const url = `${SITE_URL}/#${path}`;

    document.title = fullTitle;

    const set = (selector, attr, value) => {
      const node = document.querySelector(selector);
      if (node) node.setAttribute(attr, value);
    };

    set('meta[name="description"]', "content", desc);
    set('link[rel="canonical"]', "href", url);
    set('meta[property="og:title"]', "content", fullTitle);
    set('meta[property="og:description"]', "content", desc);
    set('meta[property="og:url"]', "content", url);
    set('meta[name="twitter:title"]', "content", fullTitle);
    set('meta[name="twitter:description"]', "content", desc);

    if (image) {
      const absolute = /^https?:/i.test(image)
        ? image
        : `${SITE_URL}${image.startsWith("/") ? "" : "/"}${image}`;
      set('meta[property="og:image"]', "content", absolute);
      set('meta[name="twitter:image"]', "content", absolute);
    }
  }

  /* ---------- نمایش حساب در هدر ---------- */
  function renderAccount() {
    const accountBtn = $("#account-btn");
    const accountAvatar = $("#account-avatar");
    const accountText = $("#account-text");
    if (!accountBtn) return;

    if (state.user) {
      const initial = (state.user.name || "؟").trim().charAt(0);
      accountBtn.href = "#/profile";
      accountBtn.classList.add("is-authed");
      accountBtn.setAttribute("aria-label", `حساب کاربری ${state.user.name}`);
      if (accountAvatar) accountAvatar.textContent = initial;
      if (accountText) accountText.textContent = state.user.name.split(" ")[0];
    } else {
      accountBtn.href = "#/login";
      accountBtn.classList.remove("is-authed");
      accountBtn.setAttribute("aria-label", "ورود یا ساخت حساب");
      if (accountAvatar) accountAvatar.innerHTML = ICONS.user;
      if (accountText) accountText.textContent = "ورود";
    }
  }

  /* ---------- دانلود اپ اندروید ---------- */
  const APP_RELEASE = Object.assign(
    {
      versionName: "1.0.2",
      versionCode: 2,
      sizeLabel: "۷۴۲ کیلوبایت",
      apkUrl: "https://github.com/Ahmadlycan72/openmovie-app/releases/latest/download/OpenMovie.apk",
      releaseUrl: "https://github.com/Ahmadlycan72/openmovie-app/releases/latest",
      pageUrl: "https://github.com/Ahmadlycan72/openmovie-app",
    },
    window.OpenMovieAppRelease || {}
  );

  const APP_INSTALL_GUIDE =
    "بعد از دانلود، فایل را باز کنید؛ اگر گوشی اجازه نصب از مرورگر خواست، اجازه بدهید. اگر پیام Google Play Protect با عنوان «App blocked to protect your device» آمد، روی «Install anyway / نصب در هر صورت» بزنید؛ دکمه OK را نزنید، چون نصب لغو می‌شود. این هشدار معمولاً برای اپ‌های خارج از Google Play و توسعه‌دهنده‌ای است که گوگل هنوز نمی‌شناسد.";

  const APP_DL_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9.5h10a1 1 0 0 1 1 1V17a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-6.5a1 1 0 0 1 1-1z"/><path d="M8.5 6.2 7.2 4.3M15.5 6.2l1.3-1.9"/><path d="M8.7 9.5a3.3 3.3 0 0 1 6.6 0"/><path d="M4 12.5v4M20 12.5v4"/><path d="M9.5 19v2.2M14.5 19v2.2"/></svg>';

  const APP_DOWNLOAD_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19.5h14"/></svg>';

  function appFaDigits(value = "") {
    return String(value).replace(/[0-9]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
  }

  function isAndroidDevice() {
    try {
      return /android/i.test(navigator.userAgent || "");
    } catch (error) {
      return false;
    }
  }

  function isIOSDevice() {
    try {
      const ua = navigator.userAgent || "";
      return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    } catch (error) {
      return false;
    }
  }

  let deferredPwaPrompt = null;
  let pwaInstalled = false;

  function isPwaStandalone() {
    try {
      return Boolean(
        pwaInstalled ||
          (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
          navigator.standalone === true
      );
    } catch (error) {
      return pwaInstalled;
    }
  }

  function pwaGuideText() {
    if (isPwaStandalone()) return "نسخهٔ وب روی این دستگاه نصب شده و از آیکن OpenMovie باز می‌شود.";
    if (deferredPwaPrompt) return "مرورگر آمادهٔ نصب است؛ روی «نصب نسخهٔ وب» بزن و نصب را تأیید کن. این روش فایل APK ندارد و هشدار Play Protect نمی‌آورد.";
    if (isIOSDevice()) return "در Safari روی دکمهٔ اشتراک‌گذاری بزن، «Add to Home Screen / افزودن به صفحهٔ اصلی» را انتخاب کن و بعد Add را بزن. این روش فایل APK ندارد و هشدار Play Protect نمی‌آورد.";
    if (isAndroidDevice()) return "اگر پنجرهٔ نصب خودکار نیامد، از منوی سه‌نقطهٔ مرورگر «Install app / نصب برنامه» یا «Add to Home screen / افزودن به صفحهٔ اصلی» را انتخاب کن. این روش فایل APK ندارد و هشدار Play Protect نمی‌آورد.";
    return "اگر پنجرهٔ نصب خودکار نیامد، در نوار نشانی مرورگر روی آیکن نصب بزن یا از منوی مرورگر «Install OpenMovie / نصب OpenMovie» را انتخاب کن. این روش فایل APK ندارد و هشدار Play Protect نمی‌آورد.";
  }

  function refreshPwaInstallUI() {
    const installed = isPwaStandalone();
    $$("[data-pwa-install]").forEach((button) => {
      button.disabled = installed;
      button.classList.toggle("is-installed", installed);
      const label = button.querySelector("[data-pwa-label]");
      if (label) label.textContent = installed ? "نسخهٔ وب نصب شده" : "نصب نسخهٔ وب (PWA)";
    });
    $$("[data-pwa-guide]").forEach((guide) => {
      guide.textContent = pwaGuideText();
    });
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPwaPrompt = event;
    refreshPwaInstallUI();
  });

  window.addEventListener("appinstalled", () => {
    deferredPwaPrompt = null;
    pwaInstalled = true;
    refreshPwaInstallUI();
    showToast("نسخهٔ وب OpenMovie نصب شد");
  });

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-pwa-install]");
    if (!button || button.disabled) return;
    event.preventDefault();
    if (!deferredPwaPrompt) {
      refreshPwaInstallUI();
      const guide = button.closest(".app-dl")?.querySelector("[data-pwa-guide]");
      if (guide) {
        guide.classList.add("is-highlighted");
        guide.scrollIntoView({ behavior: "smooth", block: "nearest" });
        window.setTimeout(() => guide.classList.remove("is-highlighted"), 1800);
      }
      showToast("راهنمای نصب نسخهٔ وب زیر دکمه آمده است");
      return;
    }
    const promptEvent = deferredPwaPrompt;
    deferredPwaPrompt = null;
    button.disabled = true;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === "accepted") {
        pwaInstalled = true;
        showToast("نصب نسخهٔ وب شروع شد");
      }
    } catch (error) {
      /* اگر مرورگر پنجره را باز نکرد، راهنمای دستی نمایش داده می‌شود */
    } finally {
      refreshPwaInstallUI();
    }
  });

  function appDownloadHTML(variant = "page") {
    const release = APP_RELEASE;
    const version = appFaDigits(release.versionName);
    const size = esc(release.sizeLabel || "");
    const android = isAndroidDevice();
    const installed = isPwaStandalone();
    const isFooter = variant === "footer";
    const classes = ["app-dl", isFooter ? "app-dl--footer" : "app-dl--page"];
    if (!android) classes.push("app-dl--other");

    return `
      <section class="${classes.join(" ")}" aria-label="نصب OpenMovie">
        <div class="app-dl__head">
          <span class="app-dl__icon" aria-hidden="true">${APP_DL_ICON}</span>
          <div class="app-dl__info">
            <h3 class="app-dl__title">نصب OpenMovie</h3>
            <p class="app-dl__meta">
              <span>نسخهٔ وب برای همهٔ دستگاه‌ها</span>
              <span>APK نسخهٔ <strong>${version}</strong>${size ? `، حجم <strong>${size}</strong>` : ""}، اندروید ۷ به بالا</span>
            </p>
          </div>
        </div>
        <div class="app-dl__actions">
          <button class="app-dl__btn app-dl__btn--pwa ${installed ? "is-installed" : ""}" type="button" data-pwa-install ${installed ? "disabled" : ""}>
            ${APP_DOWNLOAD_ICON}<span data-pwa-label>${installed ? "نسخهٔ وب نصب شده" : "نصب نسخهٔ وب (PWA)"}</span>
            <small>پیشنهادی؛ بدون هشدار Play Protect</small>
          </button>
          ${
            android
              ? `<a class="app-dl__btn app-dl__btn--apk" href="${esc(release.apkUrl)}" download rel="noopener noreferrer">${APP_DOWNLOAD_ICON}<span>دانلود APK اندروید</span><small>نصب مستقیم فایل اپ</small></a>`
              : `<span class="app-dl__btn app-dl__btn--apk is-disabled" aria-disabled="true">${APP_DL_ICON}<span>APK فقط برای اندروید</span><small>برای دانلود، صفحه را روی گوشی اندروید باز کن</small></span>`
          }
        </div>
        <p class="app-dl__guide app-dl__guide--pwa" data-pwa-guide>${esc(pwaGuideText())}</p>
        ${
          android
            ? `<p class="app-dl__guide"><strong>راهنمای نصب APK:</strong> ${esc(APP_INSTALL_GUIDE)}</p>`
            : ""
        }
      </section>`;
  }

  function renderFooterApp() {
    const host = $("#footer-app");
    if (host) host.innerHTML = appDownloadHTML("footer");
  }

  /* ---------- صفحه ورود و ثبت‌نام ---------- */
  /* ---------- صفحهٔ اشتراک ---------- */
  function renderSubscribe(params = new URLSearchParams()) {
    const next = safeNextHash(params.get("next"));
    const currentHash = location.hash || subscribeHash(next);
    const user = state.user;

    setMeta({
      title: "اشتراک نمایشی",
      description: "اشتراک، دعوت و پرداخت OpenMovie فعلاً نمایشی‌اند و پرداخت واقعی فعال نیست.",
      path: "/subscribe",
    });

    if (hasActiveSubscription()) {
      let untilLabel = "";
      const until = subscriptionUntil(user);
      if (until) {
        try {
          untilLabel = new Intl.DateTimeFormat("fa-IR", {
            year: "numeric",
            month: "long",
            day: "numeric",
          }).format(new Date(until));
        } catch (error) {
          untilLabel = "";
        }
      }
      const planInfo = SUBSCRIPTION_PLANS.find((plan) => plan.id === (user.subPlan || ""));
      view.innerHTML = `
        <div class="container subscribe-page">
          <section class="subscribe-card subscribe-card--active">
            <span class="subscribe-card__icon subscribe-card__icon--ok" aria-hidden="true">${ICONS.check}</span>
            <h1>اشتراک نمایشی شما فعال است</h1>
            <p class="subscribe-demo" role="note"><strong>نسخهٔ نمایشی:</strong> اشتراک، دعوت و پرداخت فعلاً نمایشی‌اند و پرداخت واقعی فعال نیست. قیمت‌ها و مدل دعوت، برنامهٔ آینده‌اند و هنوز خرید یا دعوت واقعی ثبت نمی‌شود.</p>
            <p class="subscribe-lead">
              ${planInfo ? `${esc(planInfo.name)} (${esc(planInfo.priceLabel)}) به‌صورت نمایشی فعال است.` : "اشتراک به‌صورت نمایشی فعال است."}
              ${untilLabel ? `اعتبار تا <strong>${esc(untilLabel)}</strong>.` : ""}
              این فعال‌سازی آزمایشی است؛ پرداخت واقعی انجام نشده و دعوت‌ها نیز فعلاً به‌صورت واقعی ثبت یا محاسبه نمی‌شوند.
            </p>
            <div class="subscribe-actions">
              ${next ? `<a class="btn btn--primary btn--lg" href="${esc(next)}">${ICONS.play} بازگشت و تماشا</a>` : ""}
              <a class="btn btn--ghost btn--lg" href="#/browse">گشتن در کتابخانه</a>
              <a class="btn btn--ghost btn--lg" href="#/profile">پروفایل من</a>
            </div>
          </section>
          ${appDownloadHTML("page")}
        </div>`;
      return;
    }

    const plansHTML = SUBSCRIPTION_PLANS.map((plan) => {
      const selected = plan.id === subscribePlan;
      return `
        <button class="plan-card ${selected ? "is-active" : ""}" type="button" role="radio" aria-checked="${selected}" data-plan="${plan.id}">
          ${plan.best ? `<span class="plan-card__badge">به‌صرفه‌تر</span>` : ""}
          <span class="plan-card__name">${esc(plan.name)}</span>
          <strong class="plan-card__price">${esc(plan.priceLabel)}</strong>
          <small class="plan-card__note">${esc(plan.note)}</small>
          <span class="plan-card__check" aria-hidden="true">${ICONS.check}</span>
        </button>`;
    }).join("");

    const backToSubscribe = encodeURIComponent(currentHash);
    const authLinks = user
      ? `<span class="subscribe-auth__who">وارد شده‌ای به‌عنوان <strong>${esc(user.name)}</strong></span>
         <a class="btn btn--ghost" href="#/profile">${ICONS.user} پروفایل</a>
         <button class="btn btn--ghost" type="button" data-logout>${ICONS.logout} خروج از حساب</button>`
      : `<span class="subscribe-auth__who">برای فعال‌سازی نمایشی وارد شو یا حساب بساز</span>
         <a class="btn btn--ghost" href="#/login?next=${backToSubscribe}" data-sub-login>${ICONS.user} ورود</a>
         <a class="btn btn--primary" href="#/signup?next=${backToSubscribe}" data-sub-signup>ثبت‌نام</a>`;

    view.innerHTML = `
      <div class="container subscribe-page">
        <section class="subscribe-card">
          <span class="subscribe-card__icon" aria-hidden="true">${LOCK_ICON}</span>
          <h1>اشتراک OpenMovie فعلاً نمایشی است</h1>
          <p class="subscribe-demo" role="note"><strong>نسخهٔ نمایشی:</strong> اشتراک، دعوت و پرداخت فعلاً نمایشی‌اند و پرداخت واقعی فعال نیست. قیمت‌ها و مدل دعوت، برنامهٔ آینده‌اند و هنوز خرید یا دعوت واقعی ثبت نمی‌شود.</p>
          <p class="subscribe-lead">
            گشتن در کتابخانه، دیدن صفحهٔ فیلم‌ها و لیست تماشا آزاد است. پلن‌های زیر قیمت و مدل آینده را نشان می‌دهند؛ فعال‌سازی فعلی فقط آزمایشی و بدون پرداخت واقعی است.
          </p>

          <div class="plans" role="radiogroup" aria-label="انتخاب اشتراک">
            ${plansHTML}
          </div>

          <div class="subscribe-buy-row">
            <button class="btn btn--primary btn--lg subscribe-buy" type="button" data-subscribe-buy>فعال‌سازی نمایشی اشتراک</button>
            <span class="subscribe-buy-note">بدون پرداخت واقعی؛ فقط برای آزمایش</span>
          </div>
          <p class="subscribe-msg" data-sub-msg role="alert" hidden></p>

          <div class="subscribe-auth">
            ${authLinks}
          </div>
          <p class="subscribe-note">
            ${
              API && API.mode === "remote"
                ? "پرداخت واقعی هنوز فعال نیست؛ این بخش فعلاً نمایشی است."
                : "نسخهٔ نمایشی: با زدن «فعال‌سازی نمایشی اشتراک» اشتراک به‌صورت آزمایشی و بدون پرداخت واقعی فعال می‌شود. دعوت ۲ نفر برای ۱ ماه رایگان نیز مدل آینده است و فعلاً دعوت واقعی ثبت یا محاسبه نمی‌شود."
            }
          </p>
        </section>
        ${appDownloadHTML("page")}
      </div>`;
  }

  /* انتخاب پلن و دکمهٔ خرید اشتراک */
  document.addEventListener("click", async (event) => {
    const planBtn = event.target.closest(".plan-card[data-plan]");
    if (planBtn) {
      subscribePlan = planBtn.dataset.plan;
      $$(".plan-card").forEach((btn) => {
        const on = btn.dataset.plan === subscribePlan;
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-checked", String(on));
      });
      return;
    }

    const buyBtn = event.target.closest("[data-subscribe-buy]");
    if (!buyBtn || buyBtn.disabled) return;
    event.preventDefault();

    const msg = $("[data-sub-msg]");
    if (msg) {
      msg.hidden = true;
      msg.textContent = "";
    }

    if (!state.user) {
      showToast("برای فعال‌سازی نمایشی ابتدا وارد شو یا حساب بساز");
      const back = location.hash || "#/subscribe";
      location.hash = `#/signup?next=${encodeURIComponent(back)}`;
      return;
    }

    const original = buyBtn.textContent;
    buyBtn.disabled = true;
    buyBtn.textContent = "کمی صبر…";
    try {
      const result = await API.subscribe(subscribePlan);
      if (result && result.user) await applySession(result.user);
      showToast("اشتراک نمایشی فعال شد؛ پرداخت واقعی انجام نشده است");
      router();
    } catch (error) {
      if (msg) {
        msg.hidden = false;
        msg.textContent = error.message || "فعال‌سازی نمایشی انجام نشد؛ دوباره تلاش کن.";
      }
      buyBtn.disabled = false;
      buyBtn.textContent = original;
    }
  });

  function renderAuth(mode, params = new URLSearchParams()) {
    if (!FEATURES.auth) {
      renderNotFound();
      return;
    }

    const signup = mode === "signup";
    const next = safeNextHash(params && params.get ? params.get("next") : "", true);
    const nextQuery = next ? `?next=${encodeURIComponent(next)}` : "";

    if (state.user) {
      view.innerHTML = `
        <div class="container">
          <div class="empty auth-done">
            ${ICONS.user}
            <h3>${esc(state.user.name)}، خوش آمدی</h3>
            <p>همین حالا وارد حساب شده‌ای. از پروفایل می‌توانی لیست تماشا و ادامهٔ تماشاها را ببینی.</p>
            <div class="auth-done__actions">
              <a class="btn btn--primary" href="${esc(next || "#/profile")}">${next ? "ادامه" : "رفتن به پروفایل"}</a>
              <button class="btn btn--ghost" type="button" data-logout">${ICONS.logout} خروج</button>
            </div>
          </div>
        </div>`;
      setMeta({ title: "حساب کاربری", path: "/profile" });
      return;
    }

    const offlineNote =
      API && API.mode === "local"
        ? `<p class="auth-note">
            <strong>حالت نمایشی:</strong> سروری متصل نیست؛ حساب‌ها فقط داخل همین مرورگر ذخیره می‌شوند.
            برای احراز هویت واقعی، <code>apiBase</code> را در <code>assets/config.js</code> تنظیم کن.
          </p>`
        : "";

    view.innerHTML = `
      <div class="container auth-page">
        <div class="auth-card">
          <header class="auth-card__head">
            <span class="auth-card__logo" aria-hidden="true">${ICONS.user}</span>
            <h1>${signup ? "ساخت حساب تازه" : "ورود به حساب"}</h1>
            <p>${signup ? "با یک حساب، لیست تماشا و ادامهٔ تماشاها روی همهٔ دستگاه‌ها همگام می‌شود." : "برای دیدن پروفایل، لیست تماشا و ادامهٔ تماشا وارد شو."}</p>
          </header>

          <form class="auth-form" data-auth="${signup ? "signup" : "login"}" novalidate>
            <input type="hidden" name="next" value="${esc(next)}" />
            ${
              signup
                ? `<label class="field">
                    <span class="field__label">نام نمایشی</span>
                    <input class="field__input" id="auth-name" name="name" type="text" autocomplete="name" minlength="2" placeholder="مثلاً سارا" required />
                  </label>`
                : ""
            }
            <label class="field">
              <span class="field__label">ایمیل</span>
              <input class="field__input" id="auth-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" dir="ltr" required />
            </label>
            <label class="field">
              <span class="field__label">گذرواژه</span>
              <input class="field__input" id="auth-password" name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" minlength="6" placeholder="حداقل ۶ کاراکتر" dir="ltr" required />
            </label>
            <button class="btn btn--primary btn--lg auth-form__submit" type="submit">
              ${signup ? "ساخت حساب" : "ورود"}
            </button>
            <p class="auth-form__error" id="auth-error" role="alert" hidden></p>
          </form>

          <p class="auth-switch">
            ${signup ? `حساب داری؟ <a href="#/login${nextQuery}">وارد شو</a>` : `حساب نداری؟ <a href="#/signup${nextQuery}">ساخت حساب</a>`}
          </p>

          ${offlineNote}
        </div>

        <aside class="auth-side">
          <h2>با حساب openmovie چه چیزی داری؟</h2>
          <ul>
            <li>${ICONS.heartFill} لیست تماشای همگام‌شده</li>
            <li>${ICONS.clock} ادامهٔ تماشا از همان‌جا که رها کردی</li>
            <li>${ICONS.film} پیشنهادهای شخصی‌تر</li>
            <li>${ICONS.check} تجربهٔ یکدست روی موبایل و دسکتاپ</li>
          </ul>
          <a class="section__link" href="#/browse">فعلاً فقط گشتن در کتابخانه ${ICONS.arrowLeft}</a>
        </aside>
      </div>`;

    setMeta({
      title: signup ? "ساخت حساب" : "ورود",
      description: signup
        ? "ساخت حساب openmovie برای ذخیرهٔ لیست تماشا و ادامهٔ تماشاها."
        : "ورود به حساب openmovie.",
      path: signup ? "/signup" : "/login",
    });

    window.requestAnimationFrame(() => {
      ($("#auth-name") || $("#auth-email"))?.focus({ preventScroll: true });
    });
  }

  /* ---------- صفحه پروفایل ---------- */
  function renderProfile() {
    if (!state.user) {
      view.innerHTML = `
        <div class="container">
          <div class="empty auth-done">
            ${ICONS.user}
            <h3>برای دیدن پروفایل وارد شو</h3>
            <p>لیست تماشا و ادامهٔ تماشاها به حساب تو گره خورده‌اند. با یک حساب، همه‌جا همراهت هستند.</p>
            <div class="auth-done__actions">
              <a class="btn btn--primary" href="#/login">ورود</a>
              <a class="btn btn--ghost" href="#/signup">ساخت حساب</a>
            </div>
          </div>
          ${appDownloadHTML("page")}
        </div>`;
      setMeta({ title: "پروفایل", path: "/profile" });
      return;
    }

    const user = state.user;
    const favorites = DATA.filter((item) => state.favorites.has(item.id));
    const continueItems = Object.keys(state.progress)
      .map((id) => ({ item: DATA.find((entry) => entry.id === id), entry: state.progress[id] }))
      .filter(({ item, entry }) => item && entry && entry.position > 10)
      .sort((a, b) => (b.entry.updatedAt || 0) - (a.entry.updatedAt || 0))
      .slice(0, 8);

    let joined = "";
    try {
      joined = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long" }).format(
        new Date(user.createdAt || Date.now())
      );
    } catch (error) {
      joined = "";
    }

    const continueHTML = continueItems.length
      ? `<div class="continue-grid">
          ${continueItems
            .map(({ item, entry }) => {
              const percent = progressPercent(entry);
              const minutes = Math.floor(entry.position / 60);
              const total = entry.duration ? Math.ceil(entry.duration / 60) : 0;
              return `
                <a class="continue-card" href="#/watch/${item.id}" data-sub-gate>
                  <span class="continue-card__poster" style="--c1:${item.colors[0]};--c2:${item.colors[1]}">${posterHTML(item)}</span>
                  <span class="continue-card__body">
                    <strong>${esc(item.title)}</strong>
                    <small>${typeLabel(item)} • ${esc(item.genres[0] || "")}</small>
                    <span class="progress-line" aria-hidden="true"><i style="width:${percent}%"></i></span>
                    <span class="continue-card__meta">${ICONS.clock} دقیقهٔ ${faNum(minutes)}${total ? ` از ${faNum(total)}` : ""} • ${faNum(percent)}٪</span>
                  </span>
                </a>`;
            })
            .join("")}
        </div>`
      : `<div class="empty empty--soft">
          ${ICONS.play}
          <h3>هنوز چیزی نیمه‌کاره نمانده</h3>
          <p>یک فیلم یا سریال را شروع کن؛ دفعهٔ بعد از همان‌جا ادامه می‌دهی.</p>
          <a class="btn btn--soft" href="#/browse">انتخاب یک اثر</a>
        </div>`;

    view.innerHTML = `
      <div class="container profile-page">
        <header class="profile-head">
          <div class="profile-head__avatar" aria-hidden="true">${esc((user.name || "؟").trim().charAt(0))}</div>
          <div class="profile-head__info">
            <span class="profile-head__eyebrow">حساب کاربری</span>
            <h1>${esc(user.name)}</h1>
            <p>${esc(user.email)}${joined ? ` • عضو از ${joined}` : ""}</p>
            <div class="profile-head__pills">
              ${
                user.role === "admin"
                  ? `<span class="pill pill--admin">${ICONS.settings} مدیر سایت</span>`
                  : hasActiveSubscription()
                    ? `<span class="pill pill--line">${ICONS.check} اشتراک فعال</span>`
                    : `<span class="pill pill--line">بدون اشتراک (رایگان)</span>`
              }
              <span class="pill pill--free">${API && API.mode === "remote" ? "متصل به سرور" : "حالت نمایشی"}</span>
            </div>
          </div>
          <div class="profile-head__actions">
            ${
              user.role === "admin"
                ? `<a class="btn btn--primary" href="#/admin">${ICONS.settings} پنل مدیریت</a>`
                : ""
            }
            <button class="btn btn--ghost profile-head__logout" type="button" data-logout>${ICONS.logout} خروج از حساب</button>
          </div>
        </header>

        <div class="profile-stats">
          <div class="stat-card"><strong>${faNum(favorites.length)}</strong><span>در لیست تماشا</span></div>
          <div class="stat-card"><strong>${faNum(continueItems.length)}</strong><span>در حال تماشا</span></div>
          <div class="stat-card"><strong>${faNum(DATA.length)}</strong><span>عنوان در کتابخانه</span></div>
        </div>

        <section class="profile-section">
          <div class="section__head">
            <div>
              <h2 class="section__title">ادامهٔ تماشا</h2>
              <p class="section__sub">از همان‌جایی که رها کردی ادامه بده.</p>
            </div>
          </div>
          ${continueHTML}
        </section>

        <section class="profile-section">
          <div class="section__head">
            <div>
              <h2 class="section__title">لیست تماشای من</h2>
              <p class="section__sub">${favorites.length ? `${faNum(favorites.length)} عنوان ذخیره‌شده` : "هنوز چیزی ذخیره نکرده‌ای."}</p>
            </div>
            <a class="section__link" href="#/browse">افزودن اثر تازه ${ICONS.arrowLeft}</a>
          </div>
          ${
            favorites.length
              ? `<div class="grid">${favorites.map(cardHTML).join("")}</div>`
              : `<div class="empty empty--soft">
                  ${ICONS.heartLine}
                  <h3>لیست تماشا خالی است</h3>
                  <p>روی قلب هر کارت بزن تا اینجا ذخیره شود.</p>
                  <a class="btn btn--soft" href="#/browse">شروع کشف</a>
                </div>`
          }
        </section>

        ${appDownloadHTML("page")}
      </div>`;

    setMeta({
      title: `پروفایل ${user.name}`,
      description: `پروفایل ${user.name} در openmovie؛ لیست تماشا و ادامهٔ تماشاها.`,
      path: "/profile",
    });

    updateFavCount();
  }

  /* ---------- پنل مدیریت ---------- */
  let adminCache = [];
  let adminTotal = 0;
  let adminSearchTimer = null;

  function renderAdmin() {
    if (!state.user) {
      view.innerHTML = `
        <div class="container">
          <div class="empty auth-done">
            ${ICONS.user}
            <h3>برای مدیریت محتوا وارد شو</h3>
            <p>این بخش فقط برای حساب مدیر سایت باز است.</p>
            <div class="auth-done__actions">
              <a class="btn btn--primary" href="#/login">ورود</a>
              <a class="btn btn--ghost" href="#/">بازگشت به خانه</a>
            </div>
          </div>
        </div>`;
      setMeta({ title: "پنل مدیریت", path: "/admin" });
      return;
    }

    if (state.user.role !== "admin") {
      view.innerHTML = `
        <div class="container">
          <div class="empty auth-done">
            ${ICONS.settings}
            <h3>دسترسی مدیریت نداری</h3>
            <p>این صفحه فقط برای حساب مدیر سایت فعال است. اگر فکر می‌کنی اشتباهی رخ داده، از حساب مدیر وارد شو.</p>
            <div class="auth-done__actions">
              <a class="btn btn--primary" href="#/profile">پروفایل من</a>
              <a class="btn btn--ghost" href="#/">خانه</a>
            </div>
          </div>
        </div>`;
      setMeta({ title: "پنل مدیریت", path: "/admin" });
      return;
    }

    if (!API || !API.isRemote()) {
      view.innerHTML = `
        <div class="container">
          <div class="empty auth-done">
            ${ICONS.settings}
            <h3>پنل مدیریت به سرور نیاز دارد</h3>
            <p>این نسخه در حالت نمایشی اجرا می‌شود. سایت را از آدرس بک‌اند باز کن تا امکان افزودن عنوان فعال شود.</p>
            <div class="auth-done__actions">
              <a class="btn btn--primary" href="http://localhost:4000/#/admin">باز کردن نسخهٔ متصل</a>
              <a class="btn btn--ghost" href="#/profile">پروفایل</a>
            </div>
          </div>
        </div>`;
      setMeta({ title: "پنل مدیریت", path: "/admin" });
      return;
    }

    view.innerHTML = `
      <div class="container admin-page">
        <header class="admin-head">
          <div>
            <span class="profile-head__eyebrow">مدیریت محتوا</span>
            <h1>افزودن فیلم یا سریال</h1>
            <p>آدرس HLS (m3u8) یا MP4 خودت را وارد کن؛ بعد از ذخیره، عنوان بلافاصله در کتابخانه و صفحهٔ تماشا ظاهر می‌شود.</p>
          </div>
          <a class="btn btn--ghost" href="#/profile">${ICONS.user} پروفایل</a>
        </header>

        <section class="admin-quick">
          <div class="admin-quick__head">
            <h2>افزودن سریع لینک</h2>
            <p>لینک فیلم یا سریال را بچسبان؛ هر خط یک عنوان. اگر خواستی، به شکل «نام فیلم | لینک» بنویس.</p>
          </div>
          <form class="admin-quick__form" data-quick-form>
            <textarea class="field__input" name="links" rows="3" aria-label="لینک‌ها" placeholder="https://example.com/movie.mp4&#10;نام فیلم | https://example.com/series/master.m3u8" required></textarea>
            <label class="admin-check">
              <input type="checkbox" name="enrich" checked />
              <span>نام و پوستر را خودکار از لینک بخوان</span>
            </label>
            <div class="admin-quick__row">
              <label class="field">
                <span class="field__label">نوع</span>
                <select class="field__input" name="type" aria-label="نوع عنوان">
                  <option value="movie">فیلم</option>
                  <option value="series">سریال</option>
                </select>
              </label>
              <button class="btn btn--primary" type="submit">افزودن همه</button>
            </div>
            <p class="admin-msg" data-quick-msg></p>
          </form>
        </section>

        <section class="admin-quick">
          <div class="admin-quick__head">
            <h2>افزودن گروهی لینک پخش</h2>
            <p>برای عنوان‌های موجود کتابخانه؛ هر خط: «شناسه یا عنوان» + <code>|</code> + آدرس m3u8/mp4. حداکثر ۱۰۰۰ خط.</p>
          </div>
          <div class="admin-quick__form">
            <textarea class="field__input" rows="5" dir="ltr" data-bulk-links aria-label="لینک‌های گروهی" placeholder="tmdb-m-550 | https://cdn.example.com/fight-club/master.m3u8&#10;بازی تاج‌وتخت | https://cdn.example.com/got/master.m3u8"></textarea>
            <div class="admin-quick__row">
              <button class="btn btn--primary" type="button" data-bulk-submit>ایمپورت لینک‌ها</button>
            </div>
            <p class="admin-msg" data-bulk-msg></p>
          </div>
        </section>

        <div class="admin-layout">
          <form class="admin-form" data-admin-form>
            <input type="hidden" name="id" value="" />
            <div class="admin-form__head">
              <h2 data-admin-form-title>عنوان تازه</h2>
              <button class="btn btn--ghost btn--sm" type="reset">پاک کردن فرم</button>
            </div>

            <div class="admin-fields admin-fields--two">
              <label class="field">
                <span class="field__label">عنوان *</span>
                <input class="field__input" name="title" required maxlength="120" aria-label="عنوان" placeholder="مثلاً فیلم شبانهٔ من" />
              </label>
              <label class="field">
                <span class="field__label">نوع</span>
                <select class="field__input" name="type" aria-label="نوع عنوان">
                  <option value="movie">فیلم</option>
                  <option value="series">سریال</option>
                </select>
              </label>
            </div>

            <label class="field">
              <span class="field__label">آدرس رسانه (HLS/MP4) *</span>
              <input class="field__input" name="mediaSrc" dir="ltr" aria-label="آدرس رسانه" placeholder="https://example.com/live/master.m3u8" />
              <span class="field__hint">برای پخش جریانی (HLS) لینک <code>m3u8</code> و برای فایل <code>mp4</code>. میزبان رسانه باید CORS را برای این دامنه باز کند.</span>
            </label>

            <div class="admin-fields admin-fields--two">
              <label class="field">
                <span class="field__label">کارگردان / سازنده</span>
                <input class="field__input" name="director" maxlength="80" aria-label="نام کارگردان یا سازنده" placeholder="آقای مدیر" />
              </label>
              <label class="field">
                <span class="field__label">پلتفرم</span>
                <input class="field__input" name="platform" maxlength="60" aria-label="پلتفرم" placeholder="Twitch / YouTube / پخش اختصاصی" />
              </label>
            </div>

            <div class="admin-fields admin-fields--three">
              <label class="field">
                <span class="field__label">سال</span>
                <input class="field__input" name="year" type="number" min="1900" max="2100" dir="ltr" aria-label="سال" placeholder="2026" />
              </label>
              <label class="field">
                <span class="field__label">امتیاز (۰ تا ۱۰)</span>
                <input class="field__input" name="rating" type="number" min="0" max="10" step="0.1" dir="ltr" aria-label="امتیاز" placeholder="8.5" />
              </label>
              <label class="field">
                <span class="field__label">مدت (دقیقه)</span>
                <input class="field__input" name="duration" type="number" min="0" max="1000" dir="ltr" aria-label="مدت به دقیقه" placeholder="120" />
              </label>
            </div>

            <div class="admin-fields admin-fields--two">
              <label class="field">
                <span class="field__label">ژانرها</span>
                <input class="field__input" name="genres" aria-label="ژانرها" placeholder="اکشن، ورزشی، گفتگو" />
              </label>
              <label class="field">
                <span class="field__label">رنگ پوستر</span>
                <input class="field__input" name="colors" dir="ltr" aria-label="رنگ پوستر" placeholder="#db2777, #1c0714" />
              </label>
            </div>

            <label class="field">
              <span class="field__label">خلاصه</span>
              <textarea class="field__input" name="synopsis" rows="3" maxlength="1200" aria-label="خلاصه" placeholder="این عنوان دربارهٔ چیست؟"></textarea>
            </label>

            <details class="admin-more">
              <summary>تنظیمات بیشتر (بازیگران، کشور)</summary>
              <div class="admin-fields admin-fields--two">
                <label class="field">
                  <span class="field__label">بازیگران / مجریان (با ویرگول)</span>
                  <input class="field__input" name="cast" aria-label="بازیگران یا مجریان" placeholder="مجری اول، مجری دوم" />
                </label>
                <label class="field">
                  <span class="field__label">کشور</span>
                  <input class="field__input" name="country" aria-label="کشور" placeholder="ایران" />
                </label>
                <label class="field">
                  <span class="field__label">زبان</span>
                  <input class="field__input" name="language" aria-label="زبان" placeholder="فارسی" />
                </label>
                <label class="field">
                  <span class="field__label">نام اصلی / لاتین</span>
                  <input class="field__input" name="original" dir="ltr" aria-label="نام اصلی یا لاتین" placeholder="My Movie" />
                </label>
              </div>
            </details>

            <div class="admin-actions">
              <button class="btn btn--primary" type="submit">${ICONS.plus} ذخیره و انتشار</button>
              <span class="admin-msg" data-admin-msg role="status"></span>
            </div>
          </form>

          <aside class="admin-list" aria-label="عنوان‌های ساخته‌شده">
            <div class="admin-list__head">
              <h2>همه عنوان‌ها</h2>
              <span class="pill pill--line" data-admin-count>۰</span>
            </div>
            <p class="admin-list__sub">همه عنوان‌ها؛ می‌توانی لینک پخش/دانلود هرکدام را همین‌جا اضافه کنی.</p>
            <input class="field__input admin-list__search" type="search" data-admin-search placeholder="جستجوی عنوان…" aria-label="جستجوی عنوان" />
            <div class="admin-list__items" data-admin-list>
              <p class="admin-list__empty">در حال بارگذاری…</p>
            </div>
          </aside>
        </div>
      </div>`;

    setMeta({
      title: "پنل مدیریت",
      description: "افزودن و مدیریت عنوان‌های اختصاصی openmovie.",
      path: "/admin",
    });

    $("[data-admin-search]")?.addEventListener("input", (event) => {
      const value = event.target.value;
      window.clearTimeout(adminSearchTimer);
      adminSearchTimer = window.setTimeout(() => {
        loadAdminList(value);
      }, 350);
    });

    $("[data-bulk-submit]")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const box = $("[data-bulk-links]");
      const msg = $("[data-bulk-msg]");
      const text = String((box && box.value) || "").trim();

      if (!text) {
        if (msg) msg.textContent = "متنی برای ایمپورت وارد نشده است.";
        return;
      }

      button.disabled = true;
      const label = button.textContent;
      button.textContent = "در حال ایمپورت…";
      if (msg) msg.textContent = "";

      try {
        const result = await API.adminBulkLinks(text);
        const updated = Number(result && result.updated) || 0;
        const skipped = Number(result && result.skipped) || 0;
        if (msg) {
          msg.textContent =
            `${faNum(updated)} عنوان لینک گرفت` +
            (skipped ? ` • ${faNum(skipped)} خط رد شد` : "") +
            (result && result.errors && result.errors.length ? ` — ${result.errors[0].reason}` : "");
        }
        if (box) box.value = "";
        loadAdminList();
      } catch (error) {
        if (msg) msg.textContent = error.message || "ایمپورت ناموفق بود.";
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    });

    loadAdminList();
  }

  async function loadAdminList(query = "") {
    const box = $("[data-admin-list]");
    if (!box) return;
    try {
      const result = await API.adminList(query);
      adminCache = (result && result.items) || [];
      adminTotal = Number(result && result.total) || adminCache.length;
      renderAdminList();
    } catch (error) {
      box.innerHTML = `<p class="admin-list__empty">${esc(error.message || "بارگذاری ناموفق بود.")}</p>`;
    }
  }

  function renderAdminList() {
    const box = $("[data-admin-list]");
    const count = $("[data-admin-count]");
    if (count) count.textContent = faNum(adminTotal || adminCache.length);
    if (!box) return;
    if (!adminCache.length) {
      box.innerHTML = `<div class="admin-list__empty">
        <p>هنوز عنوانی اضافه نکرده‌ای.</p>
        <p class="admin-list__hint">فرم کنار را پر کن و «ذخیره و انتشار» را بزن.</p>
      </div>`;
      return;
    }

    box.innerHTML = adminCache
      .map((item) => {
        const src = (item.media && item.media.src) || "";
        return `
          <article class="admin-item" data-admin-item="${esc(item.id)}">
            <span class="admin-item__poster" style="--c1:${(item.colors || [])[0] || "#334155"};--c2:${(item.colors || [])[1] || "#0b1120"}">${posterArtHTML(item)}</span>
            <span class="admin-item__body">
              <strong>${esc(item.title)}</strong>
              <small>${typeLabel(item)} • ${item.year ? faYear(item.year) : "—"}${item.rating ? " • " + faRating(item.rating) : ""}</small>
              <span class="admin-item__src" dir="ltr" title="${esc(src)}">${esc(src)}</span>
            </span>
            <span class="admin-item__actions">
              ${
                hasPlayableMedia(item)
                  ? `<a class="icon-btn" href="#/watch/${esc(item.id)}" aria-label="تماشای ${esc(item.title)}">${ICONS.play}</a>`
                  : ""
              }
              <button class="icon-btn" type="button" data-admin-edit="${esc(item.id)}" aria-label="ویرایش ${esc(item.title)}">${ICONS.edit}</button>
              <button class="icon-btn icon-btn--danger" type="button" data-admin-delete="${esc(item.id)}" aria-label="حذف ${esc(item.title)}">${ICONS.trash}</button>
            </span>
          </article>`;
      })
      .join("");
  }

  function fillAdminForm(item) {
    const form = $("[data-admin-form]");
    if (!form) return;
    const set = (name, value) => {
      if (form.elements[name]) form.elements[name].value = value == null ? "" : value;
    };
    set("id", item.id);
    set("title", item.title);
    set("type", item.type === "series" ? "series" : "movie");
    set("original", item.original);
    set("year", item.year);
    set("rating", item.rating);
    set("duration", item.duration);
    set("mediaSrc", item.media && item.media.src);
    set("director", item.director);
    set("platform", item.platform);
    set("genres", (item.genres || []).join("، "));
    set("colors", (item.colors || []).join(", "));
    set("synopsis", item.synopsis);
    set("cast", (item.cast || []).join("، "));
    set("country", item.country);
    set("language", item.language);
    const heading = $("[data-admin-form-title]", form);
    if (heading) heading.textContent = `ویرایش «${item.title}»`;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    form.elements.title.focus({ preventScroll: true });
  }

  function cleanPageTitle(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const first = text.split(/\s+[|•–—-]\s+/)[0] || text;
    return first.trim().slice(0, 110);
  }

  function uniqueTitle(base) {
    const clean = String(base || "").trim().slice(0, 110) || "عنوان تازه";
    let title = clean;
    let n = 2;
    while (DATA.some((item) => item.title === title)) {
      title = `${clean} ${n++}`.slice(0, 118);
    }
    return title;
  }

  function readAdminForm(form) {
    const values = form.elements;
    const value = (name) => (values[name] ? String(values[name].value || "").trim() : "");
    return {
      id: value("id") || undefined,
      title: value("title"),
      type: value("type") === "series" ? "series" : "movie",
      original: value("original"),
      year: value("year"),
      rating: value("rating"),
      duration: value("duration"),
      mediaSrc: value("mediaSrc"),
      director: value("director"),
      platform: value("platform"),
      genres: value("genres"),
      colors: value("colors")
        .split(/[،,]/)
        .map((entry) => entry.trim())
        .filter(Boolean),
      synopsis: value("synopsis"),
      cast: value("cast"),
      country: value("country"),
      language: value("language"),
    };
  }

  /* ---------- صفحه پخش ---------- */
  function resolveMediaSrc(item) {
    const media = item.media || {};
    if (media.src || media.hls || media.dash) return media.src || media.hls || media.dash;
    const base = String(CONFIG.mediaBase || "").replace(/\/+$/, "");
    if (!base) return "";
    return `${base}/${item.id}/master.m3u8`;
  }

  function mediaSources(item) {
    const media = item.media || {};
    const list = Array.isArray(media.sources) ? media.sources : [];
    const out = [];
    list.forEach((entry) => {
      if (!entry || !entry.src) return;
      if (out.some((item) => item.src === entry.src)) return;
      out.push({
        label: entry.label || "کیفیت",
        src: entry.src,
        size: Number(entry.size) || 0,
      });
    });
    const fallback = resolveMediaSrc(item);
    if (fallback && !out.some((entry) => entry.src === fallback)) {
      out.unshift({ label: "پیش‌فرض", src: fallback, size: 0 });
    }
    return out;
  }

  function formatBytes(bytes) {
    const size = Number(bytes) || 0;
    if (!size) return "";
    if (size >= 1024 * 1024 * 1024) return `${faNum((size / (1024 * 1024 * 1024)).toFixed(1))} گیگابایت`;
    return `${faNum(Math.round(size / (1024 * 1024)))} مگابایت`;
  }

  function isAdmin() {
    return Boolean(state.user && state.user.role === "admin");
  }

  function episodeSources(episode) {
    const list = Array.isArray(episode && episode.sources) ? episode.sources : [];
    const out = [];
    list.forEach((entry) => {
      if (!entry || !entry.src) return;
      if (out.some((item) => item.src === entry.src)) return;
      out.push({ label: entry.label || "منبع", src: entry.src, size: 0 });
    });
    if (episode && episode.src && !out.some((entry) => entry.src === episode.src)) {
      out.unshift({ label: "منبع", src: episode.src, size: 0 });
    }
    return out;
  }

  function isHlsUrl(src) {
    return /\.m3u8(\?|$)/i.test(String(src || ""));
  }

  const UNSUPPORTED_MEDIA = /\.(mkv|avi|wmv|flv|m2ts|ts|mpg|mpeg|vob|ogm|rm|rmvb)(\?|#|$)/i;
  const PLAYABLE_MEDIA = /\.(mp4|m4v|webm|m3u8)(\?|#|$)/i;

  function isPlayableSource(src) {
    const value = String(src || "").trim();
    if (!value) return false;
    if (!/^(https?:\/\/|\/)/i.test(value)) return false;
    if (UNSUPPORTED_MEDIA.test(value)) return false;
    return PLAYABLE_MEDIA.test(value);
  }

  function playableSourcesFor(item) {
    const out = [];
    const push = (entry) => {
      if (!entry || !entry.src) return;
      if (!isPlayableSource(entry.src)) return;
      if (out.some((existing) => existing.src === entry.src)) return;
      out.push(entry);
    };
    mediaSources(item).forEach(push);
    if (item.type === "series") {
      seriesEpisodes(item).forEach((episode) => episodeSources(episode).forEach(push));
    }
    return out;
  }

  function hasPlayableMedia(item) {
    return playableSourcesFor(item).length > 0;
  }

  function isPlayableEpisode(episode) {
    return episodeSources(episode).some((entry) => isPlayableSource(entry.src));
  }

  function seriesEpisodes(item) {
    const list = item && item.media && Array.isArray(item.media.episodes) ? item.media.episodes : [];
    return list
      .filter((entry) => entry && entry.src)
      .slice()
      .sort(
        (a, b) =>
          Number(a.season) - Number(b.season) || Number(a.episode) - Number(b.episode)
      );
  }

  function episodeName(entry) {
    const name = String((entry && entry.title) || "").trim();
    if (name) return name;
    return `قسمت ${faNum(Number(entry && entry.episode) || 1)}`;
  }

  function mediaLinkLines(item) {
    const media = (item && item.media) || {};
    const list =
      Array.isArray(media.sources) && media.sources.length
        ? media.sources
        : media.src
          ? [{ label: "منبع", src: media.src }]
          : [];
    return list
      .filter((entry) => entry && entry.src)
      .map((entry) => {
        const label = String(entry.label || "");
        const keepLabel = label && label !== "منبع" && !/^کیفیت\s*\d+$/.test(label);
        return keepLabel ? `${label} | ${entry.src}` : entry.src;
      })
      .join("\n");
  }

  let linkTargetItem = null;

  function closeLinkModal() {
    const modal = $("#link-modal");
    if (modal) {
      modal.classList.remove("is-open");
      modal.hidden = true;
    }
    document.body.classList.remove("modal-open");
    linkTargetItem = null;
  }

  function fillLinkInputForSeason(season) {
    if (!linkTargetItem) return;
    const input = $("[data-link-input]");
    const msg = $("[data-link-msg]");
    if (!input) return;
    const episodes = linkTargetItem.media && Array.isArray(linkTargetItem.media.episodes)
      ? linkTargetItem.media.episodes
      : [];
    input.value = episodes
      .filter((entry) => Number(entry.season) === Number(season))
      .sort((a, b) => Number(a.episode) - Number(b.episode))
      .map((entry) => entry.src)
      .join("\n");
    if (msg) msg.textContent = "";
  }

  function cleanPasteText(text) {
    return String(text || "")
      .replace(/[\u200b\u200c\u200d\u200e\u200f\ufeff]/g, "")
      .replace(/\r\n?/g, "\n")
      .trim();
  }

  function insertLinkText(input, text) {
    const value = cleanPasteText(text);
    if (!input || !value) return false;
    const start =
      typeof input.selectionStart === "number" ? input.selectionStart : input.value.length;
    const end = typeof input.selectionEnd === "number" ? input.selectionEnd : start;
    const before = input.value.slice(0, start);
    const after = input.value.slice(end);
    const glue = before && !/\n$/.test(before) ? "\n" : "";
    input.value = `${before}${glue}${value}${after}`;
    const caret = before.length + glue.length + value.length;
    try {
      input.selectionStart = caret;
      input.selectionEnd = caret;
    } catch (error) {
      /* نادیده بگیر */
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }

  async function pasteFromClipboard() {
    const input = $("[data-link-input]");
    const msg = $("[data-link-paste-msg]");
    if (!input) return;
    const say = (text) => {
      if (msg) msg.textContent = text;
    };

    if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
      say("این مرورگر اجازهٔ خواندن کلیپ‌بورد نمی‌دهد؛ داخل کادر کلیک کن و Ctrl+V بزن.");
      input.focus();
      return;
    }

    try {
      const text = await navigator.clipboard.readText();
      if (!cleanPasteText(text)) {
        say("کلیپ‌بورد خالی است؛ اول لینک را کپی کن.");
        input.focus();
        return;
      }
      insertLinkText(input, text);
      say("لینک از کلیپ‌بورد اضافه شد.");
    } catch (error) {
      say("دسترسی به کلیپ‌بورد رد شد؛ داخل کادر کلیک کن و Ctrl+V بزن (موبایل: نگه‌داشتن انگشت → Paste).");
      input.focus();
    }
  }

  async function openLinkModal(itemOrId) {
    let item =
      typeof itemOrId === "string" ? DATA.find((entry) => entry.id === itemOrId) : itemOrId;

    if (!item) {
      try {
        const result = await API.title(itemOrId);
        item = result && result.item;
      } catch (error) {
        /* نادیده بگیر */
      }
    }
    if (!item) {
      showToast("این عنوان پیدا نشد.");
      return;
    }

    const modal = $("#link-modal");
    const title = $("#link-modal-title");
    const sub = $("[data-link-sub]");
    const seasonWrap = $("[data-link-season-wrap]");
    const seasonInput = $("[data-link-season]");
    const input = $("[data-link-input]");
    const msg = $("[data-link-msg]");
    if (!modal || !input) return;

    linkTargetItem = item;
    const isSeries = item.type === "series";
    const episodes = item.media && Array.isArray(item.media.episodes) ? item.media.episodes : [];
    const seasons = [...new Set(episodes.map((entry) => Number(entry.season)))]
      .filter(Boolean)
      .sort((a, b) => a - b);
    const season = seasons[0] || 1;

    if (title) title.textContent = `افزودن لینک — ${item.title}`;
    if (sub) {
      sub.textContent = isSeries
        ? "لینک قسمت‌های فصل را خط‌به‌خط بچسبان؛ خط اول = قسمت ۱، خط دوم = قسمت ۲ و…"
        : "هر خط یک کیفیت است؛ می‌توانی قبل از | نام کیفیت را بنویسی.";
    }
    if (seasonWrap) seasonWrap.hidden = !isSeries;
    if (seasonInput) seasonInput.value = String(season);
    input.value = isSeries
      ? episodes
          .filter((entry) => Number(entry.season) === season)
          .sort((a, b) => Number(a.episode) - Number(b.episode))
          .map((entry) => entry.src)
          .join("\n")
      : mediaLinkLines(item);
    if (msg) msg.textContent = "";

    modal.hidden = false;
    requestAnimationFrame(() => {
      modal.classList.add("is-open");
      try {
        input.focus({ preventScroll: true });
      } catch (error) {
        input.focus();
      }
    });
    document.body.classList.add("modal-open");
  }

  async function saveLinkModal() {
    if (!linkTargetItem) return;
    const input = $("[data-link-input]");
    const msg = $("[data-link-msg]");
    const save = $("[data-link-save]");
    const lines = String((input && input.value) || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) {
      if (msg) msg.textContent = "حداقل یک لینک وارد کن.";
      return;
    }

    save.disabled = true;
    const label = save.textContent;
    save.textContent = "در حال ذخیره…";
    if (msg) msg.textContent = "";

    try {
      const isSeries = linkTargetItem.type === "series";
      const result = isSeries
        ? await API.adminEpisodes(
            linkTargetItem.id,
            Math.max(1, Number($("[data-link-season]").value) || 1),
            lines
          )
        : await API.adminMedia(linkTargetItem.id, lines);

      if (result && result.item) {
        const index = DATA.findIndex((entry) => entry.id === result.item.id);
        if (index >= 0) DATA[index] = result.item;
        else DATA.unshift(result.item);
      }

      showToast(isSeries ? "قسمت‌های این فصل ذخیره شد." : "لینک‌های پخش ذخیره شد.");
      closeLinkModal();
      router();
    } catch (error) {
      if (msg) msg.textContent = error.message || "ذخیره ناموفق بود.";
    } finally {
      save.disabled = false;
      save.textContent = label;
    }
  }

  async function renderWatch(id, params = new URLSearchParams()) {
    let item = DATA.find((entry) => entry.id === id);
    const needsFull =
      API && API.hasCatalog && API.hasCatalog() && (!item || !item.synopsis);
    if (!item || needsFull) {
      try {
        const result = await API.title(id);
        item = (result && result.item) || item;
      } catch (error) {
        /* نادیده بگیر */
      }
    }
    if (!item) {
      renderNotFound();
      return;
    }

    if (!FEATURES.watch) {
      renderNotFound();
      return;
    }

    const canPlay = hasPlayableMedia(item);
    if (!canPlay && !isAdmin()) {
      setMeta({
        title: `تماشای ${item.title}`,
        description: item.synopsis,
        path: `/watch/${item.id}`,
      });
      view.innerHTML = `
        <section class="watch-page">
          <div class="container">
            <div class="empty" style="margin-top:40px">
              ${ICONS.film}
              <h3>پخش آنلاین این عنوان فعلاً فعال نیست</h3>
              <p>openmovie این اثر را معرفی می‌کند. برای تماشا، از بخش «کجا ببینم» در صفحهٔ اثر یا سرویس‌های رسمی استفاده کن.</p>
              <a class="btn btn--primary" href="#/title/${item.id}">بازگشت به صفحهٔ اثر</a>
            </div>
          </div>
        </section>`;
      return;
    }

    /* پخش و دانلود فقط برای کاربران دارای اشتراک فعال */
    if (!canAccessPlayback()) {
      const suffix = params.toString() ? `?${params.toString()}` : "";
      location.hash = subscribeHash(`#/watch/${item.id}${suffix}`);
      return;
    }

    const allEpisodes = item.type === "series" ? seriesEpisodes(item).filter(isPlayableEpisode) : [];
    const seasons = [...new Set(allEpisodes.map((entry) => Number(entry.season)))]
      .filter(Boolean)
      .sort((a, b) => a - b);

    let activeSeason = Number(params.get("s")) || seasons[0] || 1;
    if (seasons.length && !seasons.includes(activeSeason)) activeSeason = seasons[0];

    const seasonEpisodes = allEpisodes.filter(
      (entry) => Number(entry.season) === activeSeason
    );

    let activeEpisode = null;
    if (seasonEpisodes.length) {
      const wanted = Number(params.get("e")) || Number(seasonEpisodes[0].episode);
      activeEpisode =
        seasonEpisodes.find((entry) => Number(entry.episode) === wanted) || seasonEpisodes[0];
    }

    const sources = activeEpisode ? episodeSources(activeEpisode) : mediaSources(item);
    const src = sources.length ? sources[0].src : "";
    const progressId = activeEpisode
      ? `${item.id}-s${activeEpisode.season}e${activeEpisode.episode}`
      : item.id;
    const saved = progressFor(progressId);
    const isHls = isHlsUrl(src);
    const unsupported = !isHls && UNSUPPORTED_MEDIA.test(src);
    const downloadSources = sources;

    const episodesHTML = allEpisodes.length
      ? `<section class="episodes">
          <div class="episodes__head">
            <div>
              <h2 class="episodes__title">قسمت‌های سریال</h2>
              <p class="episodes__sub">${faNum(allEpisodes.length)} قسمت در ${faNum(
                seasons.length
              )} فصل</p>
            </div>
            <div class="episodes__seasons">
              ${seasons
                .map(
                  (season) =>
                    `<a class="episodes__season ${
                      season === activeSeason ? "is-active" : ""
                    }" href="#/watch/${item.id}?s=${season}">فصل ${faNum(season)}</a>`
                )
                .join("")}
            </div>
          </div>
          <div class="episodes__grid">
            ${seasonEpisodes
              .map((entry) => {
                const entrySources = episodeSources(entry);
                const files = entrySources;
                const active = activeEpisode && entry === activeEpisode;
                const label = entrySources.length
                  ? entrySources.some((source) => isHlsUrl(source.src))
                    ? "HLS"
                    : `${faNum(entrySources.length)} کیفیت`
                  : "بدون منبع";
                return `<div class="episode ${active ? "is-active" : ""}">
                  <a class="episode__main" href="#/watch/${item.id}?s=${Number(
                    entry.season
                  )}&e=${Number(entry.episode)}">
                    <span class="episode__num">${faNum(Number(entry.episode) || 1)}</span>
                    <span class="episode__body">
                      <strong>${esc(episodeName(entry))}</strong>
                      <small>${label}</small>
                    </span>
                    <span class="episode__play">${ICONS.play}</span>
                  </a>
                  ${
                    files.length
                      ? `<a class="episode__dl" href="${esc(files[0].src)}" download target="_blank" rel="noopener" data-sub-gate aria-label="دانلود ${esc(
                          episodeName(entry)
                        )}" title="دانلود">${ICONS.download}</a>`
                      : ""
                  }
                </div>`;
              })
              .join("")}
          </div>
        </section>`
      : "";

    const qualityBar = src
      ? `<div class="quality-bar" data-quality-bar>
          <label class="quality-bar__field">
            <span>کیفیت</span>
            <select class="quality-bar__select" data-quality-select aria-label="انتخاب کیفیت پخش">
              ${
                isHls
                  ? `<option value="auto">خودکار</option>`
                  : sources
                      .map(
                        (entry, index) =>
                          `<option value="${index}" ${index === 0 ? "selected" : ""}>${esc(entry.label)}${
                            entry.size ? ` • ${formatBytes(entry.size)}` : ""
                          }</option>`
                      )
                      .join("")
              }
            </select>
          </label>
          ${
            downloadSources.length
              ? `<div class="quality-bar__downloads">
                  <span>دانلود:</span>
                  ${downloadSources
                    .map(
                      (entry) =>
                        `<a class="quality-bar__download" href="${esc(entry.src)}" download target="_blank" rel="noopener" data-sub-gate>${esc(
                          entry.label
                        )}${entry.size ? ` <small>${formatBytes(entry.size)}</small>` : ""}</a>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>`
      : "";

    const playerHTML = unsupported
      ? `<div class="player-shell__placeholder player-shell__placeholder--warn">
          <div class="player-shell__art" aria-hidden="true">${posterArtHTML(item)}</div>
          <span class="player-shell__badge" aria-hidden="true">${ICONS.film}</span>
          <h2>این فایل با فرمت MKV است و مرورگر آن را پخش نمی‌کند</h2>
          <p>
            مرورگرها فقط <strong>MP4</strong> (H.264/AAC) یا <strong>M3U8</strong> را پخش می‌کنند.
            این لینک یک فایل MKV است و باید به MP4 یا HLS تبدیل شود.
          </p>
          <p class="player-shell__hint">
            اگر دانلود هم به‌جای ویدیو یک صفحهٔ ورود یا فایل HTML ذخیره کرد، لینک مستقیم نیست و به ورود نیاز دارد.
          </p>
          <div class="player-shell__actions">
            <a class="btn btn--primary" href="${esc(src)}" target="_blank" rel="noopener" data-sub-gate>${ICONS.download} باز کردن فایل</a>
            ${
              isAdmin()
                ? `<button class="btn btn--soft" type="button" data-quick-link="${item.id}">${ICONS.edit} ویرایش لینک‌ها</button>`
                : ""
            }
          </div>
        </div>`
      : src
      ? `<video id="player" class="player" controls playsinline preload="metadata" src="${esc(src)}"></video>
         ${isHls ? `<span class="player-shell__source">HLS • ${esc(src.split("/").slice(-2).join("/"))}</span>` : ""}`
      : `<div class="player-shell__placeholder">
          <div class="player-shell__art" aria-hidden="true">${posterArtHTML(item)}</div>
          <span class="player-shell__badge" aria-hidden="true">${ICONS.play}</span>
          <h2>${
            allEpisodes.length && !activeEpisode
              ? "برای این فصل هنوز لینکی ثبت نشده است"
              : "لینک پخش این عنوان ثبت نشده است"
          }</h2>
          <p>${
            isAdmin()
              ? "روی آیکون مداد همین عنوان بزن و لینک قسمت‌ها یا کیفیت‌ها را بچسبان."
              : "این اثر به‌زودی برای تماشا آماده می‌شود."
          }</p>
          ${
            isAdmin()
              ? `<button class="btn btn--soft" type="button" data-quick-link="${item.id}">${ICONS.edit} افزودن لینک</button>`
              : ""
          }
        </div>`;

    view.innerHTML = `
      <section class="watch-page">
        <div class="container">
          <nav class="crumbs" aria-label="مسیر صفحه">
            <a href="#/">خانه</a>
            <span class="slash">/</span>
            <a href="#/title/${item.id}">${esc(item.title)}</a>
            <span class="slash">/</span>
            <span>تماشا</span>
          </nav>

          <div class="player-shell ${src ? "" : "is-empty"}" style="--c1:${item.colors[0]};--c2:${item.colors[1]}">
            ${playerHTML}
          </div>

          ${qualityBar}
          ${episodesHTML}

          <div class="watch-meta">
            <div class="watch-meta__info">
              <h1>${esc(item.title)}${
                activeEpisode
                  ? ` <span class="watch-meta__ep">فصل ${faNum(activeEpisode.season)} • قسمت ${faNum(
                      activeEpisode.episode
                    )}</span>`
                  : ""
              }</h1>
              <p>${esc(item.original)} • ${typeLabel(item)} • ${faYear(item.year)} • ${esc(item.genres.join("، "))}</p>
              <div class="watch-meta__pills">
                <span class="pill pill--line">${src ? "منبع آماده" : "بدون منبع"}</span>
                <span class="pill pill--line">${isHls ? "HLS" : src ? "MP4" : "—"}</span>
                ${
                  activeEpisode && !isHls
                    ? `<span class="pill pill--line">دانلود مستقیم</span>`
                    : ""
                }
              </div>
            </div>
            <div class="watch-meta__actions">
              ${
                saved
                  ? `<span class="resume-note resume-note--compact">
                      <span class="resume-note__bar" aria-hidden="true"><i style="width:${progressPercent(saved)}%"></i></span>
                      <span>دقیقهٔ ${faNum(Math.floor(saved.position / 60))}</span>
                    </span>`
                  : ""
              }
              ${
                state.user && state.user.role === "admin"
                  ? `<button class="btn btn--soft" type="button" data-quick-link="${item.id}">${ICONS.edit} افزودن لینک</button>
                     <a class="btn btn--ghost" href="#/admin">${ICONS.settings} پنل مدیریت</a>`
                  : ""
              }
              <a class="btn btn--ghost" href="#/title/${item.id}">جزئیات اثر</a>
              ${favButtonHTML(item, "btn--soft")}
            </div>
          </div>

          <div class="watch-info">
            <div class="watch-info__card">
              <span>${ICONS.film}</span>
              <div><strong>کیفیت</strong><p>${
                src
                  ? sources.length > 1
                    ? `${faNum(sources.length)} کیفیت قابل انتخاب`
                    : "کیفیت منبع"
                  : "پس از تنظیم منبع فعال می‌شود"
              }</p></div>
            </div>
            <div class="watch-info__card">
              <span>${ICONS.clock}</span>
              <div><strong>ذخیرهٔ خودکار</strong><p>پیشرفت هر ۵ ثانیه ذخیره می‌شود</p></div>
            </div>
            <div class="watch-info__card">
              <span>${ICONS.check}</span>
              <div><strong>ادامهٔ تماشا</strong><p>${state.user ? "به حساب تو گره خورده است" : "در همین مرورگر نگه داشته می‌شود"}</p></div>
            </div>
          </div>
        </div>
      </section>`;

    setMeta({
      title: `تماشای ${item.title}`,
      description: item.synopsis,
      path: `/watch/${item.id}`,
    });

    if (src && !unsupported) setupWatchPlayer(item, src, saved, sources, isHls, progressId);
  }

  let hlsLoading = null;

  function loadHlsLibrary() {
    if (window.Hls) return Promise.resolve();
    if (hlsLoading) return hlsLoading;
    hlsLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "assets/vendor/hls.min.js";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        hlsLoading = null;
        reject(new Error("hls load failed"));
      };
      document.head.appendChild(script);
    });
    return hlsLoading;
  }

  function setupWatchPlayer(item, src, saved, sources = [], isHls = false, progressId = item.id) {
    const video = $("#player");
    if (!video) return;

    video.addEventListener("error", () => {
      const shell = video.closest(".player-shell");
      if (!shell || shell.querySelector(".player-error")) return;
      const note = document.createElement("div");
      note.className = "player-error";
      note.textContent =
        "پخش نشد: لینک ممکن است محافظت‌شده، منقضی یا از فرمت/کدک پشتیبانی‌نشده باشد. برای پخش آنلاین از لینک مستقیم MP4 یا M3U8 استفاده کن.";
      shell.appendChild(note);
    });

    const nativeHls = video.canPlayType("application/vnd.apple.mpegurl") !== "";

    if (isHls && !nativeHls && !window.Hls) {
      video.setAttribute("aria-busy", "true");
      loadHlsLibrary()
        .then(() => setupWatchPlayer(item, src, saved, sources, isHls, progressId))
        .catch(() => {
          video.removeAttribute("aria-busy");
          showToast("کتابخانهٔ پخش HLS بارگذاری نشد؛ لینک MP4 را امتحان کن.");
        });
      return;
    }

    if (isHls && !nativeHls && window.Hls && window.Hls.isSupported()) {
      video.removeAttribute("src");
      video.load();
      const hls = new window.Hls();
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(window.Hls.Events.ERROR, (event, data) => {
        if (data && data.fatal) {
          showToast("پخش این استریم ممکن نشد؛ CORS یا سالم‌بودن لینک m3u8 را بررسی کن.");
        }
      });
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        const select = $("[data-quality-select]");
        if (!select || !hls.levels || !hls.levels.length) return;
        select.innerHTML =
          `<option value="auto">خودکار</option>` +
          hls.levels
            .map((level, index) => {
              const label = level.height
                ? `${level.height}p`
                : `${Math.round((level.bitrate || 0) / 1000)} kbps`;
              return `<option value="${index}">${label}</option>`;
            })
            .join("");
        select.addEventListener("change", () => {
          hls.currentLevel = select.value === "auto" ? -1 : Number(select.value);
        });
      });
      video.dataset.hls = "on";
    }

    if (!isHls) {
      const select = $("[data-quality-select]");
      if (select && sources.length > 1) {
        select.addEventListener("change", () => {
          const entry = sources[Number(select.value)];
          if (!entry || !entry.src) return;
          const time = video.currentTime;
          const wasPlaying = !video.paused;
          video.src = entry.src;
          video.load();
          video.addEventListener(
            "loadedmetadata",
            () => {
              if (time > 0) video.currentTime = time;
              if (wasPlaying) video.play().catch(() => {});
            },
            { once: true }
          );
          showToast(`کیفیت به ${entry.label} تغییر کرد`);
        });
      }
    }

    let lastSave = 0;
    const persist = () => {
      if (video.duration && Number.isFinite(video.duration)) {
        saveProgress(progressId, video.currentTime, video.duration);
      }
    };

    video.addEventListener("loadedmetadata", () => {
      if (!saved || !saved.position || saved.position < 20) return;
      if (saved.duration && saved.position > saved.duration - 15) return;
      video.currentTime = saved.position;
      showToast(`از دقیقهٔ ${faNum(Math.floor(saved.position / 60))} ادامه داده شد`);
    });

    video.addEventListener("timeupdate", () => {
      const now = Date.now();
      if (now - lastSave < 5000) return;
      lastSave = now;
      persist();
    });

    video.addEventListener("pause", persist);
    video.addEventListener("ended", persist);
    window.addEventListener("beforeunload", persist, { once: true });
  }

  /* ---------- صفحه جزئیات ---------- */
  const PROVIDER_REGIONS = {
    IR: "ایران",
    US: "آمریکا",
    GB: "بریتانیا",
    DE: "آلمان",
    TR: "ترکیه",
    FR: "فرانسه",
    CA: "کانادا",
    AU: "استرالیا",
    IT: "ایتالیا",
    ES: "اسپانیا",
    NL: "هلند",
    SE: "سوئد",
    AE: "امارات",
    IN: "هند",
    JP: "ژاپن",
    KR: "کره جنوبی",
  };

  function renderProviders(providers) {
    const link = providers.link || "";
    const groups = [
      ["اشتراک", providers.flatrate],
      ["رایگان", providers.free],
      ["با تبلیغ", providers.ads],
      ["اجاره", providers.rent],
      ["خرید", providers.buy],
    ].filter(([, list]) => Array.isArray(list) && list.length);

    if (!groups.length) {
      return `<p class="prose">برای این عنوان در منطقهٔ انتخابی، سرویس رسمی ثبت نشده است.</p>`;
    }

    const region = PROVIDER_REGIONS[providers.region] || providers.region || "";
    return `<div class="providers">
      <p class="providers__note">سرویس‌های رسمی در ${esc(region)}${
        link ? ` — <a href="${esc(link)}" target="_blank" rel="noopener">مشاهده در TMDB</a>` : ""
      }</p>
      ${groups
        .map(
          ([title, list]) => `<div class="providers__group">
            <h3 class="providers__title">${title}</h3>
            <div class="providers__list">
              ${list
                .map(
                  (provider) => `<a class="provider" href="${esc(link)}" target="_blank" rel="noopener" title="${esc(
                    provider.name
                  )}">
                    ${
                      provider.logo
                        ? `<img class="provider__logo" src="/api/poster/${esc(provider.logo)}" alt="" loading="lazy" />`
                        : ""
                    }
                    <span class="provider__name">${esc(provider.name)}</span>
                  </a>`
                )
                .join("")}
            </div>
          </div>`
        )
        .join("")}
    </div>`;
  }

  async function renderDetail(id) {
    let item = DATA.find((entry) => entry.id === id);

    /* در حالت کاتالوگ استاتیک، DATA فقط خلاصهٔ عنوان‌هاست؛ جزئیات کامل
       (خلاصه داستان، بازیگران، منبع پخش) را جداگانه از تکهٔ مربوط می‌گیریم */
    const needsFull =
      API && API.hasCatalog && API.hasCatalog() && (!item || !item.synopsis);

    if (!item || needsFull) {
      try {
        const result = await API.title(id);
        item = (result && result.item) || item;
      } catch (error) {
        /* نادیده بگیر */
      }
    }

    if (!item) {
      renderNotFound();
      return;
    }

    item = Object.assign(
      {
        synopsis: "",
        director: "",
        cast: [],
        country: "",
        language: "",
        genres: [],
        colors: ["#334155", "#0a0f1a"],
        votes: 0,
        rating: 0,
        year: 0,
        title: "",
        original: "",
        type: "movie",
      },
      item
    );

    const pool = DATA.filter(
      (entry) => (entry.type === "movie" || entry.type === "series") && isBestPick(entry)
    );

    let similar = pool.filter(
      (entry) => entry.id !== item.id && entry.genres.some((genre) => item.genres.includes(genre))
    );
    similar = sortItems(similar, "rating");

    if (similar.length < 6) {
      const used = new Set([item.id, ...similar.map((entry) => entry.id)]);
      const rest = sortItems(
        pool.filter((entry) => !used.has(entry.id)),
        "rating"
      );
      similar = [...similar, ...rest];
    }
    similar = similar.slice(0, 6);

    const facts = [
      ["کارگردان", item.director || "—"],
      ["ژانر", item.genres.join("، ")],
      ["سال انتشار", faYear(item.year)],
      ...(Number(item.votes) ? [["تعداد رأی", `${faNum(item.votes)} رأی`]] : []),
      ["کشور سازنده", item.country],
      ["زبان", item.language],
      [
        item.type === "movie" ? "مدت زمان" : "تعداد قسمت‌ها",
        item.type === "movie"
          ? durationText(item)
          : `${faNum(item.seasons)} فصل • ${faNum(item.episodes)} قسمت`,
      ],
    ];

    const people = item.cast;

    const detailEpisodes = item.type === "series" ? seriesEpisodes(item) : [];
    const playableDetailEpisodes = detailEpisodes.filter(isPlayableEpisode);
    const detailSeasons = [...new Set(playableDetailEpisodes.map((entry) => Number(entry.season)))]
      .filter(Boolean)
      .sort((a, b) => a - b);
    const canPlay = hasPlayableMedia(item);

    const episodesBlock = item.type === "series" && (playableDetailEpisodes.length || isAdmin())
      ? `<section class="block block--episodes">
          <div class="block__head">
            <h2 class="block__title">قسمت‌های سریال</h2>
            ${
              isAdmin()
                ? `<button class="btn btn--soft btn--sm" type="button" data-quick-link="${item.id}">${ICONS.edit} افزودن لینک قسمت‌ها</button>`
                : ""
            }
          </div>
          ${
            playableDetailEpisodes.length
              ? detailSeasons
                  .map((season) => {
                    const list = playableDetailEpisodes.filter(
                      (entry) => Number(entry.season) === season
                    );
                    return `<div class="detail-season">
                      <div class="detail-season__head">
                        <h3>فصل ${faNum(season)}</h3>
                        <span>${faNum(list.length)} قسمت</span>
                      </div>
                      <div class="detail-season__grid">
                        ${list
                          .map(
                            (entry) =>
                              `<a class="detail-episode" href="#/watch/${item.id}?s=${Number(
                                entry.season
                              )}&e=${Number(entry.episode)}" data-sub-gate>
                                <span class="detail-episode__num">${faNum(
                                  Number(entry.episode) || 1
                                )}</span>
                                <span class="detail-episode__name">${esc(
                                  episodeName(entry)
                                )}</span>
                                <span class="detail-episode__go">${ICONS.play}</span>
                              </a>`
                          )
                          .join("")}
                      </div>
                    </div>`;
                  })
                  .join("")
              : `<p class="block__empty">${
                  isAdmin()
                    ? "لینک‌های فعلی این سریال در مرورگر قابل پخش نیستند (MKV یا پشتِ ورود). لینک مستقیم MP4 یا M3U8 بگذار."
                    : "قسمت‌های این سریال به‌زودی اضافه می‌شوند."
                }</p>`
          }
        </section>`
      : "";

    view.innerHTML = `
      <section class="detail-hero" style="--c1:${item.colors[0]};--c2:${item.colors[1]}">
        ${
          item.poster
            ? `<div class="detail-hero__backdrop" aria-hidden="true"><img src="${esc(item.poster)}" alt="" loading="lazy" decoding="async" onerror="this.remove()" /></div>`
            : ""
        }
        <div class="container detail-hero__inner">
          <div class="detail-hero__poster">
            ${posterHTML(item)}
          </div>
          <div class="detail-hero__info">
            <nav class="crumbs" aria-label="مسیر صفحه">
              <a href="#/">خانه</a>
              <span class="slash">/</span>
              <a href="#/browse?type=${item.type}">${item.type === "movie" ? "فیلم‌ها" : "سریال‌ها"}</a>
              <span class="slash">/</span>
              <span>${esc(item.title)}</span>
            </nav>

            <h1 class="detail-hero__title">${esc(item.title)}</h1>
            <p class="detail-hero__original">${esc(item.original)}</p>

            <div class="detail-hero__pills">
              <span class="pill pill--line">${typeLabel(item)}</span>
              <span class="pill pill--line">${faYear(item.year)}</span>
              <span class="pill pill--status ${isPlayable(item) ? "pill--ready" : "pill--soon"}">${isPlayable(item) ? "قابل پخش" : "به‌زودی"}</span>
              ${item.genres.map((genre) => `<a class="pill pill--line" href="#/browse?genre=${encodeURIComponent(genre)}">${esc(genre)}</a>`).join("")}
            </div>

            <div class="detail-hero__score">
              <div class="score" style="--p:${item.rating * 10}">
                <span>${faRating(item.rating)}</span>
                <small>از ۱۰</small>
              </div>
              <div>
                <p>امتیاز کاربران openmovie</p>
                <small>${durationText(item)}</small>
              </div>
            </div>

            <div class="detail-hero__actions">
              ${
                canPlay
                  ? `<a class="btn btn--primary btn--lg" href="#/watch/${item.id}" data-sub-gate>${ICONS.play} تماشا</a>`
                  : item.magnet
                    ? ""
                    : isAdmin()
                      ? `<span class="btn btn--ghost btn--lg is-disabled" aria-disabled="true" title="برای این عنوان لینک پخش مستقیم ثبت نشده">${ICONS.play} پخش آنلاین ندارد</span>`
                      : `<span class="btn btn--ghost btn--lg is-disabled btn--soon" aria-disabled="true" title="این عنوان هنوز منبع پخش ندارد">${ICONS.clock} به‌زودی</span>`
              }
              ${item.magnet ? `<a class="btn btn--primary btn--lg" href="${torrentHref(item)}" target="_blank" rel="noopener" data-sub-gate>${ICONS.play} پخش آنلاین با تورنت</a>` : ""} <button class="btn btn--ghost btn--lg" type="button" data-trailer="${item.id}">${ICONS.play} تریلر</button>
              ${
                isAdmin()
                  ? `<button class="btn btn--ghost btn--lg" type="button" data-quick-link="${item.id}">${ICONS.edit} افزودن لینک</button>`
                  : ""
              }
              <button class="btn btn--ghost btn--lg" type="button" data-share="${item.id}">${ICONS.share} اشتراک‌گذاری</button>
              ${favButtonHTML(item, "btn--ghost btn--lg")}
            </div>

            ${
              progressFor(item.id)
                ? `<a class="resume-note" href="#/watch/${item.id}" data-sub-gate>
                    <span class="resume-note__bar" aria-hidden="true"><i style="width:${progressPercent(progressFor(item.id))}%"></i></span>
                    <span>ادامهٔ تماشا از دقیقهٔ ${faNum(Math.floor(progressFor(item.id).position / 60))}</span>
                  </a>`
                : ""
            }
          </div>
        </div>
      </section>

      <div class="container detail-body">
        <section class="block">
          <h2 class="block__title">خلاصه داستان</h2>
          <p class="prose">${esc(item.synopsis)}</p>
        </section>

        ${episodesBlock}

        <section class="block">
          <h2 class="block__title">بازیگران</h2>
          <div class="people">
            ${people.length ? people.map((name) => `<span class="person">${esc(name)}</span>`).join("") : `<span class="person">—</span>`}
          </div>
        </section>

        <section class="block">
          <h2 class="block__title">جزئیات اثر</h2>
          <dl class="facts">
            ${facts
              .map(
                ([label, value]) => `
              <div class="fact">
                <dt>${label}</dt>
                <dd>${esc(value)}</dd>
              </div>`
              )
              .join("")}
          </dl>
        </section>

        ${
          item.providers
            ? `<section class="block">
                <h2 class="block__title">کجا ببینم</h2>
                ${renderProviders(item.providers)}
              </section>`
            : ""
        }
      </div>

      <section class="section" style="padding-top:10px">
        <div class="container">
          <div class="section__head">
            <div>
              <h2 class="section__title">آثار مشابه</h2>
              <p class="section__sub">اگر این یکی را دوست داشتی، این‌ها هم امتحان کن</p>
            </div>
          </div>
          <div class="grid">${similar.map(cardHTML).join("")}</div>
        </div>
      </section>`;

    setMeta({
      title: item.title,
      description: item.synopsis,
      path: `/title/${item.id}`,
      image: item.poster || "",
    });
  }

  function renderNotFound() {
    setMeta({ title: "صفحه پیدا نشد", path: "/404" });
    view.innerHTML = `
      <div class="container">
        <div class="empty" style="margin-top:60px">
          ${ICONS.film}
          <h3>این صفحه پیدا نشد</h3>
          <p>ممکن است آدرس را اشتباه وارد کرده باشی. به صفحه اصلی برگرد و از میان فیلم‌ها، سریال‌ها، استریم‌ها و دموها انتخاب کن.</p>
          <a class="btn btn--primary" href="#/">بازگشت به خانه</a>
        </div>
      </div>`;
  }

  /* ---------- مسیریابی ---------- */
  const view = $("#view");
  const nav = $("#nav");
  const menuBtn = $("#menu-btn");
  const searchForm = $("#search-form");
  const searchInput = $("#search-input");
  const suggestBox = $("#suggest");
  const favCount = $("#fav-count");
  const themeToggle = $("#theme-toggle");
  const header = $("#header");

  function router() {
    if (heroTimer) {
      clearInterval(heroTimer);
      heroTimer = null;
    }
    hideSuggest();
    closeTrailer(true);
    nav.classList.remove("is-open");
    menuBtn.setAttribute("aria-expanded", "false");

    const raw = location.hash.replace(/^#/, "") || "/";
    const [pathPart, queryPart] = raw.split("?");
    const params = new URLSearchParams(queryPart || "");
    const parts = pathPart.split("/").filter(Boolean);
    const isHome = parts.length === 0;
    document.body.classList.toggle("is-home", isHome);
    /* horror background photo stays on every page */

    view.classList.remove("view-enter");
    view.innerHTML = "";

    if (parts.length === 0) {
      renderHome();
    } else if (parts[0] === "browse") {
      renderBrowse(params);
    } else if (parts[0] === "favorites") {
      renderFavorites();
    } else if (parts[0] === "title") {
      renderDetail(parts[1] || "");
    } else if (parts[0] === "watch") {
      renderWatch(parts[1] || "", params);
    } else if (parts[0] === "subscribe") {
      renderSubscribe(params);
    } else if (parts[0] === "login") {
      renderAuth("login", params);
    } else if (parts[0] === "signup") {
      renderAuth("signup", params);
    } else if (parts[0] === "profile") {
      renderProfile();
    } else if (parts[0] === "admin") {
      renderAdmin();
    } else {
      renderNotFound();
    }

    updateNav(parts, params);
    updateFavCount();
    syncSearch(parts, params);

    window.scrollTo(0, 0);
    void view.offsetWidth;
    view.classList.add("view-enter");
  }

  function updateNav(parts, params) {
    $$(".nav__link").forEach((link) => link.classList.remove("is-active"));
    let key = null;

    if (!parts.length) {
      key = "home";
    } else if (parts[0] === "favorites") {
      key = "favorites";
    } else if (parts[0] === "browse") {
      if (params.get("type") === "movie") key = "movies";
      else if (params.get("type") === "series") key = "series";
    } else if (parts[0] === "title") {
      const item = DATA.find((entry) => entry.id === parts[1]);
      if (item) key = item.type === "series" ? "series" : "movies";
    }

    if (key) $(`[data-nav="${key}"]`)?.classList.add("is-active");
  }

  function syncSearch(parts, params) {
    if (parts[0] === "browse" && params.get("q")) {
      searchInput.value = params.get("q");
    } else {
      searchInput.value = "";
    }
  }

  function updateFavCount() {
    const count = state.favorites.size;
    favCount.textContent = faNum(count);
    favCount.hidden = count === 0;
  }

  /* ---------- لیست تماشا ---------- */
  function toggleFavorite(id) {
    const item = DATA.find((entry) => entry.id === id);
    if (!item) return;

    const willAdd = !state.favorites.has(id);
    if (willAdd) state.favorites.add(id);
    else state.favorites.delete(id);

    saveFavorites();
    syncFavoritesToServer();
    updateFavCount();
    updateFavoriteButtons(id, willAdd);

    showToast(
      willAdd ? `«${item.title}» به لیست من اضافه شد` : `«${item.title}» از لیست من حذف شد`
    );

    if (location.hash.startsWith("#/favorites")) {
      window.setTimeout(() => {
        renderFavorites();
        updateNav(["favorites"], new URLSearchParams());
      }, 240);
    }
  }

  function updateFavoriteButtons(id, isFavorite) {
    $$(`[data-fav="${id}"]`).forEach((button) => {
      button.classList.toggle("is-active", isFavorite);
      button.setAttribute("aria-pressed", String(isFavorite));
      button.setAttribute("aria-label", isFavorite ? "حذف از لیست من" : "افزودن به لیست من");

      const icon = $(".js-fav-icon", button);
      if (icon) icon.innerHTML = isFavorite ? ICONS.heartFill : ICONS.heartLine;

      const label = $(".js-fav-label", button);
      if (label) label.textContent = isFavorite ? "در لیست من" : "افزودن به لیست";
    });
  }

  /* ---------- جستجو ---------- */
  function setupSearch() {
    let debounce = null;

    searchInput.addEventListener("input", () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => updateSuggest(searchInput.value), 90);
    });

    searchInput.addEventListener("focus", () => {
      if (searchInput.value.trim()) updateSuggest(searchInput.value);
    });

    searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = searchInput.value.trim();
      hideSuggest();
      searchInput.blur();
      if (query) {
        location.hash = `#/browse?q=${encodeURIComponent(query)}`;
      } else {
        location.hash = "#/browse";
      }
    });

    document.addEventListener("pointerdown", (event) => {
      if (!searchForm.contains(event.target)) hideSuggest();
    });
  }

  let suggestSeq = 0;

  async function updateSuggest(value) {
    const query = value.trim();
    if (!query) {
      hideSuggest();
      return;
    }

    const seq = ++suggestSeq;
    let results = [];

    if (API && (API.isRemote() || (API.hasCatalog && API.hasCatalog()))) {
      try {
        const result = await API.titles({ q: query, limit: 6, sort: "rating" });
        results = (result && result.items) || [];
      } catch (error) {
        /* fall back to local data below */
      }
    }

    if (seq !== suggestSeq) return;

    if (!results.length) {
      results = sortItems(
        DATA.filter((item) => matches(item, query)),
        "rating"
      ).slice(0, 5);
    }

    suggestBox.innerHTML = results.length
      ? results
          .map(
            (item) => `
        <button class="suggest__item" type="button" data-suggest="${item.id}">
          <span class="suggest__thumb" style="--c1:${item.colors[0]};--c2:${item.colors[1]}"></span>
          <span class="suggest__info">
            <span class="suggest__title">${esc(item.title)}</span>
            <span class="suggest__meta">${typeLabel(item)} • ${faYear(item.year)} • ${esc(item.genres[0])}</span>
          </span>
        </button>`
          )
          .join("") +
        `<button class="suggest__all" type="button" data-search-all="${esc(query)}">مشاهده همه نتایج برای «${esc(query)}»</button>`
      : `<div class="suggest__empty">نتیجه‌ای پیدا نشد؛ املای دیگری را امتحان کن.</div>`;

    suggestBox.hidden = false;
  }

  function hideSuggest() {
    suggestBox.hidden = true;
  }

  /* ---------- مودال تریلر ---------- */
  const modal = $("#trailer-modal");
  const modalScreen = $("#modal-screen");
  const modalTitle = $("#trailer-title");
  const modalDesc = $("#modal-desc");
  const modalNote = $("#modal-note");
  const modalClose = $("#modal-close");
  let lastFocused = null;

  function openTrailer(id) {
    const item = DATA.find((entry) => entry.id === id);
    if (!item) return;

    lastFocused = document.activeElement;
    modal.hidden = false;
    modalScreen.style.setProperty("--c1", item.colors[0]);
    modalScreen.style.setProperty("--c2", item.colors[1]);
    modalTitle.textContent = `تریلر ${item.title}`;
    if (modalNote) {
      modalNote.textContent = "پخش‌کننده نمایشی";
    }
    if (modalDesc) {
      modalDesc.textContent =
        "این یک نسخه نمایشی است؛ ویدیویی برای پخش وجود ندارد. ولی بقیه سایت کاملاً کار می‌کند!";
    }
    document.body.style.overflow = "hidden";

    window.requestAnimationFrame(() => {
      modal.classList.add("is-open");
      modalClose.focus();
    });
  }

  function closeTrailer(instant = false) {
    if (!modal.classList.contains("is-open")) {
      modal.hidden = true;
      return;
    }

    modal.classList.remove("is-open");
    document.body.style.overflow = "";

    if (instant) {
      modal.hidden = true;
    } else {
      window.setTimeout(() => {
        if (!modal.classList.contains("is-open")) modal.hidden = true;
      }, 260);
    }

    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus({ preventScroll: true });
    }
    lastFocused = null;
  }

  /* ---------- توست ---------- */
  const toast = $("#toast");
  let toastTimer = null;

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2500);
  }

  /* ---------- تم ---------- */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    themeToggle.innerHTML = theme === "dark" ? ICONS.sun : ICONS.moon;
    themeToggle.setAttribute(
      "aria-label",
      theme === "dark" ? "فعال‌سازی حالت روشن" : "فعال‌سازی حالت تاریک"
    );
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#08090c" : "#f4f5f9");
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      /* نادیده بگیر */
    }
  }

  /* ---------- رویدادهای سراسری ---------- */
  document.addEventListener("click", (event) => {
    const logoutBtn = event.target.closest("[data-logout]");
    if (logoutBtn) {
      event.preventDefault();
      if (logoutBtn.disabled) return;
      logoutBtn.disabled = true;
      API.logout()
        .catch(() => {})
        .then(() => {
          state.user = null;
          /* پاک‌کردن کش محلی تا دادهٔ حساب قبلی روی دستگاه مشترک نماند */
          state.favorites = new Set();
          state.progress = {};
          saveFavorites();
          saveLocalProgress();
          renderAccount();
          updateFavCount();
          showToast("از حساب خارج شدی");
          location.hash = "#/";
        });
      return;
    }

    const adminEdit = event.target.closest("[data-admin-edit]");
    if (adminEdit) {
      event.preventDefault();
      const item = adminCache.find((entry) => entry.id === adminEdit.dataset.adminEdit);
      if (item) fillAdminForm(item);
      return;
    }

    const adminDelete = event.target.closest("[data-admin-delete]");
    if (adminDelete) {
      event.preventDefault();
      if (adminDelete.disabled) return;
      const id = adminDelete.dataset.adminDelete;
      const item = adminCache.find((entry) => entry.id === id);
      if (!window.confirm(`«${item ? item.title : id}» برای همیشه حذف شود؟`)) return;
      adminDelete.disabled = true;
      API.adminDelete(id)
        .then(async () => {
          adminCache = adminCache.filter((entry) => entry.id !== id);
          state.favorites.delete(id);
          saveFavorites();
          delete state.progress[id];
          saveLocalProgress();
          updateFavCount();
          await loadRemoteTitles();
          renderAdminList();
          showToast("عنوان حذف شد");
        })
        .catch((error) => {
          adminDelete.disabled = false;
          showToast(error.message || "حذف ناموفق بود");
        });
      return;
    }

    const quickLink = event.target.closest("[data-quick-link]");
    if (quickLink) {
      event.preventDefault();
      openLinkModal(quickLink.dataset.quickLink);
      return;
    }

    const favorite = event.target.closest("[data-fav]");
    if (favorite) {
      event.preventDefault();
      toggleFavorite(favorite.dataset.fav);
      return;
    }

    const trailer = event.target.closest("[data-trailer]");
    if (trailer) {
      openTrailer(trailer.dataset.trailer);
      return;
    }

    const share = event.target.closest("[data-share]");
    if (share) {
      const link = `${location.origin}${location.pathname}#/title/${encodeURIComponent(share.dataset.share)}`;
      const done = () => showToast("لینک اشتراک‌گذاری کپی شد.");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(done).catch(() => {
          window.prompt("لینک را کپی کن:", link);
        });
      } else {
        window.prompt("لینک را کپی کن:", link);
      }
      return;
    }

    const suggestion = event.target.closest("[data-suggest]");
    if (suggestion) {
      hideSuggest();
      searchInput.blur();
      location.hash = `#/title/${suggestion.dataset.suggest}`;
      return;
    }

    const searchAll = event.target.closest("[data-search-all]");
    if (searchAll) {
      hideSuggest();
      searchInput.blur();
      location.hash = `#/browse?q=${encodeURIComponent(searchAll.dataset.searchAll)}`;
      return;
    }

    const typeButton = event.target.closest("[data-type]");
    if (typeButton) {
      const nextType = typeButton.dataset.type;
      const nextParams = new URLSearchParams(location.hash.split("?")[1] || "");
      nextParams.delete("kind");
      nextParams.delete("sort");
      if (nextType) nextParams.set("type", nextType);
      else nextParams.delete("type");
      const nextQuery = nextParams.toString();
      location.hash = `#/browse${nextQuery ? `?${nextQuery}` : ""}`;
      return;
    }

    const genreButton = event.target.closest("[data-genre]");
    if (genreButton) {
      setBrowseParam("genre", genreButton.dataset.genre);
      return;
    }

    const rowNav = event.target.closest(".row__nav");
    if (rowNav) {
      const track = rowNav.closest(".row")?.querySelector(".row__track");
      if (!track) return;
      const direction = Number(rowNav.dataset.dir) || 1;
      const isRtl = getComputedStyle(track).direction === "rtl";
      const distance = Math.max(track.clientWidth * 0.8, 280);
      track.scrollBy({ left: direction * (isRtl ? -1 : 1) * distance, behavior: "smooth" });
    }
  });

  modalClose.addEventListener("click", () => closeTrailer());

  /* ---------- مودال افزودن لینک ---------- */
  const linkModal = $("#link-modal");
  if (linkModal) {
    $("#link-modal-close")?.addEventListener("click", closeLinkModal);
    $("[data-link-cancel]")?.addEventListener("click", closeLinkModal);
    $("[data-link-save]")?.addEventListener("click", saveLinkModal);
    linkModal.addEventListener("click", (event) => {
      if (event.target === linkModal) closeLinkModal();
    });
    $("[data-link-season]")?.addEventListener("change", (event) => {
      fillLinkInputForSeason(event.target.value);
    });
    $("[data-link-paste]")?.addEventListener("click", pasteFromClipboard);

    const linkInput = $("[data-link-input]");
    if (linkInput) {
      linkInput.addEventListener("paste", (event) => {
        const text = event.clipboardData && event.clipboardData.getData("text");
        if (text == null) return;
        event.preventDefault();
        insertLinkText(linkInput, text);
        const note = $("[data-link-paste-msg]");
        if (note) note.textContent = "لینک اضافه شد.";
      });
      ["dragover", "dragenter"].forEach((name) =>
        linkInput.addEventListener(name, (event) => event.preventDefault())
      );
      linkInput.addEventListener("drop", (event) => {
        const text =
          event.dataTransfer && (event.dataTransfer.getData("text/uri-list") || event.dataTransfer.getData("text"));
        if (!text) return;
        event.preventDefault();
        insertLinkText(linkInput, text);
      });
    }
  }

  /* اگر فوکوس روی کادر نبود، Ctrl+V همان‌جا داخل مودال کار کند */
  document.addEventListener("paste", (event) => {
    const modal = $("#link-modal");
    if (!modal || modal.hidden) return;
    const input = $("[data-link-input]");
    if (!input || event.target === input) return;
    const text = event.clipboardData && event.clipboardData.getData("text");
    if (!text) return;
    event.preventDefault();
    insertLinkText(input, text);
    input.focus({ preventScroll: true });
    const note = $("[data-link-paste-msg]");
    if (note) note.textContent = "لینک اضافه شد.";
  });

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeTrailer();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      hideSuggest();
      if ($("#link-modal") && !$("#link-modal").hidden) {
        closeLinkModal();
        return;
      }
      if (modal.classList.contains("is-open")) closeTrailer();
    }

    if (
      event.key === "/" &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)
    ) {
      event.preventDefault();
      searchInput.focus();
    }
  });

  themeToggle.addEventListener("click", () => {
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    applyTheme(current === "dark" ? "light" : "dark");
  });

  menuBtn.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("is-open");
    menuBtn.setAttribute("aria-expanded", String(isOpen));
    menuBtn.setAttribute("aria-label", isOpen ? "بستن منو" : "باز کردن منو");
  });

  nav.addEventListener("click", (event) => {
    if (event.target.closest(".nav__link")) {
      nav.classList.remove("is-open");
      menuBtn.setAttribute("aria-expanded", "false");
    }
  });

  window.addEventListener("scroll", () => {
    header.classList.toggle("is-scrolled", window.scrollY > 8);
  });

  document.addEventListener("pointerdown", (event) => {
    if (!nav.contains(event.target) && !menuBtn.contains(event.target) && nav.classList.contains("is-open")) {
      nav.classList.remove("is-open");
      menuBtn.setAttribute("aria-expanded", "false");
    }
  });

  window.addEventListener("hashchange", router);

  /* ---------- بارگذاری کاتالوگ استاتیک (وقتی سروری در کار نیست) ---------- */
  async function loadStaticCatalog() {
    if (!window.OpenMovieCatalog || !API || !API.hasCatalog || !API.hasCatalog()) return false;
    try {
      const items = await window.OpenMovieCatalog.loadAll();
      if (!items || !items.length) return false;
      DATA = items;
      rebuildGenres();
      state.favorites = new Set(loadFavorites());
      updateFavCount();
      try {
        const hero = await window.OpenMovieCatalog.home();
        state.homeFeatured = (hero && hero.featured) || null;
      } catch (error) {
        state.homeFeatured = null;
      }
      return true;
    } catch (error) {
      return false;
    }
  }

  /* ---------- ورود، ثبت‌نام و همگام‌سازی ---------- */
  async function loadRemoteTitles() {
    if (!API || !API.isRemote()) return false;
    try {
      const result = await API.titles();
      const items = (result && result.items) || [];
      if (items.length) {
        DATA = items;
        rebuildGenres();
        loadHomeRails();
        return true;
      }
    } catch (error) {
      /* در نبود سرور، دادهٔ نمونه می‌ماند */
    }
    return false;
  }

  /* ریل «تازه‌ها» باید از کل کتابخانه بیاید، نه فقط ۲۰۰ عنوان برتر */
  async function loadHomeRails() {
    if (!API || !API.isRemote()) return;
    try {
      const [movies, series] = await Promise.all([
        API.titles({ type: "movie", sort: "newest", limit: 12 }),
        API.titles({ type: "series", sort: "newest", limit: 12 }),
      ]);
      state.homeNewest = {
        movies: (movies && movies.items) || [],
        series: (series && series.items) || [],
      };
      if (location.hash === "" || location.hash === "#/" || location.hash === "#") {
        router();
      }
    } catch (error) {
      /* اختیاری */
    }
  }

  async function applySession(user) {
    state.user = user || null;

    if (state.user) {
      try {
        const fav = await API.favorites();
        const merged = new Set([...state.favorites, ...((fav && fav.ids) || [])]);
        state.favorites = new Set([...merged].filter((id) => DATA.some((item) => item.id === id)));
        saveFavorites();
        await API.saveFavorites([...state.favorites]);
      } catch (error) {
        /* همگام‌سازی اختیاری است */
      }

      try {
        const prog = await API.progress();
        ((prog && prog.items) || []).forEach((entry) => {
          if (!entry || !entry.titleId) return;
          state.progress[entry.titleId] = {
            position: entry.position || 0,
            duration: entry.duration || 0,
            updatedAt:
              typeof entry.updatedAt === "number"
                ? entry.updatedAt
                : Date.parse(entry.updatedAt) || Date.now(),
          };
        });
        saveLocalProgress();
      } catch (error) {
        /* نادیده بگیر */
      }
    }

    renderAccount();
    updateFavCount();
  }

  document.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-auth]");
    if (!form) return;
    event.preventDefault();

    if (state.authBusy) return;

    const mode = form.dataset.auth;
    const errorBox = $("#auth-error", form);
    const submit = $("button[type='submit']", form);
    const data = new FormData(form);
    const payload = {
      name: String(data.get("name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      password: String(data.get("password") || ""),
    };

    const fail = (message) => {
      if (errorBox) {
        errorBox.textContent = message;
        errorBox.hidden = false;
      }
    };

    if (errorBox) errorBox.hidden = true;

    if (mode === "signup" && payload.name.length < 2) {
      fail("نام باید حداقل ۲ حرف باشد.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payload.email)) {
      fail("ایمیل معتبر وارد کن.");
      return;
    }
    if (payload.password.length < 6) {
      fail("گذرواژه باید حداقل ۶ کاراکتر باشد.");
      return;
    }

    state.authBusy = true;
    form.classList.add("is-busy");
    if (submit) {
      submit.dataset.label = submit.textContent;
      submit.disabled = true;
      submit.textContent = "کمی صبر…";
    }

    try {
      const result = mode === "signup" ? await API.signup(payload) : await API.login(payload);
      await applySession(result.user);
      showToast(
        mode === "signup"
          ? `حساب ${result.user.name} ساخته شد`
          : `${result.user.name}، خوش برگشتی`
      );
      const nextTarget = safeNextHash(data.get("next"), true);
      location.hash = nextTarget || "#/profile";
    } catch (error) {
      fail(error.message || "فرم تکمیل نشد؛ دوباره تلاش کن.");
    } finally {
      state.authBusy = false;
      form.classList.remove("is-busy");
      if (submit) {
        submit.disabled = false;
        if (submit.dataset.label) submit.textContent = submit.dataset.label;
      }
    }
  });

  /* ---------- افزودن سریع لینک ---------- */
  document.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-quick-form]");
    if (!form) return;
    event.preventDefault();

    const msg = $("[data-quick-msg]", form);
    const submit = $("button[type='submit']", form);
    const type = form.elements.type.value === "series" ? "series" : "movie";
    const lines = String(form.elements.links.value || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const entries = [];
    const errors = [];

    for (const line of lines) {
      let title = "";
      let url = line;
      const sep = line.indexOf("|");
      if (sep > -1) {
        title = line.slice(0, sep).trim();
        url = line.slice(sep + 1).trim();
      }
      if (!/^https?:\/\/\S+$/i.test(url)) {
        errors.push("لینک نامعتبر: " + url.slice(0, 40));
        continue;
      }
      const explicit = Boolean(title);
      if (!title) {
        try {
          const path = new URL(url).pathname;
          const last = decodeURIComponent(path.split("/").filter(Boolean).pop() || "");
          title = last.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").trim();
        } catch (error) {
          /* نادیده بگیر */
        }
      }
      if (!title || title.length < 2) title = "فیلم تازه";
      entries.push({ title, url, explicit });
    }

    if (msg) {
      msg.textContent = "";
      msg.classList.remove("is-error");
    }

    if (!entries.length) {
      if (msg) {
        msg.textContent = errors[0] || "لینکی پیدا نشد.";
        msg.classList.add("is-error");
      }
      return;
    }

    if (submit) {
      submit.disabled = true;
      submit.dataset.label = submit.textContent;
      submit.textContent = "در حال افزودن…";
    }

    const palette = [
      ["#b45309", "#1c0f0a"],
      ["#9f1239", "#170a12"],
      ["#1e40af", "#0a1020"],
      ["#4d7c0f", "#0d1408"],
      ["#7c3aed", "#120a1e"],
    ];

    const enrich = Boolean(form.elements.enrich && form.elements.enrich.checked);
    let added = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      let title = entry.title;
      let poster = "";
      let synopsis = "این عنوان به‌صورت دستی از پنل مدیریت اضافه شده است.";

      if (enrich) {
        if (msg) msg.textContent = `در حال خواندن لینک ${i + 1} از ${entries.length}…`;
        try {
          const meta = await API.adminPreview(entry.url);
          if (meta) {
            if (meta.title && !entry.explicit) title = cleanPageTitle(meta.title) || title;
            if (meta.image) poster = meta.image;
            if (meta.description) synopsis = meta.description;
          }
        } catch (error) {
          errors.push(`${entry.title}: ${error.message}`);
        }
      }

      if (msg) msg.textContent = `در حال افزودن ${i + 1} از ${entries.length}…`;
      try {
        await API.adminSave({
          title: uniqueTitle(title),
          type,
          mediaSrc: entry.url,
          poster,
          year: String(new Date().getFullYear()),
          rating: "0",
          genres: "درام",
          synopsis,
          colors: palette[i % palette.length],
        });
        added++;
      } catch (error) {
        errors.push(`${entry.title}: ${error.message}`);
      }
    }

    if (submit) {
      submit.disabled = false;
      if (submit.dataset.label) submit.textContent = submit.dataset.label;
    }

    try {
      await loadRemoteTitles();
      await loadAdminList();
    } catch (error) {
      /* نادیده بگیر */
    }

    if (msg) {
      msg.textContent =
        `${added} عنوان افزوده شد` +
        (errors.length ? ` • ${errors.length} خطا: ${errors[0]}` : ".");
      msg.classList.toggle("is-error", added === 0);
    }
    showToast(added ? `${added} عنوان اضافه شد` : "افزودن ناموفق بود");
    if (added) form.elements.links.value = "";
  });

  /* ---------- ذخیره و حذف از پنل مدیریت ---------- */
  document.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-admin-form]");
    if (!form) return;
    event.preventDefault();

    const msg = $("[data-admin-msg]", form);
    const submit = $("button[type='submit']", form);
    const isNew = !String(form.elements.id.value || "").trim();
    if (msg) {
      msg.textContent = "";
      msg.classList.remove("is-error");
    }
    if (submit) {
      submit.dataset.label = submit.textContent;
      submit.disabled = true;
      submit.textContent = "در حال ذخیره…";
    }

    try {
      const result = await API.adminSave(readAdminForm(form));
      await loadRemoteTitles();
      if (isNew) {
        showToast(`«${result.item.title}» منتشر شد`);
        location.hash = `#/watch/${result.item.id}`;
        return;
      }
      await loadAdminList();
      if (msg) msg.textContent = "تغییرات ذخیره شد.";
      showToast("عنوان ویرایش شد");
    } catch (error) {
      if (msg) {
        msg.textContent = error.message || "ذخیره ناموفق بود.";
        msg.classList.add("is-error");
      }
    } finally {
      if (submit) {
        submit.disabled = false;
        if (submit.dataset.label) submit.textContent = submit.dataset.label;
      }
    }
  });

  document.addEventListener("reset", (event) => {
    const form = event.target.closest("[data-admin-form]");
    if (!form) return;
    window.setTimeout(() => {
      const heading = $("[data-admin-form-title]", form);
      if (heading) heading.textContent = "عنوان تازه";
      const msg = $("[data-admin-msg]", form);
      if (msg) {
        msg.textContent = "";
        msg.classList.remove("is-error");
      }
    }, 0);
  });

  /* ---------- PWA ---------- */
  function registerServiceWorker() {
    const pwa = CONFIG.pwa || {};
    if (!pwa.enabled || !FEATURES.pwa) return;
    if (!("serviceWorker" in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;

    const start = () =>
      navigator.serviceWorker.register("./sw.js").catch(() => {
        /* ثبت نشدن سرویس‌ورکر نباید تجربه را بشکند */
      });

    /* boot ممکن است بعد از رویداد load اجرا شود؛ در آن صورت مستقیم ثبت کن */
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
  }

  /* ---------- شروع ---------- */
  async function boot() {
    applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    renderFooterApp();
    renderAccount();
    updateFavCount();
    setupSearch();

    try {
      const persianYear = new Intl.DateTimeFormat("fa-IR", { year: "numeric" }).format(new Date());
      const footerYear = $("#footer-year");
      if (footerYear) footerYear.textContent = persianYear;
    } catch (error) {
      /* نادیده بگیر */
    }

    /* اولین رندر با دادهٔ همراه سایت، بدون انتظار برای شبکه */
    if (!location.hash) {
      location.replace("#/");
    } else {
      router();
    }

    let needsRender = false;
    try {
      await API.init();
      if (await loadRemoteTitles()) needsRender = true;
      if (!needsRender && API && API.hasCatalog && API.hasCatalog()) {
        if (await loadStaticCatalog()) {
          needsRender = true;
        } else {
          /* اگر بارگذاری اول نیمه‌کاره ماند (مثلاً CDN تازه در حال انتشار است)
             یک بار دیگر با تأخیر امتحان کن و صفحه را دوباره بساز */
          window.setTimeout(async () => {
            if (await loadStaticCatalog()) router();
          }, 3000);
        }
      }
      const session = await API.me();
      if (session && session.user) {
        await applySession(session.user);
        needsRender = true;
      }
    } catch (error) {
      /* سایت در حالت آفلاین/نمایشی هم باید کار کند */
    }

    if (needsRender) router();

    registerServiceWorker();
  }

  function initPromoSticker(){const sticker=$("#promo-sticker");if(!sticker)return;try{if(sessionStorage.getItem("openmovie:promo-dismissed")==="1"){sticker.remove();return;}}catch(error){}const close=$(".promo-sticker__close",sticker);if(close)close.addEventListener("click",(event)=>{event.preventDefault();event.stopPropagation();sticker.remove();try{sessionStorage.setItem("openmovie:promo-dismissed","1");}catch(error){}});} initPromoSticker(); boot(); })();
