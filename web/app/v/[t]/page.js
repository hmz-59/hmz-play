'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { brandStyle } from '@/components/brandStyle';
import { Approach } from '@/components/Ride';
import '../../particulier.css';

const LABEL = { pending: 'Course réservée', accepted: 'Course confirmée', enroute: 'Le chauffeur est en route', arrived: 'Le chauffeur est arrivé', done: 'Trajet terminé', refused: 'Course annulée', cancelled: 'Course annulée' };

// Suivi partagé à un proche : lecture seule (aucune action possible sur la course).
export default function Vue() {
  const { t } = useParams();
  const [s, setS] = useState(null);
  useEffect(() => {
    const pull = () => fetch(`/api/status?t=${encodeURIComponent(t)}`, { cache: 'no-store' }).then((r) => r.json()).then(setS).catch(() => {});
    pull(); const iv = setInterval(pull, 10000); return () => clearInterval(iv);
  }, [t]);
  if (!s) return <div className="cu pp" style={brandStyle(null)} />;
  const at = s.at ? new Date(s.at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  return (
    <div className="cu pp" style={brandStyle(null)}>
      <header className="pp-hero">
        <div className="pp-hero-top"><span className="pp-kicker">Trajet partagé</span>{['enroute', 'arrived'].includes(s.status) && <span className="pp-live"><i />En direct</span>}</div>
        <div className="pp-status" aria-live="polite">
          <h1>{s.error ? 'Lien indisponible' : LABEL[s.status] || 'Trajet'}</h1>
          <p>{s.error ? s.error : [at, s.to ? `vers ${s.to}` : ''].filter(Boolean).join(', ')}</p>
        </div>
      </header>
      {!s.error && ['accepted', 'enroute', 'arrived'].includes(s.status) && <div className="pp-sheet"><Approach s={s} d={s.driver} /></div>}
    </div>
  );
}
