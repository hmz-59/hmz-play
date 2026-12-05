'use client';
import { useCallback, useEffect, useState } from 'react';
import Address from '../r/[slug]/Address';
import Chat from '@/components/Chat';
import { enablePush } from '@/lib/pushClient';

const STATUS = { pending: 'En attente', accepted: 'Confirmée', enroute: 'Chauffeur en route', arrived: 'Chauffeur sur place', done: 'Terminée', refused: 'Personne de dispo', cancelled: 'Annulée' };
const COLOR = { pending: 'var(--orange)', refused: 'var(--red)', cancelled: 'var(--muted)' };
const fmtDate = (d) => { try { return new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); } catch { return d; } };
const todayStr = () => new Date().toLocaleDateString('fr-CA');

export default function Hotel() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('book');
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
        {tab === 'book' && <Book data={data} act={act} done={() => setTab('rides')} />}
        {tab === 'rides' && <Rides data={data} act={act} />}
        {tab === 'drivers' && <Drivers data={data} act={act} />}
        {tab === 'bills' && <Bills data={data} />}
        {tab === 'settings' && <Settings data={data} act={act} />}
      </main>
      <nav className="tabs" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        {[['book', 'Réserver'], ['rides', 'Courses'], ['drivers', 'Chauffeurs'], ['bills', 'Factures'], ['settings', 'Réglages']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}{id === 'rides' && active.length > 0 && <span className="dot">{active.length}</span>}</button>
        ))}
      </nav>
    </div>
  );
}

function Book({ data, act, done }) {
  const ok = data.drivers.filter((d) => d.status === 'accepted');
  const [f, setF] = useState({ from: data.partner.address || '', to: '', date: todayStr(), time: '', guest: '', phone: '', room: '', flight: '', passengers: 1, note: '', driverId: '' });
  const [geo, setGeo] = useState({ from: null, to: null });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (!ok.length) return (
    <div className="card col">
      <div className="section-title">Bienvenue</div>
      <div className="muted">Commencez par ajouter vos chauffeurs dans l'onglet « Chauffeurs ». Collez leur lien de réservation, ils acceptent votre invitation, et vous pouvez réserver.</div>
    </div>
  );
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    const ok2 = await act({ action: 'book', ...f, fromLat: geo.from?.lat, fromLon: geo.from?.lon, toLat: geo.to?.lat, toLon: geo.to?.lon });
    setBusy(false); if (ok2) done();
  };
  return (
    <form className="col" onSubmit={submit}>
      <div className="section-title">Réserver pour un client</div>
      <div className="light-page" style={{ borderRadius: 18, padding: 14 }}>
        <div className="col">
          <Address required label="Départ" value={f.from} placeholder="Adresse de l'hôtel" onChange={(x) => { setF((v) => ({ ...v, from: x.text })); setGeo((g) => ({ ...g, from: x.lat ? x : null })); }} />
          <Address required label="Arrivée" value={f.to} placeholder="Gare, aéroport, adresse…" onChange={(x) => { setF((v) => ({ ...v, to: x.text })); setGeo((g) => ({ ...g, to: x.lat ? x : null })); }} />
          <div className="row">
            <label className="field grow">Jour<input required type="date" min={todayStr()} value={f.date} onChange={set('date')} /></label>
            <label className="field grow">Heure<input required type="time" value={f.time} onChange={set('time')} /></label>
          </div>
          <div className="row">
            <label className="field grow">Nom du client<input value={f.guest} onChange={set('guest')} /></label>
            <label className="field" style={{ width: 100 }}>Chambre<input value={f.room} onChange={set('room')} /></label>
          </div>
          <div className="row">
            <label className="field grow">Téléphone du client<input type="tel" value={f.phone} onChange={set('phone')} /></label>
            <label className="field" style={{ width: 100 }}>Passagers<select value={f.passengers} onChange={set('passengers')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
          </div>
          <label className="field">Vol ou train (facultatif)<input value={f.flight} onChange={set('flight')} placeholder="AF1234" /></label>
          <label className="field">Consignes (facultatif)<input value={f.note} onChange={set('note')} placeholder="Bagages, siège enfant…" /></label>
          <label className="field">Chauffeur<select value={f.driverId} onChange={set('driverId')}>
            <option value="">Ma liste dans l'ordre (le 1er dispo prend la course)</option>
            {ok.map((d) => <option key={d.id} value={d.id}>{d.name}{d.car ? ` · ${d.car}` : ''}{d.verified ? ' ✓ vérifié' : ''}</option>)}
          </select></label>
        </div>
      </div>
      <button className="btn main big full" disabled={busy}>{busy ? '…' : 'Réserver'}</button>
      <div className="muted small">Le chauffeur confirme dans sa voiture. Sans réponse en 5 minutes, la course passe au suivant de votre liste.</div>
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
          {open === b.id && <div style={{ marginTop: 8 }}><Chat me="client" messages={b.messages} quick={['Le client est à la réception', 'Le client a du retard']} onSend={(body, quick) => act({ action: 'message', id: b.id, body, quick })} placeholder="Message au chauffeur…" /></div>}
        </div>
      ))}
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
      <div className="section-title">Factures</div>
      <div className="muted small">{data.partner.monthly ? 'Une facture par chauffeur et par mois.' : 'Une facture par course.'} Reste à régler : {due.toLocaleString('fr-FR')} €</div>
      {data.docs.length === 0 && <div className="muted">Aucune facture pour l'instant.</div>}
      {data.docs.map((d) => (
        <div key={d.id} className="card row">
          <div className="grow"><div style={{ fontWeight: 600 }}>{d.num}</div><div className="muted small">{fmtDate(d.date)}{d.dueDays ? ` · à ${d.dueDays} jours` : ''}</div></div>
          <div className="col" style={{ gap: 2, alignItems: 'flex-end' }}><span className="num">{d.total.toLocaleString('fr-FR')} €</span><span className="small" style={{ color: d.status === 'payée' ? 'var(--accent)' : 'var(--orange)' }}>{d.status}</span></div>
        </div>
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
        <div className="seg"><button type="button" className={f.kind === 'hotel' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'hotel' })}>Hôtel</button><button type="button" className={f.kind === 'entreprise' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'entreprise' })}>Entreprise</button></div>
        <label className="field">Nom<input value={f.name} onChange={set('name')} /></label>
        <label className="field">Adresse (départ par défaut, et factures)<input value={f.address} onChange={set('address')} /></label>
        <label className="field">SIRET<input value={f.siret} onChange={set('siret')} /></label>
        <label className="field">E-mail de facturation<input type="email" value={f.billingEmail} onChange={set('billingEmail')} /></label>
        <label className="check"><input type="checkbox" checked={f.monthly} onChange={set('monthly')} />Une facture par mois (sinon une par course)</label>
      </div>
      <button type="button" className="btn full" onClick={async () => { const r = await enablePush(); alertBox(r); }}>Recevoir les notifications sur cet appareil</button>
      {data.isAdmin && <button className="btn main big full">{saved ? 'Enregistré ✓' : 'Enregistrer'}</button>}
      <div id="push-msg" className="muted small" />
      <button type="button" className="btn danger full" onClick={logout}>Se déconnecter</button>
    </form>
  );
}
