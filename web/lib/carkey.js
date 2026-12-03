'use client';
// The car screen authenticates with its "code de liaison" (stored on the device),
// or with the driver's session cookie when opened from his own phone.
export const getKey = () => { try { return localStorage.getItem('hmz-key') || ''; } catch { return ''; } };
export const setKey = (k) => { try { k ? localStorage.setItem('hmz-key', k.toUpperCase()) : localStorage.removeItem('hmz-key'); } catch {} };
export const authHeaders = () => { const k = getKey(); return k ? { 'x-hmz-key': k } : {}; };
export async function fetchDriver(body) {
  const init = body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(body) }
    : { headers: authHeaders(), cache: 'no-store' };
  const r = await fetch('/api/driver', init).catch(() => null);
  if (!r) return { offline: true };
  if (r.status === 401) return { unauthorized: true };
  const j = await r.json();
  return r.ok ? { data: j } : { error: j.error };
}
