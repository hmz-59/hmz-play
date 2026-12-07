'use client';
import { useEffect, useState } from 'react';
import InstallApp from '@/components/InstallApp';

const LABEL = { pending: 'En attente de réponse', accepted: 'Confirmée', enroute: 'Chauffeur en route', arrived: 'Chauffeur sur place', done: 'Effectuée', refused: 'Indisponible', cancelled: 'Annulée' };
const FINAL = ['done', 'refused', 'cancelled'];
const rebook = (b) => `/r/${b.slug}?from=${encodeURIComponent(b.from || '')}&to=${encodeURIComponent(b.to || '')}&time=${encodeURIComponent(b.time || '')}`;

// The client's app: favourite drivers (book again in one tap), weekly trips, bookings and live status.
export default function ClientSpace() {
  const [mine, setMine] = useState(null);
  const [me, setMe] = useState({ name: '', phone: '', email: '' });
  const [edit, setEdit] = useState(false);
  useEffect(() => {
    let m = { drivers: [], bookings: [] };
    try { m = JSON.parse(localStorage.getItem('hmz-mine') || 'null') || m; setMe(JSON.parse(localStorage.getItem('hmz-me') || '{}')); } catch {}
    setMine(m);
    Promise.all(m.bookings.map(async (b) => {
      if (FINAL.includes(b.status)) return b;
      const r = await fetch(`/api/status?id=${b.id}`, { cache: 'no-store' }).catch(() => null);
      if (!r || !r.ok) return b;
      const j = await r.json();
      return { ...b, status: j.status, price: j.price, payMode: j.payMode, place: j.place };
    })).then((bookings) => {
      const n = { ...m, bookings };
      setMine(n);
      try { localStorage.setItem('hmz-mine', JSON.stringify(n)); } catch {}
    });
  }, []);
  if (!mine) return <div className="cu" />;
  const weekly = mine.bookings.filter((b) => b.weekly && b.status !== 'refused').filter((b, i, a) => a.findIndex((x) => x.route === b.route && x.slug === b.slug) === i);
  const removeDriver = (slug) => { const n = { ...mine, drivers: mine.drivers.filter((x) => x.slug !== slug) }; setMine(n); try { localStorage.setItem('hmz-mine', JSON.stringify(n)); } catch {} };
  const saveMe = () => { try { localStorage.setItem('hmz-me', JSON.stringify(me)); } catch {} setEdit(false); };
  const tone = (st) => (['refused', 'cancelled'].includes(st) ? 'bad' : st === 'pending' ? 'wait' : 'ok');
  return (
    <div className="cu">
      <div className="cu-wrap">
        <header style={{ paddingTop: 34 }}>
          <h1 className="cu-display" style={{ fontSize: 38 }}>Mes chauffeurs</h1>
          <p className="cu-muted" style={{ margin: '10px 0 0' }}>Vos chauffeurs habituels en un geste, vos courses suivies en direct. Sans compte, sans mot de passe.</p>
        </header>
        <InstallApp />

        {mine.drivers.length === 0
          ? <div className="cu-panel cu-muted">Scannez le QR code ou la carte NFC dans la voiture de votre chauffeur, ou ouvrez le lien qu’il vous a envoyé : il apparaîtra ici et vous pourrez le réserver à nouveau en un geste.</div>
          : (
            <div className="cu-list">
              {mine.drivers.map((d) => (
                <div key={d.slug} className="cu-item">
                  <div className="cu-avatar">{d.name[0]}</div>
                  <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600, fontSize: 17 }}>{d.name}</div><div className="cu-faint">{[d.car, d.city].filter(Boolean).join(' · ')}</div></div>
                  <a href={`/r/${d.slug}?src=client`} className="cu-btn sm">Réserver</a>
                  <button className="cu-btn text sm" onClick={() => removeDriver(d.slug)} aria-label={`Retirer ${d.name}`}>Retirer</button>
                </div>
              ))}
            </div>
          )}

        {weekly.length > 0 && <>
          <h2 className="cu-h">Mes trajets réguliers</h2>
          <div className="cu-list">
            {weekly.map((b) => (
              <div key={b.id} className="cu-item">
                <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600 }}>{b.route}</div><div className="cu-faint">Chaque semaine vers {b.time} · {b.driver}</div></div>
                <a className="cu-btn sm" href={`${rebook(b)}&src=client`}>Refaire</a>
              </div>
            ))}
          </div>
        </>}

        {mine.bookings.length > 0 && <h2 className="cu-h">Mes réservations</h2>}
        {mine.bookings.map((b) => (
          <div key={b.id} className="cu-panel">
            <span className={`cu-pill ${tone(b.status)}`}>{LABEL[b.status] || b.status}</span>
            <div style={{ fontWeight: 600, marginTop: 8 }}>{b.when} · {b.driver}</div>
            <div className="cu-muted cu-small">{b.route}{b.price && !['cancelled', 'refused'].includes(b.status) ? ` · ${b.price} €${b.payMode && b.payMode !== 'driver' ? `, réglé par ${b.place || 'l’établissement'}` : ' à bord'}` : ''}</div>
            <div className="cu-row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
              {!FINAL.includes(b.status) && <a className="cu-btn sm grow" href={`/suivi/${b.id}`}>Suivre</a>}
              {b.status === 'done' && <a className="cu-btn quiet sm grow" href={`/suivi/${b.id}`}>Détails et avis</a>}
              {b.from && b.slug && <a className="cu-btn quiet sm grow" href={`${rebook(b)}&src=client`}>Refaire ce trajet</a>}
            </div>
          </div>
        ))}

        <div className="cu-panel" style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><h2 className="cu-h" style={{ margin: 0, flex: 1 }}>Mes coordonnées</h2><button className="cu-btn quiet sm" onClick={() => (edit ? saveMe() : setEdit(true))}>{edit ? 'Enregistrer' : 'Modifier'}</button></div>
          {edit ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
              <label className="field">Nom<input value={me.name || ''} onChange={(e) => setMe({ ...me, name: e.target.value })} autoComplete="name" /></label>
              <label className="field">Téléphone<input type="tel" value={me.phone || ''} onChange={(e) => setMe({ ...me, phone: e.target.value })} autoComplete="tel" /></label>
              <label className="field">E-mail<input type="email" value={me.email || ''} onChange={(e) => setMe({ ...me, email: e.target.value })} autoComplete="email" /></label>
            </div>
          ) : <div className="cu-muted cu-small" style={{ marginTop: 6 }}>{[me.name, me.phone, me.email].filter(Boolean).join(' · ') || 'Remplies automatiquement à votre première réservation.'}</div>}
        </div>
      </div>
    </div>
  );
}
