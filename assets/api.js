/* ============================================================
   openmovie — لایهٔ دسترسی به داده
   یک قرارداد ثابت برای فرانت‌اند؛ اگر apiBase تنظیم شده باشد
   با بک‌اند واقعی صحبت می‌کند، وگرنه از حافظهٔ محلی استفاده می‌کند.
   ============================================================ */

(function () {
  "use strict";

  const CFG = window.OpenMovieConfig || {};
  const STORE = CFG.storage || {};
  const CONFIGURED_BASE = String(CFG.apiBase || "").replace(/\/+$/, "");

  /* اگر apiBase خالی باشد ولی سایت از طریق http(s) باز شده باشد،
     همان مبدأ را امتحان می‌کنیم. این حالت وقتی بک‌اند خودش
     فرانت‌اند را سرو می‌کند (SERVE_STATIC) بدون پیکربندی کار می‌کند
     و اگر /api/health پاسخ درست نداد، خودکار به حالت نمایشی برمی‌گردد. */
  const SAME_ORIGIN =
    CFG.autoSameOrigin !== false &&
    typeof location !== "undefined" &&
    /^https?:$/.test(location.protocol);

  const API_BASE = CONFIGURED_BASE || (SAME_ORIGIN ? location.origin : "");
  const API_ROOT = API_BASE ? `${API_BASE}/api` : "";

  const state = {
    mode: API_BASE ? "remote" : "local",
    degraded: false,
    ready: false,
    catalog: false,
    user: null,
  };

  /* کاتالوگ استاتیک (data/catalog) وقتی سروری در دسترس نیست */
  function staticCatalog() {
    const catalog = typeof window !== "undefined" ? window.OpenMovieCatalog : null;
    return state.catalog && catalog ? catalog : null;
  }

  /* ---------- کمک‌تابع‌های ذخیره‌سازی ---------- */
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (error) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* حالت خصوصی مرورگر */
    }
  }

  function readUsers() {
    const users = readJSON(STORE.mockUsers, []);
    return Array.isArray(users) ? users : [];
  }

  function writeUsers(users) {
    writeJSON(STORE.mockUsers, users);
  }

  function readSession() {
    return readJSON(STORE.mockSession, null);
  }

  function writeSession(session) {
    if (session) writeJSON(STORE.mockSession, session);
    else {
      try {
        localStorage.removeItem(STORE.mockSession);
      } catch (error) {
        /* نادیده بگیر */
      }
    }
  }

  /* ---------- هش نمایشی گذرواژه ----------
     این هش فقط برای جلوگیری از ذخیرهٔ متن خام در نسخهٔ نمایشی است
     و هیچ ارزش امنیتی واقعی ندارد. احراز هویت واقعی در بک‌اند
     با bcrypt/argon2 انجام می‌شود. */
  function weakHash(text) {
    let hash = 2166136261;
    const value = `openmovie:${String(text)}`;
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16);
  }

  function normEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function publicUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      plan: user.plan || "free",
      subPlan: user.subPlan || null,
      subUntil: user.subUntil || null,
      role: user.role || "user",
    };
  }

  function uid(prefix) {
    const random = Math.random().toString(36).slice(2, 10);
    return `${prefix}_${Date.now().toString(36)}${random}`;
  }

  function fail(message, code) {
    const error = new Error(message);
    error.code = code || "api_error";
    return error;
  }

  function validateCredentials({ name, email, password }, requireName) {
    if (requireName && String(name || "").trim().length < 2) {
      throw fail("نام باید حداقل ۲ حرف باشد.", "invalid_name");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normEmail(email))) {
      throw fail("ایمیل معتبر وارد کن.", "invalid_email");
    }
    if (String(password || "").length < 6) {
      throw fail("گذرواژه باید حداقل ۶ کاراکتر باشد.", "weak_password");
    }
  }

  /* ---------- درخواست به بک‌اند واقعی ---------- */
  async function request(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeout || 12000);
    try {
      const response = await fetch(`${API_ROOT}${path}`, {
        method: options.method || "GET",
        credentials: "include",
        headers: {
          Accept: "application/json",
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(options.headers || {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const text = await response.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch (error) {
          data = { message: text };
        }
      }

      if (!response.ok) {
        const message =
          (data && (data.message || data.error)) ||
          (response.status === 401
            ? "برای ادامه باید وارد حساب شوی."
            : "درخواست به سرور ناموفق بود.");
        const err = fail(message, `http_${response.status}`);
        err.status = response.status;
        throw err;
      }

      return data;
    } catch (error) {
      if (error.name === "AbortError") {
        throw fail("پاسخی از سرور دریافت نشد (زمان تمام شد).", "timeout");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- پیاده‌سازی محلی (نسخهٔ نمایشی) ---------- */
  const mock = {
    async titles(params = {}) {
      const catalog = staticCatalog();
      if (catalog) {
        return catalog.search(params || {});
      }
      const items = window.OpenMovieData || [];
      return { items, total: items.length };
    },

    async title(id) {
      const catalog = staticCatalog();
      if (catalog) {
        const found = await catalog.getTitle(id);
        if (found) return { item: found };
      }
      const item = (window.OpenMovieData || []).find((entry) => entry.id === id);
      if (!item) throw fail("این عنوان پیدا نشد.", "not_found");
      return { item };
    },

    async me() {
      const session = readSession();
      if (!session || !session.userId) return { user: null };
      const user = readUsers().find((entry) => entry.id === session.userId);
      if (!user) {
        writeSession(null);
        return { user: null };
      }
      return { user: publicUser(user) };
    },

    async signup({ name, email, password }) {
      validateCredentials({ name, email, password }, true);
      const users = readUsers();
      const mail = normEmail(email);
      if (users.some((entry) => entry.email === mail)) {
        throw fail("با این ایمیل قبلاً حساب ساخته شده است.", "email_taken");
      }
      const user = {
        id: uid("usr"),
        name: String(name).trim(),
        email: mail,
        passwordHash: weakHash(password),
        plan: "free",
        createdAt: new Date().toISOString(),
      };
      users.push(user);
      writeUsers(users);
      writeSession({ userId: user.id, createdAt: Date.now() });
      state.user = publicUser(user);
      return { user: state.user };
    },

    async login({ email, password }) {
      validateCredentials({ email, password }, false);
      const mail = normEmail(email);
      const user = readUsers().find((entry) => entry.email === mail);
      if (!user || user.passwordHash !== weakHash(password)) {
        throw fail("ایمیل یا گذرواژه درست نیست.", "bad_credentials");
      }
      writeSession({ userId: user.id, createdAt: Date.now() });
      state.user = publicUser(user);
      return { user: state.user };
    },

    async logout() {
      writeSession(null);
      state.user = null;
      return { ok: true };
    },

    /* خرید/تمدید اشتراک در حالت نمایشی (بدون پرداخت واقعی) */
    async subscribe(planId) {
      const months = planId === "1m" ? 1 : planId === "3m" ? 3 : 0;
      if (!months) throw fail("پلن اشتراک نامعتبر است.", "invalid_plan");
      const session = readSession();
      if (!session || !session.userId) {
        throw fail("برای خرید اشتراک باید وارد حساب شوی.", "auth_required");
      }
      const users = readUsers();
      const user = users.find((entry) => entry.id === session.userId);
      if (!user) throw fail("حساب کاربری پیدا نشد؛ دوباره وارد شو.", "auth_required");
      const now = Date.now();
      const currentUntil = Date.parse(user.subUntil || "");
      const base = !Number.isNaN(currentUntil) && currentUntil > now ? currentUntil : now;
      const until = new Date(base + months * 30 * 24 * 60 * 60 * 1000);
      user.plan = planId === "3m" ? "sub_3m" : "sub_1m";
      user.subPlan = planId;
      user.subUntil = until.toISOString();
      writeUsers(users);
      state.user = publicUser(user);
      return { user: state.user, plan: planId, until: user.subUntil };
    },

    favoritesKey() {
      const session = readSession();
      return session && session.userId ? `openmovie:mock:favorites:${session.userId}` : "";
    },

    async favorites() {
      const key = mock.favoritesKey();
      if (!key) return { ids: [] };
      const ids = readJSON(key, []);
      return { ids: Array.isArray(ids) ? ids : [] };
    },

    async saveFavorites(ids) {
      const key = mock.favoritesKey();
      if (!key) return { ids: [] };
      const clean = [...new Set((Array.isArray(ids) ? ids : []).filter(Boolean))];
      writeJSON(key, clean);
      return { ids: clean };
    },

    progressKey() {
      const session = readSession();
      return session && session.userId ? `openmovie:mock:progress:${session.userId}` : "";
    },

    async progress() {
      const key = mock.progressKey();
      if (!key) return { items: [] };
      const map = readJSON(key, {});
      const items = Object.keys(map)
        .map((titleId) => ({ titleId, ...map[titleId] }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return { items };
    },

    async saveProgress(titleId, position, duration) {
      const key = mock.progressKey();
      if (!key) return { ok: false };
      const map = readJSON(key, {});
      map[titleId] = {
        position: Number(position) || 0,
        duration: Number(duration) || 0,
        updatedAt: Date.now(),
      };
      writeJSON(key, map);
      return { ok: true };
    },
  };

  /* ---------- آداپتور عمومی ---------- */
  async function maybeRemote(fn, path, options, fallback) {
    if (state.mode !== "remote") return fallback();
    try {
      return await fn(path, options);
    } catch (error) {
      if (error.code === "http_401") throw error;
      /* اگر سرور در دسترس نبود، سایت نباید از کار بیفتد */
      state.degraded = true;
      state.mode = "local";
      return fallback();
    }
  }

  const API = {
    get mode() {
      return state.mode;
    },
    get degraded() {
      return state.degraded;
    },
    get ready() {
      return state.ready;
    },
    get currentUser() {
      return state.user;
    },

    isRemote() {
      return state.mode === "remote";
    },

    /* آیا کاتالوگ استاتیک (data/catalog) در دسترس است؟ */
    hasCatalog() {
      return Boolean(state.catalog && window.OpenMovieCatalog && window.OpenMovieCatalog.available);
    },

    async init() {
      if (state.ready) return API.status();
      if (state.mode === "remote") {
        try {
          const health = await request("/health", { timeout: 4000 });
          /* پاسخ ۲۰۰ ولی غیر-API (مثلاً فایل index.html) کافی نیست */
          if (!health || health.ok !== true) throw fail("پاسخ سلامت نامعتبر بود.", "bad_health");
        } catch (error) {
          state.mode = "local";
          state.degraded = true;
        }
      }
      if (state.mode === "local" && window.OpenMovieCatalog) {
        try {
          await window.OpenMovieCatalog.init();
          state.catalog = true;
        } catch (error) {
          state.catalog = false;
        }
      }
      state.ready = true;
      return API.status();
    },

    status() {
      return {
        mode: state.mode,
        degraded: state.degraded,
        catalog: Boolean(state.catalog),
        apiBase: API_BASE,
        mediaBase: CFG.mediaBase || "",
        version: CFG.appVersion,
      };
    },

    async me() {
      if (state.mode === "remote") {
        try {
          const data = await request("/auth/me");
          state.user = data && data.user ? data.user : null;
          return { user: state.user };
        } catch (error) {
          if (error.code === "http_401") {
            state.user = null;
            return { user: null };
          }
          state.mode = "local";
          state.degraded = true;
        }
      }
      const data = await mock.me();
      state.user = data.user;
      return data;
    },

    async signup(payload) {
      if (state.mode === "remote") {
        const data = await request("/auth/signup", { method: "POST", body: payload });
        state.user = data.user || null;
        return data;
      }
      return mock.signup(payload);
    },

    async login(payload) {
      if (state.mode === "remote") {
        const data = await request("/auth/login", { method: "POST", body: payload });
        state.user = data.user || null;
        return data;
      }
      return mock.login(payload);
    },

    async logout() {
      let result = { ok: true };
      if (state.mode === "remote") {
        try {
          result = await request("/auth/logout", { method: "POST" });
        } catch (error) {
          result = { ok: false };
        }
      } else {
        result = await mock.logout();
      }
      state.user = null;
      return result;
    },

    /* خرید اشتراک: در حالت سرور از /me/subscription و در حالت محلی از حافظهٔ مرورگر */
    async subscribe(planId) {
      if (planId !== "1m" && planId !== "3m") {
        throw fail("پلن اشتراک نامعتبر است.", "invalid_plan");
      }
      if (state.mode === "remote") {
        const data = await request("/me/subscription", { method: "POST", body: { plan: planId } });
        if (data && data.user) state.user = data.user;
        return data;
      }
      return mock.subscribe(planId);
    },

    async titles(params = {}) {
      const query = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") query.set(key, value);
      });
      const qs = query.toString();
      return maybeRemote(
        (path) => request(path),
        qs ? `/titles?${qs}` : "/titles?limit=200",
        { timeout: 12000 },
        () => mock.titles(params)
      );
    },

    async title(id) {
      return maybeRemote(
        (path) => request(path),
        `/titles/${encodeURIComponent(id)}`,
        { timeout: 9000 },
        () => mock.title(id)
      );
    },

    async favorites() {
      if (state.mode === "remote") {
        try {
          return await request("/me/favorites");
        } catch (error) {
          if (error.code === "http_401") return { ids: [] };
          state.mode = "local";
          state.degraded = true;
        }
      }
      return mock.favorites();
    },

    async saveFavorites(ids) {
      if (state.mode === "remote") {
        try {
          return await request("/me/favorites", { method: "PUT", body: { ids } });
        } catch (error) {
          if (error.code === "http_401") throw error;
          state.mode = "local";
          state.degraded = true;
        }
      }
      return mock.saveFavorites(ids);
    },

    async progress() {
      if (state.mode === "remote") {
        try {
          return await request("/me/progress");
        } catch (error) {
          if (error.code === "http_401") return { items: [] };
          state.mode = "local";
          state.degraded = true;
        }
      }
      return mock.progress();
    },

    async saveProgress(titleId, position, duration) {
      if (state.mode === "remote") {
        try {
          return await request(`/me/progress/${encodeURIComponent(titleId)}`, {
            method: "PUT",
            body: { position, duration },
          });
        } catch (error) {
          if (error.code === "http_401") return { ok: false };
          state.mode = "local";
          state.degraded = true;
        }
      }
      return mock.saveProgress(titleId, position, duration);
    },

    /* ---------- مدیریت محتوا (فقط مدیر، فقط با سرور) ---------- */
    async adminList(query = "") {
      if (state.mode !== "remote") {
        throw fail("پنل مدیریت فقط در حالت متصل به سرور فعال است.", "admin_requires_remote");
      }
      const qs = query ? `?limit=200&q=${encodeURIComponent(query)}` : "?limit=200";
      return request(`/admin/titles${qs}`, { timeout: 20000 });
    },

    async adminSave(payload) {
      if (state.mode !== "remote") {
        throw fail("پنل مدیریت فقط در حالت متصل به سرور فعال است.", "admin_requires_remote");
      }
      return request("/admin/titles", { method: "POST", body: payload, timeout: 15000 });
    },

    async adminPreview(url) {
      if (state.mode !== "remote") {
        throw fail("پنل مدیریت فقط در حالت متصل به سرور فعال است.", "admin_requires_remote");
      }
      return request("/admin/preview", { method: "POST", body: { url }, timeout: 12000 });
    },

    async adminBulkLinks(text) {
      if (state.mode !== "remote") {
        throw fail("پنل مدیریت فقط در حالت متصل به سرور فعال است.", "admin_requires_remote");
      }
      return request("/admin/links", { method: "POST", body: { text }, timeout: 40000 });
    },

    async adminMedia(id, links) {
      if (state.mode !== "remote") {
        throw fail("پنل مدیریت فقط در حالت متصل به سرور فعال است.", "admin_requires_remote");
      }
      return request("/admin/media", { method: "POST", body: { id, links }, timeout: 20000 });
    },

    async adminEpisodes(id, season, links) {
      if (state.mode !== "remote") {
        throw fail("پنل مدیریت فقط در حالت متصل به سرور فعال است.", "admin_requires_remote");
      }
      return request("/admin/episodes", { method: "POST", body: { id, season, links }, timeout: 20000 });
    },

    async adminDelete(id) {
      if (state.mode !== "remote") {
        throw fail("پنل مدیریت فقط در حالت متصل به سرور فعال است.", "admin_requires_remote");
      }
      return request(`/admin/titles/${encodeURIComponent(id)}`, { method: "DELETE", timeout: 9000 });
    },
  };

  window.OpenMovieAPI = API;
})();
