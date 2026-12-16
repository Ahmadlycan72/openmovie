/* ============================================================
   openmovie — کاتالوگ استاتیک (نسخهٔ GitHub Pages)
   وقتی سروری در کار نیست، فهرست و جزئیات عنوان‌ها از فایل‌های
   JSON تکه‌تکه‌شده در data/catalog/ خوانده می‌شود:
     manifest.json   ← نقشهٔ تکه‌ها و شمارش‌ها
     index-XX.json   ← فهرست سبک برای جستجو/فیلتر/مرتب‌سازی
     titles-XXX.json ← جزئیات کامل هر عنوان (فقط وقتی لازم شد)
     home.json       ← عنوان‌های ویژهٔ صفحهٔ اصلی
   ============================================================ */

(function () {
  "use strict";

  const BASE = "data/catalog/";
  const DEMO = Array.isArray(window.OpenMovieData) ? window.OpenMovieData : [];
  const FALLBACK_COLORS = ["#334155", "#0a0f1a"];
  const MAX_LIMIT = 200;
  const CONCURRENCY = 4;

  const state = {
    manifest: null,
    rows: null,
    byId: null,
    extras: null,
    home: null,
    loading: null,
    chunkCache: new Map(),
    chunkPending: new Map(),
  };

  function absUrl(name) {
    return new URL(BASE + name, document.baseURI).href;
  }

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* یک درخواست با دو بار تلاش دوباره؛ اگر CDN هنگام انتشار هنوز نسخهٔ
     قدیمی را داشته باشد، بار دوم با reload گرفته می‌شود */
  async function fetchJson(name, attempts = 3) {
    let lastError = null;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const response = await fetch(absUrl(name), {
          headers: { Accept: "application/json" },
          cache: attempt ? "reload" : "default",
        });
        if (!response.ok) {
          throw new Error(`catalog: ${name} → HTTP ${response.status}`);
        }
        return await response.json();
      } catch (error) {
        lastError = error;
        if (attempt < attempts - 1) await wait(400 * (attempt + 1));
      }
    }
    throw lastError || new Error(`catalog: ${name} ناموفق بود`);
  }

  /* ---------- نرمال‌سازی متن برای جستجو (هم‌سان با app.js) ---------- */
  const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

  function normalize(value = "") {
    return String(value)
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
  }

  /* ---------- تحمل غلط تایپی: فاصلهٔ ویرایشی (Levenshtein) با قطع زودهنگام ---------- */
  function editDistance(a, b, max) {
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    let prev = new Array(lb + 1);
    let curr = new Array(lb + 1);
    for (let j = 0; j <= lb; j += 1) prev[j] = j;
    for (let i = 1; i <= la; i += 1) {
      curr[0] = i;
      let rowMin = curr[0];
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j += 1) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      const swap = prev;
      prev = curr;
      curr = swap;
    }
    return prev[lb];
  }

  function maxEditsFor(word) {
    if (word.length >= 7) return 2;
    if (word.length >= 4) return 1;
    return 0;
  }

  function fuzzyTokenMatch(word, tokens) {
    const max = maxEditsFor(word);
    let best = max + 1;
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (token === word || token.startsWith(word)) return 0;
      if (max > 0) {
        if (Math.abs(token.length - word.length) > max) continue;
        const d = editDistance(word, token, max);
        if (d < best) best = d;
      }
    }
    return best <= max ? best : -1;
  }

  function tokensOf(item) {
    if (!item._tokens) {
      Object.defineProperty(item, "_tokens", {
        value: haystackOf(item).split(" ").filter(Boolean),
        enumerable: false,
        configurable: true,
        writable: true,
      });
    }
    return item._tokens;
  }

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
      copy.sort((a, b) => String(a.title).localeCompare(String(b.title), "fa"));
    } else {
      copy.sort((a, b) => weightedRating(b) - weightedRating(a) || b.year - a.year);
    }
    return copy;
  }

  /* مسیر پوسترهای سرور (/api/poster/...) روی هاست استاتیک وجود ندارد؛
     همان هنر گرافیکی داخلی سایت نمایش داده می‌شود. */
  function staticPoster(value) {
    const poster = String(value || "");
    if (!poster) return "";
    if (poster.startsWith("/api/")) return "";
    if (/^https?:\/\//i.test(poster) || poster.startsWith("data:")) return poster;
    return poster;
  }

  function decodeRow(row, chunkIndex) {
    return {
      id: row[0],
      type: row[1],
      title: row[2],
      original: row[3] || "",
      year: Number(row[4]) || 0,
      rating: Number(row[5]) || 0,
      votes: Number(row[6]) || 0,
      genres: Array.isArray(row[7]) ? row[7] : [],
      colors: Array.isArray(row[8]) && row[8].length >= 2 ? row[8] : FALLBACK_COLORS.slice(),
      poster: staticPoster(row[9]),
      featured: Boolean(row[10]),
      magnet: row[11] || "",
      director: row[12] || "",
      cast: Array.isArray(row[13]) ? row[13] : [],
      upcoming: Boolean(row[14]),
      _chunk: chunkIndex != null ? chunkIndex : Number(row[15]),
    };
  }

  function haystackOf(item) {
    if (!item._hay) {
      Object.defineProperty(item, "_hay", {
        value: normalize(
          [
            item.title,
            item.original,
            item.director,
            ...(item.cast || []),
            ...(item.genres || []),
          ].join(" ")
        ),
        enumerable: false,
        configurable: true,
        writable: true,
      });
    }
    return item._hay;
  }

  function fileName(part, index) {
    return `${part.prefix}${String(index).padStart(part.width, "0")}.json`;
  }

  async function init() {
    if (state.manifest) return state.manifest;
    const manifest = await fetchJson("manifest.json");
    if (!manifest || !manifest.total || !manifest.index || !manifest.titles) {
      throw new Error("catalog: manifest نامعتبر است");
    }
    state.manifest = manifest;
    return manifest;
  }

  async function loadIndexChunks(manifest) {
    const { count, prefix, width } = manifest.index;
    const parts = [];
    for (let i = 0; i < count; i += 1) {
      parts.push(`${prefix}${String(i).padStart(width, "0")}.json`);
    }

    const batches = [];
    let cursor = 0;
    const worker = async () => {
      while (cursor < parts.length) {
        const name = parts[cursor];
        cursor += 1;
        const data = await fetchJson(name);
        batches.push({ name, data });
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, parts.length) }, worker));

    const rows = [];
    for (const batch of batches) {
      const data = batch.data || {};
      const list = Array.isArray(data.rows) ? data.rows : [];
      for (const raw of list) rows.push(decodeRow(raw));
    }
    return rows;
  }

  function loadAll() {
    if (state.rows) return Promise.resolve(state.rows);
    if (state.loading) return state.loading;

    state.loading = (async () => {
      const manifest = await init();
      const rows = await loadIndexChunks(manifest);

      /* عنوان‌های دموی data.js که در دیتابیس نیستند (با همان شناسه یا همان نام)
         به کاتالوگ اضافه می‌شوند؛ مثلاً «سینتل» که دکمهٔ تورنت را نمایش می‌دهد */
      const titles = new Set();
      for (const item of rows) {
        if (item.title) titles.add(normalize(item.title));
        if (item.original) titles.add(normalize(item.original));
      }

      const extras = [];
      const seen = new Set(rows.map((item) => item.id));
      for (const demo of DEMO) {
        if (!demo || !demo.id || seen.has(demo.id)) continue;
        if (titles.has(normalize(demo.title))) continue;
        if (demo.original && titles.has(normalize(demo.original))) continue;
        const copy = Object.assign({}, demo, {
          genres: Array.isArray(demo.genres) ? demo.genres : [],
          cast: Array.isArray(demo.cast) ? demo.cast : [],
          colors:
            Array.isArray(demo.colors) && demo.colors.length >= 2
              ? demo.colors
              : FALLBACK_COLORS.slice(),
          votes: Number(demo.votes) || 0,
          _chunk: -1,
        });
        extras.push(copy);
        rows.push(copy);
      }

      const byId = new Map();
      for (const item of rows) byId.set(item.id, item);

      state.extras = extras;
      state.byId = byId;
      state.rows = rows;
      return rows;
    })();

    state.loading.catch(() => {
      state.loading = null;
    });
    return state.loading;
  }

  async function loadChunk(manifest, index) {
    if (state.chunkCache.has(index)) return state.chunkCache.get(index);
    if (state.chunkPending.has(index)) return state.chunkPending.get(index);

    const name = fileName(manifest.titles, index);
    const promise = (async () => {
      const list = await fetchJson(name);
      const map = new Map();
      for (const item of Array.isArray(list) ? list : []) {
        if (!item || !item.id) continue;
        map.set(item.id, Object.assign({}, item, { _chunk: index }));
      }
      state.chunkCache.set(index, map);
      state.chunkPending.delete(index);
      return map;
    })();
    state.chunkPending.set(index, promise);
    try {
      return await promise;
    } catch (error) {
      state.chunkPending.delete(index);
      throw error;
    }
  }

  async function getTitle(id) {
    if (!id) return null;
    await loadAll();
    const summary = state.byId.get(id);
    if (!summary) return null;
    if (summary._chunk < 0) return summary; // عنوان‌های دموی data.js کامل هستند

    try {
      const map = await loadChunk(state.manifest, summary._chunk);
      const full = map.get(id);
      if (!full) return summary;
      return Object.assign({}, summary, full, {
        poster: staticPoster(full.poster),
        _chunk: summary._chunk,
      });
    } catch (error) {
      return Object.assign(
        {
          synopsis: "",
          director: "",
          cast: [],
          country: "",
          language: "",
          votes: 0,
          magnet: "",
        },
        summary
      );
    }
  }

  async function search(params = {}) {
    const rows = await loadAll();

    const requestedType = String(params.type || "");
    const type = requestedType === "movie" || requestedType === "series" ? requestedType : "";
    const limit = Math.min(Math.max(Number(params.limit) || 200, 1), MAX_LIMIT);
    const offset = Math.max(Number(params.offset) || 0, 0);

    if (requestedType && !type) {
      return { items: [], total: 0, limit, offset };
    }

    let list = rows;
    if (type) list = list.filter((item) => item.type === type);
    if (params.genre) {
      const genre = String(params.genre);
      list = list.filter((item) => (item.genres || []).includes(genre));
    }
    if (params.playable) {
      list = list.filter((item) => Boolean(item.magnet));
    }
    if (params.q) {
      const words = normalize(params.q).split(" ").filter(Boolean);
      if (words.length) {
        /* ۱) تطبیق دقیق (زیررشته در همهٔ کلمات) */
        let matched = list.filter((item) => {
          const hay = haystackOf(item);
          return words.every((word) => hay.includes(word));
        });
        /* ۲) اگر چیزی پیدا نشد، با تحمل غلط تایپی امتحان کن */
        if (!matched.length) {
          matched = list.filter((item) => {
            const tokens = tokensOf(item);
            return words.every((word) => fuzzyTokenMatch(word, tokens) >= 0);
          });
        }
        list = matched;
      }
    }

    list = sortItems(list, params.sort);
    const total = list.length;
    return { items: list.slice(offset, offset + limit), total, limit, offset };
  }

  async function home() {
    if (state.home) return state.home;
    const manifest = await init();
    const name = manifest.home || "home.json";
    const data = await fetchJson(name);
    state.home = {
      featured: Array.isArray(data && data.featured) ? data.featured : [],
    };
    return state.home;
  }

  window.OpenMovieCatalog = {
    init,
    loadAll,
    search,
    getTitle,
    home,
    get available() {
      return Boolean(state.manifest);
    },
    get total() {
      return state.rows ? state.rows.length : 0;
    },
  };
})();
