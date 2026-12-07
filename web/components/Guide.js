'use client';
import { useEffect, useState } from 'react';
import { IMap } from './ppIcons';
import '../app/particulier.css';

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
  const en = lang === 'en';
  return (
    <section aria-label={en ? 'Recommended places' : 'Bonnes adresses'}>
      <h2 className="pp-h2" style={{ marginBottom: 4 }}>{en ? `${name ? `${name}’s` : 'Your driver’s'} favourite places` : `Les bonnes adresses ${name ? `de ${name}` : 'de votre chauffeur'}`}</h2>
      <p className="pp-note" style={{ margin: '0 2px 12px' }}>{en ? 'Places your driver knows and recommends.' : 'Des lieux que votre chauffeur connaît et recommande.'}</p>
      <div className="pp-places">
        {places.map((p) => (
          <button key={p.id} type="button" className="pp-place" onClick={() => go(p)}>
            <span className="k">{p.kind}</span>
            <b>{p.name}</b>
            {p.blurb && <p>{p.blurb}</p>}
            <small>{p.address}</small>
            <span className="go"><IMap />{en ? 'Directions' : 'Itinéraire'}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
