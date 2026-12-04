'use client';
import { useEffect, useState } from 'react';

// Ouverte en scannant le QR code affiché sur l'écran de la voiture, ou depuis Profil → Relier ma voiture.
export default function Relier() {
  const [code, setCode] = useState('');
  const [st, setSt] = useState('');
  const [msg, setMsg] = useState('');
  const confirm = async (c) => {
    setSt('busy'); setMsg('');
    const r = await fetch('/api/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'confirm', code: c }) }).catch(() => null);
    if (!r) { setSt(''); return setMsg('Pas de connexion'); }
    if (r.status === 401) { location.href = `/connexion?next=${encodeURIComponent(`/relier?c=${c}`)}`; return; }
    const j = await r.json();
    if (!r.ok) { setSt(''); return setMsg(j.error || 'Erreur'); }
    setSt('ok');
  };
  useEffect(() => { const c = new URLSearchParams(location.search).get('c'); if (c) { setCode(c); confirm(c); } }, []);
  return (
    <div className="wrap col" style={{ maxWidth: 460, margin: '0 auto', padding: 24, gap: 14 }}>
      <div className="section-title">Relier ma voiture</div>
      {st === 'ok' ? (
        <div className="card col">
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--accent)' }}>Voiture reliée ✓</div>
          <div className="muted">L'écran de la voiture se connecte tout seul dans quelques secondes. Elle reste reliée : plus besoin de refaire ça.</div>
          <a className="btn main full" href="/app">Retour à l'appli</a>
        </div>
      ) : (
        <form className="card col" onSubmit={(e) => { e.preventDefault(); confirm(code); }}>
          <div className="muted">Entre le code à 6 chiffres affiché sur l'écran de la voiture.</div>
          <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="000000" autoFocus
            style={{ height: 64, borderRadius: 16, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', fontSize: 34, textAlign: 'center', letterSpacing: 10 }} />
          {msg && <div className="warn">{msg}</div>}
          <button className="btn main big full" disabled={code.length !== 6 || st === 'busy'}>{st === 'busy' ? 'Liaison…' : 'Relier'}</button>
        </form>
      )}
    </div>
  );
}
