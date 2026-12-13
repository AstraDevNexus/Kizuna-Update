/* Kizuna web push service worker. The Firebase settings arrive as URL parameters when the page registers it. */
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");

const q = new URL(self.location.href).searchParams;
firebase.initializeApp({ apiKey: q.get("apiKey"), authDomain: q.get("authDomain"), projectId: q.get("projectId"), messagingSenderId: q.get("messagingSenderId"), appId: q.get("appId") });
const messaging = firebase.messaging();

// Data-only messages: shown here when no Kizuna window is in the foreground. The same tag replaces an older notification for that chat.
messaging.onBackgroundMessage((payload) => {
  const d = payload.data || {};
  return self.registration.showNotification(d.title || "Kizuna", { body: d.body || "New message", tag: d.tag || undefined, renotify: !!d.tag, icon: "/favicon.png", badge: "/favicon.png", data: { path: d.path || "/" } });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.path) || "/";
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) { await c.focus(); c.postMessage({ type: "kizuna-open", path }); return; }
    }
    await clients.openWindow(path);
  })());
});
