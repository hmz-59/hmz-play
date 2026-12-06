'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Address from '../../r/[slug]/Address';
import Concierge from '@/components/Concierge';

// Page ouverte par le QR code / la carte NFC posés dans l'établissement : le client commande sa voiture seul.
const REF = { hotel: 'Chambre', restaurant: 'Table', bar: 'Table', sante: 'Chambre / service', entreprise: 'Bureau / service', evenement: 'Table / salle', conciergerie: 'Logement', autre: 'Référence' };
const T = {
  fr: { title: 'Réservez votre voiture', sub: 'Un chauffeur professionnel vient vous chercher ici.', from: 'Départ', to: 'Destination', toPh: 'Gare, aéroport, adresse…', now: 'Dès que possible', later: 'Plus tard', day: 'Jour', hour: 'Heure', name: 'Votre nom', phone: 'Votre téléphone', pax: 'Passagers', note: 'Bagages, siège enfant… (facultatif)', go: 'Commander la voiture', pay: 'Vous réglez directement au chauffeur, à bord. Le prix vous est indiqué avant la prise en charge.', dead: 'Ce QR code n’est plus actif. Adressez-vous à l’accueil.' },
  en: { title: 'Book your car', sub: 'A professional driver picks you up right here.', from: 'Pick-up', to: 'Destination', toPh: 'Station, airport, address…', now: 'As soon as possible', later: 'Later', day: 'Day', hour: 'Time', name: 'Your name', phone: 'Your phone', pax: 'Passengers', note: 'Luggage, child seat… (optional)', go: 'Book the car', pay: 'You pay the driver directly, on board. The price is shown before pick-up.', dead: 'This QR code is no longer active. Please ask the front desk.' },
};
const paris = (ms) => {
  const d = new Date(ms);
  return { date: d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }), time: d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }) };
};

export default function Etablissement() {
  const params = useParams();
  const code = params.code;
  const [p, setP] = useState(null);
  const [lang, setLang] = useState('fr');
  const [mode, setMode] = useState('chat');
  const [when, setWhen] = useState('now');
  const [f, setF] = useState({ from: '', to: '', date: paris(Date.now()).date, time: '', name: '', phone: '', room: '', passengers: 1, note: '', website: '' });
  const [geo, setGeo] = useState({ from: null, to: null });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const t = T[lang];
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !/^fr/i.test(navigator.language || 'fr')) setLang('en');
    fetch(`/api/etablissement?code=${encodeURIComponent(code)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setP({ dead: true });
      setP(j); setF((v) => ({ ...v, from: j.address || '' }));
    }).catch(() => setP({ dead: true }));
  }, [code]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const at = when === 'now' ? paris(Date.now() + 10 * 60e3) : { date: f.date, time: f.time };
    const r = await fetch('/api/etablissement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...f, ...at, lang, fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.id) { location.href = `/suivi/${j.id}`; return; }
    setErr(j.error || 'Pas de connexion, réessayez');
  };
  if (!p) return <div className="light-page" style={{ minHeight: '100vh' }} />;
  if (p.dead) return <div className="light-page" style={{ minHeight: '100vh' }}><div className="wrap" style={{ padding: 24, fontWeight: 600 }}>{t.dead}</div></div>;
  if (p.concierge && mode === 'chat') return (
    <div className="light-page" style={{ minHeight: '100vh' }}>
      <div className="wrap col" style={{ padding: 20, gap: 14 }}>
        <div>
          <div style={{ fontWeight: 600, color: '#3d4652' }}>{p.name}</div>
          <h1 style={{ fontSize: 28, lineHeight: 1.1, margin: '4px 0 0' }}>{lang === 'fr' ? 'Votre concierge' : 'Your concierge'}</h1>
        </div>
        <Concierge code={code} name={p.name} lang={(typeof navigator !== 'undefined' && (navigator.language || '').slice(0, 2)) === 'fr' ? 'fr' : 'en'} onCar={() => setMode('car')} />
      </div>
    </div>
  );
  return (
    <div className="light-page" style={{ minHeight: '100vh' }}>
      <form className="wrap col" style={{ padding: 20, gap: 14 }} onSubmit={submit}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 600, color: '#3d4652' }}>{p.concierge ? <button type="button" className="bk-link" onClick={() => setMode('chat')}>← {lang === 'fr' ? 'Concierge' : 'Concierge'}</button> : p.name}</div>
          <div className="seg" style={{ width: 96 }}><button type="button" className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>FR</button><button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button></div>
        </div>
        <div>
          <h1 style={{ fontSize: 30, lineHeight: 1.1, margin: 0 }}>{t.title}</h1>
          <div style={{ color: '#3d4652', marginTop: 6 }}>{t.sub}</div>
        </div>
        <Address required label={t.from} value={f.from} onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
        <Address required label={t.to} value={f.to} placeholder={t.toPh} onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
        <div className="seg"><button type="button" className={when === 'now' ? 'on' : ''} onClick={() => setWhen('now')}>{t.now}</button><button type="button" className={when === 'later' ? 'on' : ''} onClick={() => setWhen('later')}>{t.later}</button></div>
        {when === 'later' && (
          <div className="row">
            <label className="field grow">{t.day}<input required type="date" min={paris(Date.now()).date} value={f.date} onChange={set('date')} /></label>
            <label className="field grow">{t.hour}<input required type="time" value={f.time} onChange={set('time')} /></label>
          </div>
        )}
        <div className="row">
          <label className="field grow">{t.name}<input required autoComplete="name" value={f.name} onChange={set('name')} /></label>
          <label className="field" style={{ width: 110 }}>{REF[p.kind] || REF.autre}<input value={f.room} onChange={set('room')} /></label>
        </div>
        <div className="row">
          <label className="field grow">{t.phone}<input required type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></label>
          <label className="field" style={{ width: 110 }}>{t.pax}<select value={f.passengers} onChange={set('passengers')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
        </div>
        <label className="field">{t.note}<input value={f.note} onChange={set('note')} /></label>
        <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: -9999, width: 1, height: 1 }} />
        {err && <div style={{ color: '#c0392b', fontWeight: 600 }}>{err}</div>}
        <button className="btn big full" style={{ background: '#07090b', color: '#f4f6f8' }} disabled={busy}>{busy ? '…' : t.go}</button>
        <div className="small" style={{ color: '#3d4652' }}>{t.pay} {lang === 'en' ? <>By booking you accept our <a href="/conditions">terms</a> and <a href="/confidentialite">privacy policy</a>.</> : <>En réservant, vous acceptez les <a href="/conditions">conditions</a> et la <a href="/confidentialite">politique de confidentialité</a>.</>}</div>
      </form>
    </div>
  );
}
