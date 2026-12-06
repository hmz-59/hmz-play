'use client';
import { useEffect, useState } from 'react';

// « Les bonnes adresses de votre chauffeur » : ses établissements partenaires, sur les pages client.
export default function Guide({ booking, slug, name, lang = 'fr' }) {
  const [places, setPlaces] = useState([]);
  useEffect(() => {
    const q = booking ? `booking=${booking}` : `slug=${encodeURIComponent(slug || '')}`;
    fetch(`/api/adresses?${q}`).then((r) => r.json()).then((j) => setPlaces(j.places || [])).catch(() => {});
  }, [booking, slug]);
  if (!places.length) return null;
  const go = (p) => {
    fetch('/api/adresses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }), keepalive: true }).catch(() => {});
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.address}`)}`, '_blank', 'noopener');
  };
  return (
    <div className="col" style={{ gap: 8 }}>
      <div style={{ fontWeight: 700 }}>{lang === 'en' ? `${name ? `${name}’s` : 'Your driver’s'} favourite places` : `Les bonnes adresses ${name ? `de ${name}` : 'de votre chauffeur'}`}</div>
      {places.map((p) => (
        <button key={p.id} type="button" onClick={() => go(p)} style={{ textAlign: 'left', background: '#fff', border: '1px solid #dde3ea', borderRadius: 16, padding: '12px 14px', cursor: 'pointer', color: '#07090b', font: 'inherit' }}>
          <div style={{ fontWeight: 600 }}>{p.name} <span style={{ color: '#6b7480', fontWeight: 400, fontSize: 13 }}>· {p.kind}</span></div>
          {p.blurb && <div style={{ fontSize: 14, color: '#3d4652' }}>{p.blurb}</div>}
          <div style={{ fontSize: 13, color: '#6b7480' }}>{p.address} · {lang === 'en' ? 'Directions' : 'Itinéraire'}</div>
        </button>
      ))}
    </div>
  );
}
