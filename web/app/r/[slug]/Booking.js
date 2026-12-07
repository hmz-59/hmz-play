'use client';
import { useEffect, useState } from 'react';
import Address from './Address';
import Chat from '@/components/Chat';
import { enablePush, pushState } from '@/lib/pushClient';
import Guide from '@/components/Guide';
import InstallApp from '@/components/InstallApp';

const todayStr = () => new Date().toLocaleDateString('fr-CA');
const T = {
  fr: {
    driver: 'Chauffeur privé', direct: 'Réservation directe', onboard: 'Paiement à bord', noapp: 'Sans appli',
    title: 'Réserver un trajet', from: 'Départ', fromPh: 'Adresse, gare, hôtel…', to: 'Arrivée', toPh: 'Adresse, aéroport…', day: 'Jour', hour: 'Heure',
    name: 'Prénom et nom', phone: 'Téléphone', email: 'E-mail (facultatif, pour la facture)', pax: 'Passagers', flight: 'N° de vol ou de train (facultatif)',
    flightHelp: 'Le chauffeur suit votre arrivée en cas de retard.', weekly: 'Je fais ce trajet chaque semaine', note: 'Précision (facultatif)', notePh: 'Bagages, siège enfant…',
    send: 'Envoyer ma demande', sending: 'Envoi…', noPay: (n) => `Aucun paiement en ligne. ${n} confirme votre demande, vous réglez à bord.`,
    fares: 'Tarifs indicatifs', pickup: 'Prise en charge', km: 'par km', min: 'minimum',
    st: { cancelled: 'Réservation annulée', pending: 'Demande envoyée', accepted: 'Course confirmée', enroute: 'Votre chauffeur arrive', arrived: 'Votre chauffeur est là', done: 'Bon trajet !', refused: 'Indisponible' },
    pendingTxt: (n) => `${n} l'a reçue dans sa voiture et sur son téléphone. Cette page se met à jour dès qu'il répond.`,
    acceptedTxt: (n, p) => `${n} sera là. ${p ? `Prix annoncé : ${p} €, à régler à bord.` : 'Vous réglez à bord.'}`,
    enrouteTxt: (n) => `${n} est en route vers vous.`, arrivedTxt: (n, c) => `${n} vous attend${c ? ` : ${c}` : ''}.`,
    refusedTxt: (n) => `${n} n'est pas disponible à cette heure. Vous pouvez proposer un autre horaire.`,
    doneTxt: 'Merci ! Un avis aide beaucoup votre chauffeur.', review: 'Laisser un avis Google',
    away: (km) => `À environ ${km} km de vous`, map: 'Voir sur la carte', again: 'Réserver un autre trajet', space: 'Mon espace : mes chauffeurs et réservations',
    share: 'Recommander ce chauffeur', err: 'Pas de connexion, réessayez.',
    chat: (n) => `Écrire à ${n}`, chatPh: 'Votre message…', sendMsg: 'Envoyer', quick: ["Je suis devant l'entrée", "J'arrive", 'Pouvez-vous m’appeler ?'],
    estimate: 'Prix estimé', fixed: 'forfait', minimum: 'course minimum', confirmPrice: (n) => `${n} confirme le prix en acceptant. Paiement à bord.`,
  },
  en: {
    driver: 'Private driver', direct: 'Direct booking', onboard: 'Pay on board', noapp: 'No app needed',
    title: 'Book a ride', from: 'Pickup', fromPh: 'Address, station, hotel…', to: 'Drop-off', toPh: 'Address, airport…', day: 'Date', hour: 'Time',
    name: 'Full name', phone: 'Phone', email: 'Email (optional, for the invoice)', pax: 'Passengers', flight: 'Flight or train number (optional)',
    flightHelp: 'Your driver follows your arrival in case of delay.', weekly: 'I take this ride every week', note: 'Notes (optional)', notePh: 'Luggage, child seat…',
    send: 'Send my request', sending: 'Sending…', noPay: (n) => `No online payment. ${n} confirms your request, you pay on board.`,
    fares: 'Indicative fares', pickup: 'Pickup', km: 'per km', min: 'minimum',
    st: { cancelled: 'Booking cancelled', pending: 'Request sent', accepted: 'Ride confirmed', enroute: 'Your driver is on the way', arrived: 'Your driver is here', done: 'Have a nice trip!', refused: 'Not available' },
    pendingTxt: (n) => `${n} received it in the car and on the phone. This page updates as soon as there is an answer.`,
    acceptedTxt: (n, p) => `${n} will be there. ${p ? `Announced price: €${p}, paid on board.` : 'You pay on board.'}`,
    enrouteTxt: (n) => `${n} is on the way to you.`, arrivedTxt: (n, c) => `${n} is waiting for you${c ? `: ${c}` : ''}.`,
    refusedTxt: (n) => `${n} is not available at that time. You can suggest another time.`,
    doneTxt: 'Thank you! A review really helps your driver.', review: 'Leave a Google review',
    away: (km) => `About ${km} km from you`, map: 'See on the map', again: 'Book another ride', space: 'My space: my drivers and bookings',
    share: 'Recommend this driver', err: 'No connection, please retry.',
    chat: (n) => `Message ${n}`, chatPh: 'Your message…', sendMsg: 'Send', quick: ["I'm at the entrance", "I'm coming", 'Can you call me?'],
    estimate: 'Estimated price', fixed: 'flat rate', minimum: 'minimum fare', confirmPrice: (n) => `${n} confirms the price when accepting. Pay on board.`,
  },
};

function km(a, b) {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.max(0.1, Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10);
}

export function ClientTools({ id, lang, onCancelled }) {
  const en = lang === 'en';
  const [push, setPush] = useState('');
  const [fee, setFee] = useState(null);
  useEffect(() => { pushState().then((v) => { setPush(v); if (v === 'on' && id) enablePush(id).catch(() => {}); }); }, [id]);
  const ask = async () => { const r = await fetch('/api/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id, check: true }) }).then((x) => x.json()).catch(() => null); if (r) setFee(r.fee); };
  const cancel = async () => { const r = await fetch('/api/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id }) }).catch(() => null); if (r?.ok) onCancelled(); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {push !== 'on' && push !== 'unsupported' && <button className="cu-btn quiet full" onClick={async () => setPush((await enablePush(id)).ok ? 'on' : 'denied')}>{en ? 'Notify me on this phone' : 'Me prévenir sur ce téléphone'}</button>}
      {push === 'on' && <div className="cu-ok">{en ? 'Notifications on' : 'Vous serez prévenu sur ce téléphone'}</div>}
      {fee === null
        ? <button className="cu-btn text" style={{ alignSelf: 'flex-start' }} onClick={ask}>{en ? 'Cancel my booking' : 'Annuler ma réservation'}</button>
        : (
          <div className="cu-panel">
            <div style={{ fontWeight: 600 }}>{fee ? (en ? `Late cancellation fee: €${fee}` : `Frais d'annulation : ${fee} € (moins de 2 h avant)`) : (en ? 'Free cancellation' : 'Annulation gratuite')}</div>
            <div className="cu-row" style={{ marginTop: 10 }}>
              <button className="cu-btn danger sm grow" onClick={cancel}>{en ? 'Confirm' : 'Confirmer l’annulation'}</button>
              <button className="cu-btn quiet sm grow" onClick={() => setFee(null)}>{en ? 'Keep it' : 'Garder ma course'}</button>
            </div>
          </div>
        )}
    </div>
  );
}

export default function Booking({ d }) {
  const [lang, setLang] = useState('fr');
  const [geo, setGeo] = useState({ from: null, to: null });
  const [est, setEst] = useState(null);
  const [f, setF] = useState({ from: '', to: '', date: todayStr(), time: '', name: '', phone: '', email: '', passengers: 1, flight: '', weekly: false, note: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const [live, setLive] = useState(null);
  const [me, setMe] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const key = `hmz-booking-${d.slug}`;
  const t = T[lang];
  const car = [d.car, d.color].filter(Boolean).join(' · ');

  useEffect(() => {
    if ((navigator.language || '').slice(0, 2) !== 'fr') setLang('en');
    const q = new URLSearchParams(location.search);
    let prof = {};
    try { prof = JSON.parse(localStorage.getItem('hmz-me') || '{}'); } catch {}
    setF((x) => ({ ...x, name: prof.name || '', phone: prof.phone || '', email: prof.email || '', from: q.get('from') || '', to: q.get('to') || '', time: q.get('time') || '' }));
    try { const s = JSON.parse(localStorage.getItem(key) || 'null'); if (s && !['done', 'refused'].includes(s.status)) setSent(s); } catch {}
  }, [key]);

  // follow the booking: answer, driver on the way (live position), arrival, end of ride
  useEffect(() => {
    if (!sent || ['refused'].includes(sent.status)) return;
    const tick = async () => {
      const r = await fetch(`/api/status?id=${sent.id}`, { cache: 'no-store' }).catch(() => null);
      if (!r || !r.ok) return;
      const j = await r.json();
      setLive(j.pos);
      if (j.status !== sent.status || j.price !== sent.price) {
        const s = { ...sent, status: j.status, price: j.price };
        setSent(s);
        try { localStorage.setItem(key, JSON.stringify(s)); } catch {}
      }
    };
    tick();
    const iv = setInterval(tick, sent.status === 'enroute' ? 10000 : 15000);
    return () => clearInterval(iv);
  }, [sent, key]);

  // messages avec le chauffeur
  useEffect(() => {
    if (!sent?.id) return;
    const pull = () => fetch(`/api/messages?booking=${sent.id}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => j && setMsgs(j.messages)).catch(() => {});
    pull(); const iv = setInterval(pull, 8000); return () => clearInterval(iv);
  }, [sent?.id]);
  const sendMsg = async (body, quick) => {
    const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: sent.id, body, quick, lang: navigator.language }) }).catch(() => null);
    if (!r?.ok) return false;
    setMsgs((await r.json()).messages); return true;
  };

  useEffect(() => {
    if (sent?.status !== 'enroute' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => setMe({ lat: p.coords.latitude, lon: p.coords.longitude }), () => {}, { timeout: 8000 });
  }, [sent?.status]);

  // prix estimé dès que départ et arrivée sont choisis
  useEffect(() => {
    setEst(null);
    if (!f.from || !f.to || f.from.length < 4 || f.to.length < 4) return;
    const id = setTimeout(async () => {
      const r = await fetch('/api/estimate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        slug: d.slug, from: f.from, to: f.to, date: f.date, time: f.time,
        fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon }) }).catch(() => null);
      if (r?.ok) setEst(await r.json());
    }, 600);
    return () => clearTimeout(id);
  }, [f.from, f.to, f.date, f.time, geo, d.slug]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function submit(e) {
    e.preventDefault();
    setSending(true); setError('');
    const source = new URLSearchParams(location.search).get('src') || 'lien';
    const r = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, slug: d.slug, source, lang, fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon }) }).catch(() => null);
    setSending(false);
    if (!r) return setError(t.err);
    const j = await r.json();
    if (!r.ok) return setError(j.error || t.err);
    const s = { id: j.id, status: 'pending', date: f.date, time: f.time, from: f.from, to: f.to, weekly: f.weekly, when: `${f.date} ${f.time}`, route: `${f.from} → ${f.to}` };
    setSent(s);
    try {
      localStorage.setItem(key, JSON.stringify(s));
      localStorage.setItem('hmz-me', JSON.stringify({ name: f.name, phone: f.phone, email: f.email }));
      const mine = JSON.parse(localStorage.getItem('hmz-mine') || '{"drivers":[],"bookings":[]}');
      mine.drivers = mine.drivers.filter((x) => x.slug !== d.slug);
      mine.drivers.unshift({ slug: d.slug, name: d.name, car: d.car, city: d.city, googleReview: d.googleReview });
      mine.bookings.unshift({ ...s, slug: d.slug, driver: d.name });
      mine.bookings = mine.bookings.slice(0, 50);
      localStorage.setItem('hmz-mine', JSON.stringify(mine));
    } catch {}
  }

  const again = () => { setSent(null); setLive(null); try { localStorage.removeItem(key); } catch {} };
  const share = () => {
    const url = `${location.origin}/r/${d.slug}`;
    if (navigator.share) navigator.share({ title: `${d.name} · ${t.driver}`, url }).catch(() => {}); else navigator.clipboard?.writeText(url);
  };
  const st = sent?.status;
  const step = { pending: 1, accepted: 2, enroute: 3, arrived: 4, done: 4 }[st] || 0;
  const tone = st === 'refused' || st === 'cancelled' ? 'bad' : st === 'pending' ? 'wait' : 'ok';

  return (
    <div className="cu" lang={lang}>
      <div className="cu-wrap">
        <header className="cu-driver">
          <div className="cu-house-top">
            <span className="cu-small" style={{ opacity: 0.7 }}>{t.driver}</span>
            <div className="cu-lang on-ink" role="group" aria-label="Langue / Language">
              <button type="button" aria-pressed={lang === 'fr'} onClick={() => setLang('fr')}>FR</button>
              <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 20 }}>
            <div className="cu-avatar lg">{d.name[0]}</div>
            <div style={{ minWidth: 0 }}>
              <h1 className="cu-display" style={{ fontSize: 30 }}>{d.name}</h1>
              <div className="cu-small" style={{ opacity: 0.75, marginTop: 4 }}>{[car, d.city].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <div className="cu-facts"><span>{t.direct}</span><span>{t.onboard}</span><span>{t.noapp}</span></div>
        </header>

        {!sent && (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="cu-h">{t.title}</h2>
            <Address required label={t.from} value={f.from} placeholder={t.fromPh} onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
            <Address required label={t.to} value={f.to} placeholder={t.toPh} onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
            <div className="cu-row">
              <label className="field grow">{t.day}<input required type="date" value={f.date} min={todayStr()} onChange={set('date')} /></label>
              <label className="field grow">{t.hour}<input required type="time" value={f.time} onChange={set('time')} /></label>
            </div>
            {est && (
              <div className="cu-panel" aria-live="polite">
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                  <span style={{ fontWeight: 600, flex: 1 }}>{t.estimate}</span>
                  <span className="cu-price">{est.price} €</span>
                </div>
                <div className="cu-faint">
                  {est.min} min · {String(est.km).replace('.', ',')} km{est.detail?.fixed ? ` · ${t.fixed}` : ''}{est.detail?.extras?.length ? ` · ${est.detail.extras.map((x) => `${x.label} +${x.pct} %`).join(', ')}` : ''}{est.detail?.applied === 'minimum' ? ` · ${t.minimum}` : ''}
                </div>
                {est.detail?.booking ? <div className="cu-faint">{lang === 'en' ? `Booking supplement included: €${est.detail.booking}` : `Dont supplément réservation : ${est.detail.booking} €`}</div> : null}
                <div className="cu-faint" style={{ marginTop: 6 }}>{d.taxi ? (lang === 'en' ? 'Taxi: estimate at the regulated fare, the taximeter price applies.' : 'Taxi : estimation au tarif réglementé, le prix du taximètre fait foi.') : t.confirmPrice(d.name)}</div>
              </div>
            )}
            <label className="field">{t.name}<input required value={f.name} onChange={set('name')} autoComplete="name" /></label>
            <div className="cu-row">
              <label className="field grow">{t.phone}<input required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
              <label className="field" style={{ width: 112 }}>{t.pax}<select value={f.passengers} onChange={set('passengers')}>{Array.from({ length: Math.max(4, Number(d.seats) || 4) }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
            </div>
            <label className="field">{t.email}<input type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
            <label className="field">{t.flight}<input value={f.flight} onChange={set('flight')} placeholder="AF1234 / TGV 7012" /></label>
            {f.flight && <div className="cu-faint" style={{ marginTop: -6 }}>{t.flightHelp}</div>}
            <label className="check"><input type="checkbox" checked={f.weekly} onChange={set('weekly')} />{t.weekly}</label>
            <label className="field">{t.note}<textarea value={f.note} onChange={set('note')} placeholder={t.notePh} /></label>
            {error && <div className="cu-error" role="alert">{error}</div>}
            <button className="cu-btn big full" disabled={sending}>{sending ? t.sending : t.send}</button>
            <p className="cu-faint" style={{ margin: 0, textAlign: 'center' }}>{t.noPay(d.name)}</p>
            <p className="cu-faint" style={{ margin: 0 }}>{lang === 'en' ? <>By booking you accept our <a href="/conditions">terms</a> and <a href="/confidentialite">privacy policy</a>.</> : <>En réservant, vous acceptez les <a href="/conditions">conditions</a> et la <a href="/confidentialite">politique de confidentialité</a>.</>}</p>
            {d.rates && (d.rates.fixed?.length > 0 || d.rates.perKm > 0) && (
              <div className="cu-panel cu-small">
                <div style={{ fontWeight: 600, marginBottom: 6 }}>{t.fares}</div>
                {d.rates.fixed?.map((x) => <div key={x.label} style={{ display: 'flex', gap: 10, padding: '3px 0' }}><span style={{ flex: 1 }}>{x.label}</span><b>{x.price} €</b></div>)}
                {d.rates.perKm > 0 && <div className="cu-muted" style={{ marginTop: 4 }}>{t.pickup} {d.rates.pickup} € · {d.rates.perKm} € {t.km} · {t.min} {d.rates.minimum} €</div>}
              </div>
            )}
          </form>
        )}

        {sent && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section className="cu-status" aria-live="polite">
              <span className={`cu-pill ${tone}`}>{t.st[st] || st}</span>
              <h2 className="cu-display" style={{ fontSize: 30, marginTop: 10 }}>
                {st === 'pending' && t.pendingTxt(d.name)}
                {st === 'accepted' && t.acceptedTxt(d.name, sent.price)}
                {st === 'enroute' && t.enrouteTxt(d.name)}
                {st === 'arrived' && t.arrivedTxt(d.name, car)}
                {st === 'refused' && t.refusedTxt(d.name)}
                {st === 'cancelled' && t.st.cancelled}
                {st === 'done' && t.doneTxt}
              </h2>
              {!['refused', 'cancelled'].includes(st) && <div className="cu-steps" aria-hidden="true">{[1, 2, 3, 4].map((n) => <span key={n} className={n <= step ? 'on' : ''} />)}</div>}
            </section>
            {st === 'enroute' && live && (
              <div className="cu-panel">
                {me && <div className="cu-price">{t.away(km(me, live))}</div>}
                <a className="cu-btn quiet full" style={{ marginTop: 10 }} href={`https://www.google.com/maps/search/?api=1&query=${live.lat},${live.lon}`} target="_blank" rel="noreferrer">{t.map}</a>
              </div>
            )}
            {st === 'done' && d.googleReview && <a className="cu-btn big full" href={d.googleReview} target="_blank" rel="noreferrer">{t.review}</a>}
            {sent.route && (
              <div className="cu-panel">
                <div className="cu-route">
                  <span className="dot" /><span className="stop">{sent.from || sent.route}</span>
                  {sent.to && <><span className="line" /><span /><span className="dot end" /><span className="stop">{sent.to}</span></>}
                </div>
                <div className="cu-muted cu-small" style={{ marginTop: 10 }}>{sent.when}</div>
              </div>
            )}
            {['pending', 'accepted', 'enroute'].includes(st) && <ClientTools id={sent.id} lang={lang} onCancelled={() => setSent({ ...sent, status: 'cancelled' })} />}
            {st !== 'refused' && st !== 'cancelled' && (
              <>
                <h2 className="cu-h">{t.chat(d.name)}</h2>
                <Chat light me="client" messages={msgs} quick={t.quick} onSend={sendMsg} placeholder={t.chatPh} sendLabel={t.sendMsg} />
              </>
            )}
            {st === 'done' && <a className="cu-btn quiet full" href={`/suivi/${sent.id}`}>{lang === 'en' ? 'Rate this ride' : 'Noter la course'}</a>}
            <Guide booking={sent.id} name={d.name} lang={lang} />
            <InstallApp lang={lang} />
            <button className="cu-btn quiet full" onClick={again}>{t.again}</button>
            <a href="/client" className="cu-btn full">{t.space}</a>
          </div>
        )}
        <button className="cu-btn text" style={{ alignSelf: 'center' }} onClick={share}>{t.share}</button>
      </div>
    </div>
  );
}
