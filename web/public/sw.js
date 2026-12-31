// Notifications and a public offline entry form. Authenticated HTML and API responses are never cached.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try {
    n = e.data.json();
  } catch {
    /* still show something: phones require it */
  }
  e.waitUntil(
    self.registration.showNotification(n.title || "Site Money", {
      body: n.body || "Something needs you.",
      tag: n.tag,
      renotify: !!n.tag,
      icon: "/icon-192.png",
      data: { url: n.url || "/" },
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))[0];
      if (!open) return self.clients.openWindow(url.href);
      await open.focus().catch(() => {});
      try {
        return await open.navigate(url.href);
      } catch {
        return self.clients.openWindow(url.href);
      }
    })(),
  );
});

const fieldCache = "site-money-field-v1";
self.addEventListener("message", (e) => {
  if (e.data !== "prepare-field") return;
  e.waitUntil(
    (async () => {
      try {
        const page = await fetch("/field", { credentials: "omit", cache: "no-store" });
        if (!page.ok || page.redirected) throw Error();
        const html = await page.clone().text();
        const assets = Array.from(
          new Set(
            [...html.matchAll(/(?:href|src)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&")),
          ),
        );
        if (!assets.some((x) => x.includes(".js"))) throw Error();
        const cache = await caches.open(fieldCache);
        await cache.addAll(assets);
        await cache.put("/field", page);
        e.ports[0].postMessage(true);
      } catch {
        e.ports[0].postMessage(false);
      }
    })(),
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (req.mode === "navigate")
    e.respondWith(
      fetch(req).catch(async () => (await caches.open(fieldCache)).match("/field").then((r) => r || Response.error())),
    );
  else if (url.pathname.startsWith("/_next/static/"))
    e.respondWith((async () => (await (await caches.open(fieldCache)).match(req)) || fetch(req))());
});
