'use client';
import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';

const STATUS = { pending: 'À accepter', accepted: 'Confirmée', refused: 'Refusée', done: 'Terminée' };
const fmtDate = (d) => { try { return new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); } catch { return d; } };
const euros = (n) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;

export default function DriverApp() {
  const [pin, setPin] = useState(null);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('home');
  const [err, setErr] = useState('');

  useEffect(() => { try { setPin(localStorage.getItem('hmz-pin') || ''); } catch { setPin(''); } }, []);

  const load = useCallback(async (p = pin) => {
    if (!p) return;
    const r = await fetch('/api/driver', { headers: { 'x-hmz-pin': p }, cache: 'no-store' }).catch(() => null);
    if (!r) return setErr('Pas de connexion');
    if (r.status === 401) { const j = await r.json().catch(() => ({})); setPin(''); try { localStorage.removeItem('hmz-pin'); } catch {} return setErr(j.error || 'Code PIN incorrect'); }
    setErr(''); setData(await r.json());
  }, [pin]);

  useEffect(() => { if (!pin) return; load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [pin, load]);

  const act = async (body) => {
    const r = await fetch('/api/driver', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hmz-pin': pin }, body: JSON.stringify(body) }).catch(() => null);
    if (!r) return setErr('Pas de connexion');
    const j = await r.json();
    if (!r.ok) return setErr(j.error || 'Erreur');
    setErr(''); setData(j);
  };

  if (pin === null) return null;
  if (!pin) return <Login onPin={(p) => { try { localStorage.setItem('hmz-pin', p); } catch {} setPin(p); }} err={err} />;
  if (!data) return <div className="wrap" style={{ padding: 24 }}><div className="muted">Chargement…</div></div>;

  const pending = data.bookings.filter((b) => b.status === 'pending');
  return (
    <div className="wrap">
      <header className="row" style={{ padding: '18px 18px 8px', gap: 10 }}>
        <div className="num" style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>HMZ</div>
        <div className="grow">
          <div style={{ fontSize: 17, fontWeight: 700 }}>{hello()} {data.driver.name}</div>
          <div className="small" style={{ color: data.persistent ? 'var(--accent)' : 'var(--orange)', fontWeight: 600 }}>
            {data.persistent ? '● Synchronisé avec la voiture' : '● Mode test : données non enregistrées'}
          </div>
        </div>
      </header>
      {err && <div style={{ margin: '0 16px', color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
      <main className="col grow" style={{ padding: '8px 16px 16px' }}>
        {tab === 'home' && <Home data={data} pending={pending} act={act} go={setTab} />}
        {tab === 'resa' && <Bookings data={data} act={act} />}
        {tab === 'clients' && <Clients data={data} />}
        {tab === 'bills' && <Bills data={data} act={act} pin={pin} />}
      </main>
      <nav className="tabs">
        {[['home', 'Accueil'], ['resa', 'Résas'], ['clients', 'Clients'], ['bills', 'Factures']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {label}{id === 'resa' && pending.length > 0 && <span className="dot">{pending.length}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}

function hello() { const h = new Date().getHours(); return h >= 5 && h < 18 ? 'Bonjour' : 'Bonsoir'; }

function Login({ onPin, err }) {
  const [p, setP] = useState('');
  return (
    <form className="wrap col" style={{ padding: 24, justifyContent: 'center' }} onSubmit={(e) => { e.preventDefault(); if (p) onPin(p); }}>
      <div className="num" style={{ fontSize: 36 }}>HMZ Pro</div>
      <div className="muted">Entre ton code PIN chauffeur.</div>
      <label className="field">Code PIN<input inputMode="numeric" type="password" value={p} onChange={(e) => setP(e.target.value)} autoFocus /></label>
      {err && <div style={{ color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
      <button className="btn main full">Entrer</button>
    </form>
  );
}

function Home({ data, pending, act, go }) {
  const { day, driver } = data;
  const [adding, setAdding] = useState(false);
  const pct = Math.min(100, Math.round((day.total / driver.goal) * 100));
  const next = data.bookings.filter((b) => b.status === 'accepted').sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
  return (
    <>
      <div className="card">
        <div className="label">Aujourd'hui</div>
        <div className="row" style={{ alignItems: 'baseline' }}>
          <div className="num" style={{ fontSize: 44 }}>{euros(day.total)}</div>
          <div className="muted">/ {driver.goal} €</div>
        </div>
        <div className="bar"><div style={{ width: `${pct}%` }} /></div>
        <div className="muted small" style={{ marginTop: 8 }}>{day.count} course{day.count > 1 ? 's' : ''} · notées depuis la voiture ou ici</div>
        {!adding ? (
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn light grow" onClick={() => setAdding(true)}>+ Course</button>
            {day.count > 0 && <button className="btn grow" onClick={() => act({ action: 'undo' })}>Annuler</button>}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, marginTop: 12 }}>
            {[10, 15, 20, 25, 30, 40, 50, 70].map((v) => <button key={v} className="btn" onClick={() => { act({ action: 'ride', amount: v, from: 'phone' }); setAdding(false); }}>{v} €</button>)}
          </div>
        )}
      </div>
      {pending.length > 0 && (
        <div className="card hi">
          <div className="label" style={{ color: 'var(--accent)' }}>{pending.length} demande{pending.length > 1 ? 's' : ''} à accepter</div>
          <BookingLine b={pending[0]} />
          <button className="btn main full" style={{ marginTop: 10 }} onClick={() => go('resa')}>Voir et répondre</button>
        </div>
      )}
      <div className="card">
        <div className="label">Prochaine course confirmée</div>
        {next ? <BookingLine b={next} /> : <div className="muted" style={{ marginTop: 6 }}>Aucune pour l'instant.</div>}
      </div>
      <div className="card">
        <div className="label" style={{ color: 'var(--orange)' }}>Alertes de demande</div>
        <div className="muted small" style={{ marginTop: 6 }}>Trains, avions et fins d'événements s'affichent dans la voiture (HMZ Pro).</div>
      </div>
    </>
  );
}

function BookingLine({ b }) {
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ fontSize: 17, fontWeight: 600 }}>{fmtDate(b.date)} · {b.time} · {b.name}</div>
      <div className="muted small">{b.from} → {b.to}</div>
      {b.note && <div className="muted small">« {b.note} »</div>}
    </div>
  );
}

function Bookings({ data, act }) {
  const [prices, setPrices] = useState({});
  const [qr, setQr] = useState('');
  const link = typeof window !== 'undefined' ? `${location.origin}/r/${data.driver.slug}` : '';
  useEffect(() => { if (link) QRCode.toDataURL(link, { margin: 1, width: 320 }).then(setQr).catch(() => {}); }, [link]);
  const share = () => { if (navigator.share) navigator.share({ title: `Réserver ${data.driver.name}`, url: link }).catch(() => {}); else navigator.clipboard?.writeText(link); };
  return (
    <>
      <div style={{ fontSize: 22, fontWeight: 700 }}>Réservations</div>
      {data.bookings.length === 0 && <div className="muted">Aucune réservation pour l'instant. Partage ton lien ou ton QR code ci-dessous.</div>}
      {data.bookings.map((b) => (
        <div key={b.id} className={`card${b.status === 'pending' ? ' hi' : ''}`}>
          <div className="row"><span className="status grow" style={{ color: b.status === 'pending' ? 'var(--orange)' : b.status === 'refused' ? 'var(--red)' : 'var(--accent)' }}>{STATUS[b.status]}</span><span className="muted small">{b.source === 'nfc' ? 'Carte NFC' : 'QR code'}</span></div>
          <BookingLine b={b} />
          <div className="muted small">{b.phone} {b.price ? `· ${b.price} €` : ''}</div>
          {b.status === 'pending' && (
            <>
              <label className="field" style={{ marginTop: 10 }}>Prix annoncé au client (facultatif)
                <input inputMode="numeric" placeholder="ex. 32" value={prices[b.id] || ''} onChange={(e) => setPrices({ ...prices, [b.id]: e.target.value.replace(/\D/g, '') })} />
              </label>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn main grow" onClick={() => act({ action: 'accept', id: b.id, price: prices[b.id] })}>Accepter</button>
                <button className="btn grow" onClick={() => act({ action: 'refuse', id: b.id })}>Refuser</button>
              </div>
            </>
          )}
          {b.status === 'accepted' && (
            <div className="row" style={{ marginTop: 10 }}>
              <a className="btn grow" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', color: 'var(--text)' }} href={`tel:${b.phone}`}>Appeler</a>
              <button className="btn grow" onClick={() => act({ action: 'done', id: b.id })}>Course faite</button>
            </div>
          )}
        </div>
      ))}
      <div className="card" style={{ background: 'var(--text)', color: '#07090b' }}>
        <div style={{ fontWeight: 700 }}>Ton lien de réservation</div>
        <div className="small" style={{ color: '#3d4652', wordBreak: 'break-all' }}>{link}</div>
        {qr && <img src={qr} alt="QR code de réservation" style={{ width: 180, height: 180, display: 'block', margin: '12px auto' }} />}
        <button className="btn full" style={{ background: '#07090b', color: '#f4f6f8' }} onClick={share}>Partager le lien</button>
      </div>
    </>
  );
}

function Clients({ data }) {
  return (
    <>
      <div style={{ fontSize: 22, fontWeight: 700 }}>Mes clients</div>
      <div className="muted small">Les clients qui t'ont réservé en direct, du plus fidèle au moins fidèle.</div>
      {data.clients.length === 0 && <div className="muted">Tes clients apparaîtront ici après leur première réservation.</div>}
      {data.clients.map((c) => (
        <div key={c.phone || c.name} className="card row" style={{ gap: 12 }}>
          <div className="num" style={{ width: 42, height: 42, borderRadius: 99, background: 'var(--chip)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{(c.name || '?')[0].toUpperCase()}</div>
          <div className="grow"><div style={{ fontWeight: 600 }}>{c.name}</div><div className="muted small">{c.route}</div></div>
          <div style={{ textAlign: 'right' }}><div className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>{c.count} résa{c.count > 1 ? 's' : ''}</div><a className="small" href={`tel:${c.phone}`}>Appeler</a></div>
        </div>
      ))}
    </>
  );
}

function Bills({ data, act, pin }) {
  const [f, setF] = useState({ client: '', clientAddress: '', label: 'Transport de personnes', amount: '' });
  const [open, setOpen] = useState(false);
  const total = data.invoices.reduce((s, i) => s + (i.paid ? 0 : i.amount), 0);
  const exportCsv = () => {
    const rows = [['Numéro', 'Date', 'Client', 'Libellé', 'Montant', 'Payée'], ...data.invoices.map((i) => [i.num, i.date, i.client, i.label, String(i.amount).replace('.', ','), i.paid ? 'oui' : 'non'])];
    const csv = rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' }));
    a.download = `factures-hmz-${data.today}.csv`; a.click();
  };
  return (
    <>
      <div style={{ fontSize: 22, fontWeight: 700 }}>Factures</div>
      <div className="row">
        <button className="btn main grow" onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Nouvelle facture'}</button>
        <button className="btn grow" onClick={exportCsv} disabled={!data.invoices.length}>Export comptable</button>
      </div>
      {total > 0 && <div className="muted small">Reste à encaisser : {euros(total)}</div>}
      {open && (
        <form className="card col" onSubmit={(e) => { e.preventDefault(); act({ action: 'invoice', ...f }); setOpen(false); setF({ client: '', clientAddress: '', label: 'Transport de personnes', amount: '' }); }}>
          <label className="field">Client (nom ou société)<input required value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} /></label>
          <label className="field">Adresse du client (pour un pro)<input value={f.clientAddress} onChange={(e) => setF({ ...f, clientAddress: e.target.value })} /></label>
          <label className="field">Libellé<input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
          <label className="field">Montant (€)<input required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
          <button className="btn main full">Créer la facture</button>
        </form>
      )}
      {data.invoices.map((i) => (
        <div key={i.num} className="card">
          <div className="row"><span className="muted small grow" style={{ fontWeight: 700 }}>{i.num} · {fmtDate(i.date)}</span><span className="num" style={{ fontSize: 18 }}>{euros(i.amount)}</span></div>
          <div style={{ fontWeight: 600 }}>{i.client}</div>
          <div className="muted small">{i.label}</div>
          <div className="row" style={{ marginTop: 10 }}>
            <a className="btn grow" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', color: 'var(--text)' }} href={`/facture?n=${encodeURIComponent(i.num)}`}>Voir / PDF</a>
            <button className={`btn grow${i.paid ? ' main' : ''}`} onClick={() => act({ action: 'paid', num: i.num })}>{i.paid ? 'Payée ✓' : 'Marquer payée'}</button>
          </div>
        </div>
      ))}
    </>
  );
}
