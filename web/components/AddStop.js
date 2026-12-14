'use client';
import { useState } from 'react';
import Address from '@/app/r/[slug]/Address';

// Le client ajoute ou retire un arrêt après sa réservation : nouveau prix affiché, puis accord du chauffeur.
export default function AddStop({ id, s, driver, onDone }) {
  const current = s.stops || [];
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(() => current.map((text) => ({ text, lat: null, lon: null })));
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const who = driver || 'votre chauffeur';
  if (s.change) {
    return <div className="cu-panel" style={{ fontSize: 15 }}><b>Changement envoyé à {who}</b><br />{s.change.stops.length ? `Arrêt : ${s.change.stops.join(' · ')}` : 'Sans arrêt'} · nouveau prix {s.change.price} €. Vous êtes prévenu dès qu’il répond.</div>;
  }
  const call = async (check) => {
    setBusy(true); setMsg('');
    const r = await fetch('/api/change', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id, stops: list.filter((x) => x.text.trim().length >= 4), check }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) { setMsg(j?.error || 'Pas de connexion'); return; }
    if (check) setQuote(j);
    else { setOpen(false); setQuote(null); setMsg(j.applied ? `C’est fait : nouveau prix estimé ${j.price} €.` : `Demande envoyée à ${who}. Vous êtes prévenu dès qu’il accepte.`); onDone?.(); }
  };
  if (!open) {
    return (
      <>
        <button type="button" className="cu-btn quiet full" onClick={() => { setOpen(true); if (!list.length) setList([{ text: '', lat: null, lon: null }]); }}>+ {current.length ? 'Modifier les arrêts' : 'Ajouter un arrêt'}</button>
        {msg && <div className="cu-ok">{msg}</div>}
      </>
    );
  }
  const changed = JSON.stringify(list.map((x) => x.text.trim()).filter(Boolean)) !== JSON.stringify(current);
  return (
    <section className="pp-card mo-pop">
      <div className="pp-card-h"><b>{current.length ? 'Modifier les arrêts' : 'Ajouter un arrêt'}</b></div>
      {list.map((x, i) => (
        <div key={i} className="pp-stop">
          <Address label={`Arrêt${list.length > 1 ? ` ${i + 1}` : ''}`} value={x.text} placeholder="Adresse de l’arrêt" onChange={(y) => { setQuote(null); setList((a) => a.map((z, j) => (j === i ? { text: y.text, lat: y.lat, lon: y.lon } : z))); }} />
          <button type="button" className="pp-stop-x" onClick={() => { setQuote(null); setList((a) => a.filter((_, j) => j !== i)); }} aria-label="Retirer cet arrêt">×</button>
        </div>
      ))}
      {list.length < 3 && <button type="button" className="pp-addstop" style={{ marginLeft: 0 }} onClick={() => setList((a) => [...a, { text: '', lat: null, lon: null }])}>+ Un autre arrêt</button>}
      {quote && (
        <div className="pp-price mo-pop" style={{ marginTop: 14 }}>
          <div className="l"><b>Nouveau prix</b><small>{quote.km} km{quote.was ? ` · avant : ${quote.was} €` : ''}</small><small>{s.status === 'accepted' ? `${who} doit accepter ce changement.` : 'Appliqué tout de suite.'}</small></div>
          <span className="v">{quote.price} €</span>
        </div>
      )}
      {msg && <div className="warn" style={{ marginTop: 10 }}>{msg}</div>}
      <div className="cu-row" style={{ marginTop: 14 }}>
        <button type="button" className="cu-btn quiet grow" onClick={() => { setOpen(false); setQuote(null); setList(current.map((text) => ({ text, lat: null, lon: null }))); }}>Annuler</button>
        {!quote
          ? <button type="button" className="cu-btn brand grow" disabled={busy || !changed} onClick={() => call(true)}>{busy ? '…' : 'Voir le nouveau prix'}</button>
          : <button type="button" className="cu-btn brand grow" disabled={busy} onClick={() => call(false)}>{busy ? '…' : s.status === 'accepted' ? `Envoyer à ${who}` : 'Valider'}</button>}
      </div>
    </section>
  );
}
