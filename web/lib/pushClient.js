'use client';
// Active les notifications sur ce téléphone (sur iPhone : l'appli doit être ajoutée à l'écran d'accueil).
const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function subscribeAndSave(booking) {
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const { publicKey } = await fetch('/api/push').then((r) => r.json());
  if (!publicKey) return { error: 'server' };
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) });
  const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON(), booking }) });
  if (r.ok) return { ok: true };
  const j = await r.json().catch(() => ({}));
  return { error: r.status === 401 ? 'login' : 'server', msg: j.error };
}

export async function enablePush(booking) {
  if (!pushSupported()) return { error: 'ios' };
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return { error: perm === 'denied' ? 'denied' : 'refused' };
    return await subscribeAndSave(booking);
  } catch (e) { return { error: 'server', msg: e?.message }; }
}

// À l'ouverture : si l'autorisation est déjà donnée, on (ré)enregistre ce téléphone côté serveur.
export async function syncPush(booking) {
  if (!pushSupported() || Notification.permission !== 'granted') return { error: 'off' };
  try { return await subscribeAndSave(booking); } catch (e) { return { error: 'server', msg: e?.message }; }
}

export async function testPush() {
  const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ test: true }) }).catch(() => null);
  const j = await r?.json().catch(() => ({}));
  return j?.sent || 0;
}

export async function pushState() {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission !== 'granted') return Notification.permission;
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'default';
}
