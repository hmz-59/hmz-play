'use client';
import { useEffect, useState } from 'react';
import InstallApp from '@/components/InstallApp';

const LABEL = { pending: 'En attente de réponse', accepted: 'Confirmée', enroute: 'Chauffeur en route', arrived: 'Chauffeur sur place', done: 'Effectuée', refused: 'Indisponible', cancelled: 'Annulée' };
const COLOR = { refused: '#c0392b', cancelled: '#6b7480', pending: '#b26a00' };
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
  if (!mine) return null;
  const card = { background: '#fff', borderRadius: 18, padding: 14 };
  const dark = { background: '#07090b', color: '#f4f6f8' };
  const weekly = mine.bookings.filter((b) => b.weekly && b.status !== 'refused').filter((b, i, a) => a.findIndex((x) => x.route === b.route && x.slug === b.slug) === i);
  const removeDriver = (slug) => { const n = { ...mine, drivers: mine.drivers.filter((x) => x.slug !== slug) }; setMine(n); try { localStorage.setItem('hmz-mine', JSON.stringify(n)); } catch {} };
  const saveMe = () => { try { localStorage.setItem('hmz-me', JSON.stringify(me)); } catch {} setEdit(false); };
  return (
    <div className="light-page">
      <div className="wrap col" style={{ padding: 20 }}>
        <div className="num" style={{ fontSize: 30 }}>Mes chauffeurs</div>
        <div style={{ color: '#3d4652' }}>Vos chauffeurs habituels en un geste, vos courses suivies en direct. Sans compte, sans mot de passe.</div>
        <InstallApp />
        {mine.drivers.length === 0 && <div style={card}>Scannez le QR code ou la carte NFC dans la voiture de votre chauffeur, ou ouvrez le lien qu’il vous a envoyé : il apparaîtra ici et vous pourrez le réserver à nouveau en un geste.</div>}
        {mine.drivers.map((d) => (
          <div key={d.slug} className="row" style={{ ...card, gap: 12 }}>
            <div className="num" style={{ width: 48, height: 48, borderRadius: 99, background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>{d.name[0]}</div>
            <div className="grow" style={{ minWidth: 0 }}><div style={{ fontWeight: 700, fontSize: 17 }}>{d.name}</div><div style={{ color: '#3d4652', fontSize: 14 }}>{[d.car, d.city].filter(Boolean).join(' · ')}</div></div>
            <a href={`/r/${d.slug}?src=client`} className="btn small" style={dark}>Réserver</a>
            <button className="btn small ghost" style={{ borderColor: '#c9d1db', color: '#3d4652' }} onClick={() => removeDriver(d.slug)} aria-label="Retirer">×</button>
          </div>
        ))}
        {weekly.length > 0 && <>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>Mes trajets réguliers</div>
          {weekly.map((b) => (
            <div key={b.id} className="row" style={{ ...card, gap: 10 }}>
              <div className="grow" style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{b.route}</div><div style={{ color: '#3d4652', fontSize: 14 }}>Chaque semaine vers {b.time} · {b.driver}</div></div>
              <a className="btn small" style={dark} href={`${rebook(b)}&src=client`}>Refaire</a>
            </div>
          ))}
        </>}
        {mine.bookings.length > 0 && <div style={{ fontSize: 20, fontWeight: 700, marginTop: 8 }}>Mes réservations</div>}
        {mine.bookings.map((b) => (
          <div key={b.id} style={card}>
            <div style={{ fontWeight: 700, color: COLOR[b.status] || '#0b7a55', fontSize: 13 }}>{LABEL[b.status] || b.status}</div>
            <div style={{ fontWeight: 600 }}>{b.when} · {b.driver}</div>
            <div style={{ color: '#3d4652', fontSize: 14 }}>{b.route}{b.price && !['cancelled', 'refused'].includes(b.status) ? ` · ${b.price} €${b.payMode && b.payMode !== 'driver' ? `, réglé par ${b.place || 'l’établissement'}` : ' à bord'}` : ''}</div>
            <div className="row" style={{ marginTop: 8 }}>
              {!FINAL.includes(b.status) && <a className="btn small grow" style={dark} href={`/suivi/${b.id}`}>Suivre</a>}
              {b.status === 'done' && <a className="btn small grow" style={{ background: '#e3e8ee', color: '#07090b' }} href={`/suivi/${b.id}`}>Détails et avis</a>}
              {b.from && b.slug && <a className="btn small grow" style={{ background: '#e3e8ee', color: '#07090b' }} href={`${rebook(b)}&src=client`}>Refaire ce trajet</a>}
            </div>
          </div>
        ))}
        <div style={{ ...card, marginTop: 8 }}>
          <div className="row"><div className="grow" style={{ fontWeight: 700 }}>Mes coordonnées</div><button className="btn small" style={{ background: '#e3e8ee', color: '#07090b' }} onClick={() => (edit ? saveMe() : setEdit(true))}>{edit ? 'Enregistrer' : 'Modifier'}</button></div>
          {edit ? (
            <div className="col" style={{ marginTop: 8 }}>
              <label className="field">Nom<input value={me.name || ''} onChange={(e) => setMe({ ...me, name: e.target.value })} /></label>
              <label className="field">Téléphone<input type="tel" value={me.phone || ''} onChange={(e) => setMe({ ...me, phone: e.target.value })} /></label>
              <label className="field">E-mail<input type="email" value={me.email || ''} onChange={(e) => setMe({ ...me, email: e.target.value })} /></label>
            </div>
          ) : <div style={{ color: '#3d4652', fontSize: 14, marginTop: 4 }}>{[me.name, me.phone, me.email].filter(Boolean).join(' · ') || 'Remplies automatiquement à votre première réservation.'}</div>}
        </div>
      </div>
    </div>
  );
}
