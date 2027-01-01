// Shows alerts while Restobar is closed. It stores nothing, so the page is always the newest version.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* an empty alert still has to be shown */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Restobar', { body: m.body || 'Something new for you', tag: m.id, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [200, 100, 200] }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (open) await open.focus(); else await self.clients.openWindow('./');
  })());
});
