// Shows pushes where the browser does not show declarative ones by itself.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let notice = {};
  try {
    notice = event.data.json().notification;
  } catch {
    // Safari requires every push to show something, so fall through to defaults.
  }
  event.waitUntil(
    self.registration.showNotification(notice.title ?? "Hakuvahti", {
      body: notice.body ?? "Open the app to see what is new.",
      tag: notice.tag,
      icon: "/icon-192.png",
      data: { url: notice.navigate ?? "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      open.postMessage({ open: url });
    })(),
  );
});
