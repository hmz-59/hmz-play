'use client';
import { useEffect, useState } from 'react';

const euros = (n) => `${Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export default function Invoice() {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    const n = new URLSearchParams(location.search).get('n');
    let pin = ''; try { pin = localStorage.getItem('hmz-pin') || ''; } catch {}
    if (!pin) return setState({ error: "Ouvre d'abord l'appli chauffeur et entre ton code PIN." });
    fetch('/api/driver', { headers: { 'x-hmz-pin': pin }, cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        const inv = (j.invoices || []).find((i) => i.num === n);
        setState(inv ? { inv, d: j.driver } : { error: 'Facture introuvable.' });
      })
      .catch(() => setState({ error: 'Pas de connexion.' }));
  }, []);
  if (state.loading) return null;
  if (state.error) return <div className="wrap" style={{ padding: 24 }}>{state.error}</div>;
  const { inv, d } = state;
  return (
    <div style={{ background: '#fff', color: '#111', minHeight: '100dvh' }}>
      <div className="noprint row" style={{ padding: 12, background: '#07090b' }}>
        <a className="btn" href="/app" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'var(--text)' }}>Retour</a>
        <button className="btn main" onClick={() => window.print()}>Imprimer / PDF</button>
      </div>
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '40px 32px', fontSize: 14, lineHeight: 1.5 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{d.legalName}</div>
            <div>{d.address}</div>
            <div>SIRET : {d.siret}</div>
            <div>Carte professionnelle VTC : {d.vtcCard}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 28, fontWeight: 700 }}>FACTURE</div>
            <div>N° {inv.num}</div>
            <div>Date : {new Date(`${inv.date}T12:00`).toLocaleDateString('fr-FR')}</div>
          </div>
        </div>
        <div style={{ marginTop: 32, padding: 16, border: '1px solid #ddd', borderRadius: 8 }}>
          <div style={{ fontWeight: 700 }}>Client</div>
          <div>{inv.client}</div>
          {inv.clientAddress && <div>{inv.clientAddress}</div>}
        </div>
        <table style={{ width: '100%', marginTop: 24, borderCollapse: 'collapse' }}>
          <thead><tr style={{ borderBottom: '2px solid #111', textAlign: 'left' }}><th style={{ padding: 8 }}>Désignation</th><th style={{ padding: 8, textAlign: 'right' }}>Montant</th></tr></thead>
          <tbody><tr style={{ borderBottom: '1px solid #ddd' }}><td style={{ padding: 8 }}>{inv.label}</td><td style={{ padding: 8, textAlign: 'right' }}>{euros(inv.amount)}</td></tr></tbody>
        </table>
        <div style={{ textAlign: 'right', marginTop: 16, fontSize: 18, fontWeight: 700 }}>Total : {euros(inv.amount)}</div>
        <div style={{ textAlign: 'right' }}>{d.vatNote}</div>
        <div style={{ marginTop: 32, color: '#444' }}>{inv.paid ? 'Facture acquittée.' : 'Paiement à réception de la facture.'}</div>
      </div>
    </div>
  );
}
