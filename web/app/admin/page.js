'use client';
import { useCallback, useEffect, useState } from 'react';

const SUB = { trial: 'Essai', active: 'Payé', past_due: 'Impayé', cancelled: 'Résilié' };
const d = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—');

export default function Admin() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const load = useCallback(async () => {
    const r = await fetch('/api/admin', { cache: 'no-store' }).catch(() => null);
    if (!r) return setErr('Pas de connexion');
    if (r.status === 401) return setErr('Réservé à l’administrateur. Connecte-toi avec ton compte admin.');
    setData(await r.json());
  }, []);
  useEffect(() => { load(); }, [load]);
  const set = async (companyId, status, install) => {
    const r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sub', companyId, status, install }) });
    if (r.ok) setData(await r.json());
  };
  if (!data) return <div className="wrap" style={{ padding: 24 }}>{err || 'Chargement…'}{err && <div><a className="btn small" href="/connexion" style={{ marginTop: 12 }}>Se connecter</a></div>}</div>;
  const t = data.totals;
  const list = data.drivers.filter((x) => `${x.name} ${x.email} ${x.city} ${x.company}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 20 }} className="col">
      <div className="section-title">Tableau de bord</div>
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {[['Chauffeurs inscrits', t.drivers], ['Abonnés payants', t.paying], ['Revenu mensuel', `${t.mrr} €`], ['Hôtels / entreprises', t.partners], ['Réservations (30 j)', t.bookings30], ['Dont directes', t.direct30]].map(([l, v]) => (
          <div key={l} className="card"><div className="muted small">{l}</div><div className="num" style={{ fontSize: 28 }}>{v}</div></div>
        ))}
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un chauffeur, une ville…" style={{ height: 46, borderRadius: 14, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 12px', fontSize: 16 }} />
      {list.map((x) => (
        <div key={x.id} className="card">
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div className="grow" style={{ minWidth: 200 }}>
              <div style={{ fontWeight: 700 }}>{x.name || x.email} {x.role === 'owner' ? '' : <span className="muted small">(flotte)</span>}</div>
              <div className="muted small">{[x.company, x.city, x.email, x.phone].filter(Boolean).join(' · ')}</div>
              <div className="small" style={{ color: 'var(--accent)' }}>{x.price} € / mois{x.founder ? ' (prix de lancement)' : ''} · essai jusqu’au {d(x.trialEnds)} · {x.paid ? 'paiement enregistré' : 'pas de paiement'} · {x.referrals} filleul{x.referrals > 1 ? 's' : ''}</div>
              <div className="muted small">Inscrit le {d(x.since)} · voiture vue {d(x.carSeen)} · {x.push ? 'notifications ✓' : 'pas de notifications'} · {x.siret ? 'SIRET ✓' : 'SIRET manquant'}</div>
            </div>
            <div className="small" style={{ textAlign: 'right' }}>{x.bookings30} résas / 30 j · {x.direct30} directes<br />{x.revenue30.toLocaleString('fr-FR')} € de courses</div>
          </div>
          {x.role === 'owner' && (
            <div className="row" style={{ marginTop: 10, flexWrap: 'wrap', gap: 6 }}>
              {Object.entries(SUB).map(([k, l]) => <button key={k} className={`btn small${x.sub === k ? ' main' : ''}`} onClick={() => set(x.companyId, k)}>{l}</button>)}
              <button className={`btn small${x.install ? ' main' : ''}`} onClick={() => set(x.companyId, x.sub, !x.install)}>{x.install ? 'Pose payée ✓' : 'Pose à payer'}</button>
            </div>
          )}
        </div>
      ))}
      <div className="section-title" style={{ marginTop: 12 }}>Hôtels et entreprises</div>
      {data.partners.map((p) => <div key={p.id} className="card row"><span className="grow">{p.name} <span className="muted small">({p.kind})</span></span><span className="small">{p.bookings30} résas / 30 j · depuis le {d(p.created_at)}</span></div>)}
    </div>
  );
}
