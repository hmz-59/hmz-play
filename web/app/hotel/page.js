'use client';
import { useCallback, useEffect, useState } from 'react';
import Address from '../r/[slug]/Address';
import Chat from '@/components/Chat';
import { enablePush } from '@/lib/pushClient';
import QRCode from 'qrcode';

const KINDS = [['hotel', 'Hôtel'], ['restaurant', 'Restaurant'], ['bar', 'Bar, club'], ['sante', 'Clinique, santé'], ['entreprise', 'Entreprise'], ['evenement', 'Événements, salle'], ['conciergerie', 'Conciergerie, location'], ['autre', 'Autre']];
const REF = { hotel: 'Chambre', restaurant: 'Table', bar: 'Table', sante: 'Chambre', entreprise: 'Service', evenement: 'Salle', conciergerie: 'Logement', autre: 'Réf.' };
const PAY_SHORT = { driver: 'Payée par le client', room: 'Payée par l’établissement', account: 'Payée par l’établissement' };
const euros = (n) => `${Number(n || 0).toLocaleString('fr-FR')} €`;

const STATUS = { pending: 'En attente', accepted: 'Confirmée', enroute: 'Chauffeur en route', arrived: 'Chauffeur sur place', done: 'Terminée', refused: 'Personne de dispo', cancelled: 'Annulée' };
const COLOR = { pending: 'var(--orange)', refused: 'var(--red)', cancelled: 'var(--muted)' };
const fmtDate = (d) => { try { return new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); } catch { return d; } };
const todayStr = () => new Date().toLocaleDateString('fr-CA');

export default function Hotel() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('book');
  useEffect(() => { const t = new URLSearchParams(location.search).get('tab'); if (t) setTab(t); }, []);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const r = await fetch('/api/partner', { cache: 'no-store' }).catch(() => null);
    if (!r) return setErr('Pas de connexion');
    if (r.status === 401) { location.href = '/connexion?type=hotel'; return; }
    const j = await r.json(); if (!r.ok) return setErr(j.error || 'Erreur');
    setErr(''); setData(j);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  const act = useCallback(async (body, url = '/api/partner') => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (!r) { setErr('Pas de connexion'); return false; }
    const j = await r.json(); if (!r.ok) { setErr(j.error || 'Erreur'); return false; }
    setErr(''); setData(j); return true;
  }, []);
  if (!data) return <div className="wrap" style={{ padding: 24 }}><div className="muted">{err || 'Chargement…'}</div></div>;
  const active = data.bookings.filter((b) => ['pending', 'accepted', 'enroute', 'arrived'].includes(b.status));
  const newReq = data.requests.filter((r) => r.status === 'new').length;
  return (
    <div className="wrap">
      <header className="row" style={{ padding: '18px 18px 8px', gap: 12 }}>
        {data.partner.brand?.logo
          ? <img src={data.partner.brand.logo} alt="" style={{ width: 42, height: 42, borderRadius: 12, objectFit: 'contain', background: '#fff', padding: 3 }} />
          : <div style={{ width: 42, height: 42, borderRadius: 12, background: data.partner.brand?.color || 'var(--text)', color: '#fff', fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{(data.partner.name || '?').trim()[0]?.toUpperCase()}</div>}
        <div className="grow"><div style={{ fontSize: 18, fontWeight: 700 }}>{data.partner.name}</div><div className="small muted">Votre espace établissement</div></div>
      </header>
      {err && <div style={{ margin: '0 16px', color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
      <main className="col grow" style={{ padding: '8px 16px 16px' }}>
        {tab === 'book' && <Book data={data} act={act} done={() => setTab('rides')} go={setTab} />}
        {tab === 'rides' && <Rides data={data} act={act} />}
        {tab === 'report' && <Report data={data} />}
        {tab === 'concierge' && <><Requests data={data} act={act} /><ConciergeSettings data={data} act={act} /></>}
        {(tab === 'app' || tab === 'qr') && <><BrandCard data={data} act={act} setData={setData} setErr={setErr} /><QrTab data={data} /></>}
        {tab === 'report' && <Bills data={data} />}
        {tab === 'report' && <Releve data={data} />}
        {(tab === 'settings' || tab === 'drivers') && <><Drivers data={data} act={act} /><Team data={data} act={act} /><Settings data={data} act={act} /></>}
      </main>
      <nav className="tabs" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}>
        {[['book', 'Réserver'], ['rides', 'Courses'], ['concierge', 'Clients'], ['app', 'Mon app'], ['report', 'Bilan'], ['settings', 'Réglages']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); window.scrollTo(0, 0); }}>{label}{id === 'rides' && active.length > 0 && <span className="dot">{active.length}</span>}{id === 'concierge' && newReq > 0 && <span className="dot">{newReq}</span>}</button>
        ))}
      </nav>
    </div>
  );
}

// Réserver pour un client en 3 étapes : où, quand, pour qui. Un geste par étape, rien d'obligatoire en trop.
const pad = (n) => String(n).padStart(2, '0');
const inMinutes = (m) => { const d = new Date(Date.now() + m * 60e3); const p = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d); const g = (t) => p.find((x) => x.type === t).value; const mm = Math.ceil(Number(g('minute')) / 5) * 5; const h = Number(g('hour')) + (mm === 60 ? 1 : 0); return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${pad(h % 24)}:${pad(mm % 60)}` }; };
const DEST = ['Gare Lille Flandres, Lille', 'Gare Lille Europe, Lille', 'Aéroport de Lille-Lesquin'];

function Book({ data, act, done, go }) {
  const ok = data.drivers.filter((d) => d.status === 'accepted');
  const [f, setF] = useState({ from: data.partner.address || '', to: '', date: todayStr(), time: '', guest: '', phone: '', room: '', flight: '', passengers: 1, note: '', driverId: '', pay: 'driver' });
  const [when, setWhen] = useState('');
  const [editFrom, setEditFrom] = useState(!data.partner.address);
  const [more, setMore] = useState(false);
  const [geo, setGeo] = useState({ from: null, to: null });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (!ok.length && !data.partner.network) return (
    <div className="card col" style={{ gap: 12 }}>
      <div className="section-title">Bienvenue</div>
      <div className="muted">Pour réserver, il vous faut au moins un chauffeur. Invitez ceux avec qui vous travaillez déjà, ou activez le réseau de chauffeurs vérifiés.</div>
      <button type="button" className="btn main full" onClick={() => go('settings')}>Ajouter un chauffeur</button>
    </div>
  );
  // destinations déjà utilisées par l'établissement en premier
  const recent = [...new Set(data.bookings.map((b) => b.to).filter(Boolean))].slice(0, 3);
  const chips = [...new Set([...recent, ...DEST])].slice(0, 4);
  const pickWhen = (k) => { setWhen(k); if (k === 'now') setF((v) => ({ ...v, ...inMinutes(15) })); if (k === '30') setF((v) => ({ ...v, ...inMinutes(30) })); if (k === 'later') setF((v) => ({ ...v, date: todayStr(), time: '' })); };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    const ok2 = await act({ action: 'book', ...f, fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon });
    setBusy(false); if (ok2) done();
  };
  const ready = f.from && f.to && f.date && f.time && f.guest && f.phone;
  return (
    <form className="col bk" onSubmit={submit}>
      <div className="section-title">Commander une voiture</div>
      {data.aiOn && <AiFill onFill={(x) => {
        setF((v) => ({ ...v, ...Object.fromEntries(Object.entries(x).filter(([, val]) => val !== '' && val != null)) }));
        if (x.from) setEditFrom(true);
        if (x.date && x.time) setWhen('later');
        if (x.flight || x.room || x.note || (x.passengers || 1) > 1) setMore(true);
      }} />}

      <section className="bk-step">
        <div className="bk-n">1</div>
        <div className="bk-body">
          <div className="bk-q">Où va votre client ?</div>
          <Address required label="Destination" value={f.to} placeholder="Gare, aéroport, adresse…" onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
          <div className="bk-chips">{chips.map((c) => <button key={c} type="button" className={f.to === c ? 'on' : ''} onClick={() => { setF((v) => ({ ...v, to: c })); setGeo((g) => ({ ...g, to: null })); }}>{c.split(',')[0]}</button>)}</div>
          {editFrom
            ? <Address required label="Départ" value={f.from} placeholder="Adresse de prise en charge" onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
            : <div className="muted small">Départ : {f.from} · <button type="button" className="bk-link" onClick={() => setEditFrom(true)}>changer</button></div>}
        </div>
      </section>

      <section className="bk-step">
        <div className="bk-n">2</div>
        <div className="bk-body">
          <div className="bk-q">Quand ?</div>
          <div className="seg">{[['now', 'Dès que possible'], ['30', 'Dans 30 min'], ['later', 'Plus tard']].map(([k, l]) => <button key={k} type="button" className={when === k ? 'on' : ''} onClick={() => pickWhen(k)}>{l}</button>)}</div>
          {when === 'later' && (
            <div className="row">
              <label className="field grow">Jour<input required type="date" min={todayStr()} value={f.date} onChange={set('date')} /></label>
              <label className="field grow">Heure<input required type="time" value={f.time} onChange={set('time')} /></label>
            </div>
          )}
          {when && when !== 'later' && <div className="muted small">Prise en charge vers {f.time}.</div>}
        </div>
      </section>

      <section className="bk-step">
        <div className="bk-n">3</div>
        <div className="bk-body">
          <div className="bk-q">Pour qui ?</div>
          <div className="row">
            <label className="field grow">Nom du client<input required value={f.guest} onChange={set('guest')} autoComplete="off" /></label>
            <label className="field" style={{ width: 96 }}>{REF[data.partner.kind] || 'Réf.'}<input value={f.room} onChange={set('room')} /></label>
          </div>
          <div className="row">
            <label className="field grow">Son téléphone<input required type="tel" value={f.phone} onChange={set('phone')} placeholder="Pour que le chauffeur le joigne" /></label>
            <label className="field" style={{ width: 96 }}>Passagers<select value={f.passengers} onChange={set('passengers')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
          </div>
          {data.partner.account && <label className="check"><input type="checkbox" checked={f.pay === 'account'} onChange={(e) => setF({ ...f, pay: e.target.checked ? 'account' : 'driver' })} />C’est nous qui payons cette course</label>}
          {f.pay === 'account' && <div className="muted small">Le chauffeur ne demande rien au client. La facture arrive dans votre onglet Bilan le 1er du mois ; elle passe à « réglée » quand le chauffeur confirme votre paiement.</div>}
          {!more ? <button type="button" className="bk-link" onClick={() => setMore(true)}>+ Vol ou train, consignes, chauffeur précis</button> : (
            <>
              <label className="field">Vol ou train (facultatif)<input value={f.flight} onChange={set('flight')} placeholder="AF1234" /></label>
              <label className="field">Consignes (facultatif)<input value={f.note} onChange={set('note')} placeholder="Bagages, siège enfant…" /></label>
              <label className="field">Chauffeur<select value={f.driverId} onChange={set('driverId')}>
                <option value="">{ok.length ? 'Tous mes chauffeurs en même temps' : 'Réseau de chauffeurs vérifiés'}</option>
                {ok.map((d) => <option key={d.id} value={d.id}>{d.name}{d.car ? ` · ${d.car}` : ''}{d.verified ? ' ✓ vérifié' : ''}</option>)}
              </select></label>
            </>
          )}
        </div>
      </section>

      <button className="btn main big full" disabled={busy || !ready}>{busy ? '…' : ready ? `Commander la voiture${f.time ? ` · ${f.time}` : ''}` : 'Complétez les 3 étapes'}</button>
      <div className="muted small">La course part à tous vos chauffeurs en même temps : le premier qui accepte la prend.{data.partner.network ? ' Si aucun n’est libre en 2 minutes, les chauffeurs vérifiés du réseau prennent le relais.' : ''} Vous êtes prévenu à chaque étape.</div>
    </form>
  );
}

function Rides({ data, act }) {
  const [open, setOpen] = useState(null);
  const [filter, setFilter] = useState('open');
  const list = data.bookings.filter((b) => (filter === 'open' ? ['pending', 'accepted', 'enroute', 'arrived'].includes(b.status) : !['pending', 'accepted', 'enroute', 'arrived'].includes(b.status)));
  return (
    <>
      <div className="section-title">Courses</div>
      <div className="seg"><button className={filter === 'open' ? 'on' : ''} onClick={() => setFilter('open')}>En cours</button><button className={filter === 'past' ? 'on' : ''} onClick={() => setFilter('past')}>Historique</button></div>
      {list.length === 0 && <div className="muted">Aucune course.</div>}
      {list.map((b) => (
        <div key={b.id} className="card">
          <div className="row"><span className="status grow" style={{ color: COLOR[b.status] || 'var(--accent)' }}>{STATUS[b.status]}{b.status === 'enroute' && b.eta ? ` · à ${b.eta} min` : ''}</span>{b.price && <span className="num">{b.price} €</span>}</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            {b.via === 'guest' && <span className="badge">Réservé par le client (QR)</span>}
            {b.network && <span className="badge">Réseau</span>}
            {b.payMode !== 'driver' && <span className="badge">{PAY_SHORT[b.payMode]}</span>}
            {b.rating && <span className="badge" style={{ color: 'var(--accent)' }}>{'★'.repeat(b.rating)} avis client</span>}
          </div>
          <div style={{ fontWeight: 600, marginTop: 4 }}>{fmtDate(b.date)} · {b.time} · {b.guest || 'Client'}{b.room ? ` (ch. ${b.room})` : ''}</div>
          <div className="muted small">{b.from} → {b.to}{b.flight ? ` · ${b.flight}` : ''}</div>
          <div className="small" style={{ marginTop: 4 }}>
            {b.driver ? <>Chauffeur : <b>{b.driver.name}</b>{b.driver.car ? ` · ${b.driver.car}` : ''}{b.driver.phone ? ` · ${b.driver.phone}` : ''}</> : b.waiting ? <span style={{ color: 'var(--orange)' }}>Proposée à {b.waiting}, en attente d’une réponse</span> : null}
          </div>
          {['pending', 'accepted', 'enroute', 'arrived'].includes(b.status) && (
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn small grow" onClick={() => setOpen(open === b.id ? null : b.id)}>Messages{b.messages.filter((m) => m.sender === 'driver' && !m.read).length ? ' ●' : ''}</button>
              {['pending', 'accepted'].includes(b.status) && <button className="btn danger small" onClick={() => act({ action: 'cancel', id: b.id })}>Annuler</button>}
            </div>
          )}
          {['pending', 'accepted', 'enroute', 'arrived'].includes(b.status) && <ShareTrack b={b} name={data.partner.name} />}
          {open === b.id && <div style={{ marginTop: 8 }}><Chat me="client" messages={b.messages} quick={['Le client est à la réception', 'Le client a du retard']} onSend={(body, quick) => act({ action: 'message', id: b.id, body, quick })} placeholder="Message au chauffeur…" /></div>}
        </div>
      ))}
    </>
  );
}

// Lien de suivi pour le client : il voit son chauffeur arriver, peut lui écrire, puis laisse un avis.
function ShareTrack({ b, name }) {
  const [copied, setCopied] = useState(false);
  const link = `${typeof location !== 'undefined' ? location.origin : ''}/suivi/${b.id}`;
  const text = `${name} : votre chauffeur est réservé${b.time ? ` pour ${b.time}` : ''}. Suivez son arrivée ici : ${link}`;
  const phone = (b.phone || '').replace(/[^0-9+]/g, '');
  return (
    <div className="row" style={{ marginTop: 8, gap: 6 }}>
      <a className="btn small grow" href={`sms:${phone}?&body=${encodeURIComponent(text)}`}>Suivi par SMS</a>
      <a className="btn small grow" href={`https://wa.me/${phone.replace(/^0/, '33').replace('+', '')}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      <button type="button" className="btn small" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* rien */ } }}>{copied ? 'Copié ✓' : 'Copier'}</button>
    </div>
  );
}

// Remplir la réservation à partir du message du client (e-mail, WhatsApp, SMS), avec l'IA.
function AiFill({ onFill }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    setBusy(true); setMsg('');
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'booking', text }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.fields) { onFill(j.fields); setOpen(false); setText(''); setMsg('Réservation remplie. Vérifiez puis confirmez.'); } else setMsg(j.error || 'Réessayez dans un instant');
  };
  if (!open) return (
    <>
      <button type="button" className="btn full" onClick={() => setOpen(true)}>✦ Remplir à partir du message du client</button>
      {msg && <div className="muted small">{msg}</div>}
    </>
  );
  return (
    <div className="card col">
      <div className="label">Collez l’e-mail, le WhatsApp ou le SMS du client</div>
      <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ex. : Bonjour, nous arrivons demain par le vol AF1234 à 14h30, deux personnes, au nom de Martin…" />
      <div className="row">
        <button type="button" className="btn" onClick={() => setOpen(false)}>Annuler</button>
        <button type="button" className="btn main grow" disabled={busy || text.trim().length < 8} onClick={go}>{busy ? 'Lecture…' : 'Remplir la réservation'}</button>
      </div>
      {msg && <div className="small" style={{ color: 'var(--orange)' }}>{msg}</div>}
    </div>
  );
}

// Bilan du mois écrit par l'IA, à transmettre à la direction.
function AiSummary({ which }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => { setText(''); setErr(''); }, [which]);
  const go = async () => {
    setBusy(true); setErr('');
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'report', which }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok) setText(j.text); else setErr(j.error || 'Réessayez dans un instant');
  };
  if (!text) return (
    <>
      <button type="button" className="btn full" disabled={busy} onClick={go}>{busy ? 'Rédaction…' : '✦ Écrire le bilan pour la direction'}</button>
      {err && <div className="small" style={{ color: 'var(--orange)' }}>{err}</div>}
    </>
  );
  return (
    <div className="card col">
      <div className="label">Bilan pour la direction</div>
      <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{text}</div>
      <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* rien */ } }}>{copied ? 'Copié ✓' : 'Copier le texte'}</button>
    </div>
  );
}

function Report({ data }) {
  const [which, setWhich] = useState('now');
  const r = which === 'now' ? data.report : data.lastReport;
  const label = new Date(`${r.month}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const Cell = ({ v, l }) => <div className="card col" style={{ gap: 2 }}><div className="num" style={{ fontSize: 24 }}>{v}</div><div className="muted small">{l}</div></div>;
  return (
    <>
      <div className="section-title">Bilan de {label}</div>
      <div className="seg"><button className={which === 'now' ? 'on' : ''} onClick={() => setWhich('now')}>Ce mois-ci</button><button className={which === 'prev' ? 'on' : ''} onClick={() => setWhich('prev')}>Mois dernier</button></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Cell v={r.asked} l="courses envoyées aux chauffeurs" />
        <Cell v={r.rides} l="courses faites" />
        <Cell v={r.servedPct == null ? '—' : `${r.servedPct} %`} l="clients servis" />
        <Cell v={r.avgConfirmMin == null ? '—' : r.avgConfirmMin < 1 ? '< 1 min' : `${r.avgConfirmMin} min`} l="délai de confirmation moyen" />
        <Cell v={r.rating == null ? '—' : `${String(r.rating).replace('.', ',')} / 5`} l={`satisfaction (${r.reviews} avis)`} />
        <Cell v={euros(r.total)} l="montant des courses" />
        {data.partner.account && <Cell v={euros(r.onAccount)} l="payé par l’établissement" />}
        {data.partner.guideOn && <Cell v={r.guide?.views || 0} l="clients qui ont vu votre adresse" />}
        {data.partner.guideOn && <Cell v={r.guide?.clicks || 0} l="clients partis vers chez vous" />}
      </div>
      {data.partner.guideOn && <div className="muted small">Plus vous envoyez de courses aux chauffeurs, plus votre adresse est recommandée aux clients par le guide et le concierge.</div>}
      {r.concierge && (r.concierge.questions > 0 || r.concierge.reviews > 0 || r.concierge.direct > 0) && (
        <>
          {(r.concierge.sales + r.concierge.directSales) > 0 && (
            <div className="card col" style={{ gap: 4, borderColor: 'var(--accent)' }}>
              <div className="muted small">Ce que votre concierge vous a rapporté ce mois-ci</div>
              <div style={{ fontSize: 30, fontWeight: 800 }}>{euros(r.concierge.sales + r.concierge.directSales)}</div>
              <div className="muted small">{r.concierge.direct} réservation{r.concierge.direct > 1 ? 's' : ''} directe{r.concierge.direct > 1 ? 's' : ''} ({euros(r.concierge.directSales)}, soit environ {euros(Math.round(r.concierge.directSales * 0.15))} de commission de plateforme évitée) · {r.concierge.services} service{r.concierge.services > 1 ? 's' : ''} vendu{r.concierge.services > 1 ? 's' : ''} ({euros(r.concierge.sales)})</div>
            </div>
          )}
          <div className="label" style={{ marginTop: 8 }}>Votre concierge ce mois-ci</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Cell v={r.concierge.questions} l="questions traitées" />
            <Cell v={`${Math.round(r.concierge.questions * 3 / 60)} h`} l="de réception économisées (environ)" />
            <Cell v={r.concierge.services} l={`services vendus${r.concierge.sales ? ` · ${euros(r.concierge.sales)}` : ''}`} />
            <Cell v={r.concierge.transfers} l="chauffeurs réservés" />
            <Cell v={r.concierge.requests} l="demandes transmises" />
            <Cell v={r.concierge.reviews} l="clients envoyés vers vos avis Google" />
            <Cell v={r.concierge.bookingLinks} l="clients envoyés vers votre réservation en direct" />
          </div>
        </>
      )}
      {data.partner.guideOn && <div className="muted small">Vos chauffeurs recommandent votre établissement à leurs propres passagers, dans « Les bonnes adresses ».</div>}
      {data.aiOn && <AiSummary which={which} />}
      <div className="muted small">{r.byGuests} course{r.byGuests > 1 ? 's' : ''} commandée{r.byGuests > 1 ? 's' : ''} par vos clients eux-mêmes (QR) · {r.network} assurée{r.network > 1 ? 's' : ''} par le réseau de secours.</div>
      {r.drivers.length > 0 && <div className="label" style={{ marginTop: 8 }}>Par chauffeur</div>}
      {r.drivers.map((d) => (
        <div key={d.id} className="card row"><div className="grow" style={{ fontWeight: 600 }}>{d.name}</div><div className="muted small">{d.rides} course{d.rides > 1 ? 's' : ''} · {euros(d.total)}{d.rating ? ` · ★ ${String(d.rating).replace('.', ',')}` : ''}</div></div>
      ))}
      {r.comments.length > 0 && <div className="label" style={{ marginTop: 8 }}>Ce que disent vos clients</div>}
      {r.comments.map((c, i) => <div key={i} className="card"><div style={{ color: 'var(--accent)' }}>{'★'.repeat(c.rating)}</div><div>{c.comment}</div></div>)}
    </>
  );
}

// Demandes envoyées par les clients au concierge : traduites, avec la chambre, à cocher quand c'est fait.
function Requests({ data, act }) {
  const [old, setOld] = useState(false);
  const fresh = data.requests.filter((r) => r.status === 'new');
  const done = data.requests.filter((r) => r.status === 'done').slice(0, 15);
  const at = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <>
      <div className="section-title">Demandes des clients</div>
      {!fresh.length && <div className="muted small">Aucune demande en attente. Quand un client demande quelque chose au concierge, ça arrive ici, traduit en français, et vous êtes prévenu.</div>}
      {fresh.map((r) => <RequestItem key={r.id} r={r} act={act} at={at} />)}
      {done.length > 0 && <button type="button" className="bk-link" onClick={() => setOld(!old)}>{old ? 'Masquer' : 'Voir'} les demandes traitées</button>}
      {old && done.map((r) => <RequestItem key={r.id} r={r} act={act} at={at} />)}
    </>
  );
}

function RequestItem({ r, act, at }) {
  const [reply, setReply] = useState('');
  const [fiche, setFiche] = useState(true);
  const [amount, setAmount] = useState('');
  return (
    <div className="card col" style={{ gap: 6, opacity: r.status === 'done' ? 0.6 : 1 }}>
      <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
        <div className="grow" style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{r.kind === 'service' ? `Service : ${r.service}${r.price ? ` · ${euros(r.price)}` : ''}` : r.kind === 'question' ? 'Question sans réponse dans votre fiche' : r.kind === 'reservation' ? 'Réservation directe à confirmer' : 'Demande'}{r.room ? ` · ${r.room}` : ''}{r.guest ? ` · ${r.guest}` : ''}</div>
          <div>{r.body}</div>
          {r.kind === 'reservation' && r.contact && <div className="small">Contact : <b>{r.contact}</b></div>}
          {r.kind === 'reservation' && r.amount != null && <div className="small" style={{ color: 'var(--accent)' }}>Confirmée · {euros(r.amount)} sans commission</div>}
          {r.original && <div className="muted small">Écrit par le client{r.lang ? ` (${r.lang.toUpperCase()})` : ''} : {r.original}</div>}
          <div className="muted small">{at(r.at)}</div>
        </div>
        {r.status === 'new' && r.kind === 'reservation' && <button className="btn main small" onClick={() => act({ action: 'requestDone', id: r.id, reply, amount }, '/api/concierge/admin')}>Confirmée ✓</button>}
        {r.status === 'new' && r.kind !== 'reservation' && (r.kind !== 'question' || !r.canReply) && <button className="btn main small" onClick={() => act({ action: 'requestDone', id: r.id, reply }, '/api/concierge/admin')}>Fait ✓</button>}
        {r.status !== 'new' && <button className="btn small" onClick={() => act({ action: 'requestUndo', id: r.id }, '/api/concierge/admin')}>Rouvrir</button>}
      </div>
      {r.status === 'new' && r.kind === 'reservation' && (
        <label className="field small">Montant du séjour (pour votre bilan)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Ex. 240" /></label>
      )}
      {r.status === 'new' && r.canReply && (
        <div className="col" style={{ gap: 6 }}>
          <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder={r.kind === 'question' ? 'Votre réponse au client' : 'Un mot pour le client (facultatif) : « C’est en route »'} aria-label="Réponse au client" />
          {r.kind === 'question' && <label className="check small"><input type="checkbox" checked={fiche} onChange={(e) => setFiche(e.target.checked)} />Ajouter à la fiche : le concierge saura répondre la prochaine fois</label>}
          {r.kind === 'question' && <button className="btn main small" disabled={!reply.trim()} onClick={() => act({ action: 'requestDone', id: r.id, reply, addToFiche: fiche }, '/api/concierge/admin')}>Répondre</button>}
          <div className="muted small">Le client reçoit votre réponse dans le concierge, traduite dans sa langue.</div>
        </div>
      )}
      {r.reply && <div className="muted small">Votre réponse : {r.reply}</div>}
    </div>
  );
}

// Réglages du concierge : la fiche (préparée par l'IA depuis le site), les services à proposer, le lien d'avis Google.
function ConciergeSettings({ data, act }) {
  const c = data.concierge;
  const [f, setF] = useState({ on: c.on, info: c.info, services: c.services.length ? c.services : [], website: c.website, googleReview: c.googleReview, bookingUrl: c.bookingUrl });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);
  // la fiche peut s'enrichir depuis les réponses aux questions : on la reprend tant que rien n'est en cours de modification
  useEffect(() => { if (!dirty) setF((v) => ({ ...v, info: c.info })); }, [c.info, dirty]);
  const set = (k) => (e) => { setMsg(''); setDirty(true); setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); };
  const setSvc = (i, k, v) => { setDirty(true); return setF({ ...f, services: f.services.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }); };
  if (!data.isAdmin) return null;
  const prepare = async () => {
    setBusy(true); setMsg('');
    const r = await fetch('/api/concierge/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'prepare', website: f.website }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok && j.draft) { setDirty(true); setF((v) => ({ ...v, info: j.draft.info, services: j.draft.services.length ? j.draft.services : v.services })); setMsg('Fiche préparée. Relisez, complétez ce qui manque, puis enregistrez.'); }
    else setMsg(j.error || 'Réessayez dans un instant');
  };
  const save = async (e) => { e.preventDefault(); if (await act({ action: 'save', ...f }, '/api/concierge/admin')) { setMsg('Enregistré ✓'); setDirty(false); } };
  return (
    <form className="col" onSubmit={save}>
      <div className="section-title">Votre concierge</div>
      <div className="muted small">Vos clients scannent le QR : le concierge leur répond jour et nuit, dans leur langue, avec vos informations. Il transmet leurs demandes, propose vos services et réserve leur chauffeur.</div>
      {!data.aiOn && <div className="card small" style={{ color: 'var(--orange)' }}>Le concierge sera en service dès l’activation de l’assistant. Vous pouvez déjà préparer votre fiche.</div>}
      <label className="check"><input type="checkbox" checked={f.on} onChange={set('on')} />Concierge actif sur votre QR</label>
      <div className="card col">
        <div className="label">1. Votre fiche</div>
        <div className="muted small">Indiquez votre site : l’assistant le lit et prépare la fiche. Vous n’avez plus qu’à relire.</div>
        <div className="row">
          <input className="grow" value={f.website} onChange={set('website')} placeholder="www.votre-site.fr" aria-label="Votre site" />
          <button type="button" className="btn" disabled={busy || !f.website || !data.aiOn} onClick={prepare}>{busy ? 'Lecture…' : '✦ Préparer'}</button>
        </div>
        <textarea rows={10} value={f.info} onChange={set('info')} placeholder={'Accueil : 24h/24\nArrivée : à partir de 15h, départ avant 11h\nWifi : réseau « Hotel », code …\nPetit-déjeuner : 7h-10h30, 14 €\nParking : …'} aria-label="Fiche du concierge" />
        <div className="muted small">Le concierge ne répond qu’avec ce qui est écrit ici. Ce qu’il ne sait pas, il le transmet à la réception.</div>
      </div>
      <div className="card col">
        <div className="label">2. Les services à proposer</div>
        <div className="muted small">Le concierge les propose au bon moment. Chaque demande arrive ici, et vous voyez ce qu’il vous a fait vendre dans le bilan.</div>
        {f.services.map((x, i) => (
          <div key={i} className="row" style={{ gap: 6 }}>
            <input className="grow" value={x.name} placeholder="Petit-déjeuner en chambre" onChange={(e) => setSvc(i, 'name', e.target.value)} aria-label="Service" />
            <input style={{ width: 80 }} inputMode="decimal" value={x.price ?? ''} placeholder="Prix €" onChange={(e) => setSvc(i, 'price', e.target.value)} aria-label="Prix" />
            <button type="button" className="btn danger small" aria-label="Retirer" onClick={() => setF({ ...f, services: f.services.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <button type="button" className="btn small" onClick={() => setF({ ...f, services: [...f.services, { name: '', price: '', desc: '' }] })}>+ Ajouter un service</button>
      </div>
      <div className="card col">
        <div className="label">3. Vos avis Google</div>
        <div className="muted small">Quand un client part en voiture vers la gare ou l’aéroport, on lui propose de vous laisser un avis. Lien à copier dans votre fiche Google (« Demander des avis »).</div>
        <input value={f.googleReview} onChange={set('googleReview')} placeholder="https://g.page/r/…/review" aria-label="Lien d’avis Google" />
      </div>
      <div className="card col">
        <div className="label">4. Lien de réservation de votre site</div>
        <div className="muted small">Vous avez déjà un moteur de réservation ? Quand un client veut réserver, le concierge lui donne ce lien : réservation en direct, au meilleur tarif. Sans lien, il prend la demande et vous la confirmez ici.</div>
        <input value={f.bookingUrl} onChange={set('bookingUrl')} placeholder="https://www.votre-site.fr/reserver" aria-label="Lien de réservation de votre site" />
      </div>
      <button className="btn main big full">Enregistrer</button>
      {msg && <div className="small" style={{ color: msg.endsWith('✓') ? 'var(--accent)' : 'var(--orange)' }}>{msg}</div>}
    </form>
  );
}

// QR code et carte NFC du client : à poser à la réception, en chambre, sur les tables.
const FORMATS = [
  ['comptoir', 'Affiche comptoir', 'Format A5, à poser à la réception'],
  ['chevalet', 'Chevalet de chambre', 'À plier en deux, tient debout sur une table de nuit'],
  ['table', 'Carte de table', 'Petit format carte de visite, pour les tables et les clés'],
];
function Poster({ data, qr, f }) {
  const small = f === 'table';
  const cc = data.aiOn && data.concierge.on;
  const face = (k) => (
    <div key={k} className="col" style={{ alignItems: 'center', textAlign: 'center', gap: small ? 3 : 8, padding: small ? 8 : 20, transform: k === 'top' ? 'rotate(180deg)' : 'none' }}>
      {data.partner.brand?.logo ? <img src={data.partner.brand.logo} alt="" style={{ height: small ? 22 : 44, maxWidth: '60%', objectFit: 'contain' }} /> : <div style={{ fontSize: small ? 9 : 13, color: '#3d4652' }}>{data.partner.name}</div>}
      <div style={{ fontSize: small ? 13 : 24, fontWeight: 800, lineHeight: 1.1 }}>{cc ? 'Votre concierge, 24h/24' : 'Besoin d’une voiture ?'}</div>
      {!small && <div style={{ fontSize: 14, color: '#3d4652' }}>{cc ? <>Une question, une demande, un chauffeur : scannez.<br />Your 24/7 concierge, in your language.</> : <>Scannez, un chauffeur vient vous chercher ici.<br />Need a car? Scan to book a driver.</>}</div>}
      {qr ? <img src={qr} alt="QR code de réservation" style={{ width: small ? 110 : '70%', maxWidth: 260 }} /> : <div style={{ height: small ? 110 : 220 }} />}
      <div style={{ fontSize: small ? 8 : 12, color: '#3d4652' }}>{cc ? (small ? 'Your 24/7 concierge · Scan me' : 'Toutes langues · Chauffeurs professionnels') : (small ? 'Scan to book a driver · Paiement au chauffeur' : 'Paiement au chauffeur · Chauffeurs professionnels')}</div>
    </div>
  );
  return (
    <div id="affiche" data-f={f} style={{ background: '#fff', color: '#07090b', borderRadius: 18, borderTop: `6px solid ${data.partner.brand?.color || '#07090b'}`, margin: '0 auto', width: '100%', maxWidth: small ? 340 : 420 }}>
      {f === 'chevalet' ? <>{face('top')}<div style={{ borderTop: '1px dashed #b8c0ca', margin: '0 12px' }} />{face('bottom')}</> : face('one')}
    </div>
  );
}
// « Mon app » : logo, couleur, photo et phrase d'accueil, repris sur la page du QR code, le concierge et le suivi de course.
const SWATCHES = ['#1f2a44', '#0f3d2e', '#6b1d2a', '#8a6a2f', '#2b2b2b', '#1e4d6b', '#5b3a6e', '#b4532a'];
function BrandCard({ data, act, setData, setErr }) {
  const b = data.partner.brand || {};
  const [f, setF] = useState({ color: b.color || '', tagline: b.tagline || '' });
  const [busy, setBusy] = useState('');
  if (!data.isAdmin) return <div className="card muted">Seul l’administrateur de l’établissement peut modifier l’apparence de l’app.</div>;
  const upload = async (kind, file) => {
    if (!file) return;
    setBusy(kind);
    const fd = new FormData(); fd.append('kind', kind); fd.append('file', file);
    const r = await fetch('/api/partner/brand', { method: 'POST', body: fd }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy('');
    if (!r?.ok) return setErr(j.error || 'Envoi impossible');
    setErr(''); setData(j);
  };
  const link = `${typeof location !== 'undefined' ? location.origin : ''}/e/${data.partner.publicCode}`;
  const color = /^#[0-9a-fA-F]{6}$/.test(f.color) ? f.color : '#1f2a44';
  return (
    <>
      <div className="section-title">Votre app, à votre image</div>
      <div className="muted small">Vos clients voient votre logo, vos couleurs et votre photo quand ils scannent le QR code, parlent au concierge ou suivent leur voiture.</div>
      <div className="card col" style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
        <div style={{ height: 120, background: b.cover ? `center/cover no-repeat url(${JSON.stringify(b.cover)})` : color, position: 'relative' }}>
          <div style={{ position: 'absolute', left: 16, bottom: -26, width: 56, height: 56, borderRadius: 16, background: '#fff', boxShadow: '0 4px 14px rgba(0,0,0,.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            {b.logo ? <img src={b.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 4 }} /> : <span style={{ fontWeight: 800, fontSize: 22, color }}>{(data.partner.name || '?')[0]}</span>}
          </div>
        </div>
        <div style={{ padding: '34px 16px 16px' }}>
          <div style={{ fontWeight: 700, fontSize: 18 }}>{data.partner.name}</div>
          <div className="muted small">{f.tagline || 'Votre phrase d’accueil'}</div>
          <div style={{ marginTop: 12, background: color, color: '#fff', borderRadius: 12, padding: '10px 14px', fontWeight: 600, textAlign: 'center' }}>Commander une voiture</div>
        </div>
      </div>
      <div className="card col">
        <div className="label">Logo</div>
        <div className="muted small">PNG, JPG ou WebP, 2 Mo maximum. Un logo sur fond transparent rend mieux.</div>
        <div className="row">
          <label className="btn grow" style={{ textAlign: 'center' }}>{busy === 'logo' ? 'Envoi…' : b.logo ? 'Changer le logo' : 'Ajouter mon logo'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => upload('logo', e.target.files?.[0])} /></label>
          {b.logo && <button type="button" className="btn" onClick={() => act({ action: 'brand', ...f, removeLogo: true })}>Retirer</button>}
        </div>
        <div className="label" style={{ marginTop: 6 }}>Photo de couverture</div>
        <div className="muted small">Votre façade, votre hall, votre salle : la première image que voit le client.</div>
        <div className="row">
          <label className="btn grow" style={{ textAlign: 'center' }}>{busy === 'cover' ? 'Envoi…' : b.cover ? 'Changer la photo' : 'Ajouter une photo'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => upload('cover', e.target.files?.[0])} /></label>
          {b.cover && <button type="button" className="btn" onClick={() => act({ action: 'brand', ...f, removeCover: true })}>Retirer</button>}
        </div>
      </div>
      <form className="card col" onSubmit={(e) => { e.preventDefault(); act({ action: 'brand', ...f }); }}>
        <div className="label">Couleur</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {SWATCHES.map((c) => <button key={c} type="button" aria-label={`Couleur ${c}`} onClick={() => setF({ ...f, color: c })} style={{ width: 34, height: 34, borderRadius: 99, background: c, border: f.color === c ? '3px solid var(--text)' : '2px solid transparent', cursor: 'pointer' }} />)}
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }} className="small">Autre<input type="color" value={color} onChange={(e) => setF({ ...f, color: e.target.value })} style={{ width: 40, height: 34, border: 0, background: 'none' }} /></label>
        </div>
        <label className="field">Phrase d’accueil<input value={f.tagline} maxLength={90} onChange={(e) => setF({ ...f, tagline: e.target.value })} placeholder="Bienvenue au cœur du Vieux-Lille" /></label>
        <button className="btn main full">Enregistrer</button>
        <a className="btn full" href={link} target="_blank" rel="noopener" style={{ textAlign: 'center' }}>Voir l’app comme un client</a>
      </form>
    </>
  );
}

function QrTab({ data }) {
  const [qr, setQr] = useState('');
  const [f, setF] = useState('comptoir');
  const [copied, setCopied] = useState('');
  const link = `${typeof location !== 'undefined' ? location.origin : ''}/e/${data.partner.publicCode}`;
  useEffect(() => { if (data.partner.publicCode) QRCode.toDataURL(link, { margin: 1, width: 640 }).then(setQr).catch(() => {}); }, [link, data.partner.publicCode]);
  if (!data.partner.qrEnabled) return <div className="card muted">Le QR client est désactivé. Réactivez-le dans les réglages.</div>;
  const copy = async (k, t) => { try { await navigator.clipboard.writeText(t); setCopied(k); setTimeout(() => setCopied(''), 2000); } catch { /* rien */ } };
  const mailText = `Une question avant votre arrivée, ou un chauffeur depuis la gare ou l’aéroport ? Notre concierge vous répond 24h/24, dans votre langue : ${link}`;
  const mailHtml = `<a href="${link}" style="background:#07090b;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;display:inline-block;font-weight:bold">Réserver mon transfert</a>`;
  const size = { comptoir: 'width:148mm', chevalet: 'width:100mm', table: 'width:85mm' }[f];
  return (
    <>
      <style>{`@media print { @page { margin: 10mm } body * { visibility: hidden; } #affiche, #affiche * { visibility: visible; } #affiche { position: fixed; left: 0; right: 0; top: 0; margin: 0 auto; ${size}; border: 1px solid #ccd; } }`}</style>
      <div className="section-title">Votre QR code</div>
      {!data.partner.address && <div className="card" style={{ color: 'var(--orange)' }}>Renseignez l’adresse de l’établissement dans « Réglages » : elle sert de point de départ quand le client scanne.</div>}
      <div className="muted small">Le client scanne, commande, et vous êtes prévenu. Rien à faire de votre côté.</div>
      <div className="seg">{FORMATS.map(([k, l]) => <button key={k} type="button" className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>)}</div>
      <div className="muted small">{FORMATS.find((x) => x[0] === f)[2]}.</div>
      <Poster data={data} qr={qr} f={f} />
      <div className="row">
        <button type="button" className="btn main grow" onClick={() => window.print()}>Imprimer</button>
        {qr && <a className="btn grow" href={qr} download={`qr-${data.partner.publicCode}.png`}>Télécharger le QR</a>}
      </div>
      <div className="card col">
        <div className="label">Bouton « Réserver mon transfert »</div>
        <div className="muted small">À ajouter dans vos e-mails de confirmation de réservation : vos clients réservent leur chauffeur avant même d’arriver.</div>
        <div className="small" style={{ wordBreak: 'break-all' }}>{link}</div>
        <div className="row">
          <button type="button" className="btn grow" onClick={() => copy('t', mailText)}>{copied === 't' ? 'Copié ✓' : 'Copier la phrase'}</button>
          <button type="button" className="btn grow" onClick={() => copy('h', mailHtml)}>{copied === 'h' ? 'Copié ✓' : 'Copier le bouton (HTML)'}</button>
        </div>
      </div>
      <div className="card col">
        <div className="label">Le concierge sur votre site internet</div>
        <div className="muted small">Collez ce code sur votre site : un bouton « Une question ? » apparaît en bas de l’écran. Vos visiteurs posent leurs questions et demandent une chambre en direct, sans passer par une plateforme.</div>
        <button type="button" className="btn" onClick={() => copy('w', `<a href="${link}" target="_blank" rel="noopener" style="position:fixed;right:18px;bottom:18px;z-index:9999;background:#07090b;color:#fff;padding:14px 18px;border-radius:999px;font:600 15px system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 20px rgba(0,0,0,.25)">💬 Une question ? Réserver en direct</a>`)}>{copied === 'w' ? 'Copié ✓' : 'Copier le code du bouton'}</button>
      </div>
      <div className="card col">
        <div className="label">Carte NFC</div>
        <div className="muted small">Programmez la carte avec le lien ci-dessus : le client approche son téléphone et la page de réservation s’ouvre.</div>
      </div>
    </>
  );
}

function InviteCard({ data }) {
  const [copied, setCopied] = useState(false);
  if (!data.inviteCode) return null;
  const link = `${typeof location !== 'undefined' ? location.origin : ''}/connexion?h=${data.inviteCode}`;
  const text = `Bonjour, nous passons désormais nos réservations de chauffeurs par cette appli. Inscrivez-vous avec ce lien pour recevoir nos courses directement sur votre téléphone et l'écran de votre voiture : ${link}`;
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ text }); return; } catch { /* annulé */ } }
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* rien */ }
  };
  return (
    <div className="card col">
      <div className="label">Invitez vos chauffeurs habituels</div>
      <div className="muted small">Envoyez-leur ce lien : en s'inscrivant, ils arrivent directement dans votre liste, sans validation. {data.invited ? `${data.invited} chauffeur${data.invited > 1 ? 's' : ''} inscrit${data.invited > 1 ? 's' : ''} grâce à vous.` : ''}</div>
      <div className="num" style={{ fontSize: 22, letterSpacing: 2 }}>{data.inviteCode}</div>
      <div className="small" style={{ wordBreak: 'break-all' }}>{link}</div>
      <div className="row">
        <button type="button" className="btn main grow" onClick={share}>{copied ? 'Message copié ✓' : 'Envoyer l’invitation'}</button>
        <a className="btn grow" href={`sms:?&body=${encodeURIComponent(text)}`}>Par SMS</a>
        <a className="btn grow" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
      <div className="muted small">Un chauffeur déjà inscrit peut aussi entrer ce code dans son appli (Profil → Rejoindre un hôtel).</div>
    </div>
  );
}

function Drivers({ data, act }) {
  const [code, setCode] = useState('');
  return (
    <>
      <div className="section-title">Vos chauffeurs</div>
      <div className="muted small">Un clic envoie la course à tous vos chauffeurs en même temps : le premier qui accepte la prend. Fini les appels un par un. Si aucun n’est libre en 2 minutes, le réseau prend le relais.</div>
      {data.drivers.map((d, i) => (
        <div key={d.id} className="card row" style={{ gap: 10 }}>
          <div className="num" style={{ width: 34, height: 34, borderRadius: 99, background: 'var(--chip)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{(d.name || '?')[0]}</div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{d.name} {d.verified ? <span className="badge" style={{ background: 'rgba(46,230,168,.15)', color: 'var(--accent)' }}>Vérifié</span> : <span className="badge" style={{ color: 'var(--orange)' }}>Non vérifié</span>}</div>
            <div className="muted small">{d.status === 'accepted' ? [d.car, d.seats ? `${d.seats} places` : '', d.city].filter(Boolean).join(' · ') : 'Invitation envoyée, en attente'}</div>
          </div>
          <button className="btn danger small" onClick={() => act({ action: 'remove', driverId: d.id })} aria-label="Retirer">×</button>
        </div>
      ))}
      <InviteCard data={data} />
      <form className="card col" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'invite', code })) setCode(''); }}>
        <div className="label">Ajouter un chauffeur</div>
        <label className="field">Son lien de réservation (ou son identifiant)<input value={code} onChange={(e) => setCode(e.target.value)} placeholder="hmz-pro-beta.vercel.app/r/prenom" /></label>
        <button className="btn main full">Inviter</button>
        <div className="muted small">Le chauffeur reçoit l'invitation dans son appli et l'accepte.</div>
      </form>
    </>
  );
}

// Comptes de la réception : chaque employé a le sien (équipes de jour et de nuit).
function Team({ data, act }) {
  const [copied, setCopied] = useState(false);
  const link = data.staffCode ? `${typeof location !== 'undefined' ? location.origin : ''}/connexion?equipe=${data.staffCode}` : '';
  const text = `Voici le lien pour créer ton compte sur l’espace chauffeurs de ${data.partner.name} : ${link}`;
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ text }); return; } catch { /* annulé */ } }
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* rien */ }
  };
  return (
    <>
      <div className="section-title">Votre équipe</div>
      <div className="muted small">Chaque personne de la réception a son propre accès. Tout le monde voit les mêmes courses et reçoit les alertes.</div>
      {data.staff.map((m) => (
        <div key={m.id} className="card row" style={{ gap: 10 }}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{m.name}{m.id === data.me ? ' (vous)' : ''}</div>
            <div className="muted small">{m.admin ? 'Administrateur : peut tout régler' : 'Réception : réserve et suit les courses'}</div>
          </div>
          {data.isAdmin && m.id !== data.me && <button className="btn small" onClick={() => act({ action: 'staffAdmin', userId: m.id, admin: !m.admin })}>{m.admin ? 'Retirer admin' : 'Rendre admin'}</button>}
          {data.isAdmin && m.id !== data.me && !m.admin && <button className="btn danger small" onClick={() => act({ action: 'staffRemove', userId: m.id })} aria-label="Retirer">×</button>}
        </div>
      ))}
      {data.isAdmin && link && (
        <div className="card col">
          <div className="label">Ajouter une personne</div>
          <div className="muted small">Envoyez-lui ce lien. Elle crée son compte et arrive directement dans votre espace.</div>
          <div className="small" style={{ wordBreak: 'break-all' }}>{link}</div>
          <div className="row">
            <button type="button" className="btn main grow" onClick={share}>{copied ? 'Message copié ✓' : 'Envoyer le lien'}</button>
            <button type="button" className="btn grow" onClick={() => act({ action: 'staffNewCode' })}>Changer le lien</button>
          </div>
          <div className="muted small">Quand vous retirez quelqu’un, le lien change tout seul : pensez à renvoyer le nouveau aux autres arrivants.</div>
        </div>
      )}
    </>
  );
}

// Relevé du mois : toutes les courses, à imprimer ou à envoyer à la comptabilité.
function Releve({ data }) {
  const months = [...new Set(data.bookings.filter((b) => b.status === 'done').map((b) => b.date.slice(0, 7)))].sort().reverse();
  const [m, setM] = useState(months[0] || '');
  if (!months.length) return null;
  const rows = data.bookings.filter((b) => b.status === 'done' && b.date.startsWith(m)).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const total = rows.reduce((t, b) => t + Number(b.price || 0), 0);
  const ours = rows.filter((b) => b.payMode !== 'driver').reduce((t, b) => t + Number(b.price || 0), 0);
  const label = (x) => new Date(`${x}-15T12:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return (
    <>
      <style>{`@media print { @page { margin: 12mm } body * { visibility: hidden; } #releve, #releve * { visibility: visible; color: #07090b !important; } #releve { position: absolute; left: 0; top: 0; width: 100%; background: #fff; } #releve .noprint { display: none; } }`}</style>
      <div className="section-title">Relevé du mois</div>
      <div className="row">
        <select className="grow" value={m} onChange={(e) => setM(e.target.value)} aria-label="Mois">{months.map((x) => <option key={x} value={x}>{label(x)}</option>)}</select>
        <button type="button" className="btn main" onClick={() => window.print()}>Imprimer ou PDF</button>
      </div>
      <div id="releve" className="card col" style={{ gap: 6 }}>
        <div style={{ fontWeight: 700 }}>{data.partner.name} · courses de {label(m)}</div>
        <div className="muted small">{rows.length} course{rows.length > 1 ? 's' : ''} · {euros(total)} au total{ours ? ` · dont ${euros(ours)} payés par l’établissement` : ''}</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ textAlign: 'left' }}><th>Date</th><th>Client</th><th>Trajet</th><th>Chauffeur</th><th style={{ textAlign: 'right' }}>Prix</th></tr></thead>
          <tbody>{rows.map((b) => (
            <tr key={b.id} style={{ borderTop: '1px solid var(--line, #2a2f36)' }}>
              <td>{fmtDate(b.date)} {b.time}</td><td>{b.guest}{b.room ? ` (${b.room})` : ''}</td><td>{b.to}</td><td>{b.driver?.name || ''}</td>
              <td style={{ textAlign: 'right' }}>{b.price ? euros(b.price) : ''}{b.payMode !== 'driver' ? ' *' : ''}</td>
            </tr>
          ))}</tbody>
        </table>
        {ours > 0 && <div className="muted small">* payée par l’établissement (voir vos factures). Les autres courses ont été réglées par vos clients à leur chauffeur.</div>}
      </div>
    </>
  );
}

function Bills({ data }) {
  const due = data.docs.filter((d) => d.status !== 'payée').reduce((s, d) => s + d.total, 0);
  return (
    <>
      <div className="section-title">Vos factures</div>
      <div className="muted small">Uniquement les courses que vous avez choisi de payer. La facture arrive ici toute seule ; elle passe à « réglée » quand le chauffeur confirme avoir reçu votre paiement.{due > 0 ? ` Reste à régler : ${due.toLocaleString('fr-FR')} €.` : ''}</div>
      {data.docs.length === 0 && <div className="card muted">Aucune facture. Vos clients paient leur chauffeur directement.</div>}
      {data.docs.map((d) => (
        <a key={d.id} className="card row" href={`/note/${d.id}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="grow"><div style={{ fontWeight: 600 }}>{d.num}</div><div className="muted small">{fmtDate(d.date)}{d.status === 'payée' ? (d.paidAt ? ` · réglée le ${fmtDate(d.paidAt)}` : ' · réglée') : d.dueDays ? ` · à régler sous ${d.dueDays} jours` : ' · à régler'}</div></div>
          <div className="col" style={{ gap: 2, alignItems: 'flex-end' }}><span className="num">{d.total.toLocaleString('fr-FR')} €</span><span className="small" style={{ color: d.status === 'payée' ? 'var(--accent)' : 'var(--orange)' }}>{d.status === 'payée' ? 'Réglée ✓' : 'À régler'}</span></div>
        </a>
      ))}
    </>
  );
}

function alertBox(r) { const el = document.getElementById('push-msg'); if (el) el.textContent = r.ok ? 'Notifications activées ✓' : r.error === 'ios' ? 'Sur iPhone : ajoutez d’abord le site à l’écran d’accueil.' : 'Notifications refusées par le navigateur.'; }

function Settings({ data, act }) {
  const [f, setF] = useState({ ...data.partner });
  const [saved, setSaved] = useState(false);
  const set = (k) => (e) => { setSaved(false); setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); };
  const logout = async () => { await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/connexion'; };
  return (
    <form className="col" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'settings', ...f })) setSaved(true); }}>
      <div className="section-title">Votre établissement</div>
      <div className="card col">
        <label className="field">Type d’établissement<select value={f.kind} onChange={set('kind')}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="field">Nom<input value={f.name} onChange={set('name')} /></label>
        <label className="field">Adresse (départ par défaut, et factures)<input value={f.address} onChange={set('address')} /></label>
        <label className="field">SIRET<input value={f.siret} onChange={set('siret')} /></label>
        <label className="field">E-mail de facturation<input type="email" value={f.billingEmail} onChange={set('billingEmail')} /></label>
        <label className="check"><input type="checkbox" checked={f.monthly} onChange={set('monthly')} />Une facture par mois (sinon une par course)</label>
      </div>
      <div className="section-title">Service à vos clients</div>
      <div className="card col">
        <label className="check"><input type="checkbox" checked={f.network} onChange={set('network')} />Jamais sans chauffeur : si aucun de vos chauffeurs ne répond, la course part aux chauffeurs vérifiés du réseau</label>
        <label className="check"><input type="checkbox" checked={f.qrEnabled} onChange={set('qrEnabled')} />QR client actif (vos clients peuvent commander seuls)</label>
        <label className="check"><input type="checkbox" checked={f.account} onChange={set('account')} />Pouvoir payer certaines courses (facultatif)</label>
        <label className="check"><input type="checkbox" checked={f.guideOn} onChange={set('guideOn')} />Apparaître dans « Les bonnes adresses » de vos chauffeurs : ils vous recommandent à leurs passagers</label>
        {f.guideOn && <label className="field">Votre phrase pour les passagers (facultatif)<input value={f.guideBlurb} maxLength={120} onChange={set('guideBlurb')} placeholder="Ex. : Cuisine libanaise, terrasse, ouvert tard" /></label>}
        <div className="muted small">Par défaut, vos clients paient leur chauffeur. Si vous cochez, une case « C’est nous qui payons » apparaît quand vous réservez. Les courses cochées sont regroupées sur une facture le 1er du mois, dans votre onglet Bilan.</div>
      </div>
      <button type="button" className="btn full" onClick={async () => { const r = await enablePush(); alertBox(r); }}>Recevoir les notifications sur cet appareil</button>
      {!data.isAdmin && <div className="muted small">Seul un administrateur peut modifier ces réglages.</div>}
      {data.isAdmin && <button className="btn main big full">{saved ? 'Enregistré ✓' : 'Enregistrer'}</button>}
      <div id="push-msg" className="muted small" />
      <button type="button" className="btn danger full" onClick={logout}>Se déconnecter</button>
    </form>
  );
}
