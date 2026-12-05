'use client';
import { useEffect, useState } from 'react';

// Proposer d'installer l'appli « Mes chauffeurs » sur le téléphone du client.
// Android / ordinateur : vraie installation en un clic. iPhone : marche à suivre (Apple n'autorise pas de bouton).
let deferred = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; window.dispatchEvent(new Event('hmz-install-ready')); });
}

export default function InstallApp({ lang = 'fr', compact = false }) {
  const [state, setState] = useState('hidden'); // hidden | prompt | ios | done
  const en = lang === 'en';
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (standalone) return;
    try { if (localStorage.getItem('hmz-install-off')) return; } catch { /* rien */ }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    if (ios) { setState('ios'); return; }
    if (deferred) setState('prompt');
    const ready = () => setState('prompt');
    window.addEventListener('hmz-install-ready', ready);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    return () => window.removeEventListener('hmz-install-ready', ready);
  }, []);
  if (state === 'hidden') return null;
  const close = () => { setState('hidden'); try { localStorage.setItem('hmz-install-off', '1'); } catch { /* rien */ } };
  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    const r = await deferred.userChoice.catch(() => null);
    deferred = null;
    setState(r?.outcome === 'accepted' ? 'done' : 'hidden');
  };
  const box = { background: '#fff', borderRadius: 16, padding: 14, border: '1px solid #d6dbe1', display: 'flex', flexDirection: 'column', gap: 8 };
  if (state === 'done') return <div style={{ ...box, color: '#0b7a55', fontWeight: 600 }}>{en ? 'Installed: find “My drivers” on your home screen.' : 'Installée : retrouvez « Mes chauffeurs » sur votre écran d’accueil.'}</div>;
  return (
    <div style={box}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <img src="/icon-192.png" alt="" width={44} height={44} style={{ borderRadius: 12 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700 }}>{en ? 'Install the “My drivers” app' : 'Installez l’appli « Mes chauffeurs »'}</div>
          {!compact && <div style={{ fontSize: 14, color: '#3d4652' }}>{en ? 'Book your drivers in one tap, follow your rides live and get notified when your car arrives.' : 'Réservez vos chauffeurs en un geste, suivez vos courses en direct et soyez prévenu quand la voiture arrive.'}</div>}
        </div>
        <button type="button" onClick={close} aria-label={en ? 'Close' : 'Fermer'} style={{ background: 'none', border: 0, fontSize: 20, color: '#3d4652', cursor: 'pointer' }}>×</button>
      </div>
      {state === 'prompt' && <button type="button" className="btn full" style={{ background: '#07090b', color: '#f4f6f8' }} onClick={install}>{en ? 'Install' : 'Installer l’appli'}</button>}
      {state === 'ios' && (
        <div style={{ fontSize: 14, color: '#07090b' }}>
          {en ? <>Tap <b>Share</b> <span aria-hidden="true">⬆︎</span> at the bottom of Safari, then <b>Add to Home Screen</b>.</>
            : <>Touchez <b>Partager</b> <span aria-hidden="true">⬆︎</span> en bas de Safari, puis <b>Sur l’écran d’accueil</b>.</>}
        </div>
      )}
    </div>
  );
}

// Garde la course dans l'appli du client (même réservée via le QR d'un établissement ou un lien reçu).
export function rememberBooking(b) {
  try {
    const mine = JSON.parse(localStorage.getItem('hmz-mine') || 'null') || { drivers: [], bookings: [] };
    const i = mine.bookings.findIndex((x) => x.id === b.id);
    if (i >= 0) mine.bookings[i] = { ...mine.bookings[i], ...b };
    else mine.bookings.unshift(b);
    mine.bookings = mine.bookings.slice(0, 50);
    if (b.slug && b.driver && !mine.drivers.some((x) => x.slug === b.slug)) mine.drivers.unshift({ slug: b.slug, name: b.driver, car: b.car || '', city: '' });
    localStorage.setItem('hmz-mine', JSON.stringify(mine));
  } catch { /* stockage indisponible */ }
}
