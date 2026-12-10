'use client';
import { useEffect, useState } from 'react';
import InstallApp, { importBooking, isInstalled } from '@/components/InstallApp';
import AddressBook from '@/components/AddressBook';
import { brandStyle } from '@/components/brandStyle';
import { IClose } from '@/components/ppIcons';
import '../particulier.css';

const LABEL = { pending: 'En attente de réponse', accepted: 'Confirmée', enroute: 'Chauffeur en route', arrived: 'Chauffeur sur place', done: 'Effectuée', refused: 'Indisponible', cancelled: 'Annulée' };
const FINAL = ['done', 'refused', 'cancelled'];
const rebook = (b) => `/r/${b.slug}?from=${encodeURIComponent(b.from || '')}&to=${encodeURIComponent(b.to || '')}&time=${encodeURIComponent(b.time || '')}`;

// The client's app: favourite drivers (book again in one tap), weekly trips, bookings and live status.
export default function ClientSpace() {
  const [mine, setMine] = useState(null);
  const [me, setMe] = useState({ name: '', phone: '', email: '' });
  const [edit, setEdit] = useState(false);
  const [app, setApp] = useState(false);
  useEffect(() => {
    setApp(isInstalled());
    // premier lancement de l'appli installée : on retrouve le chauffeur et la réservation du client
    const q = new URLSearchParams(location.search);
    const d = q.get('d'), b = q.get('b');
    if (d || b) {
      (async () => {
        if (b) await importBooking(b);
        if (d) {
          const r = await fetch(`/api/public?slug=${encodeURIComponent(d)}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          if (r) {
            try {
              const mine = JSON.parse(localStorage.getItem('hmz-mine') || 'null') || { drivers: [], bookings: [] };
              mine.drivers = [{ slug: r.slug, name: r.name, car: r.car, city: r.city, googleReview: r.googleReview, appPct: r.appPct || 0 }, ...mine.drivers.filter((x) => x.slug !== r.slug)];
              localStorage.setItem('hmz-mine', JSON.stringify(mine));
            } catch { /* rien */ }
          }
        }
        history.replaceState(null, '', '/client');
        location.reload();
      })();
      return;
    }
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
  if (!mine) return <div className="cu pp" style={brandStyle(null)} />;
  const weekly = mine.bookings.filter((b) => b.weekly && b.status !== 'refused').filter((b, i, a) => a.findIndex((x) => x.route === b.route && x.slug === b.slug) === i);
  const removeDriver = (slug) => { const n = { ...mine, drivers: mine.drivers.filter((x) => x.slug !== slug) }; setMine(n); try { localStorage.setItem('hmz-mine', JSON.stringify(n)); } catch {} };
  const saveMe = () => { try { localStorage.setItem('hmz-me', JSON.stringify(me)); } catch {} setEdit(false); };
  const tone = (st) => (['refused', 'cancelled'].includes(st) ? 'bad' : st === 'pending' ? 'wait' : 'ok');
  const live = mine.bookings.filter((b) => !FINAL.includes(b.status));
  const past = mine.bookings.filter((b) => FINAL.includes(b.status));
  const next = live[0];
  const first = (me.name || '').trim().split(' ')[0];
  const best = Math.max(0, ...mine.drivers.map((x) => Number(x.appPct) || 0));
  const priceTxt = (b) => (b.price && !['cancelled', 'refused'].includes(b.status) ? `${b.price} €${b.payMode && b.payMode !== 'driver' ? `, réglé par ${b.place || 'l’établissement'}` : ' à bord'}` : '');
  const Ride = ({ b }) => (
    <div className="pp-ride">
      <b>{b.route}</b>
      <span>{[b.when, b.driver, priceTxt(b)].filter(Boolean).join(' · ')}</span>
      <div className="side"><span className={`cu-pill ${tone(b.status)}`}>{LABEL[b.status] || b.status}</span></div>
      <div className="links">
        {!FINAL.includes(b.status) && <a href={`/suivi/${b.id}`}>Suivre</a>}
        {b.status === 'done' && <a href={`/suivi/${b.id}`}>Détails et avis</a>}
        {b.from && b.slug && <a href={`${rebook(b)}&src=client`}>Refaire ce trajet</a>}
      </div>
    </div>
  );
  return (
    <div className="cu pp" style={brandStyle(null)}>
      <header className="pp-hero">
        <div className="pp-hero-top"><span className="pp-kicker">Mes chauffeurs</span>{app && best > 0 && <span className="pp-live"><i />Remise appli active</span>}</div>
        <div className="pp-status">
          <h1>{first ? `Bonjour ${first}` : 'Bonjour'}</h1>
          <p>{mine.drivers.length ? 'Où allez-vous ? Votre chauffeur est à un geste.' : 'Vos chauffeurs habituels en un geste, vos courses suivies en direct.'}</p>
        </div>
      </header>

      <div className="pp-sheet short">
        {next ? (
          <a className="pp-next" href={`/suivi/${next.id}`} style={{ marginTop: 0 }}>
            <small>Prochaine course · {LABEL[next.status] || next.status}</small>
            <b>{next.route}</b>
            <span>{[next.when, next.driver].filter(Boolean).join(' · ')}</span>
          </a>
        ) : null}

        <AddressBook driver={mine.drivers[0]?.slug} />

        <h2 className="pp-h2">Mes chauffeurs</h2>
        {mine.drivers.length === 0
          ? <div className="pp-card pp-empty">Scannez le QR code ou la carte NFC dans la voiture de votre chauffeur, ou ouvrez le lien qu’il vous a envoyé : il apparaîtra ici et vous le réserverez à nouveau en un geste.</div>
          : (
            <div className="pp-drivers">
              {mine.drivers.map((d) => (
                <div key={d.slug} className="pp-dcard">
                  <button className="pp-x" onClick={() => removeDriver(d.slug)} aria-label={`Retirer ${d.name}`}><IClose /></button>
                  <span className="mono" aria-hidden="true">{d.name[0]}</span>
                  <b>{d.name}</b>
                  <span>{[d.car, d.city].filter(Boolean).join(' · ')}</span>
                  {d.appPct > 0 && <small className="deal">{app ? `−${d.appPct} % sur vos courses réservées ici` : `−${d.appPct} % en réservant depuis l’appli`}</small>}
                  <div className="row"><a href={`/r/${d.slug}?src=client`} className="cu-btn brand">Réserver</a></div>
                </div>
              ))}
            </div>
          )}

        {!app && <InstallApp promo={best} driver={mine.drivers[0]?.name} start={mine.drivers[0] ? { d: mine.drivers[0].slug } : null} persistent={best > 0} />}

        {weekly.length > 0 && <>
          <h2 className="pp-h2">Mes trajets habituels</h2>
          <div className="pp-rides">
            {weekly.map((b) => (
              <div key={b.id} className="pp-ride">
                <b>{b.route}</b>
                <span>Chaque semaine vers {b.time} · {b.driver}</span>
                <div className="side"><a className="cu-btn brand sm" href={`${rebook(b)}&src=client`}>Refaire</a></div>
              </div>
            ))}
          </div>
        </>}

        {live.length > 1 && <>
          <h2 className="pp-h2">À venir</h2>
          <div className="pp-rides">{live.slice(1).map((b) => <Ride key={b.id} b={b} />)}</div>
        </>}
        {past.length > 0 && <>
          <h2 className="pp-h2">Historique</h2>
          <div className="pp-rides">{past.map((b) => <Ride key={b.id} b={b} />)}</div>
        </>}

        <section className="pp-card" style={{ marginTop: 10 }}>
          <div className="pp-card-h"><b>Mes coordonnées</b><button className="cu-btn quiet sm" onClick={() => (edit ? saveMe() : setEdit(true))}>{edit ? 'Enregistrer' : 'Modifier'}</button></div>
          {edit ? (
            <>
              <label className="field">Nom<input value={me.name || ''} onChange={(e) => setMe({ ...me, name: e.target.value })} autoComplete="name" /></label>
              <label className="field">Téléphone<input type="tel" value={me.phone || ''} onChange={(e) => setMe({ ...me, phone: e.target.value })} autoComplete="tel" /></label>
              <label className="field">E-mail<input type="email" value={me.email || ''} onChange={(e) => setMe({ ...me, email: e.target.value })} autoComplete="email" /></label>
            </>
          ) : <p className="pp-note" style={{ fontSize: 14 }}>{[me.name, me.phone, me.email].filter(Boolean).join(' · ') || 'Remplies automatiquement à votre première réservation.'}</p>}
        </section>
      </div>
    </div>
  );
}
