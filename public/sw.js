// Les alertes doivent fonctionner même si le catalogue ou les médias sont indisponibles.
self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.allSettled(keys
      .filter(key => key.startsWith("revant-shell-") || key === "revant-public-catalogue-v1")
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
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
