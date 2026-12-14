'use client';
import HomeLink from '@/components/HomeLink';
import { useEffect, useState } from 'react';
import { every } from '@/lib/poll';
import { useParams } from 'next/navigation';
import Chat from '@/components/Chat';
import { ClientTools } from '../../r/[slug]/Booking';
import Guide from '@/components/Guide';
import { brandStyle, safeImg } from '@/components/brandStyle';
import InstallApp, { rememberBooking } from '@/components/InstallApp';
import { IPhone } from '@/components/ppIcons';
import { Approach, RidePrefs, ShareTrip } from '@/components/Ride';
import AddStop from '@/components/AddStop';
import '../../particulier.css';

const STEP = { pending: 1, accepted: 2, enroute: 3, arrived: 4, done: 4 };
const STEPS = ['Demandée', 'Confirmée', 'En route', 'Sur place'];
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
    pull();
    // une notification reçue pendant que la page est ouverte : mise à jour immédiate
    const onMsg = (e) => { if (e.data?.type === 'push') pull(); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    const stop = every(pull, 6000);
    return () => { stop(); navigator.serviceWorker?.removeEventListener('message', onMsg); };
  }, [id]);
  const send = async (body, quick) => {
    const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id, body, quick, lang: navigator.language }) }).catch(() => null);
    if (!r?.ok) return false; setMsgs((await r.json()).messages); return true;
  };
  if (!s) return <div className="cu pp" style={brandStyle(null)} />;
  if (s.error) return (
    <div className="cu pp" style={brandStyle(null)}>
      <header className="pp-hero"><div className="pp-status"><h1>Course introuvable</h1><p>Le lien est peut-être incomplet. Retrouvez vos courses dans votre espace.</p></div></header>
      <div className="pp-sheet short"><a className="cu-btn brand full" href="/client">Mes courses</a></div>
    </div>
  );
  const d = s.driver;
  const brand = s.brand || null;
  const logo = safeImg(brand?.logo);
  const cover = safeImg(brand?.cover);
  const place = brand?.name || s.place;
  const step = STEP[s.status] || 0;
  const paid = s.payMode === 'driver' ? 'à régler à bord' : `réglé par ${place || 'l’établissement'}`;
  const live = ['enroute', 'arrived'].includes(s.status);
  const sub = s.status === 'pending' ? 'Un chauffeur confirme dans quelques minutes. Cette page se met à jour toute seule.'
    : s.status === 'accepted' ? `${d?.name || 'Votre chauffeur'} sera là à l’heure prévue.`
    : s.status === 'enroute' ? `${d?.name || 'Votre chauffeur'} est en route vers vous.`
    : s.status === 'arrived' ? `${d?.name || 'Votre chauffeur'} vous attend${d?.car ? ` : ${[d.car, d.color].filter(Boolean).join(' ')}` : ''}.`
    : s.status === 'done' ? 'Merci, à bientôt.' : s.status === 'cancelled' && s.reason ? `Annulée par le chauffeur. Motif : ${s.reason}` : s.status === 'refused' ? (s.reason ? `Motif : ${s.reason}` : 'Votre chauffeur n’est pas disponible à cette heure.') : '';
  return (
    <div className="cu pp" style={brandStyle(brand?.color)}>
      <header className={`pp-hero${cover ? ' photo' : ''}`} style={cover ? { backgroundImage: `url("${cover}")` } : undefined}>
        <div className="pp-hero-top">
          <HomeLink />
          {place
            ? <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}><span className="pp-mono sm">{logo ? <img src={logo} alt="" /> : (place[0] || '').toUpperCase()}</span><span className="pp-kicker" style={{ opacity: 1, fontWeight: 600 }}>{place}</span></span>
            : <span className="pp-kicker">Votre course</span>}
          {live && <span className="pp-live"><i />En direct</span>}
        </div>
        <div className="pp-status" aria-live="polite">
          <h1 key={s.status} className="mo-pop">{LABEL[s.status] || s.status}</h1>
          {sub && <p>{sub}</p>}
          {!['refused', 'cancelled'].includes(s.status) && <div className="pp-track" aria-hidden="true">{STEPS.map((l, i) => <div key={l} className={i + 1 <= step ? 'on' : ''}>{l}</div>)}</div>}
        </div>
      </header>

      <div className="pp-sheet short mo-view">
        {d && ['accepted', 'enroute', 'arrived'].includes(s.status) && <Approach s={s} d={d} />}
        {d && (
          <section className="pp-card first">
            <div className="pp-driver">
              <span className="pp-mono sm" style={{ background: 'var(--brand)', color: 'var(--on-brand)' }}>{(d.name || '?')[0]}</span>
              <div className="who" style={{ minWidth: 0 }}>
                <b>{d.name}</b>
                <span>{[d.car, d.color].filter(Boolean).join(' · ') || 'Chauffeur professionnel'}</span>
              </div>
              {s.price ? <div className="amount"><b>{s.price} €</b><small>{paid}</small></div> : null}
            </div>
            {d.phone && (
              <div className="pp-actions">
                <a className="cu-btn quiet" href={`tel:${d.phone}`}><IPhone />Appeler</a>
                <a className="cu-btn quiet" href="#messages">Écrire</a>
              </div>
            )}
          </section>
        )}

                {s.from && (
          <section className={`pp-card${d ? '' : ' first'}`}>
            <div className="pp-legs">
              <div className="rail" aria-hidden="true" style={{ paddingTop: 6 }}><i /><span style={{ minHeight: 22 }} /><i className="end" /></div>
              <div className="stack" style={{ gap: 18 }}>
                <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{s.from}</div>
                {(s.stops || []).map((x, i) => <div key={i} style={{ overflowWrap: 'anywhere', color: 'var(--ink-2)' }}>Arrêt{s.stops.length > 1 ? ` ${i + 1}` : ''} · {x}</div>)}
                <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{s.to}</div>
              </div>
            </div>
            <p className="pp-note">
              {s.at && new Date(s.at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
              {!d && s.price ? ` · environ ${s.price} €, ${paid}` : ''}
            </p>
          </section>
        )}

        {['pending', 'accepted'].includes(s.status) && <AddStop id={id} s={s} driver={d?.name} onDone={() => setS({ ...s, _r: Date.now() })} />}
        {d && ['accepted', 'enroute'].includes(s.status) && <RidePrefs id={id} name={d.name} onSend={send} />}
        {['accepted', 'enroute', 'arrived'].includes(s.status) && <ShareTrip id={id} />}
        {s.status === 'done' && !s.reviewed && <div id="avis" />}
        {s.status === 'done' && !s.reviewed && <Review id={id} onDone={() => setS({ ...s, reviewed: true })} />}
        {s.status === 'done' && d?.googleReview && <a className="cu-btn brand big full" href={d.googleReview} target="_blank" rel="noreferrer">Laisser un avis Google au chauffeur</a>}
        {s.status === 'done' && s.payMode === 'driver' && <Receipt id={id} />}
        {['pending', 'accepted', 'enroute'].includes(s.status) && <ClientTools id={id} lang="fr" onCancelled={() => setS({ ...s, status: 'cancelled' })} />}

        <h2 className="pp-h2" id="messages">Messages</h2>
        <Chat light me="client" messages={msgs} quick={["Je suis devant l'entrée", "J'arrive", 'Pouvez-vous m’appeler ?']} onSend={send} />
        {d?.slug && <a className="cu-btn brand full" href={`/r/${d.slug}?src=client`}>Réserver à nouveau avec {d.name}</a>}
        {s.placeReview && ['enroute', 'arrived', 'done'].includes(s.status) && (
          <a className="cu-btn quiet full" style={{ textAlign: 'center' }} href={s.placeReview} target="_blank" rel="noreferrer"
            onClick={() => fetch('/api/concierge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review', booking: id }), keepalive: true }).catch(() => {})}>
            {(typeof navigator !== 'undefined' && !/^fr/i.test(navigator.language || 'fr')) ? `Enjoyed ${place}? Leave a Google review` : `Votre passage chez ${place} vous a plu ? Laissez-lui un avis`}
          </a>
        )}
        <Guide booking={id} name={d?.name} />
        <InstallApp promo={d?.appPct || 0} driver={d?.name} start={d?.slug ? { d: d.slug, b: id } : null} persistent={Boolean(d?.appPct)} />
        <a href="/client" className="cu-btn text" style={{ alignSelf: 'center' }}>Toutes mes courses</a>
      </div>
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
    <div className="pp-card">
      <h2 className="pp-h2" style={{ margin: 0 }}>Comment s'est passée votre course ?</h2>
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
