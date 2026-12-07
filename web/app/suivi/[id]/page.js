'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Chat from '@/components/Chat';
import { ClientTools } from '../../r/[slug]/Booking';
import Guide from '@/components/Guide';
import { brandStyle, safeImg } from '@/components/brandStyle';
import InstallApp, { rememberBooking } from '@/components/InstallApp';

const STEP = { pending: 1, accepted: 2, enroute: 3, arrived: 4, done: 4 };
const SHORT = { pending: 'En attente', accepted: 'Confirmée', enroute: 'En route', arrived: 'Sur place', done: 'Terminée', refused: 'Indisponible', cancelled: 'Annulée' };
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
  if (!s) return <div className="cu" />;
  if (s.error) return <div className="cu"><div className="cu-wrap" style={{ paddingTop: 40 }}><p className="cu-h">Course introuvable.</p><a className="cu-btn quiet" href="/client">Mes courses</a></div></div>;
  const d = s.driver;
  const brand = s.brand || null;
  const logo = safeImg(brand?.logo);
  const place = brand?.name || s.place;
  const step = STEP[s.status] || 0;
  const paid = s.payMode === 'driver' ? 'à régler à bord' : `réglé par ${place || 'l’établissement'}`;
  const tone = s.status === 'refused' || s.status === 'cancelled' ? 'bad' : s.status === 'pending' ? 'wait' : 'ok';
  return (
    <div className="cu" style={brandStyle(brand?.color)}>
      <div className="cu-wrap">
        {place ? (
          <header className="cu-house" style={{ paddingBottom: 20 }}>
            <div className="cu-house-top">
              {logo ? <span className="cu-logo-chip"><img className="cu-logo" src={logo} alt={place} style={{ height: 30 }} /></span> : <span className="cu-small" style={{ fontWeight: 600 }}>{place}</span>}
            </div>
            <div className="cu-small" style={{ opacity: 0.82, marginTop: 14 }}>Votre chauffeur, réservé par {place}</div>
          </header>
        ) : null}

        <section className="cu-status" style={place ? { paddingTop: 6 } : undefined} aria-live="polite">
          <span className={`cu-pill ${tone}`}>{SHORT[s.status] || s.status}</span>
          <h1 className="cu-display" style={{ fontSize: 34, marginTop: 10 }}>{LABEL[s.status] || s.status}</h1>
          {s.status === 'pending' && <p className="cu-muted" style={{ margin: '8px 0 0' }}>Un chauffeur va confirmer dans quelques minutes. Cette page se met à jour toute seule.</p>}
          {!['refused', 'cancelled'].includes(s.status) && <div className="cu-steps" aria-hidden="true">{[1, 2, 3, 4].map((n) => <span key={n} className={n <= step ? 'on' : ''} />)}</div>}
        </section>

        {d && (
          <div className="cu-panel" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div className="cu-avatar">{(d.name || '?')[0]}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: 17 }}>{d.name}</div>
              <div className="cu-muted cu-small">{[d.car, d.color].filter(Boolean).join(' ')}</div>
            </div>
            {s.price ? <div style={{ textAlign: 'right' }}><div className="cu-price">{s.price} €</div><div className="cu-faint">{paid}</div></div> : null}
          </div>
        )}

        {s.from && (
          <div className="cu-panel">
            <div className="cu-route">
              <span className="dot" /><span className="stop">{s.from}</span>
              <span className="line" /><span />
              <span className="dot end" /><span className="stop">{s.to}</span>
            </div>
            <div className="cu-muted cu-small" style={{ marginTop: 12 }}>
              {s.at && new Date(s.at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
              {!d && s.price ? ` · environ ${s.price} €, ${paid}` : ''}
            </div>
          </div>
        )}

        {s.pos && ['enroute', 'arrived'].includes(s.status) && <LiveMap pos={s.pos} />}
        {s.pos && <a className="cu-btn quiet full" href={`https://www.google.com/maps/search/?api=1&query=${s.pos.lat},${s.pos.lon}`} target="_blank" rel="noreferrer">Voir où est mon chauffeur</a>}
        {s.status === 'done' && s.payMode === 'driver' && <Receipt id={id} />}
        {s.status === 'done' && !s.reviewed && <Review id={id} onDone={() => setS({ ...s, reviewed: true })} />}
        {s.status === 'done' && d?.googleReview && <a className="cu-btn brand big full" href={d.googleReview} target="_blank" rel="noreferrer">Laisser un avis Google au chauffeur</a>}
        {['pending', 'accepted', 'enroute'].includes(s.status) && <ClientTools id={id} lang="fr" onCancelled={() => setS({ ...s, status: 'cancelled' })} />}

        <h2 className="cu-h">Messages</h2>
        <Chat light me="client" messages={msgs} quick={["Je suis devant l'entrée", "J'arrive", 'Pouvez-vous m’appeler ?']} onSend={send} />
        {d?.slug && <a className="cu-btn full" href={`/r/${d.slug}?src=client`}>Réserver à nouveau avec {d.name}</a>}
        {s.placeReview && ['enroute', 'arrived', 'done'].includes(s.status) && (
          <a className="cu-btn quiet full" style={{ textAlign: 'center' }} href={s.placeReview} target="_blank" rel="noreferrer"
            onClick={() => fetch('/api/concierge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review', booking: id }), keepalive: true }).catch(() => {})}>
            {(typeof navigator !== 'undefined' && !/^fr/i.test(navigator.language || 'fr')) ? `Enjoyed ${place}? Leave a Google review` : `Votre passage chez ${place} vous a plu ? Laissez-lui un avis`}
          </a>
        )}
        <Guide booking={id} name={d?.name} />
        <InstallApp />
        <a href="/client" className="cu-btn text" style={{ alignSelf: 'center' }}>Toutes mes courses</a>
      </div>
    </div>
  );
}

// Carte en direct : la position du chauffeur, rafraîchie avec le suivi.
function LiveMap({ pos }) {
  const lat = Number(pos.lat).toFixed(4), lon = Number(pos.lon).toFixed(4);
  const box = [Number(lon) - 0.012, Number(lat) - 0.007, Number(lon) + 0.012, Number(lat) + 0.007].map((n) => n.toFixed(4)).join(',');
  return (
    <div className="cu-map">
      <iframe title="Position du chauffeur" src={`https://www.openstreetmap.org/export/embed.html?bbox=${box}&layer=mapnik&marker=${lat},${lon}`} loading="lazy" />
      <div>Position de votre chauffeur, mise à jour en continu · © OpenStreetMap</div>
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
    <div className="cu-panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 className="cu-h" style={{ margin: 0 }}>Comment s'est passée votre course ?</h2>
      <div className="cu-stars" role="radiogroup" aria-label="Note sur 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} sur 5`} onClick={() => setRating(n)} className={n <= rating ? 'on' : ''}>★</button>
        ))}
      </div>
      {rating > 0 && <label className="field">Un mot pour le chauffeur ou l'établissement (facultatif)<textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} /></label>}
      {rating > 0 && <button type="button" className="cu-btn brand full" onClick={send}>Envoyer mon avis</button>}
      {msg && <div className="cu-muted" role="status">{msg}</div>}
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
      <button type="button" className="cu-btn quiet full" onClick={go} disabled={busy}>{busy ? '…' : 'Recevoir ma note'}</button>
      {err && <div className="cu-error" role="alert">{err}</div>}
    </>
  );
}
