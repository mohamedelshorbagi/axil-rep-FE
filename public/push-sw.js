// Service worker for web push only: shows the message the server sends and opens the inbox. It caches nothing.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  event.waitUntil(self.registration.showNotification(String(data.title || 'Notification'), { body: String(data.body || '') }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const inbox = new URL('notifications', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url === inbox);
      return open ? open.focus() : self.clients.openWindow(inbox);
    }),
  );
});
