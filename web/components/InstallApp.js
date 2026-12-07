'use client';
import { useEffect, useState } from 'react';
import { IClose } from './ppIcons';
import '../app/particulier.css';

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
  if (state === 'done') return <div className="pp-install" style={{ color: 'var(--ok)', fontWeight: 600 }}>{en ? 'Installed: find “My drivers” on your home screen.' : 'Installée : retrouvez « Mes chauffeurs » sur votre écran d’accueil.'}</div>;
  return (
    <div className="pp-install">
      <div className="pp-install-top">
        <img src="/icon-192.png" alt="" width={48} height={48} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{en ? 'Install the “My drivers” app' : 'Installez l’appli « Mes chauffeurs »'}</b>
          {!compact && <span>{en ? 'Book your drivers in one tap, follow your rides live and get notified when your car arrives.' : 'Vos chauffeurs en un geste, vos courses en direct, une alerte quand la voiture arrive.'}</span>}
        </div>
        <button type="button" className="pp-x" onClick={close} aria-label={en ? 'Close' : 'Fermer'}><IClose /></button>
      </div>
      {state === 'prompt' && <button type="button" className="cu-btn brand full" onClick={install}>{en ? 'Install' : 'Installer l’appli'}</button>}
      {state === 'ios' && (
        <div style={{ fontSize: 14, color: 'var(--ink-2)' }}>
          {en ? <>Tap <b>Share</b> at the bottom of Safari, then <b>Add to Home Screen</b>.</>
            : <>Touchez <b>Partager</b> en bas de Safari, puis <b>Sur l’écran d’accueil</b>.</>}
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
