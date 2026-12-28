// Shows notifications and opens the right page. It stores nothing, so the app is always the latest version.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* still show something: phones require it */ }
  e.waitUntil(self.registration.showNotification(n.title || "Site Money", { body: n.body || "Something needs you.", tag: n.tag, renotify: !!n.tag, icon: "/icon-192.png", data: { url: n.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true }))[0];
    if (!open) return self.clients.openWindow(url.href);
    await open.focus().catch(() => {});
    try { return await open.navigate(url.href); } catch { return self.clients.openWindow(url.href); }
  })());
});
