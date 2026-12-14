'use client';
import { BRAND } from '@/lib/brand';
import { useEffect, useState } from 'react';
import { IClose } from './ppIcons';
import '../app/particulier.css';

// Proposer d'installer l'appli « Mes chauffeurs » sur le téléphone du client.
// Android / ordinateur : vraie installation en un clic. iPhone : marche à suivre (Apple n'autorise pas de bouton).
let deferred = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; window.dispatchEvent(new Event('hmz-install-ready')); });
}

export const isInstalled = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);

// promo : remise en % sur les courses réservées depuis l'appli installée.
// start : chauffeur et réservation à ouvrir au premier lancement de l'appli installée.
export default function InstallApp({ lang = 'fr', compact = false, promo = 0, driver = '', start = null, persistent = false }) {
  const [state, setState] = useState('hidden'); // hidden | prompt | ios | other | done
  const [open, setOpen] = useState(false);
  const en = lang === 'en';
  const short = compact && !open;
  useEffect(() => {
    if (isInstalled()) return;
    if (start?.d) {
      const href = `/m?d=${encodeURIComponent(start.d)}${start.b ? `&b=${encodeURIComponent(start.b)}` : ''}`;
      let l = document.querySelector('link[rel="manifest"]');
      if (!l) { l = document.createElement('link'); l.rel = 'manifest'; document.head.appendChild(l); }
      l.href = href;
    }
    if (!persistent) { try { if (localStorage.getItem('hmz-install-off')) return; } catch { /* rien */ } }
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios) { setState('ios'); return; }
    setState(deferred ? 'prompt' : 'other');
    const ready = () => setState('prompt');
    window.addEventListener('hmz-install-ready', ready);
    return () => window.removeEventListener('hmz-install-ready', ready);
  }, [start?.d, start?.b, persistent]);
  if (state === 'hidden') return null;
  const close = () => { setState('hidden'); try { localStorage.setItem('hmz-install-off', '1'); } catch { /* rien */ } };
  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    const r = await deferred.userChoice.catch(() => null);
    deferred = null;
    setState(r?.outcome === 'accepted' ? 'done' : 'prompt');
  };
  if (state === 'done') return <div className="pp-install done">{en ? `Installed. Open “${BRAND}” from your home screen to get your discount.` : `C’est installé. Ouvrez « ${BRAND} » depuis votre écran d’accueil pour profiter de la remise.`}</div>;
  const title = promo
    ? (en ? `−${promo} % on every ride booked in the app` : `−${promo} % sur chaque course réservée depuis l’appli`)
    : (en ? `Install the ${BRAND} app` : `Installez l’appli ${BRAND}`);
  const sub = promo
    ? (en ? `Install ${BRAND}: ${driver || 'your driver'} in one tap, live tracking, and the discount applied automatically.` : `Installez ${BRAND} : ${driver || 'votre chauffeur'} en un geste, le suivi en direct et la remise appliquée automatiquement.`)
    : (en ? 'Book your drivers in one tap, follow your rides live and get notified when your car arrives.' : 'Vos chauffeurs en un geste, vos courses en direct, une alerte quand la voiture arrive.');
  const safari = /iphone|ipad|ipod/i.test(navigator.userAgent) && /crios|fxios|edgios|gsa\/|instagram|fban|fbav|snapchat|tiktok|line\//i.test(navigator.userAgent);
  return (
    <div className={`pp-install${promo ? ' promo' : ''}`}>
      <div className="pp-install-top">
        {promo ? <span className="pp-install-pct" aria-hidden="true">−{promo}%</span> : <img src="/icon-192.png" alt="" width={48} height={48} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{title}</b>
          {!short && <span>{sub}</span>}
        </div>
        {!persistent && <button type="button" className="pp-x" onClick={close} aria-label={en ? 'Close' : 'Fermer'}><IClose /></button>}
      </div>
      {state === 'prompt' && <button type="button" className="cu-btn brand full" onClick={install}>{en ? 'Install the app' : 'Installer l’appli'}</button>}
      {short && state !== 'prompt' && <button type="button" className="cu-btn brand full" onClick={() => setOpen(true)}>{en ? 'Show me how (30 seconds)' : 'Voir comment faire (30 secondes)'}</button>}
      {!short && state === 'other' && <div className="pp-install-how">{en ? <>Open your browser menu, then <b>Install app</b> or <b>Add to Home screen</b>.</> : <>Ouvrez le menu du navigateur, puis <b>Installer l’appli</b> ou <b>Ajouter à l’écran d’accueil</b>.</>}</div>}
      {!short && state === 'ios' && (
        <ol className="pp-install-how">
          {safari && <li><span>{en ? <>Open this page in <b>Safari</b>.</> : <><b>Ouvrez cette page dans Safari</b> (menu ⋯ puis « Ouvrir dans Safari ») : depuis Google ou Chrome, l’icône ouvrirait juste un lien.</>}</span></li>}
          <li><span>{en ? <>Tap <b>Share</b> <span className="pp-share" aria-hidden="true">⬆︎</span> at the bottom of the screen.</> : <>Touchez <b>Partager</b> <span className="pp-share" aria-hidden="true">⬆︎</span> en bas de l’écran.</>}</span></li>
          <li><span>{en ? <>Choose <b>Add to Home Screen</b>.</> : <>Choisissez <b>Sur l’écran d’accueil</b>.</>}</span></li>
          <li><span>{en ? <>Open <b>{BRAND}</b> from your home screen.</> : <>Ouvrez <b>{BRAND}</b> depuis l’écran d’accueil.</>}</span></li>
        </ol>
      )}
    </div>
  );
}

// Retrouve une réservation (par son numéro) et la garde dans l'appli : utilisé au premier lancement de l'appli installée.
// Pour l'accueil du client : proposer l'installation native quand le navigateur le permet (Android, Chrome).
export const canPrompt = () => Boolean(deferred);
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  deferred.prompt();
  const r = await deferred.userChoice.catch(() => null);
  deferred = null;
  return r?.outcome || 'dismissed';
}

export async function importBooking(id) {
  const r = await fetch(`/api/status?id=${encodeURIComponent(id)}`, { cache: 'no-store' }).catch(() => null);
  if (!r || !r.ok) return null;
  const j = await r.json();
  const at = j.at ? new Date(j.at) : null;
  const b = { id, status: j.status, price: j.price, payMode: j.payMode, place: j.place, from: j.from, to: j.to, route: `${j.from} → ${j.to}`,
    when: at ? at.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '',
    time: at ? at.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }) : '',
    driver: j.driver?.name || j.place || 'Chauffeur', slug: j.driver?.slug || '', car: j.driver?.car || '', appPct: j.driver?.appPct || 0 };
  rememberBooking(b);
  return b;
}

// Garde la course dans l'appli du client (même réservée via le QR d'un établissement ou un lien reçu).
export function rememberBooking(b) {
  try {
    const mine = JSON.parse(localStorage.getItem('hmz-mine') || 'null') || { drivers: [], bookings: [] };
    const i = mine.bookings.findIndex((x) => x.id === b.id);
    if (i >= 0) mine.bookings[i] = { ...mine.bookings[i], ...b };
    else mine.bookings.unshift(b);
    mine.bookings = mine.bookings.slice(0, 50);
    if (b.slug && b.driver && !mine.drivers.some((x) => x.slug === b.slug)) mine.drivers.unshift({ slug: b.slug, name: b.driver, car: b.car || '', city: '', appPct: b.appPct || 0 });
    localStorage.setItem('hmz-mine', JSON.stringify(mine));
  } catch { /* stockage indisponible */ }
}
