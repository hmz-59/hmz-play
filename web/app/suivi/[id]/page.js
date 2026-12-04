'use client';
import { useEffect, useState } from 'react';
import Chat from '@/components/Chat';
import { ClientTools } from '../../r/[slug]/Booking';

const LABEL = { pending: 'Demande envoyée', accepted: 'Course confirmée', enroute: 'Votre chauffeur arrive', arrived: 'Votre chauffeur est là', done: 'Course terminée', refused: 'Indisponible', cancelled: 'Annulée' };

// Suivi d'une course depuis le lien reçu par e-mail : statut, position du chauffeur, messages.
export default function Suivi({ params }) {
  const id = params.id;
  const [s, setS] = useState(null);
  const [msgs, setMsgs] = useState([]);
  useEffect(() => {
    const pull = async () => {
      const r = await fetch(`/api/status?id=${id}`, { cache: 'no-store' }).catch(() => null);
      if (r) setS(r.ok ? await r.json() : { error: true });
      const m = await fetch(`/api/messages?booking=${id}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (m) setMsgs(m.messages);
    };
    pull(); const iv = setInterval(pull, 10000); return () => clearInterval(iv);
  }, [id]);
  const send = async (body, quick) => {
    const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id, body, quick }) }).catch(() => null);
    if (!r?.ok) return false; setMsgs((await r.json()).messages); return true;
  };
  if (!s) return null;
  if (s.error) return <div className="light-page" style={{ padding: 24 }}>Course introuvable.</div>;
  const d = s.driver;
  return (
    <div className="light-page">
      <div className="wrap col" style={{ padding: 20 }}>
        <div style={{ fontSize: 26, fontWeight: 700 }}>{LABEL[s.status] || s.status}</div>
        {d && <div style={{ color: '#3d4652' }}>{d.name}{d.car ? ` · ${d.car}` : ''}{d.color ? ` ${d.color}` : ''}{s.price ? ` · ${s.price} €, à régler à bord` : ''}</div>}
        {s.pos && <a className="btn full" style={{ background: '#e3e8ee', color: '#07090b' }} href={`https://www.google.com/maps/search/?api=1&query=${s.pos.lat},${s.pos.lon}`} target="_blank" rel="noreferrer">Voir où est mon chauffeur</a>}
        {s.status === 'done' && d?.googleReview && <a className="btn big full" style={{ background: '#07090b', color: '#f4f6f8' }} href={d.googleReview} target="_blank" rel="noreferrer">★ Laisser un avis Google</a>}
        {['pending', 'accepted', 'enroute'].includes(s.status) && <ClientTools id={id} lang="fr" onCancelled={() => setS({ ...s, status: 'cancelled' })} />}
        <div style={{ fontWeight: 700, marginTop: 6 }}>Messages</div>
        <Chat light me="client" messages={msgs} quick={["Je suis devant l'entrée", "J'arrive", 'Pouvez-vous m’appeler ?']} onSend={send} />
        {d?.slug && <a className="btn full" style={{ background: '#07090b', color: '#f4f6f8' }} href={`/r/${d.slug}?src=client`}>Réserver à nouveau avec {d.name}</a>}
      </div>
    </div>
  );
}
