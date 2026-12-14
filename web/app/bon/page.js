'use client';
import { useEffect, useState } from 'react';
import { fetchDriver } from '@/lib/carkey';
import BonDoc from '@/components/BonDoc';

export default function Bon() {
  const [s, setS] = useState(null);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem('hmz_snap') || 'null')?.j; } catch {}
    const pick = (data) => { const b = data?.bookings.find((x) => x.id === id); return b?.bon ? { b, d: data.profile } : null; };
    const fast = pick(snap); if (fast) setS(fast);
    fetchDriver().then((r) => {
      if (!r.data) return setS((x) => x || { error: 'Connecte-toi pour voir ce bon.' });
      setS(pick(r.data) || { error: 'Bon de commande introuvable (la réservation doit être acceptée).' });
    });
  }, []);
  if (!s) return <div className="light-page" style={{ padding: 24 }}>Chargement…</div>;
  if (s.error) return <div style={{ padding: 24 }}>{s.error}</div>;
  return (
    <div className="light-page" style={{ padding: 20, paddingTop: 'calc(20px + env(safe-area-inset-top))' }}>
      <div className="noprint row" style={{ maxWidth: 720, margin: '0 auto 16px' }}>
        <button className="btn" style={{ background: '#07090b', color: '#f4f6f8' }} onClick={() => history.back()}>Retour</button>
        <button className="btn main grow" onClick={() => window.print()}>Imprimer / PDF</button>
      </div>
      <BonDoc b={s.b} d={s.d} />
    </div>
  );
}
