'use client';
import { useState } from 'react';

export default function Waitlist() {
  const [f, setF] = useState({ product: 'pack', name: '', email: '', phone: '', city: '', car: '', carplay: '', kind: 'vtc', website: '' });
  const [state, setState] = useState('');
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setState('busy');
    const r = await fetch('/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setState(''); setErr(j.error || 'Pas de connexion'); return; }
    setState('ok');
  };
  if (state === 'ok') return <div className="pm-wl pm-wl-ok"><b>C’est noté.</b><p>Vous serez prévenu parmi les premiers, avec le prix réservé à la liste d’attente.</p></div>;
  return (
    <form className="pm-wl" onSubmit={submit}>
      <div className="pm-wl-seg" role="radiogroup" aria-label="Ce qui vous intéresse">
        {[['pack', 'Le pack complet'], ['boitier', 'Le boîtier'], ['tablette', 'La tablette client']].map(([k, l]) => (
          <button type="button" key={k} role="radio" aria-checked={f.product === k} className={f.product === k ? 'on' : ''} onClick={() => setF({ ...f, product: k })}>{l}</button>
        ))}
      </div>
      <div className="pm-wl-grid">
        <label>Nom<input required value={f.name} onChange={set('name')} autoComplete="name" maxLength={80} /></label>
        <label>E-mail<input required type="email" value={f.email} onChange={set('email')} autoComplete="email" maxLength={120} /></label>
        <label>Téléphone<input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" maxLength={30} /></label>
        <label>Ville<input value={f.city} onChange={set('city')} maxLength={60} /></label>
        <label>Votre voiture<input value={f.car} onChange={set('car')} placeholder="Ex. Toyota Corolla 2022" maxLength={80} /></label>
        <label>Elle a CarPlay ?<select value={f.carplay} onChange={set('carplay')}><option value="">Choisir</option><option value="oui">Oui</option><option value="non">Non</option><option value="sais_pas">Je ne sais pas</option></select></label>
      </div>
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
      {err && <p className="pm-wl-err">{err}</p>}
      <button className="pm-btn mint" disabled={state === 'busy'}>{state === 'busy' ? 'Envoi…' : 'M’inscrire sur la liste'}</button>
      <p className="pm-fine">Sans engagement. On vous écrit seulement pour ce produit.</p>
    </form>
  );
}
