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

  const initial = (p.name || '?').trim()[0]?.toUpperCase();
  const DESTS = lang === 'fr'
    ? [['Gare Lille Flandres', 'Gare Lille Flandres, Lille', 'train'], ['Gare Lille Europe', 'Gare Lille Europe, Lille', 'train'], ['Aéroport de Lille', 'Aéroport de Lille-Lesquin', 'plane'], ['Autre adresse', '', 'pin']]
    : [['Lille Flandres station', 'Gare Lille Flandres, Lille', 'train'], ['Lille Europe station', 'Gare Lille Europe, Lille', 'train'], ['Lille airport', 'Aéroport de Lille-Lesquin', 'plane'], ['Another address', '', 'pin']];
  const goCar = (to) => { if (to) { setF((v) => ({ ...v, to })); setGeo((g) => ({ ...g, to: null })); } setMode('car'); };
  const Glyph = ({ k }) => k === 'train'
    ? <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="3" width="12" height="13" rx="3" /><path d="M6 10h12M9 20l-1.5 1.5M15 20l1.5 1.5" /><circle cx="9.5" cy="13" r=".6" fill="currentColor" /><circle cx="14.5" cy="13" r=".6" fill="currentColor" /></svg>
    : k === 'plane'
      ? <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10.5 13.5L3 11l1.5-1.5 7.5 1L16.5 6a2 2 0 013 3L15 13.5l1 7.5-1.5 1.5-2.5-7.5" /></svg>
      : <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0113 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>;
  const Mark = ({ big }) => (logo
    ? <span className={`qx-mark${big ? ' big' : ''}`}><img src={logo} alt={p.name} /></span>
    : <span className={`qx-mark mono${big ? ' big' : ''}`} aria-hidden="true">{initial}</span>);

  const header = mode === 'home' ? (
    <header className={`qx-hero${cover ? ' photo' : ''}`} style={cover ? { backgroundImage: `url("${cover}")` } : undefined}>
      {!cover && <span className="qx-watermark" aria-hidden="true">{initial}</span>}
      <div className="qx-hero-top"><Mark /><Lang lang={lang} setLang={setLang} /></div>
      <div className="qx-hero-text">
        <div className="qx-eyebrow">{t.welcome}</div>
        <h1 className="qx-name">{p.name}</h1>
        {brand.tagline && <p className="qx-tag">{brand.tagline}</p>}
      </div>
    </header>
  ) : (
    <header className="qx-bar">
      <button type="button" className="qx-backbtn" onClick={() => setMode('home')} aria-label={t.back}><IconBack /></button>
      <div className="qx-bar-t"><b>{mode === 'chat' ? t.concierge : t.title}</b><span>{p.name}</span></div>
      <Mark />
    </header>
  );

  return (
    <div className="cu qx" style={style} lang={lang}>
      {header}
      <div className={mode === 'home' ? 'qx-sheet' : 'qx-page'}>
        {mode === 'home' && (
          <>
            {p.concierge && (
              <button type="button" className="qx-cta" onClick={() => setMode('chat')}>
                <span className="qx-cta-ico"><IconChat /></span>
                <span className="qx-cta-t"><b>{lang === 'fr' ? 'Votre concierge' : 'Your concierge'}</b><small>{lang === 'fr' ? 'Une question, une envie, un service : demandez, 24h/24, dans votre langue' : 'Any question or request, 24/7, in your language'}</small></span>
                <svg className="qx-chev" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
              </button>
            )}
            <button type="button" className={p.concierge ? 'qx-row' : 'qx-cta'} onClick={() => goCar('')}>
              <span className={p.concierge ? 'qx-row-ico' : 'qx-cta-ico'}><IconCar /></span>
              <span className="qx-cta-t"><b>{t.carT}</b><small>{t.carS}</small></span>
              <svg className="qx-chev" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
            <div className="qx-label">{lang === 'fr' ? 'Une voiture pour…' : 'A car to…'}</div>
            <div className="qx-dests">
              {DESTS.map(([l, to, k]) => (
                <button key={l} type="button" className="qx-dest" onClick={() => goCar(to)}>
                  <span className="qx-dest-ico"><Glyph k={k} /></span><span>{l}</span>
                </button>
              ))}
            </div>
            <ul className="qx-trust">
              <li>{lang === 'fr' ? 'Chauffeurs professionnels' : 'Professional drivers'}</li>
              <li>{lang === 'fr' ? 'Prix annoncé avant le départ' : 'Price shown upfront'}</li>
              <li>{lang === 'fr' ? 'Vous payez à bord' : 'Pay on board'}</li>
            </ul>
            <p className="qx-foot">{lang === 'fr' ? `Un service offert par ${p.name}` : `A service from ${p.name}`}</p>
          </>
        )}

        {mode === 'chat' && <Concierge code={code} name={p.name} lang={lang} kind={p.kind} onCar={() => setMode('car')} />}

        {mode === 'car' && (
          <form className="qx-form" onSubmit={submit}>
            <section className="qx-card">
              <div className="qx-card-t">{lang === 'fr' ? 'Votre trajet' : 'Your trip'}</div>
            <Address required label={t.from} value={f.from} onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
            <Address required label={t.to} value={f.to} placeholder={t.toPh} onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
            </section>
            <section className="qx-card">
              <div className="qx-card-t">{lang === 'fr' ? 'Quand ?' : 'When?'}</div>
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
            </section>
            <section className="qx-card">
              <div className="qx-card-t">{lang === 'fr' ? 'Pour le chauffeur' : 'For your driver'}</div>
            <div className="cu-row">
              <label className="field grow">{t.name}<input required autoComplete="name" value={f.name} onChange={set('name')} /></label>
              <label className="field" style={{ width: 112 }}>{ref}<input value={f.room} onChange={set('room')} /></label>
            </div>
            <div className="cu-row">
              <label className="field grow">{t.phone}<input required type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></label>
              <label className="field" style={{ width: 112 }}>{t.pax}<select value={f.passengers} onChange={set('passengers')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
            </div>
            <label className="field">{t.note}<input value={f.note} onChange={set('note')} /></label>
            </section>
            <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: -9999, width: 1, height: 1 }} />
            {err && <div className="cu-error" role="alert">{err}</div>}
            <div className="qx-submit"><button className="cu-btn brand big full" disabled={busy}>{busy ? '…' : t.go}</button></div>
            <p className="cu-faint" style={{ margin: 0 }}>{t.pay} {lang === 'en' ? <>By booking you accept our <a href="/conditions">terms</a> and <a href="/confidentialite">privacy policy</a>.</> : <>En réservant, vous acceptez les <a href="/conditions">conditions</a> et la <a href="/confidentialite">politique de confidentialité</a>.</>}</p>
          </form>
        )}
      </div>
    </div>
  );
}
