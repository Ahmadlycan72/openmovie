/**
 * تست دودی API — سرور باید در حال اجرا باشد.
 * اجرا: npm run test:api
 * آدرس دلخواه: BASE_URL=http://localhost:4000 npm run test:api
 */

const BASE = (process.env.BASE_URL || "http://localhost:4000").replace(/\/+$/, "");
const results = [];

function check(name, condition, detail) {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function json(path, options = {}, cookie) {
  const response = await fetch(`${BASE}/api${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { response, data, cookie: extractCookie(response) };
}

async function raw(path) {
  const response = await fetch(`${BASE}${path}`);
  return { response, text: await response.text() };
}

function extractCookie(response) {
  const list = response.headers.getSetCookie
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie")].filter(Boolean);
  const session = list.find((value) => value.startsWith("om_session="));
  return session ? session.split(";")[0] : "";
}

async function main() {
  const health = await json("/health");
  check("health", health.response.ok && health.data.ok === true, `version=${health.data.version}`);

  const titles = await json("/titles?limit=3");
  const sample = (titles.data.items || [])[0] || {};
  check(
    "titles",
    titles.response.ok && Array.isArray(titles.data.items) && titles.data.total >= 100,
    `total=${titles.data.total}`
  );

  const search = await json(`/titles?q=${encodeURIComponent("شاوشنک")}&limit=3`);
  check("search", search.response.ok && search.data.total >= 1, `hits=${search.data.total}`);

  const detail = await json(`/titles/${encodeURIComponent(sample.id || "x")}`);
  check("title detail", detail.response.ok && detail.data.item.id === sample.id);

  const unauthorized = await json("/me/favorites");
  check("unauthorized favorites", unauthorized.response.status === 401, `status=${unauthorized.response.status}`);

  const email = `smoke_${Date.now()}@example.com`;
  const password = "secret123";
  const signup = await json("/auth/signup", {
    method: "POST",
    body: JSON.stringify({ name: "Smoke Test", email, password }),
  });
  const cookie = signup.cookie;
  const demoBlocked = signup.response.status === 403 && signup.data.code === "demo_mode";
  if (!demoBlocked) {
    check(
      "signup",
      signup.response.status === 201 && signup.data.user && signup.data.user.email === email && cookie,
      `plan=${signup.data.user && signup.data.user.plan}`
    );

    const me = await json("/auth/me", {}, cookie);
    check("session me", me.response.ok && me.data.user && me.data.user.email === email);

    const ids = (titles.data.items || []).slice(0, 2).map((item) => item.id);
    const favoritesPut = await json(
      "/me/favorites",
      { method: "PUT", body: JSON.stringify({ ids: [...ids, "not-real"] }) },
      cookie
    );
    check(
      "favorites put",
      favoritesPut.response.ok && favoritesPut.data.ids.length === ids.length,
      `ids=${favoritesPut.data.ids && favoritesPut.data.ids.length}`
    );

    const favoritesGet = await json("/me/favorites", {}, cookie);
    check("favorites get", favoritesGet.response.ok && favoritesGet.data.ids.includes(ids[0]));

    const progressPut = await json(
      `/me/progress/${encodeURIComponent(ids[0])}`,
      { method: "PUT", body: JSON.stringify({ position: 1200, duration: 8880 }) },
      cookie
    );
    check("progress put", progressPut.response.ok && progressPut.data.position === 1200);

    const progressGet = await json("/me/progress", {}, cookie);
    const saved = (progressGet.data.items || []).find((entry) => entry.titleId === ids[0]);
    check("progress get", progressGet.response.ok && saved && saved.position === 1200);

    const duplicate = await json("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name: "Smoke Test", email, password }),
    });
    check("duplicate signup rejected", duplicate.response.status === 409, `status=${duplicate.response.status}`);

    const badLogin = await json("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password: "wrong-password" }),
    });
    check("bad login rejected", badLogin.response.status === 401, `status=${badLogin.response.status}`);

    const logout = await json("/auth/logout", { method: "POST" }, cookie);
    check("logout", logout.response.ok && logout.data.ok === true);

    const meAfter = await json("/auth/me", {}, cookie);
    check("session destroyed", meAfter.response.ok && meAfter.data.user === null);
  } else {
    console.log("SKIP  signup flow — DEMO_MODE is on");
  }

  const admin = await json("/admin/titles");
  check("admin blocked for guest", admin.response.status === 401 || admin.response.status === 403, `status=${admin.response.status}`);

  const share = await raw(`/t/${encodeURIComponent(sample.id || "x")}`);
  check(
    "share page og",
    share.response.ok && share.text.includes('property="og:title"') && share.text.includes("og:image"),
    `status=${share.response.status}`
  );

  const sitemap = await raw("/sitemap.xml");
  check(
    "sitemap",
    sitemap.response.ok && sitemap.text.includes("<urlset") && sitemap.text.includes("/t/"),
    `bytes=${sitemap.text.length}`
  );

  for (const page of ["/terms", "/privacy", "/contact"]) {
    const legal = await raw(page);
    check(`legal ${page}`, legal.response.ok && legal.text.includes("<html"), `status=${legal.response.status}`);
  }

  const failed = results.filter((entry) => !entry.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Smoke test crashed:", error);
  process.exitCode = 1;
});
