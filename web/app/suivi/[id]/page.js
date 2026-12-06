'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Chat from '@/components/Chat';
import { ClientTools } from '../../r/[slug]/Booking';
import Guide from '@/components/Guide';
import InstallApp, { rememberBooking } from '@/components/InstallApp';

const LABEL = { pending: 'Demande envoyée', accepted: 'Course confirmée', enroute: 'Votre chauffeur arrive', arrived: 'Votre chauffeur est là', done: 'Course terminée', refused: 'Indisponible', cancelled: 'Annulée' };

// Suivi d'une course depuis le lien reçu par e-mail : statut, position du chauffeur, messages.
export default function Suivi() {
  const params = useParams();
  const id = params.id;
  const [s, setS] = useState(null);
  const [msgs, setMsgs] = useState([]);
  useEffect(() => {
    const pull = async () => {
      const r = await fetch(`/api/status?id=${id}`, { cache: 'no-store' }).catch(() => null);
      if (r) {
        const j = r.ok ? await r.json() : { error: true };
        setS(j);
        if (!j.error) {
          const at = j.at ? new Date(j.at) : null;
          rememberBooking({ id, status: j.status, price: j.price, payMode: j.payMode, place: j.place, from: j.from, to: j.to, route: `${j.from} → ${j.to}`,
            when: at ? at.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '',
            time: at ? at.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }) : '',
            driver: j.driver?.name || j.place || 'Chauffeur', slug: j.driver?.slug || '', car: j.driver?.car || '' });
        }
      }
      const m = await fetch(`/api/messages?booking=${id}`, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (m) setMsgs(m.messages);
    };
    pull(); const iv = setInterval(pull, 10000); return () => clearInterval(iv);
  }, [id]);
  const send = async (body, quick) => {
    const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id, body, quick, lang: navigator.language }) }).catch(() => null);
    if (!r?.ok) return false; setMsgs((await r.json()).messages); return true;
  };
  if (!s) return null;
  if (s.error) return <div className="light-page" style={{ padding: 24 }}>Course introuvable.</div>;
  const d = s.driver;
  return (
    <div className="light-page">
      <div className="wrap col" style={{ padding: 20 }}>
        {s.place && <div style={{ fontSize: 13, color: '#3d4652', letterSpacing: 0.2 }}>Votre chauffeur, réservé par <b style={{ color: '#07090b' }}>{s.place}</b></div>}
        <div style={{ fontSize: 26, fontWeight: 700 }}>{LABEL[s.status] || s.status}</div>
        {d && <div style={{ color: '#3d4652' }}>{d.name}{d.car ? ` · ${d.car}` : ''}{d.color ? ` ${d.color}` : ''}{s.price ? ` · ${s.price} €${s.payMode === 'driver' ? ', à régler à bord' : `, réglé par ${s.place || 'l’établissement'}`}` : ''}</div>}
        {s.from && (
          <div style={{ background: '#fff', borderRadius: 16, padding: '14px 16px' }}>
            <div style={{ fontWeight: 600 }}>{s.from} → {s.to}</div>
            <div style={{ color: '#3d4652', fontSize: 14 }}>
              {s.at && new Date(s.at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
              {!d && s.price ? ` · environ ${s.price} €${s.payMode === 'driver' ? ', à régler à bord' : `, réglé par ${s.place || 'l’établissement'}`}` : ''}
            </div>
            {s.status === 'pending' && <div style={{ color: '#3d4652', fontSize: 14, marginTop: 6 }}>Un chauffeur va confirmer dans quelques minutes.</div>}
          </div>
        )}
        {s.pos && ['enroute', 'arrived'].includes(s.status) && <LiveMap pos={s.pos} />}
        {s.pos && <a className="btn full" style={{ background: '#e3e8ee', color: '#07090b' }} href={`https://www.google.com/maps/search/?api=1&query=${s.pos.lat},${s.pos.lon}`} target="_blank" rel="noreferrer">Voir où est mon chauffeur</a>}
        {s.status === 'done' && s.payMode === 'driver' && <Receipt id={id} />}
        {s.status === 'done' && !s.reviewed && <Review id={id} onDone={() => setS({ ...s, reviewed: true })} />}
        {s.status === 'done' && d?.googleReview && <a className="btn big full" style={{ background: '#07090b', color: '#f4f6f8' }} href={d.googleReview} target="_blank" rel="noreferrer">★ Laisser un avis Google</a>}
        {['pending', 'accepted', 'enroute'].includes(s.status) && <ClientTools id={id} lang="fr" onCancelled={() => setS({ ...s, status: 'cancelled' })} />}
        <div style={{ fontWeight: 700, marginTop: 6 }}>Messages</div>
        <Chat light me="client" messages={msgs} quick={["Je suis devant l'entrée", "J'arrive", 'Pouvez-vous m’appeler ?']} onSend={send} />
        {d?.slug && <a className="btn full" style={{ background: '#07090b', color: '#f4f6f8' }} href={`/r/${d.slug}?src=client`}>Réserver à nouveau avec {d.name}</a>}
        {s.placeReview && ['enroute', 'arrived', 'done'].includes(s.status) && (
          <a className="btn full" style={{ background: '#fff', color: '#07090b', border: '1px solid #dde3ea' }} href={s.placeReview} target="_blank" rel="noreferrer"
            onClick={() => fetch('/api/concierge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review', booking: id }), keepalive: true }).catch(() => {})}>
            {(typeof navigator !== 'undefined' && !/^fr/i.test(navigator.language || 'fr')) ? `Enjoyed ${s.place}? Leave a Google review` : `Votre passage chez ${s.place} vous a plu ? Laissez-lui un avis Google`}
          </a>
        )}
        <Guide booking={id} name={d?.name} />
        <InstallApp />
        <a href="/client" style={{ color: '#3d4652', fontSize: 14, textAlign: 'center' }}>Toutes mes courses</a>
      </div>
    </div>
  );
}

// Carte en direct : la position du chauffeur, rafraîchie avec le suivi.
function LiveMap({ pos }) {
  const lat = Number(pos.lat).toFixed(4), lon = Number(pos.lon).toFixed(4);
  const box = [Number(lon) - 0.012, Number(lat) - 0.007, Number(lon) + 0.012, Number(lat) + 0.007].map((n) => n.toFixed(4)).join(',');
  return (
    <div style={{ borderRadius: 16, overflow: 'hidden', background: '#e3e8ee' }}>
      <iframe title="Position du chauffeur" src={`https://www.openstreetmap.org/export/embed.html?bbox=${box}&layer=mapnik&marker=${lat},${lon}`} style={{ width: '100%', height: 220, border: 0, display: 'block' }} loading="lazy" />
      <div style={{ fontSize: 12, color: '#3d4652', padding: '6px 12px' }}>Position de votre chauffeur, mise à jour en continu · © OpenStreetMap</div>
    </div>
  );
}

function Review({ id, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState('');
  const send = async () => {
    const r = await fetch('/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id, rating, comment }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) { setMsg('Merci pour votre avis'); setTimeout(onDone, 1500); } else setMsg(j.error || 'Réessayez dans un instant');
  };
  return (
    <div className="col" style={{ background: '#fff', borderRadius: 16, padding: 14, gap: 10 }}>
      <div style={{ fontWeight: 700 }}>Comment s'est passée votre course ?</div>
      <div className="row" style={{ gap: 6 }} role="radiogroup" aria-label="Note sur 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} sur 5`} onClick={() => setRating(n)}
            style={{ fontSize: 30, lineHeight: 1, background: 'none', border: 0, padding: 2, cursor: 'pointer', color: n <= rating ? '#f5a524' : '#c7ccd3' }}>★</button>
        ))}
      </div>
      {rating > 0 && <textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Un mot pour le chauffeur ou l'établissement (facultatif)" style={{ borderRadius: 12, padding: 10, border: '1px solid #d6dbe1', font: 'inherit' }} />}
      {rating > 0 && <button type="button" className="btn full" style={{ background: '#07090b', color: '#f4f6f8' }} onClick={send}>Envoyer mon avis</button>}
      {msg && <div style={{ color: '#3d4652' }}>{msg}</div>}
    </div>
  );
}


// Note de la course (obligatoire dès 25 €, et sur simple demande en dessous) : créée une seule fois, à partir de la vraie course.
function Receipt({ id }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    const r = await fetch('/api/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.url) location.href = j.url; else setErr(j.error || 'Réessayez dans un instant');
  };
  return (
    <>
      <button type="button" className="btn full" style={{ background: '#e3e8ee', color: '#07090b' }} onClick={go} disabled={busy}>{busy ? '…' : 'Recevoir ma note'}</button>
      {err && <div className="small" style={{ color: '#c0392b' }}>{err}</div>}
    </>
  );
}
