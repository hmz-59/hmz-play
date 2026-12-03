'use client';
import { useEffect, useState } from 'react';

const LABEL = { pending: 'En attente de réponse', accepted: 'Confirmée', done: 'Effectuée', refused: 'Indisponible' };

// The client's app: usual drivers (book them again in one tap) and their bookings.
export default function ClientSpace() {
  const [mine, setMine] = useState(null);
  useEffect(() => {
    let m = { drivers: [], bookings: [] };
    try { m = JSON.parse(localStorage.getItem('hmz-mine') || 'null') || m; } catch {}
    setMine(m);
    Promise.all(m.bookings.map(async (b) => {
      if (b.status !== 'pending' && b.status !== 'accepted') return b;
      const r = await fetch(`/api/status?id=${b.id}`, { cache: 'no-store' }).catch(() => null);
      if (!r || !r.ok) return b;
      const j = await r.json();
      return { ...b, status: j.status, price: j.price };
    })).then((bookings) => {
      const n = { ...m, bookings };
      setMine(n);
      try { localStorage.setItem('hmz-mine', JSON.stringify(n)); } catch {}
    });
  }, []);
  if (!mine) return null;
  return (
    <div className="light-page">
      <div className="wrap col" style={{ padding: 20 }}>
        <div className="num" style={{ fontSize: 30 }}>Mes chauffeurs</div>
        <div style={{ color: '#3d4652' }}>Réservez vos chauffeurs habituels en un clic. Paiement à bord, sans compte.</div>
        {mine.drivers.length === 0 && (
          <div style={{ background: '#fff', borderRadius: 16, padding: 16 }}>Scannez le QR code dans la voiture de votre chauffeur : il apparaîtra ici.</div>
        )}
        {mine.drivers.map((d) => (
          <div key={d.slug} className="row" style={{ background: '#fff', borderRadius: 18, padding: 14, gap: 12 }}>
            <div className="num" style={{ width: 48, height: 48, borderRadius: 99, background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>{d.name[0]}</div>
            <div className="grow"><div style={{ fontWeight: 700, fontSize: 17 }}>{d.name}</div><div style={{ color: '#3d4652', fontSize: 14 }}>{d.car} · {d.city}</div></div>
            <a href={`/r/${d.slug}`} className="btn" style={{ background: '#07090b', color: '#f4f6f8', display: 'flex', alignItems: 'center', textDecoration: 'none' }}>Réserver</a>
          </div>
        ))}
        {mine.bookings.length > 0 && <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>Mes réservations</div>}
        {mine.bookings.map((b) => (
          <div key={b.id} style={{ background: '#fff', borderRadius: 16, padding: 14 }}>
            <div style={{ fontWeight: 700, color: b.status === 'refused' ? '#c0392b' : b.status === 'pending' ? '#b26a00' : '#0b7a55', fontSize: 13 }}>{LABEL[b.status] || b.status}</div>
            <div style={{ fontWeight: 600 }}>{b.when} · {b.driver}</div>
            <div style={{ color: '#3d4652', fontSize: 14 }}>{b.route}{b.price ? ` · ${b.price} € à bord` : ''}</div>
          </div>
        ))}
        <div className="small" style={{ color: '#3d4652', marginTop: 8 }}>Astuce : Partager → « Sur l'écran d'accueil » pour garder cette appli sur votre téléphone.</div>
      </div>
    </div>
  );
}
