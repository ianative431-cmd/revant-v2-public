// Cache a static, account-free reader. Never persist navigation responses or Next.js data.
const SHELL = "revant-store-v4";
const ENTRY = "/offline/index.html";
const FILES = [ENTRY, "/offline/style.css", "/offline/app.js", "/offline/library.js", "/offline/region.js", "/offline/translations.js", "/fonts/dm-sans-latin.woff2"];

async function prepare() {
  const store = await caches.open(SHELL);
  await store.addAll(FILES.map(path => new Request(new URL(path,self.location.origin), {
    credentials: "omit", cache: "reload", redirect: "error",
  })));
}

self.addEventListener("install", event => {
  // An inability to save data (quota/private mode) must not disable push.
  event.waitUntil(prepare().catch(() => {}).then(() => self.skipWaiting()));
});
// Retry an interrupted installation once connectivity returns.
self.addEventListener("message", event => {
  if (event.data !== "check-reader" || event.origin !== self.location.origin) return;
  event.waitUntil(readFile(ENTRY).then(page => page ? undefined : prepare()).catch(() => {}));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.allSettled(keys.filter(key => key.startsWith("revant-shell-") ||
        key === "revant-public-catalogue-v1" || (key.startsWith("revant-store-") && key !== SHELL))
        .map(key => caches.delete(key)));
    } finally {
      await self.clients.claim();
    }
  })());
});

function storefront(url) {
  if (!["/", "/panier", "/favoris", "/categories"].includes(url.pathname) &&
      !/^\/produit\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(url.pathname)) return false;
  // Exclude callbacks and token-bearing URLs, even when landing on the public root.
  const allowed = ["source", "vue", "categorie", "q", "min", "max", "stock", "tri"];
  return [...url.searchParams.keys()].every(key => allowed.includes(key));
}

async function readFile(path) {
  try {
    return await (await caches.open(SHELL)).match(path);
  } catch { return undefined; }
}

async function navigate(request) {
  if (self.navigator.onLine === false) {
    const page = await readFile(ENTRY);
    if (page) return page;
  }
  try {
    return await fetch(request);
  } catch (error) {
    const page = await readFile(ENTRY);
    if (page) return page;
    throw error;
  }
}

self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET" || request.headers.has("authorization") ||
      request.headers.has("rsc") || request.headers.has("next-action")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.search && FILES.includes(url.pathname)) {
    event.respondWith(readFile(url.pathname).then(file => file || fetch(request)));
  } else if (request.mode === "navigate" && storefront(url)) {
    event.respondWith(navigate(request));
  }
});

function safeNotificationTarget(value) {
  try { const url = new URL(value || "/", self.location.origin); return url.origin === self.location.origin ? url.href : self.location.origin + "/compte/notifications"; }
  catch { return self.location.origin + "/compte/notifications"; }
}
self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let payload = {};
    try { payload = event.data ? event.data.json() : {}; }
    catch { payload = { title: "Revant", body: event.data ? event.data.text() : "" }; }
    const options = {
      body: typeof payload.body === "string" ? payload.body.slice(0, 240) : "",
      ...(typeof payload.icon === "string" ? { icon: payload.icon } : {}),
      ...(typeof payload.badge === "string" ? { badge: payload.badge } : {}),
      tag: typeof payload.tag === "string" ? payload.tag.slice(0, 100) : "revant-notification",
      data: { url: safeNotificationTarget(payload.data && payload.data.url), notificationId: payload.data && payload.data.notificationId || "" },
      silent: payload.silent === true,
      ...(!payload.silent ? {vibrate: [120, 60, 120]} : {}),
      renotify: false
    };
    if (typeof payload.image === "string" && /^https:\/\//i.test(payload.image)) options.image = payload.image;
    if (Array.isArray(payload.actions)) options.actions = payload.actions.slice(0, 2).filter(item => item && typeof item.action === "string" && typeof item.title === "string");
    await self.registration.showNotification(typeof payload.title === "string" ? payload.title.slice(0, 90) : "Revant", options);
    if (payload.data?.test === true && options.data.notificationId) {
      // Keep just the most recent test reference, never its text or push subscription.
      // This also runs when no Revant window is open. Cache failure must not interrupt delivery.
      try {
        const cache = await caches.open("revant-private-notifications-v1");
        const key = new URL("/__revant_local_push_test__", self.location.origin);
        await cache.put(key.href, Response.json({ id: options.data.notificationId, at: Date.now() }));
      } catch { /* Private mode or full storage. */ }
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        client.postMessage({ type: "revant-test-shown", id: options.data.notificationId });
      }
    }
  })());
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = safeNotificationTarget(event.notification.data && event.notification.data.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        if ("navigate" in client) await client.navigate(target);
        return client.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
