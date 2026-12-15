'use client';
import { useEffect, useState } from 'react';

const MINE = process.env.NEXT_PUBLIC_APP_VERSION || 'local';
async function latest() {
  try { const r = await fetch('/api/version', { cache: 'no-store' }); return (await r.json()).v; } catch { return null; }
}
async function reload() {
  try { const regs = await navigator.serviceWorker?.getRegistrations(); await Promise.all((regs || []).map((r) => r.update())); } catch { /* rien */ }
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); } catch { /* rien */ }
  location.reload();
}

// Bandeau « Nouvelle version » : vérifié à l'ouverture et à chaque retour sur l'appli
export function UpdateBanner() {
  const [nv, setNv] = useState(false);
  useEffect(() => {
    const check = async () => { const v = await latest(); setNv(Boolean(v && v !== 'local' && MINE !== 'local' && v !== MINE)); };
    check();
    const f = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  if (!nv) return null;
  return <button type="button" className="app-update" onClick={reload}>Nouvelle version de l’appli disponible · <b>Mettre à jour</b></button>;
}

// Ligne « Version … · Vérifier les mises à jour » en bas de l'onglet Moi
export function VersionLine() {
  const [msg, setMsg] = useState('');
  const check = async () => {
    setMsg('Vérification…');
    const v = await latest();
    if (v && v !== MINE && v !== 'local') { setMsg('Nouvelle version trouvée, mise à jour…'); setTimeout(reload, 600); }
    else setMsg('Votre appli est à jour ✓');
  };
  return (
    <p className="app-version">Version {MINE} · <button type="button" onClick={check}>Vérifier les mises à jour</button>{msg ? <span> · {msg}</span> : null}</p>
  );
}
