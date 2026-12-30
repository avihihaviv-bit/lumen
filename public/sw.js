/* Opens the notebooks without internet. Everything else goes to the network as usual. */
const SHELL = "lumen-shell-" + (new URL(self.location.href).searchParams.get("v") || "0");
const FILES = "lumen-files";
const MAX_FILES = 200;
/** With very slow internet, a notebook opens from the device after this long. */
const SLOW_MS = 12000;

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      const page = await fetch("/offline", { cache: "no-store" });
      if (!page.ok || page.redirected) throw new Error("offline page not available");
      const html = await page.clone().text();
      const assets = [...new Set([...html.matchAll(/static\/(?:chunks|css)\/[^"'\\\s?]+/g)].map((m) => "/_next/" + m[0]))];
      const fonts = new Set();
      await Promise.all(
        assets.map(async (u) => {
          const r = await fetch(u);
          if (!r.ok) throw new Error(u);
          if (u.endsWith(".css")) for (const m of (await r.clone().text()).matchAll(/url\(["']?(\/_next\/static\/media\/[^"')]+\.woff2)/g)) fonts.add(m[1]);
          await cache.put(u, r);
        }),
      );
      await Promise.all([...fonts].slice(0, 12).map((u) => cache.add(u).catch(() => {})));
      // Last, so the page is there only together with everything it needs.
      await cache.put("/offline", page);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("lumen-shell-") && k !== SHELL) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

async function openPage(req, url) {
  const ready = await caches.match("/offline");
  if (url.pathname === "/offline") return ready || fetch(req);
  if (!ready) return fetch(req);
  const inNotebooks = /^\/notebooks(\/|$)/.test(url.pathname);
  let timer;
  try {
    const net = fetch(req);
    if (!inNotebooks) return await net;
    return await Promise.race([net, new Promise((_, no) => (timer = setTimeout(() => no(new Error("slow")), SLOW_MS)))]);
  } catch {
    const to = new URL("/offline", url.origin);
    const id = /^\/notebooks\/([0-9a-f-]{36})$/i.exec(url.pathname);
    if (id) to.searchParams.set("nb", id[1]);
    if (id && url.searchParams.get("p")) to.searchParams.set("p", url.searchParams.get("p"));
    return Response.redirect(to.href, 302);
  } finally {
    clearTimeout(timer);
  }
}

async function cacheFirst(req, name) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.status === 200) {
    const copy = r.clone();
    caches
      .open(name)
      .then(async (c) => {
        await c.put(req, copy);
        if (name === FILES) for (const k of (await c.keys()).slice(0, -MAX_FILES)) await c.delete(k);
      })
      .catch(() => {});
  }
  return r;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    if (/^\/(api|notebook-files|lessons|_next)\//.test(url.pathname) || req.destination !== "document") return;
    e.respondWith(openPage(req, url));
  } else if (url.pathname.startsWith("/_next/static/")) e.respondWith(cacheFirst(req, SHELL));
  // Pictures on the notebook pages. A file id never changes content.
  else if (url.pathname.startsWith("/notebook-files/") && req.destination === "image") e.respondWith(cacheFirst(req, FILES));
});
