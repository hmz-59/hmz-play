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
    <div className="col" style={{ gap: 8 }}>
      {push !== 'on' && push !== 'unsupported' && <button className="btn full" style={{ background: '#e3e8ee', color: '#07090b' }} onClick={async () => setPush((await enablePush(id)).ok ? 'on' : 'denied')}>{en ? 'Notify me on this phone' : 'Me prévenir sur ce téléphone'}</button>}
      {push === 'on' && <div className="small" style={{ color: '#0b7a55', fontWeight: 600 }}>● {en ? 'Notifications on' : 'Vous serez prévenu sur ce téléphone'}</div>}
      {fee === null
        ? <button className="btn ghost small full" style={{ borderColor: '#c9d1db', color: '#3d4652' }} onClick={ask}>{en ? 'Cancel my booking' : 'Annuler ma réservation'}</button>
        : (
          <div style={{ background: '#fff', borderRadius: 14, padding: 12, border: '1px solid #dde3ea' }}>
            <div style={{ fontWeight: 600 }}>{fee ? (en ? `Late cancellation fee: €${fee}` : `Frais d'annulation : ${fee} € (moins de 2 h avant)`) : (en ? 'Free cancellation' : 'Annulation gratuite')}</div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn small grow" style={{ background: '#c0392b', color: '#fff' }} onClick={cancel}>{en ? 'Confirm' : 'Confirmer l’annulation'}</button>
              <button className="btn small grow" style={{ background: '#e3e8ee', color: '#07090b' }} onClick={() => setFee(null)}>{en ? 'Keep it' : 'Garder ma course'}</button>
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
  const dark = { background: '#07090b', color: '#f4f6f8' };
  const soft = { background: '#e3e8ee', color: '#07090b' };

  return (
    <div className="light-page">
      <div className="wrap">
        <header style={{ ...dark, padding: '20px 20px 20px', borderRadius: '0 0 28px 28px' }}>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <div className="seg" style={{ width: 120, background: '#13181e', borderColor: '#2d343c' }}>
              <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>FR</button>
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
            </div>
          </div>
          <div className="row" style={{ gap: 14, marginTop: 6 }}>
            <div className="num" style={{ width: 56, height: 56, borderRadius: 99, background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>{d.name[0]}</div>
            <div><div style={{ fontSize: 22, fontWeight: 700 }}>{d.name}</div><div className="muted" style={{ fontSize: 14 }}>{[t.driver, car, d.city].filter(Boolean).join(' · ')}</div></div>
          </div>
          <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <span className="badge">{t.direct}</span><span className="badge">{t.onboard}</span><span className="badge">{t.noapp}</span>
          </div>
        </header>

        {!sent && (
          <form onSubmit={submit} className="col" style={{ padding: 20 }}>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{t.title}</div>
            <Address required label={t.from} value={f.from} placeholder={t.fromPh} onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
            <Address required label={t.to} value={f.to} placeholder={t.toPh} onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
            <div className="row">
              <label className="field grow">{t.day}<input required type="date" value={f.date} min={todayStr()} onChange={set('date')} /></label>
              <label className="field grow">{t.hour}<input required type="time" value={f.time} onChange={set('time')} /></label>
            </div>
            <label className="field">{t.name}<input required value={f.name} onChange={set('name')} autoComplete="name" /></label>
            <div className="row">
              <label className="field grow">{t.phone}<input required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
              <label className="field" style={{ width: 110 }}>{t.pax}<select value={f.passengers} onChange={set('passengers')}>{Array.from({ length: Math.max(4, Number(d.seats) || 4) }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
            </div>
            <label className="field">{t.email}<input type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
            <label className="field">{t.flight}<input value={f.flight} onChange={set('flight')} placeholder="AF1234 / TGV 7012" /></label>
            {f.flight && <div className="small" style={{ color: '#3d4652', marginTop: -6 }}>{t.flightHelp}</div>}
            <label className="check"><input type="checkbox" checked={f.weekly} onChange={set('weekly')} />{t.weekly}</label>
            <label className="field">{t.note}<textarea value={f.note} onChange={set('note')} placeholder={t.notePh} /></label>
            {error && <div style={{ color: '#c0392b', fontWeight: 600 }}>{error}</div>}
            {est && (
              <div style={{ background: '#fff', borderRadius: 16, padding: 14, border: '1px solid #dde3ea' }}>
                <div className="row" style={{ alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 700, flex: 1 }}>{t.estimate}</span>
                  <span className="num" style={{ fontSize: 28 }}>{est.price} €</span>
                </div>
                <div className="small" style={{ color: '#3d4652' }}>
                  {est.min} min · {String(est.km).replace('.', ',')} km{est.detail?.fixed ? ` · ${t.fixed}` : ''}{est.detail?.extras?.length ? ` · ${est.detail.extras.map((x) => `${x.label} +${x.pct} %`).join(', ')}` : ''}{est.detail?.applied === 'minimum' ? ` · ${t.minimum}` : ''}
                </div>
                {est.detail?.booking ? <div className="small" style={{ color: '#3d4652' }}>{lang === 'en' ? `Booking supplement included: €${est.detail.booking}` : `Dont supplément réservation : ${est.detail.booking} €`}</div> : null}
                <div className="small" style={{ color: '#3d4652' }}>{d.taxi ? (lang === 'en' ? 'Taxi: estimate at the regulated fare, the taximeter price applies.' : 'Taxi : estimation au tarif réglementé, le prix du taximètre fait foi.') : t.confirmPrice(d.name)}</div>
              </div>
            )}
            <button className="btn big full" disabled={sending} style={dark}>{sending ? t.sending : t.send}</button>
            <div className="small" style={{ color: '#3d4652' }}>{lang === 'en' ? <>By booking you accept our <a href="/conditions">terms</a> and <a href="/confidentialite">privacy policy</a>.</> : <>En réservant, vous acceptez les <a href="/conditions">conditions</a> et la <a href="/confidentialite">politique de confidentialité</a>.</>}</div>
            <div className="small" style={{ color: '#3d4652', textAlign: 'center' }}>{t.noPay(d.name)}</div>
            {d.rates && (d.rates.fixed?.length > 0 || d.rates.perKm > 0) && (
              <div style={{ background: '#fff', borderRadius: 16, padding: 14, fontSize: 14 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>{t.fares}</div>
                {d.rates.fixed?.map((x) => <div key={x.label} className="row"><span className="grow">{x.label}</span><b>{x.price} €</b></div>)}
                {d.rates.perKm > 0 && <div style={{ color: '#3d4652', marginTop: 4 }}>{t.pickup} {d.rates.pickup} € · {d.rates.perKm} € {t.km} · {t.min} {d.rates.minimum} €</div>}
              </div>
            )}
          </form>
        )}

        {sent && (
          <div className="col" style={{ padding: 24 }}>
            <div style={{ width: 64, height: 64, borderRadius: 99, background: st === 'refused' ? '#ffd9d4' : 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 700 }}>{st === 'refused' ? '×' : st === 'enroute' ? '→' : '✓'}</div>
            <div style={{ fontSize: 26, fontWeight: 700 }}>{t.st[st] || st}</div>
            <div style={{ color: '#3d4652', fontSize: 16 }}>
              {st === 'pending' && t.pendingTxt(d.name)}
              {st === 'accepted' && t.acceptedTxt(d.name, sent.price)}
              {st === 'enroute' && t.enrouteTxt(d.name)}
              {st === 'arrived' && t.arrivedTxt(d.name, car)}
              {st === 'refused' && t.refusedTxt(d.name)}
              {st === 'done' && t.doneTxt}
            </div>
            {st === 'enroute' && live && (
              <div style={{ background: '#fff', borderRadius: 16, padding: 16 }}>
                {me && <div className="num" style={{ fontSize: 26 }}>{t.away(km(me, live))}</div>}
                <a className="btn full" style={{ ...soft, marginTop: 10 }} href={`https://www.google.com/maps/search/?api=1&query=${live.lat},${live.lon}`} target="_blank" rel="noreferrer">{t.map}</a>
              </div>
            )}
            {st === 'done' && d.googleReview && <a className="btn big full" style={dark} href={d.googleReview} target="_blank" rel="noreferrer">★ {t.review}</a>}
            {sent.route && <div style={{ background: '#fff', borderRadius: 16, padding: '14px 16px' }}>{sent.route}<br />{sent.when}</div>}
            {['pending', 'accepted', 'enroute'].includes(st) && <ClientTools id={sent.id} lang={lang} onCancelled={() => setSent({ ...sent, status: 'cancelled' })} />}
            {st !== 'refused' && st !== 'cancelled' && (
              <>
                <div style={{ fontWeight: 700, marginTop: 4 }}>{t.chat(d.name)}</div>
                <Chat light me="client" messages={msgs} quick={t.quick} onSend={sendMsg} placeholder={t.chatPh} sendLabel={t.sendMsg} />
              </>
            )}
            {st === 'done' && <a className="btn full" style={soft} href={`/suivi/${sent.id}`}>{lang === 'en' ? 'Rate this ride' : 'Noter la course'}</a>}
            <Guide booking={sent.id} name={d.name} lang={lang} />
            <InstallApp lang={lang} />
            <button className="btn full" onClick={again} style={soft}>{t.again}</button>
            <a href="/client" className="btn full" style={dark}>{t.space}</a>
          </div>
        )}
        <div style={{ padding: '0 20px 24px' }}>
          <button className="btn ghost full small" style={{ borderColor: '#c9d1db', color: '#07090b' }} onClick={share}>{t.share}</button>
        </div>
      </div>
    </div>
  );
}
