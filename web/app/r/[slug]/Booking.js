'use client';
import { useEffect, useState } from 'react';

const todayStr = () => new Date().toLocaleDateString('fr-CA');

export default function Booking({ d }) {
  const [f, setF] = useState({ from: '', to: '', date: todayStr(), time: '', name: '', phone: '', note: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null); // { id, status, price }
  const key = `hmz-booking-${d.slug}`;

  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(key) || 'null'); if (s) setSent(s); } catch {}
  }, [key]);

  useEffect(() => {
    if (!sent || sent.status !== 'pending') return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/status?id=${sent.id}`, { cache: 'no-store' }).catch(() => null);
      if (!r || !r.ok) return;
      const j = await r.json();
      if (j.status !== 'pending') {
        const s = { ...sent, status: j.status, price: j.price };
        setSent(s);
        try { localStorage.setItem(key, JSON.stringify(s)); } catch {}
      }
    }, 8000);
    return () => clearInterval(t);
  }, [sent, key]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setSending(true); setError('');
    const source = new URLSearchParams(location.search).get('src') || 'qr';
    const r = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, slug: d.slug, source }) }).catch(() => null);
    setSending(false);
    if (!r) return setError('Pas de connexion, réessayez.');
    const j = await r.json();
    if (!r.ok) return setError(j.error || 'Erreur, réessayez.');
    const s = { id: j.id, status: 'pending', when: `${f.date} ${f.time}`, route: `${f.from} → ${f.to}` };
    setSent(s);
    try {
      localStorage.setItem(key, JSON.stringify(s));
      // the client's own space (/client): usual drivers and past bookings
      const mine = JSON.parse(localStorage.getItem('hmz-mine') || '{"drivers":[],"bookings":[]}');
      if (!mine.drivers.some((x) => x.slug === d.slug)) mine.drivers.push({ slug: d.slug, name: d.name, car: d.car, city: d.city });
      mine.bookings.unshift({ ...s, slug: d.slug, driver: d.name });
      mine.bookings = mine.bookings.slice(0, 50);
      localStorage.setItem('hmz-mine', JSON.stringify(mine));
    } catch {}
  }

  const again = () => { setSent(null); try { localStorage.removeItem(key); } catch {} };

  return (
    <div className="light-page">
      <div className="wrap">
        <header style={{ background: '#07090b', color: '#f4f6f8', padding: '24px 20px 20px', borderRadius: '0 0 28px 28px' }}>
          <div className="row" style={{ gap: 14 }}>
            <div className="num" style={{ width: 56, height: 56, borderRadius: 99, background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>{d.name[0]}</div>
            <div><div style={{ fontSize: 22, fontWeight: 700 }}>{d.name}</div><div className="muted" style={{ fontSize: 14 }}>Chauffeur VTC · {d.car} · {d.city}</div></div>
          </div>
          <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <span className="badge">Réservation directe</span><span className="badge">Paiement à bord</span><span className="badge">Sans appli</span>
          </div>
        </header>

        {!sent && (
          <form onSubmit={submit} className="col" style={{ padding: 20 }}>
            <div style={{ fontSize: 22, fontWeight: 700 }}>Réserver un trajet</div>
            <label className="field">Départ<input required value={f.from} onChange={set('from')} placeholder="Adresse, gare, hôtel…" /></label>
            <label className="field">Arrivée<input required value={f.to} onChange={set('to')} placeholder="Adresse, aéroport…" /></label>
            <div className="row">
              <label className="field grow">Jour<input required type="date" value={f.date} min={todayStr()} onChange={set('date')} /></label>
              <label className="field grow">Heure<input required type="time" value={f.time} onChange={set('time')} /></label>
            </div>
            <div className="row">
              <label className="field grow">Prénom<input required value={f.name} onChange={set('name')} autoComplete="given-name" /></label>
              <label className="field grow">Téléphone<input required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
            </div>
            <label className="field">Précision (facultatif)<textarea value={f.note} onChange={set('note')} placeholder="Bagages, siège enfant, n° de vol…" /></label>
            {error && <div style={{ color: '#c0392b', fontWeight: 600 }}>{error}</div>}
            <button className="btn full" disabled={sending} style={{ height: 56, background: '#07090b', color: '#f4f6f8', fontSize: 17 }}>{sending ? 'Envoi…' : 'Envoyer ma demande'}</button>
            <div className="small" style={{ color: '#3d4652', textAlign: 'center' }}>Aucun paiement en ligne. {d.name} confirme votre demande, vous réglez à bord.</div>
          </form>
        )}

        {sent && (
          <div className="col" style={{ padding: 24 }}>
            <div style={{ width: 64, height: 64, borderRadius: 99, background: sent.status === 'refused' ? '#ffd9d4' : 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 700 }}>{sent.status === 'refused' ? '×' : '✓'}</div>
            <div style={{ fontSize: 26, fontWeight: 700 }}>
              {sent.status === 'pending' && 'Demande envoyée'}
              {(sent.status === 'accepted' || sent.status === 'done') && 'Course confirmée'}
              {sent.status === 'refused' && 'Indisponible'}
            </div>
            <div style={{ color: '#3d4652', fontSize: 16 }}>
              {sent.status === 'pending' && `${d.name} l'a reçue dans sa voiture et sur son téléphone. Cette page se met à jour dès qu'il répond.`}
              {(sent.status === 'accepted' || sent.status === 'done') && `${d.name} sera là. ${sent.price ? `Prix annoncé : ${sent.price} €, à régler à bord.` : 'Vous réglez à bord.'}`}
              {sent.status === 'refused' && `${d.name} n'est pas disponible à cette heure. Vous pouvez proposer un autre horaire.`}
            </div>
            {sent.when && <div style={{ background: '#fff', borderRadius: 16, padding: '14px 16px' }}>{sent.route}<br />{sent.when}</div>}
            <button className="btn full" onClick={again} style={{ background: '#e3e8ee', color: '#07090b' }}>Réserver un autre trajet</button>
            <a href="/client" className="btn full" style={{ background: '#07090b', color: '#f4f6f8', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>Mon espace : mes chauffeurs et réservations</a>
          </div>
        )}
      </div>
    </div>
  );
}
