// Notifications de l'appli (nouvelle réservation, message, rappel, alerte de demande…)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: 'Notification', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Notification', {
    body: d.body || '', icon: '/icon.svg', badge: '/icon.svg', tag: d.tag, renotify: Boolean(d.tag), data: { url: d.url || '/' },
    vibrate: [120, 60, 120],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.includes(url) && 'focus' in c) return c.focus();
    return clients.openWindow(url);
  }));
});
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
