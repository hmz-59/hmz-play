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
  const act = useCallback(async (body) => {
    const r = await fetch('/api/partner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (!r) { setErr('Pas de connexion'); return false; }
    const j = await r.json(); if (!r.ok) { setErr(j.error || 'Erreur'); return false; }
    setErr(''); setData(j); return true;
  }, []);
  if (!data) return <div className="wrap" style={{ padding: 24 }}><div className="muted">{err || 'Chargement…'}</div></div>;
  const active = data.bookings.filter((b) => ['pending', 'accepted', 'enroute', 'arrived'].includes(b.status));
  return (
    <div className="wrap">
      <header className="row" style={{ padding: '18px 18px 8px', gap: 10 }}>
        <div className="num" style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--text)', color: '#07090b', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>PRO</div>
        <div className="grow"><div style={{ fontSize: 17, fontWeight: 700 }}>{data.partner.name}</div><div className="small muted">Espace partenaire · gratuit</div></div>
      </header>
      {err && <div style={{ margin: '0 16px', color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
      <main className="col grow" style={{ padding: '8px 16px 16px' }}>
        {tab === 'book' && <Book data={data} act={act} done={() => setTab('rides')} go={setTab} />}
        {tab === 'rides' && <Rides data={data} act={act} />}
        {tab === 'report' && <Report data={data} />}
        {tab === 'qr' && <QrTab data={data} />}
        {tab === 'report' && <Bills data={data} />}
        {(tab === 'settings' || tab === 'drivers') && <><Drivers data={data} act={act} /><Settings data={data} act={act} /></>}
      </main>
      <nav className="tabs" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        {[['book', 'Réserver'], ['rides', 'Courses'], ['qr', 'QR client'], ['report', 'Bilan'], ['settings', 'Réglages']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); window.scrollTo(0, 0); }}>{label}{id === 'rides' && active.length > 0 && <span className="dot">{active.length}</span>}</button>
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
                <option value="">{ok.length ? 'Le premier disponible de ma liste' : 'Réseau de chauffeurs vérifiés'}</option>
                {ok.map((d) => <option key={d.id} value={d.id}>{d.name}{d.car ? ` · ${d.car}` : ''}{d.verified ? ' ✓ vérifié' : ''}</option>)}
              </select></label>
            </>
          )}
        </div>
      </section>

      <button className="btn main big full" disabled={busy || !ready}>{busy ? '…' : ready ? `Commander la voiture${f.time ? ` · ${f.time}` : ''}` : 'Complétez les 3 étapes'}</button>
      <div className="muted small">Un chauffeur confirme en quelques minutes. S’il ne répond pas, la course passe au suivant de votre liste{data.partner.network ? ', puis aux chauffeurs vérifiés du réseau' : ''}. Vous êtes prévenu à chaque étape.</div>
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
          <div className="row"><span className="status grow" style={{ color: COLOR[b.status] || 'var(--accent)' }}>{STATUS[b.status]}</span>{b.price && <span className="num">{b.price} €</span>}</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            {b.via === 'guest' && <span className="badge">Réservé par le client (QR)</span>}
            {b.network && <span className="badge">Réseau</span>}
            {b.payMode !== 'driver' && <span className="badge">{PAY_SHORT[b.payMode]}</span>}
            {b.rating && <span className="badge" style={{ color: 'var(--accent)' }}>{'★'.repeat(b.rating)} avis client</span>}
          </div>
          <div style={{ fontWeight: 600, marginTop: 4 }}>{fmtDate(b.date)} · {b.time} · {b.guest || 'Client'}{b.room ? ` (ch. ${b.room})` : ''}</div>
          <div className="muted small">{b.from} → {b.to}{b.flight ? ` · ${b.flight}` : ''}</div>
          <div className="small" style={{ marginTop: 4 }}>
            {b.driver ? <>Chauffeur : <b>{b.driver.name}</b>{b.driver.car ? ` · ${b.driver.car}` : ''}{b.driver.phone ? ` · ${b.driver.phone}` : ''}</> : b.waiting ? <span style={{ color: 'var(--orange)' }}>Proposée à {b.waiting}{b.offersLeft ? ` · ${b.offersLeft} autre${b.offersLeft > 1 ? 's' : ''} ensuite` : ''}</span> : null}
          </div>
          {['pending', 'accepted', 'enroute', 'arrived'].includes(b.status) && (
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn small grow" onClick={() => setOpen(open === b.id ? null : b.id)}>Messages{b.messages.filter((m) => m.sender === 'driver' && !m.read).length ? ' ●' : ''}</button>
              {['pending', 'accepted'].includes(b.status) && <button className="btn danger small" onClick={() => act({ action: 'cancel', id: b.id })}>Annuler</button>}
            </div>
          )}
          {['pending', 'accepted', 'enroute', 'arrived'].includes(b.status) && <ShareTrack b={b} />}
          {open === b.id && <div style={{ marginTop: 8 }}><Chat me="client" messages={b.messages} quick={['Le client est à la réception', 'Le client a du retard']} onSend={(body, quick) => act({ action: 'message', id: b.id, body, quick })} placeholder="Message au chauffeur…" /></div>}
        </div>
      ))}
    </>
  );
}

// Lien de suivi pour le client : il voit son chauffeur arriver, peut lui écrire, puis laisse un avis.
function ShareTrack({ b }) {
  const [copied, setCopied] = useState(false);
  const link = `${typeof location !== 'undefined' ? location.origin : ''}/suivi/${b.id}`;
  const text = `Votre voiture est réservée${b.time ? ` pour ${b.time}` : ''}. Suivez votre chauffeur ici : ${link}`;
  const phone = (b.phone || '').replace(/[^0-9+]/g, '');
  return (
    <div className="row" style={{ marginTop: 8, gap: 6 }}>
      <a className="btn small grow" href={`sms:${phone}?&body=${encodeURIComponent(text)}`}>Suivi par SMS</a>
      <a className="btn small grow" href={`https://wa.me/${phone.replace(/^0/, '33').replace('+', '')}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      <button type="button" className="btn small" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* rien */ } }}>{copied ? 'Copié ✓' : 'Copier'}</button>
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
        <Cell v={r.rides} l="courses faites" />
        <Cell v={r.servedPct == null ? '—' : `${r.servedPct} %`} l="clients servis" />
        <Cell v={r.avgConfirmMin == null ? '—' : r.avgConfirmMin < 1 ? '< 1 min' : `${r.avgConfirmMin} min`} l="délai de confirmation moyen" />
        <Cell v={r.rating == null ? '—' : `${String(r.rating).replace('.', ',')} / 5`} l={`satisfaction (${r.reviews} avis)`} />
        <Cell v={euros(r.total)} l="montant des courses" />
        {data.partner.account && <Cell v={euros(r.onAccount)} l="payé par l’établissement" />}
      </div>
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

// QR code et carte NFC du client : à poser à la réception, en chambre, sur les tables.
function QrTab({ data }) {
  const [qr, setQr] = useState('');
  const link = `${typeof location !== 'undefined' ? location.origin : ''}/e/${data.partner.publicCode}`;
  useEffect(() => { if (data.partner.publicCode) QRCode.toDataURL(link, { margin: 1, width: 640 }).then(setQr).catch(() => {}); }, [link, data.partner.publicCode]);
  if (!data.partner.qrEnabled) return <div className="card muted">Le QR client est désactivé. Réactivez-le dans les réglages.</div>;
  return (
    <>
      <style>{`@media print { body * { visibility: hidden; } #affiche, #affiche * { visibility: visible; } #affiche { position: fixed; inset: 0; margin: auto; width: 100mm; } }`}</style>
      <div className="section-title">Vos clients commandent seuls</div>
      {!data.partner.address && <div className="card" style={{ color: 'var(--orange)' }}>Renseignez l’adresse de l’établissement dans « Réglages » : elle sert de point de départ quand le client scanne.</div>}
      <div className="muted small">Posez ce QR code à la réception, dans les chambres, sur les tables. Le client scanne, commande, et vous êtes prévenu. Rien à faire de votre côté.</div>
      <div id="affiche" className="col" style={{ background: '#fff', color: '#07090b', borderRadius: 18, padding: 20, alignItems: 'center', textAlign: 'center', gap: 8 }}>
        <div style={{ fontSize: 13, letterSpacing: 0.5, color: '#3d4652' }}>{data.partner.name}</div>
        <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.1 }}>Besoin d'une voiture ?</div>
        <div style={{ fontSize: 14, color: '#3d4652' }}>Scannez, un chauffeur vient vous chercher ici.<br />Need a car? Scan to book a driver.</div>
        {qr ? <img src={qr} alt="QR code de réservation" style={{ width: '70%', maxWidth: 260 }} /> : <div style={{ height: 220 }} />}
        <div style={{ fontSize: 12, color: '#3d4652' }}>Paiement au chauffeur · Chauffeurs professionnels</div>
      </div>
      <div className="row">
        <button type="button" className="btn main grow" onClick={() => window.print()}>Imprimer l’affiche</button>
        {qr && <a className="btn grow" href={qr} download={`qr-${data.partner.publicCode}.png`}>Télécharger le QR</a>}
      </div>
      <div className="card col">
        <div className="label">Carte NFC</div>
        <div className="muted small">Pour une carte NFC (à poser sur le comptoir), programmez-la avec ce lien : le client approche son téléphone et la page de réservation s’ouvre.</div>
        <div className="small" style={{ wordBreak: 'break-all' }}>{link}</div>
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
      <div className="muted small">Dans l'ordre : quand vous réservez « ma liste », le n°1 reçoit la course en premier.</div>
      {data.drivers.map((d, i) => (
        <div key={d.id} className="card row" style={{ gap: 10 }}>
          <div className="num" style={{ width: 34, height: 34, borderRadius: 99, background: 'var(--chip)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{d.name} {d.verified ? <span className="badge" style={{ background: 'rgba(46,230,168,.15)', color: 'var(--accent)' }}>Vérifié</span> : <span className="badge" style={{ color: 'var(--orange)' }}>Non vérifié</span>}</div>
            <div className="muted small">{d.status === 'accepted' ? [d.car, d.seats ? `${d.seats} places` : '', d.city].filter(Boolean).join(' · ') : 'Invitation envoyée, en attente'}</div>
          </div>
          <button className="btn small" disabled={i === 0} onClick={() => act({ action: 'move', driverId: d.id, dir: 'up' })} aria-label="Monter">↑</button>
          <button className="btn small" disabled={i === data.drivers.length - 1} onClick={() => act({ action: 'move', driverId: d.id, dir: 'down' })} aria-label="Descendre">↓</button>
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
        <div className="muted small">Par défaut, vos clients paient leur chauffeur. Si vous cochez, une case « C’est nous qui payons » apparaît quand vous réservez. Les courses cochées sont regroupées sur une facture le 1er du mois, dans votre onglet Bilan.</div>
      </div>
      <button type="button" className="btn full" onClick={async () => { const r = await enablePush(); alertBox(r); }}>Recevoir les notifications sur cet appareil</button>
      {data.isAdmin && <button className="btn main big full">{saved ? 'Enregistré ✓' : 'Enregistrer'}</button>}
      <div id="push-msg" className="muted small" />
      <button type="button" className="btn danger full" onClick={logout}>Se déconnecter</button>
    </form>
  );
}
