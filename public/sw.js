// RepUp service worker: reminders, and a friendly page when offline.
// It never stores pages with someone's data.
const CACHE = "repup-offline-1";
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(new Request("/offline", { cache: "reload" }))).catch(() => undefined).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(async () => (await caches.match("/offline")) ?? Response.error()));
});
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* not ours */ }
  const lang = data.lang === "he" ? "he" : "en";
  event.waitUntil(self.registration.showNotification(String(data.title || "RepUp"), {
    body: String(data.body || ""), tag: String(data.tag || "repup"), lang, dir: lang === "he" ? "rtl" : "ltr",
    icon: "/icon-192.png", badge: "/icon-maskable-192.png", data: { url: String(data.url || "/today") },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let target;
  try { target = new URL(event.notification.data?.url || "/today", self.location.origin); } catch { target = new URL("/today", self.location.origin); }
  if (target.origin !== self.location.origin) target = new URL("/today", self.location.origin);
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const open = list[0];
    return open ? open.focus().then((c) => c.navigate(target.href)).catch(() => self.clients.openWindow(target.href)) : self.clients.openWindow(target.href);
  }));
});
