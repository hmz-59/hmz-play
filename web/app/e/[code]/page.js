'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Address from '../../r/[slug]/Address';
import Concierge from '@/components/Concierge';
import { brandStyle, safeImg } from '@/components/brandStyle';
import { IconCar, IconChat, IconBack } from '@/components/cuIcons';

// Page ouverte par le QR code / la carte NFC posés dans l'établissement : aux couleurs de l'établissement,
// le client commande sa voiture seul ou pose sa question au concierge.
const REF = {
  fr: { hotel: 'Chambre', restaurant: 'Table', bar: 'Table', sante: 'Chambre / service', entreprise: 'Bureau', evenement: 'Table / salle', conciergerie: 'Logement', autre: 'Référence' },
  en: { hotel: 'Room', restaurant: 'Table', bar: 'Table', sante: 'Room / ward', entreprise: 'Office', evenement: 'Table / room', conciergerie: 'Apartment', autre: 'Reference' },
};
const T = {
  fr: {
    welcome: 'Bienvenue', carT: 'Commander une voiture', carS: 'Un chauffeur vient vous chercher ici', askT: 'Poser une question au concierge', askS: 'Réponse immédiate, dans votre langue',
    title: 'Votre voiture', sub: 'Un chauffeur professionnel vient vous chercher ici.', from: 'Départ', to: 'Destination', toPh: 'Gare, aéroport, adresse…', now: 'Dès que possible', later: 'Plus tard',
    day: 'Jour', hour: 'Heure', name: 'Votre nom', phone: 'Votre téléphone', pax: 'Passagers', note: 'Bagages, siège enfant… (facultatif)', go: 'Commander la voiture',
    pay: 'Vous réglez directement au chauffeur, à bord. Le prix vous est indiqué avant la prise en charge.', dead: 'Ce QR code n’est plus actif. Adressez-vous à l’accueil.',
    back: 'Retour', concierge: 'Concierge', err: 'Pas de connexion, réessayez',
  },
  en: {
    welcome: 'Welcome', carT: 'Book a car', carS: 'A driver picks you up right here', askT: 'Ask the concierge', askS: 'Instant answer, in your language',
    title: 'Your car', sub: 'A professional driver picks you up right here.', from: 'Pick-up', to: 'Destination', toPh: 'Station, airport, address…', now: 'As soon as possible', later: 'Later',
    day: 'Day', hour: 'Time', name: 'Your name', phone: 'Your phone', pax: 'Passengers', note: 'Luggage, child seat… (optional)', go: 'Book the car',
    pay: 'You pay the driver directly, on board. The price is shown before pick-up.', dead: 'This QR code is no longer active. Please ask the front desk.',
    back: 'Back', concierge: 'Concierge', err: 'No connection, please retry',
  },
};
const paris = (ms) => {
  const d = new Date(ms);
  return { date: d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }), time: d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }) };
};

function Lang({ lang, setLang }) {
  return (
    <div className="cu-lang" role="group" aria-label="Langue / Language">
      <button type="button" aria-pressed={lang === 'fr'} onClick={() => setLang('fr')}>FR</button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
    </div>
  );
}

export default function Etablissement() {
  const params = useParams();
  const code = params.code;
  const [p, setP] = useState(null);
  const [lang, setLang] = useState('fr');
  const [mode, setMode] = useState('home');
  const [when, setWhen] = useState('now');
  const [f, setF] = useState({ from: '', to: '', date: paris(Date.now()).date, time: '', name: '', phone: '', room: '', passengers: 1, note: '', website: '' });
  const [geo, setGeo] = useState({ from: null, to: null });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const t = T[lang];
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !/^fr/i.test(navigator.language || 'fr')) setLang('en');
    let me = {};
    try { me = JSON.parse(localStorage.getItem('hmz-me') || '{}'); } catch { /* rien */ }
    fetch(`/api/etablissement?code=${encodeURIComponent(code)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setP({ dead: true });
      setP(j); setF((v) => ({ ...v, from: j.address || '', name: me.name || '', phone: me.phone || '' }));
      if (!j.concierge) setMode('car');
    }).catch(() => setP({ dead: true }));
  }, [code]);
  useEffect(() => { if (typeof window !== 'undefined') window.scrollTo(0, 0); }, [mode]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const at = when === 'now' ? paris(Date.now() + 10 * 60e3) : { date: f.date, time: f.time };
    const r = await fetch('/api/etablissement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...f, ...at, lang, fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.id) {
      try { localStorage.setItem('hmz-me', JSON.stringify({ ...JSON.parse(localStorage.getItem('hmz-me') || '{}'), name: f.name, phone: f.phone })); } catch { /* rien */ }
      location.href = `/suivi/${j.id}`; return;
    }
    setErr(j.error || t.err);
  };

  const brand = p?.brand || {};
  const style = brandStyle(brand.color);
  if (!p) return <div className="cu" style={style} />;
  if (p.dead) return <div className="cu" style={style}><div className="cu-wrap" style={{ paddingTop: 40 }}><p className="cu-h">{t.dead}</p></div></div>;

  const logo = safeImg(brand.logo);
  const cover = safeImg(brand.cover);
  const ref = REF[lang][p.kind] || REF[lang].autre;

  // En-tête de l'établissement : grand sur l'accueil, compact dans le concierge et la commande
  const header = mode === 'home' ? (
    <header className={`cu-house${cover ? ' has-cover' : ''}`}>
      {cover && <div className="cu-house-cover" style={{ backgroundImage: `url("${cover}")` }} aria-hidden="true" />}
      <div className="cu-house-top">
        {logo ? <span className="cu-logo-chip"><img className="cu-logo" src={logo} alt={p.name} /></span> : <span />}
        <Lang lang={lang} setLang={setLang} />
      </div>
      <div>
        <div className="cu-small" style={{ opacity: 0.8, marginTop: 28 }}>{t.welcome}</div>
        <h1 className="cu-display cu-house-name" style={{ marginTop: 4 }}>{p.name}</h1>
        {brand.tagline && <div className="cu-house-tag">{brand.tagline}</div>}
        <hr className="cu-house-rule" />
      </div>
    </header>
  ) : (
    <header className="cu-house" style={{ paddingBottom: 18 }}>
      <div className="cu-house-top">
        {p.concierge
          ? <button type="button" className="cu-back" onClick={() => setMode('home')}><IconBack />{t.back}</button>
          : (logo ? <span className="cu-logo-chip"><img className="cu-logo" src={logo} alt={p.name} style={{ height: 30 }} /></span> : <span />)}
        <Lang lang={lang} setLang={setLang} />
      </div>
      <div className="cu-display" style={{ fontSize: 26, marginTop: 14 }}>{mode === 'chat' ? t.concierge : t.title}</div>
      <div className="cu-small" style={{ opacity: 0.82, marginTop: 4 }}>{p.name}</div>
    </header>
  );

  return (
    <div className="cu" style={style} lang={lang}>
      <div className="cu-wrap">
        {header}

        {mode === 'home' && (
          <nav className="cu-doors" aria-label={p.name}>
            <button type="button" className="cu-door primary" onClick={() => setMode('car')}>
              <b>{t.carT}</b><span>{t.carS}</span><i><IconCar /></i>
            </button>
            <button type="button" className="cu-door" onClick={() => setMode('chat')}>
              <b>{t.askT}</b><span>{t.askS}</span><i><IconChat /></i>
            </button>
          </nav>
        )}

        {mode === 'chat' && <Concierge code={code} name={p.name} lang={lang} kind={p.kind} onCar={() => setMode('car')} />}

        {mode === 'car' && (
          <form className="cu-wrap" style={{ padding: 0, gap: 14 }} onSubmit={submit}>
            <p className="cu-muted" style={{ margin: 0 }}>{t.sub}</p>
            <Address required label={t.from} value={f.from} onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
            <Address required label={t.to} value={f.to} placeholder={t.toPh} onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
            <div className="cu-seg" role="group" aria-label={t.hour}>
              <button type="button" aria-pressed={when === 'now'} onClick={() => setWhen('now')}>{t.now}</button>
              <button type="button" aria-pressed={when === 'later'} onClick={() => setWhen('later')}>{t.later}</button>
            </div>
            {when === 'later' && (
              <div className="cu-row">
                <label className="field grow">{t.day}<input required type="date" min={paris(Date.now()).date} value={f.date} onChange={set('date')} /></label>
                <label className="field grow">{t.hour}<input required type="time" value={f.time} onChange={set('time')} /></label>
              </div>
            )}
            <div className="cu-row">
              <label className="field grow">{t.name}<input required autoComplete="name" value={f.name} onChange={set('name')} /></label>
              <label className="field" style={{ width: 112 }}>{ref}<input value={f.room} onChange={set('room')} /></label>
            </div>
            <div className="cu-row">
              <label className="field grow">{t.phone}<input required type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></label>
              <label className="field" style={{ width: 112 }}>{t.pax}<select value={f.passengers} onChange={set('passengers')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
            </div>
            <label className="field">{t.note}<input value={f.note} onChange={set('note')} /></label>
            <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: -9999, width: 1, height: 1 }} />
            {err && <div className="cu-error" role="alert">{err}</div>}
            <button className="cu-btn brand big full" disabled={busy}>{busy ? '…' : t.go}</button>
            <p className="cu-faint" style={{ margin: 0 }}>{t.pay} {lang === 'en' ? <>By booking you accept our <a href="/conditions">terms</a> and <a href="/confidentialite">privacy policy</a>.</> : <>En réservant, vous acceptez les <a href="/conditions">conditions</a> et la <a href="/confidentialite">politique de confidentialité</a>.</>}</p>
          </form>
        )}
      </div>
    </div>
  );
}
