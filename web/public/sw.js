// Notifications de l'appli (nouvelle réservation, message, rappel, alerte de demande…)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: 'Notification', body: e.data && e.data.text() }; }
  const resa = d.kind === 'resa';
  e.waitUntil(self.registration.showNotification(resa ? `🚘 ${d.title}` : (d.title || 'Notification'), {
    body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag, renotify: Boolean(d.tag), data: { url: d.url || '/' },
    // nouvelle course : vibration longue et reconnaissable, la notification reste affichée jusqu'à ce qu'on la touche
    vibrate: resa ? [500, 150, 500, 150, 500, 400, 900] : [120, 60, 120],
    requireInteraction: resa, silent: false,
  }).then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => list.forEach((c) => c.postMessage({ type: 'push', kind: d.kind })))));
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

// Hors connexion : l'appli s'ouvre même sans réseau (dernière version connue), les fichiers fixes se chargent instantanément.
const CACHE = 'hmz-v3';
const SHELL = ['/app', '/client', '/hotel'];
const SHELLS = ['/app', '/client', '/hotel'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return; // jamais de données en cache
  if (url.pathname.startsWith('/_next/static/') || /\.(woff2?|png|svg|ico)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })));
    return;
  }
  // espaces chauffeur, client et établissement : réseau d'abord, dernière version connue si pas de connexion
  const shell = SHELLS.find((p) => url.pathname === p || url.pathname.startsWith(`${p}/`));
  if (req.mode === 'navigate' && shell) {
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(shell, copy)); } return res; }).catch(() => caches.match(shell)));
  }
});
