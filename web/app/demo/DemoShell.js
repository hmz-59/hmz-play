'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { DRIVER, IDS, SEED_MINE, SEED_ME, PLACES } from './demoData';

// Aperçu de l'appli client : les vrais écrans, avec des données fictives.
// Sous /demo, le stockage du téléphone est isolé (préfixe « demo: ») et les appels au serveur sont simulés :
// rien n'est écrit en base, et les données de la vraie appli du client ne sont jamais touchées.
const on = () => typeof location !== 'undefined' && location.pathname.startsWith('/demo');
if (typeof window !== 'undefined' && !window.__hmzDemo) {
  window.__hmzDemo = true;
  const S = Storage.prototype;
  const g = S.getItem, s = S.setItem, r = S.removeItem;
  const k = (key) => (on() && String(key).startsWith('hmz') ? `demo:${key}` : key);
  S.getItem = function (key) { return g.call(this, k(key)); };
  S.setItem = function (key, v) { return s.call(this, k(key), v); };
  S.removeItem = function (key) { return r.call(this, k(key)); };
  if (!g.call(localStorage, 'demo:hmz-mine')) {
    s.call(localStorage, 'demo:hmz-mine', JSON.stringify(SEED_MINE));
    s.call(localStorage, 'demo:hmz-me', JSON.stringify(SEED_ME));
  }
  const t0 = Date.now();
  const real = window.fetch.bind(window);
  const J = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'Content-Type': 'application/json' } });
  const mine = () => JSON.parse(localStorage.getItem('hmz-mine') || '{"bookings":[]}');
  window.fetch = async (u, o = {}) => {
    const url = String(typeof u === 'string' ? u : u.url);
    if (!on() || !url.startsWith('/api/')) return real(u, o);
    const q = new URL(url, location.origin).searchParams;
    const body = (() => { try { return JSON.parse(o.body || '{}'); } catch { return {}; } })();
    if (url.startsWith('/api/status')) {
      const b = mine().bookings.find((x) => x.id === q.get('id')) || {};
      // la voiture approche du point de départ pendant la démo
      const p = Math.min(1, (Date.now() - t0) / 120000);
      const pos = b.status === 'enroute' ? { lat: 50.6297 + (50.6365 - 50.6297) * p, lon: 3.0752 + (3.0602 - 3.0752) * p, at: new Date().toISOString() } : null;
      return J({ status: b.status || 'accepted', price: b.price, driver: DRIVER, pos, payMode: 'driver', reviewed: false, from: b.from, to: b.to, at: new Date(Date.now() + 15 * 60000).toISOString(), pickup: { lat: 50.6365, lon: 3.0602 }, plate: ['accepted', 'enroute', 'arrived'].includes(b.status) ? 'GH-482-KL' : null });
    }
    if (url.startsWith('/api/estimate')) return J({ km: 11.8, min: 21, price: body.app ? 27 : 30, full: 30, app: Boolean(body.app), appPct: 10, detail: {} });
    if (url.startsWith('/api/book')) { window.__lastBook = body; return J({ id: `00000000-0000-4000-8000-${String(Date.now()).slice(-12)}`, price: 27, app: true }); }
    if (url.startsWith('/api/messages')) return J({ messages: [{ id: 1, sender: 'driver', body: 'Bonjour, je suis en route, j’arrive dans quelques minutes.', created_at: new Date(t0).toISOString() }, ...(body.body ? [{ id: 2, sender: 'client', body: body.body, created_at: new Date().toISOString() }] : [])] });
    if (url.startsWith('/api/receipt')) return J({ url: '/demo/note/n1' });
    if (url.startsWith('/api/public-doc')) return J({ seller: { name: 'Hamza El Ayadi', siret: '937 505 907 00012', address: 'Mons-en-Barœul', vat_regime: 'franchise' }, doc: { num: 'N-2026-0042', type: 'note', date: new Date().toLocaleDateString('fr-CA'), client: { name: 'Sarah Martin', address: '', email: '', siret: '' }, lines: [{ label: 'Course Euralille → Aéroport de Lesquin', qty: 1, unit: 35 }], vatRate: 0, totalHT: 35, tva: 0, totalTTC: 35, serviceDate: null, dueDays: 0, pro: false, note: '', status: 'payée', paidAt: null, validDays: 30, verifyUrl: null } });
    if (url.startsWith('/api/adresses')) return J({ places: PLACES });
    if (url.startsWith('/api/public')) return J(DRIVER);
    if (url.startsWith('/api/share')) return J({ url: `${location.origin}/demo` });
    return J({ ok: true });
  };
}

export default function DemoShell({ children }) {
  const router = useRouter();
  // les liens internes restent dans l'aperçu
  useEffect(() => {
    const click = (e) => {
      const a = e.target.closest?.('a[href^="/"]');
      if (!a || a.target === '_blank') return;
      const href = a.getAttribute('href');
      if (href.startsWith('/demo') || href.startsWith('/conditions') || href.startsWith('/confidentialite')) return;
      e.preventDefault();
      router.push(`/demo${href === '/client' ? '' : href}`);
    };
    document.addEventListener('click', click, true);
    return () => document.removeEventListener('click', click, true);
  }, [router]);
  const reset = () => { localStorage.setItem('hmz-mine', JSON.stringify(SEED_MINE)); localStorage.setItem('hmz-me', JSON.stringify(SEED_ME)); location.href = '/demo'; };
  return (
    <>
      <div className="demo-bar" role="note">Aperçu avec données fictives <button type="button" onClick={reset}>Réinitialiser</button></div>
      {children}
    </>
  );
}
export { IDS };
