'use client';
import { useEffect, useState } from 'react';
import { pushSupported } from '@/lib/pushClient';

// Autorisations du client, demandées une fois à la première ouverture de l'appli installée :
// la position (départ rempli tout seul, le chauffeur sait où venir) et les notifications (chauffeur en route, arrivé…).
// Le navigateur ne permet pas de les imposer : on les demande clairement, et on explique comment les réactiver si refusées.
export async function geoState() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state; } catch { return 'prompt'; }
}
export const notifState = () => (pushSupported() ? Notification.permission : 'unsupported');

export async function askGeo() {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok('unsupported');
    navigator.geolocation.getCurrentPosition(() => ok('granted'), (e) => ok(e.code === 1 ? 'denied' : 'granted'), { timeout: 15000 });
  });
}
export async function askNotif() {
  if (!pushSupported()) return 'unsupported';
  const p = await Notification.requestPermission();
  if (p === 'granted') { await navigator.serviceWorker.register('/sw.js').catch(() => {}); }
  return p;
}

export default function Permissions({ onDone }) {
  const [geo, setGeo] = useState('prompt');
  const [notif, setNotif] = useState('default');
  useEffect(() => { geoState().then(setGeo); setNotif(notifState()); }, []);
  const asked = (s) => s !== 'prompt' && s !== 'default';
  const ios = typeof navigator !== 'undefined' && /iphone|ipad/i.test(navigator.userAgent);
  const Row = ({ title, why, state, ask }) => (
    <div className="pm-row">
      <div className="t"><b>{title}</b><small>{why}</small></div>
      {state === 'granted' ? <span className="ok">Activée</span>
        : state === 'denied' ? <span className="no">Refusée</span>
        : state === 'unsupported' ? <span className="no">Indisponible</span>
        : <button type="button" className="cu-btn brand sm" onClick={ask}>Activer</button>}
    </div>
  );
  const blocked = geo === 'denied' || notif === 'denied';
  return (
    <div className="pm" role="dialog" aria-modal="true" aria-labelledby="pm-t">
      <div className="pm-card">
        <span className="pm-mark" aria-hidden="true" />
        <h2 id="pm-t">Deux réglages, une seule fois</h2>
        <p>Pour que votre chauffeur vous trouve et que vous sachiez quand il arrive.</p>
        <Row title="Localisation" why="Votre départ se remplit tout seul, et le chauffeur sait exactement où venir." state={geo} ask={async () => setGeo(await askGeo())} />
        <Row title="Notifications" why="Confirmation, chauffeur en route, chauffeur arrivé : vous êtes prévenu." state={notif} ask={async () => setNotif(await askNotif())} />
        {blocked && <p className="pm-help">{ios ? 'Pour réactiver : Réglages de l’iPhone, puis Confidentialité (localisation) ou Notifications, puis cette appli.' : 'Pour réactiver : touchez le cadenas à côté de l’adresse, ou Paramètres du téléphone, puis Applications, puis cette appli.'}</p>}
        <button type="button" className="cu-btn brand full" disabled={!asked(geo) || !asked(notif)} onClick={() => { try { localStorage.setItem('hmz-perms', '1'); } catch {} onDone(); }}>
          {asked(geo) && asked(notif) ? 'Continuer' : 'Activez les deux pour continuer'}
        </button>
      </div>
    </div>
  );
}
