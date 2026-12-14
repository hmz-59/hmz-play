'use client';
import HomeLink from '@/components/HomeLink';
import { useEffect, useState } from 'react';
import { every } from '@/lib/poll';
import Address from './Address';
import { Count } from '@/components/Motion';
import { getMe, saveMe, placeLabel, short } from '@/lib/clientStore';
import Onboarding, { onboardingSteps } from '@/components/Onboarding';
import { PREFS } from '@/components/Ride';
import Chat from '@/components/Chat';
import { enablePush, pushState } from '@/lib/pushClient';
import Guide from '@/components/Guide';
import InstallApp, { isInstalled } from '@/components/InstallApp';
import { Approach, RidePrefs, ShareTrip } from '@/components/Ride';
import { brandStyle } from '@/components/brandStyle';
import { ITrain, IPlane, IShield, ITag, ICard, IUndo } from '@/components/ppIcons';
import '../../particulier.css';

const todayStr = () => new Date().toLocaleDateString('fr-CA');
const T = {
  fr: {
    driver: 'Chauffeur privé', direct: 'Réservation directe', onboard: 'Paiement à bord', noapp: 'Sans inscription',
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
    pro: 'Chauffeur professionnel', taxi: 'Taxi', trip: 'Votre trajet', when: 'Quand ?', who: 'Vos coordonnées', extra: 'Passagers et options',
    dests: [['Gare Lille Flandres', 'Gare Lille Flandres, Lille', 'train'], ['Gare Lille Europe', 'Gare Lille Europe, Lille', 'train'], ['Aéroport de Lille', 'Aéroport de Lille-Lesquin', 'plane']],
    tPrice: 'Prix annoncé avant le départ', tPriceS: 'Le chauffeur confirme le prix en acceptant.', tPay: 'Vous payez à bord', tPayS: 'Carte ou espèces, aucun paiement en ligne.',
    tCancel: 'Annulation simple', tCancelS: 'Gratuite jusqu’à 2 h avant la prise en charge.', tPro: 'Chauffeur professionnel', tProS: 'Carte professionnelle et véhicule assuré.',
    dockNo: 'Prix dès que le trajet est saisi', steps: ['Envoyée', 'Confirmée', 'En route', 'Sur place'], track: 'Votre réservation',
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
    pro: 'Professional driver', taxi: 'Taxi', trip: 'Your trip', when: 'When?', who: 'Your details', extra: 'Passengers and options',
    dests: [['Lille Flandres station', 'Gare Lille Flandres, Lille', 'train'], ['Lille Europe station', 'Gare Lille Europe, Lille', 'train'], ['Lille airport', 'Aéroport de Lille-Lesquin', 'plane']],
    tPrice: 'Price shown upfront', tPriceS: 'Your driver confirms the price when accepting.', tPay: 'Pay on board', tPayS: 'Card or cash, no online payment.',
    tCancel: 'Easy cancellation', tCancelS: 'Free up to 2 hours before pick-up.', tPro: 'Professional driver', tProS: 'Licensed driver, insured vehicle.',
    dockNo: 'Price as soon as your trip is set', steps: ['Sent', 'Confirmed', 'On the way', 'Arrived'], track: 'Your booking',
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
  useEffect(() => { pushState().then((v) => { setPush(v); if ((v === 'on' || (typeof Notification !== 'undefined' && Notification.permission === 'granted')) && id) enablePush(id).then((r) => r.ok && setPush('on')).catch(() => {}); }); }, [id]);
  const ask = async () => { const r = await fetch('/api/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id, check: true }) }).then((x) => x.json()).catch(() => null); if (r) setFee(r.fee); };
  const cancel = async () => { const r = await fetch('/api/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id }) }).catch(() => null); if (r?.ok) onCancelled(); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {push !== 'on' && push !== 'unsupported' && push !== 'denied' && <button className="cu-btn brand full" onClick={async () => setPush((await enablePush(id)).ok ? 'on' : 'denied')}>🔔 {en ? 'Notify me at every step' : 'Être prévenu à chaque étape'}</button>}
      {push === 'unsupported' && <div className="cu-panel" style={{ fontSize: 14 }}>{en ? 'On iPhone, add this page to your Home Screen (Share → Add to Home Screen) to be notified when your driver confirms, is on the way and arrives.' : 'Sur iPhone, ajoutez cette page à l’écran d’accueil (Partager → Sur l’écran d’accueil) pour être prévenu quand le chauffeur confirme, part et arrive.'}</div>}
      {push === 'denied' && <div className="cu-panel" style={{ fontSize: 14 }}>{en ? 'Notifications are blocked for this site in your phone settings.' : 'Les notifications sont bloquées pour ce site dans les réglages du téléphone.'}</div>}
      {push === 'on' && <div className="cu-ok">{en ? 'You will be notified at every step' : 'Vous serez prévenu à chaque étape : confirmation, départ, arrivée, fin de course'}</div>}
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

// heure proposée par défaut : dans 30 min, arrondie aux 5 minutes (modifiable)
function soonDate() { const d = new Date(Date.now() + 35 * 60000); return d.toLocaleDateString('fr-CA'); }
function soonTime() {
  const d = new Date(Date.now() + 30 * 60000); const m = Math.ceil(d.getMinutes() / 5) * 5;
  d.setMinutes(m, 0, 0);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const addDay = (d, n = 1) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toLocaleDateString('fr-CA'); };
// du lendemain au vendredi (ou la semaine suivante si c'est déjà vendredi ou le week-end)
function weekRest(d, time) {
  const out = []; let x = d;
  for (let k = 0; k < 7 && out.length < 5; k++) { x = addDay(x); const wd = new Date(`${x}T12:00:00`).getDay(); if (wd === 0 || wd === 6) { if (out.length) break; continue; } out.push({ date: x, time }); if (wd === 5) break; }
  return out;
}

export default function Booking({ d }) {
  const [lang, setLang] = useState('fr');
  const [geo, setGeo] = useState({ from: null, to: null });
  const [stops, setStops] = useState([]); // arrêts intermédiaires : [{ text, lat, lon }]
  const stopsKey = stops.map((x) => `${x.text}|${x.lat || ''}`).join(';');
  const [est, setEst] = useState(null);
  const [more, setMore] = useState([]); // autres jours du même trajet (trajets planifiés)
  const [f, setF] = useState({ from: '', to: '', date: todayStr(), time: '', name: '', phone: '', email: '', passengers: 1, flight: '', weekly: false, note: '', pay: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const [live, setLive] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [app, setApp] = useState(false);
  const [info, setInfo] = useState(null);
  const [mePlaces, setMePlaces] = useState([]);
  const [mePrefs, setMePrefs] = useState([]);
  const [intro, setIntro] = useState(false); // premier passage : nom, appli sur l'écran d'accueil, autorisations, puis réservation
  const key = `hmz-booking-${d.slug}`;
  const t = T[lang];
  const car = [d.car, d.color].filter(Boolean).join(' · ');

  useEffect(() => {
    if ((navigator.language || '').slice(0, 2) !== 'fr') setLang('en');
    setApp(isInstalled());
    const q = new URLSearchParams(location.search);
    if (q.get('reset') === '1') { try { Object.keys(localStorage).filter((k) => k.startsWith('hmz')).forEach((k) => localStorage.removeItem(k)); } catch { /* rien */ } history.replaceState(null, '', location.pathname); }
    const prof = getMe();
    if (prof.name && prof.phone) setTimeout(() => signup(prof), 800); // déjà inscrit sur ce téléphone : apparaît dans « Mes clients »
    // ?resa=1 : lien envoyé par message, on va droit au formulaire de réservation (sans le tuto)
    if (q.get('resa') === '1') setTimeout(() => document.querySelector('.pp-sheet form, form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
    else if (onboardingSteps().length) setIntro(true);
    setMePlaces(prof.places || []); setMePrefs(prof.prefs || []);
    // localisation déjà autorisée : départ rempli tout seul (sans nouvelle demande)
    if (!q.get('from')) { navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') here(); }).catch(() => {}); }
    setF((x) => ({ ...x, name: prof.name || '', phone: prof.phone || '', email: prof.email || '', from: q.get('from') || '', to: q.get('to') || '', time: q.get('time') || soonTime(), date: q.get('time') ? x.date : soonDate() }));
    // nouvelle réservation demandée (trajet pré-rempli depuis l'appli) : formulaire neuf, sinon on rouvre la course en cours
    if (!q.get('to') && !q.get('from')) { try { const s = JSON.parse(localStorage.getItem(key) || 'null'); if (s && !['done', 'refused', 'cancelled'].includes(s.status)) setSent(s); } catch {} }
  }, [key]);

  // follow the booking: answer, driver on the way (live position), arrival, end of ride
  useEffect(() => {
    if (!sent || ['refused'].includes(sent.status)) return;
    const tick = async () => {
      const r = await fetch(`/api/status?id=${sent.id}`, { cache: 'no-store' }).catch(() => null);
      if (!r || !r.ok) return;
      const j = await r.json();
      setLive(j.pos);
      setInfo(j);
      if (j.status !== sent.status || j.price !== sent.price) {
        const s = { ...sent, status: j.status, price: j.price };
        setSent(s);
        try { localStorage.setItem(key, JSON.stringify(s)); } catch {}
      }
    };
    tick();
    return every(tick, sent.status === 'enroute' ? 10000 : 20000);
  }, [sent, key]);

  // messages avec le chauffeur
  useEffect(() => {
    if (!sent?.id) return;
    const pull = () => fetch(`/api/messages?booking=${sent.id}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => j && setMsgs(j.messages)).catch(() => {});
    pull(); return every(pull, 12000);
  }, [sent?.id]);
  const sendMsg = async (body, quick) => {
    const r = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: sent.id, body, quick, lang: navigator.language }) }).catch(() => null);
    if (!r?.ok) return false;
    setMsgs((await r.json()).messages); return true;
  };


  // prix estimé dès que départ et arrivée sont choisis
  useEffect(() => {
    // l'ancien prix reste affiché pendant le recalcul : pas de clignotement
    if (!f.from || !f.to || f.from.length < 4 || f.to.length < 4) { setEst(null); return; }
    let live = true;
    const id = setTimeout(async () => {
      const r = await fetch('/api/estimate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        slug: d.slug, app, from: f.from, to: f.to, date: f.date, time: f.time,
        fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon, stops: stops.filter((x) => x.text.length >= 4) }) }).catch(() => null);
      if (r?.ok) { const j = await r.json(); if (live) setEst(j); }
    }, geo.from?.lat && geo.to?.lat ? 250 : 500);
    return () => { live = false; clearTimeout(id); };
  }, [f.from, f.to, f.date, f.time, geo, d.slug, app, stopsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // préférences de trajet enregistrées dans le compte client : ajoutées à la précision envoyée au chauffeur
  const prefTxt = mePrefs.map((k) => PREFS.find((x) => x[0] === k)?.[1][lang === 'en' ? 1 : 0]).filter(Boolean).join(', ');
  const withPrefs = (note) => (prefTxt ? [note, `${lang === 'en' ? 'Preferences' : 'Préférences'} : ${prefTxt}`].filter(Boolean).join(' · ') : note);
  // adresse enregistrée : remplit le premier champ vide (départ, sinon arrivée)
  const usePlace = (p) => {
    const g = p.lat ? { text: p.text, lat: p.lat, lon: p.lon } : null;
    if (!f.from) { setF((v) => ({ ...v, from: p.text })); setGeo((x) => ({ ...x, from: g })); } else { setF((v) => ({ ...v, to: p.text })); setGeo((x) => ({ ...x, to: g })); }
  };
  // départ = position actuelle du client (sur demande, jamais automatiquement)
  const [locating, setLocating] = useState(false);
  const here = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async (p) => {
      const { latitude: lat, longitude: lon } = p.coords;
      const r = await fetch(`https://data.geopf.fr/geocodage/reverse?lat=${lat}&lon=${lon}&limit=1`).then((x) => x.json()).catch(() => null);
      const label = r?.features?.[0]?.properties?.label || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
      setF((v) => ({ ...v, from: label })); setGeo((x) => ({ ...x, from: { text: label, lat, lon } }));
      setLocating(false);
    }, () => setLocating(false), { timeout: 10000, enableHighAccuracy: true });
  };
  const swap = () => { setF((v) => ({ ...v, from: v.to, to: v.from })); setGeo((x) => ({ from: x.to, to: x.from })); };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  // inscrit chez ce chauffeur (une fois par téléphone) : il le voit dans « Mes clients »
  function signup(me) {
    if (!me?.name || !me?.phone) return;
    const k = `hmz-signed-${d.slug}`;
    try { if (localStorage.getItem(k) === me.phone) return; } catch { /* rien */ }
    fetch('/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: d.slug, name: me.name, phone: me.phone, source: new URLSearchParams(location.search).get('src') || 'lien' }) })
      .then((r) => { if (r.ok) try { localStorage.setItem(k, me.phone); } catch { /* rien */ } }).catch(() => {});
  }

  async function submit(e) {
    e.preventDefault();
    if (!f.pay) { setError(lang === 'en' ? 'Choose how you will pay (card or cash)' : 'Choisissez comment vous payerez (carte ou espèces)'); document.querySelector('.pp-pay')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    setSending(true); setError('');
    const source = new URLSearchParams(location.search).get('src') || 'lien';
    const r = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, more: more.filter((x) => x.date && x.time), note: withPrefs(f.note), slug: d.slug, source, app, lang, fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon, stops: stops.filter((x) => x.text.length >= 4) }) }).catch(() => null);
    setSending(false);
    if (!r) return setError(t.err);
    const j = await r.json();
    if (!r.ok) return setError(j.error || t.err);
    const s = { id: j.id, extra: j.extra || 0, status: 'pending', price: j.price || null, app: Boolean(j.app), date: f.date, time: f.time, from: f.from, to: f.to, weekly: f.weekly, when: `${f.date} ${f.time}`, route: `${f.from} → ${f.to}` };
    setSent(s);
    setMore([]);
    signup({ name: f.name, phone: f.phone });
    try {
      localStorage.setItem(key, JSON.stringify(s));
      saveMe({ ...getMe(), name: f.name, phone: f.phone, email: f.email || getMe().email });
      const mine = JSON.parse(localStorage.getItem('hmz-mine') || '{"drivers":[],"bookings":[]}');
      mine.drivers = mine.drivers.filter((x) => x.slug !== d.slug);
      mine.drivers.unshift({ slug: d.slug, name: d.name, car: d.car, city: d.city, googleReview: d.googleReview, appPct: d.appPct || 0 });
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

  const Q = { train: ITrain, plane: IPlane };
  const pickTo = (to) => { setF((v) => ({ ...v, to })); setGeo((g) => ({ ...g, to: null })); };
  const LangSw = () => (
    <div className="cu-lang" role="group" aria-label="Langue / Language">
      <button type="button" aria-pressed={lang === 'fr'} onClick={() => setLang('fr')}>FR</button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
    </div>
  );
  const statusText = st === 'pending' ? t.pendingTxt(d.name) : st === 'accepted' ? t.acceptedTxt(d.name, sent?.price) : st === 'enroute' ? t.enrouteTxt(d.name)
    : st === 'arrived' ? t.arrivedTxt(d.name, car) : st === 'refused' ? t.refusedTxt(d.name) : st === 'done' ? t.doneTxt : '';

  return (
    <div className="cu pp" lang={lang} style={brandStyle(null)}>
      {intro && d.verified && !sent && <Onboarding driver={d.name} start={d.slug} onDone={() => { const me = getMe(); setF((x) => ({ ...x, name: me.name || x.name, phone: me.phone || x.phone })); signup(me); setIntro(false); try { window.scrollTo({ top: 0 }); } catch { /* rien */ } }} />}
      <header className="pp-hero">
        <div className="pp-hero-top"><span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}><HomeLink /><span className="pp-kicker">{d.taxi ? t.taxi : t.driver}</span></span><LangSw /></div>
        {!sent ? (
          <>
            <div className="pp-who">
              <span className="pp-mono" aria-hidden="true">{d.name[0]}</span>
              <div style={{ minWidth: 0 }}>
                <h1 className="pp-name">{d.name}</h1>
                {(car || d.city) && <div className="pp-sub">{[car, d.city].filter(Boolean).join(' · ')}</div>}
                {d.reviews?.count > 0 && <a href="#avis-clients" className="pp-rating" aria-label={`${String(d.reviews.avg).replace('.', ',')} sur 5, ${d.reviews.count} avis`}><span aria-hidden="true">★</span> {String(d.reviews.avg).replace('.', ',')} <small>· {d.reviews.count} avis</small></a>}
              </div>
            </div>
            <div className="pp-badges">
              {d.verified && <span className="pp-badge"><IShield />{lang === 'en' ? 'Verified driver' : 'Chauffeur vérifié'}</span>}
              <span className="pp-badge"><ICard />{t.onboard}</span>
              <span className="pp-badge">{t.noapp}</span>
            </div>
          </>
        ) : (
          <div className="pp-status" aria-live="polite">
            <div className="pp-kicker" style={{ marginBottom: 8 }}>{t.track} · {d.name}</div>
            <h1>{t.st[st] || st}</h1>
            {statusText && <p>{statusText}</p>}
            {!['refused', 'cancelled'].includes(st) && <div className="pp-track" aria-hidden="true">{t.steps.map((l, i) => <div key={l} className={i + 1 <= step ? 'on' : ''}>{l}</div>)}</div>}
          </div>
        )}
      </header>

      {!sent && !d.verified && (
        <div className="pp-sheet short">
          <section className="pp-card first">
            <div className="pp-card-h"><b>{lang === 'en' ? 'Bookings open soon' : 'Réservations bientôt ouvertes'}</b></div>
            <p style={{ margin: 0, color: 'var(--ink-2)' }}>{lang === 'en' ? `${d.name} is completing account verification (professional licence, insurance, vehicle). You can book as soon as it is approved.` : `${d.name} finalise la vérification de son compte (carte professionnelle, assurance, véhicule). Vous pourrez réserver dès qu’elle sera validée.`}</p>
          </section>
        </div>
      )}

      {!sent && d.verified && (
        <form className="pp-sheet mo-view" onSubmit={submit}>
          <section className="pp-card first">
            <div className="pp-card-h"><span className="n">1</span><b>{t.trip}</b></div>
            <div className="pp-legs">
              <div className="rail" aria-hidden="true"><i /><span /><i className="end" /></div>
              <div className="stack">
                <Address required label={t.from} value={f.from} placeholder={t.fromPh} onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
                {stops.map((x, i) => (
                  <div key={i} className="pp-stop">
                    <Address label={`${lang === 'en' ? 'Stop' : 'Arrêt'} ${stops.length > 1 ? i + 1 : ''}`.trim()} value={x.text} placeholder={lang === 'en' ? 'Address of the stop' : 'Adresse de l’arrêt'} onChange={(y) => setStops((a) => a.map((z, j) => (j === i ? { text: y.text, lat: y.lat, lon: y.lon } : z)))} />
                    <button type="button" className="pp-stop-x" onClick={() => setStops((a) => a.filter((_, j) => j !== i))} aria-label={lang === 'en' ? 'Remove this stop' : 'Retirer cet arrêt'}>×</button>
                  </div>
                ))}
                <Address required label={t.to} value={f.to} placeholder={t.toPh} onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
              </div>
            </div>
            {stops.length < 3 && <button type="button" className="pp-addstop" onClick={() => setStops((a) => [...a, { text: '', lat: null, lon: null }])}>+ {lang === 'en' ? 'Add a stop' : 'Ajouter un arrêt'}<small>{lang === 'en' ? 'price updated automatically' : 'prix recalculé automatiquement'}</small></button>}
            {(mePlaces.length > 0 || !f.from) && (
              <div className="pp-quick mine">
                {!f.from && <button type="button" id="pp-here" onClick={here} disabled={locating}>{locating ? (lang === 'en' ? 'Locating…' : 'Localisation…') : (lang === 'en' ? '◎ My location' : '◎ Ma position')}</button>}
                {mePlaces.map((p) => <button key={p.id} type="button" aria-pressed={f.from === p.text || f.to === p.text} onClick={() => usePlace(p)}><b>{placeLabel(p)}</b>&nbsp;{short(p.text)}</button>)}
                {f.from && f.to && <button type="button" onClick={swap} aria-label={lang === 'en' ? 'Swap pickup and drop-off' : 'Inverser départ et arrivée'}>⇅ {lang === 'en' ? 'Swap' : 'Inverser'}</button>}
              </div>
            )}
            <div className="pp-quick">
              {t.dests.map(([l, to, k]) => { const I = Q[k]; return <button key={l} type="button" aria-pressed={f.to === to} onClick={() => pickTo(to)}><I />{l}</button>; })}
            </div>
          </section>

          <section className="pp-card">
            <div className="pp-card-h"><span className="n">2</span><b>{t.when}</b></div>
            <div className="cu-row">
              <label className="field grow">{t.day}<input required type="date" value={f.date} min={todayStr()} onChange={set('date')} /></label>
              <label className="field grow">{t.hour}<input required type="time" value={f.time} onChange={set('time')} /></label>
            </div>
            {more.map((x, i) => (
              <div key={i} className="cu-row pp-more-trip">
                <label className="field grow">{lang === 'en' ? `Trip ${i + 2}` : `Trajet ${i + 2}`}<input type="date" value={x.date} min={todayStr()} onChange={(e) => setMore((m) => m.map((y, k) => (k === i ? { ...y, date: e.target.value } : y)))} /></label>
                <label className="field grow">{t.hour}<input type="time" value={x.time} onChange={(e) => setMore((m) => m.map((y, k) => (k === i ? { ...y, time: e.target.value } : y)))} /></label>
                <button type="button" className="pp-x" aria-label={lang === 'en' ? 'Remove' : 'Retirer'} onClick={() => setMore((m) => m.filter((_, k) => k !== i))}>×</button>
              </div>
            ))}
            {more.length < 14 && (
              <div className="pp-plan">
                <button type="button" className="pp-addstop" onClick={() => setMore((m) => { const last = m.length ? m[m.length - 1] : { date: f.date, time: f.time }; return [...m, { date: addDay(last.date || f.date), time: last.time || f.time }]; })}>
                  + {lang === 'en' ? 'Add another day (same trip)' : 'Planifier un autre jour (même trajet)'}
                </button>
                {more.length === 0 && <button type="button" className="pp-addstop" onClick={() => setMore(weekRest(f.date, f.time))}>+ {lang === 'en' ? 'Rest of the week' : 'Tous les jours jusqu’à vendredi'}</button>}
              </div>
            )}
            {more.length > 0 && <p className="pp-fine" style={{ margin: 0 }}>{lang === 'en' ? `${more.length + 1} trips will be sent to your driver, each at the price shown.` : `${more.length + 1} trajets seront envoyés à votre chauffeur, chacun au prix indiqué.`}</p>}
          </section>

          {est && (
            <div className="pp-price mo-pop" aria-live="polite">
              <div className="l">
                <b>{t.estimate}{est.app ? (lang === 'en' ? `, app discount −${est.appPct} %` : `, remise appli −${est.appPct} %`) : ''}</b>
                <small>{est.min} min · {String(est.km).replace('.', ',')} km{est.detail?.fixed ? ` · ${t.fixed}` : ''}{est.detail?.extras?.length ? ` · ${est.detail.extras.map((x) => `${x.label} +${x.pct} %`).join(', ')}` : ''}{est.detail?.applied === 'minimum' ? ` · ${t.minimum}` : ''}{est.detail?.stops ? ` · ${est.detail.stops} ${lang === 'en' ? (est.detail.stops > 1 ? 'stops' : 'stop') : (est.detail.stops > 1 ? 'arrêts' : 'arrêt')}` : ''}</small>
                {est.detail?.booking ? <small>{lang === 'en' ? `Booking supplement included: €${est.detail.booking}` : `Dont supplément réservation : ${est.detail.booking} €`}</small> : null}
                {est.far && <div className="pp-far">{lang === 'en' ? `That is a ${Math.round(est.km)} km trip. If that is not right, pick each address from the suggestions.` : `Trajet de ${Math.round(est.km)} km. Si ce n’est pas le bon trajet, choisissez chaque adresse dans la liste des suggestions.`}</div>}
                <small>{d.taxi ? (lang === 'en' ? 'Taxi: estimate at the regulated fare, the taximeter price applies.' : 'Taxi : estimation au tarif réglementé, le prix du taximètre fait foi.') : t.confirmPrice(d.name)}</small>
              </div>
              <span className="v">{est.app && est.full > est.price && <s>{est.full} €</s>}<span><Count value={est.price} /> €</span></span>
            </div>
          )}

          {d.appPct > 0 && (app
            ? <div className="pp-perk on">{lang === 'en' ? `App discount −${d.appPct} % applied to this ride` : `Remise appli −${d.appPct} % appliquée à cette course`}</div>
            : <InstallApp lang={lang} promo={d.appPct} driver={d.name} start={{ d: d.slug }} compact />)}

          <section className="pp-card">
            <div className="pp-card-h"><b>{lang === 'en' ? 'How will you pay?' : 'Comment souhaitez-vous payer ?'}</b></div>
            <div className="pp-pay" role="radiogroup">
              {[['card', lang === 'en' ? 'Card' : 'Carte bancaire', lang === 'en' ? 'Card terminal on board, contactless' : 'Terminal à bord, sans contact accepté'], ['cash', lang === 'en' ? 'Cash' : 'Espèces', lang === 'en' ? 'Paid to the driver at the end' : 'À régler au chauffeur à l’arrivée']].map(([k, l, s2]) => (
                <button key={k} type="button" role="radio" aria-checked={f.pay === k} className={f.pay === k ? 'on' : ''} onClick={() => setF((x) => ({ ...x, pay: k }))}><b>{l}</b><small>{s2}</small></button>
              ))}
            </div>
          </section>

          <section className="pp-card">
            <div className="pp-card-h"><span className="n">3</span><b>{t.who}</b></div>
            <label className="field">{t.name}<input required value={f.name} onChange={set('name')} autoComplete="name" /></label>
            <label className="field">{t.phone}<input required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
            {prefTxt && <p className="pp-note" style={{ margin: 0 }}>{lang === 'en' ? 'Your preferences are sent to the driver: ' : 'Vos préférences sont transmises au chauffeur : '}<b>{prefTxt}</b></p>}
            <details className="pp-more" open={Boolean(f.flight || f.note || f.weekly || Number(f.passengers) > 1)}>
              <summary>{lang === 'en' ? 'Add details (passengers, flight, luggage…)' : 'Ajouter des précisions (passagers, vol, bagages…)'}</summary>
              <div className="cu-row">
                <label className="field" style={{ width: 120 }}>{t.pax}<select value={f.passengers} onChange={set('passengers')}>{Array.from({ length: Math.max(4, Number(d.seats) || 4) }, (_, i) => <option key={i + 1}>{i + 1}</option>)}</select></label>
                <label className="field grow">{t.flight}<input value={f.flight} onChange={set('flight')} placeholder="AF1234 / TGV 7012" /></label>
              </div>
              {f.flight && <p className="pp-note">{t.flightHelp}</p>}
              <label className="field">{t.note}<textarea value={f.note} onChange={set('note')} placeholder={t.notePh} /></label>
              <label className="field">{t.email}<input type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
              <label className="check"><input type="checkbox" checked={f.weekly} onChange={set('weekly')} />{t.weekly}</label>
            </details>
          </section>

          <ul className="pp-trust">
            <li><span className="ico"><ITag /></span><span><b>{t.tPrice}</b>{t.tPriceS}</span></li>
            <li><span className="ico"><ICard /></span><span><b>{t.tPay}</b>{t.tPayS}</span></li>
            <li><span className="ico"><IUndo /></span><span><b>{t.tCancel}</b>{t.tCancelS}</span></li>
            <li><span className="ico"><IShield /></span><span><b>{lang === 'en' ? 'Verified driver' : 'Chauffeur vérifié'}</b>{lang === 'en' ? 'Professional licence, insurance and vehicle checked by our team.' : 'Carte pro, assurance et véhicule contrôlés par notre équipe.'}</span></li>
          </ul>

          {d.reviews?.items?.length > 0 && (
            <section className="pp-card pp-reviews" id="avis-clients">
              <div className="pp-kicker">{lang === 'en' ? 'Customer reviews' : 'Avis des clients'} · ★ {String(d.reviews.avg).replace('.', ',')} ({d.reviews.count})</div>
              {d.reviews.items.map((r, i) => (
                <figure key={i}>
                  <div className="pp-stars" aria-label={`${r.rating} sur 5`}>{'★'.repeat(r.rating)}<span>{'★'.repeat(5 - r.rating)}</span></div>
                  <blockquote>{r.comment}</blockquote>
                  <figcaption>{r.name} · {new Date(r.at).toLocaleDateString(lang === 'en' ? 'en-GB' : 'fr-FR', { month: 'long', year: 'numeric' })}</figcaption>
                </figure>
              ))}
            </section>
          )}

          {d.rates && (d.rates.fixed?.length > 0 || d.rates.perKm > 0) && (
            <section className="pp-card">
              <div className="pp-card-h"><b>{t.fares}</b></div>
              {d.rates.fixed?.map((x) => <div key={x.label} style={{ display: 'flex', gap: 10 }}><span style={{ flex: 1 }}>{x.label}</span><b>{x.price} €</b></div>)}
              {d.rates.perKm > 0 && <p className="pp-note">{t.pickup} {d.rates.pickup} € · {d.rates.perKm} € {t.km} · {t.min} {d.rates.minimum} €</p>}
            </section>
          )}

          {error && <div className="cu-error" role="alert">{error}</div>}
          <p className="pp-note" style={{ textAlign: 'center' }}>{t.noPay(d.name)} {lang === 'en' ? <>By booking you accept our <a href="/conditions">terms</a> and <a href="/confidentialite">privacy policy</a>.</> : <>En réservant, vous acceptez les <a href="/conditions">conditions</a> et la <a href="/confidentialite">politique de confidentialité</a>.</>}</p>
          <button type="button" className="cu-btn text" style={{ alignSelf: 'center' }} onClick={share}>{t.share}</button>

          <div className="pp-dock">
            <div className="pp-dock-in">
              <div className="sum">{est ? <><b>{est.price} €</b><small>{t.estimate}</small></> : <small style={{ display: 'block', maxWidth: 120 }}>{t.dockNo}</small>}</div>
              <button className="cu-btn brand" disabled={sending}>{sending ? t.sending : t.send}</button>
            </div>
          </div>
        </form>
      )}

      {sent && (
        <div className="pp-sheet short">
          {['accepted', 'enroute', 'arrived'].includes(st) && <Approach s={{ ...(info || {}), status: st, pos: live }} d={d} lang={lang} />}
          {sent.route && (
            <section className={`pp-card${['accepted', 'enroute', 'arrived'].includes(st) ? '' : ' first'}`}>
              <div className="pp-legs">
                <div className="rail" aria-hidden="true" style={{ paddingTop: 6 }}><i /><span style={{ minHeight: 22 }} /><i className="end" /></div>
                <div className="stack" style={{ gap: 18 }}>
                  <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{sent.from || sent.route}</div>
                  {sent.to && <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{sent.to}</div>}
                </div>
              </div>
              <p className="pp-note">{sent.date && sent.time ? new Date(`${sent.date}T${sent.time}:00`).toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : sent.when}{sent.price ? ` · ${sent.price} €, ${lang === 'en' ? 'paid on board' : 'à régler à bord'}` : ''}{sent.extra ? (lang === 'en' ? ` · + ${sent.extra} other planned trip${sent.extra > 1 ? 's' : ''}` : ` · + ${sent.extra} autre${sent.extra > 1 ? 's' : ''} trajet${sent.extra > 1 ? 's' : ''} planifié${sent.extra > 1 ? 's' : ''}`) : ''}</p>
            </section>
          )}
          {!app && st !== 'cancelled' && <InstallApp lang={lang} promo={d.appPct} driver={d.name} start={{ d: d.slug, b: sent.id }} persistent />}
          {['accepted', 'enroute'].includes(st) && <RidePrefs id={sent.id} name={d.name} onSend={sendMsg} lang={lang} />}
          {['accepted', 'enroute', 'arrived'].includes(st) && <ShareTrip id={sent.id} lang={lang} />}
          {st === 'done' && d.googleReview && <a className="cu-btn brand big full" href={d.googleReview} target="_blank" rel="noreferrer">{t.review}</a>}
          {['pending', 'accepted', 'enroute'].includes(st) && <ClientTools id={sent.id} lang={lang} onCancelled={() => setSent({ ...sent, status: 'cancelled' })} />}
          {st !== 'refused' && st !== 'cancelled' && (
            <>
              <h2 className="pp-h2">{t.chat(d.name)}</h2>
              <Chat light me="client" messages={msgs} quick={t.quick} onSend={sendMsg} placeholder={t.chatPh} sendLabel={t.sendMsg} />
            </>
          )}
          {st === 'done' && <a className="cu-btn quiet full" href={`/suivi/${sent.id}`}>{lang === 'en' ? 'Rate this ride' : 'Noter la course'}</a>}
          <Guide booking={sent.id} name={d.name} lang={lang} />
          <button className="cu-btn brand full" onClick={again}>{t.again}</button>
          <a href="/client" className="cu-btn quiet full">{t.space}</a>
          <button className="cu-btn text" style={{ alignSelf: 'center' }} onClick={share}>{t.share}</button>
        </div>
      )}
    </div>
  );
}
