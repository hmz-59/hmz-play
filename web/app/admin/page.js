'use client';
import '@fontsource/inter-tight/300.css';
import '@fontsource/inter-tight/500.css';
import './admin.css';
import { useCallback, useEffect, useState } from 'react';

const SUB = { trial: 'Essai', active: 'Payé', past_due: 'Impayé', cancelled: 'Résilié' };
const d = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—');
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'à l’instant'; if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60); if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} j`;
};
const eur = (n) => `${Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} €`;

function Kpi({ label, value, sub, tone }) {
  return <div className={`ad-kpi${tone ? ' ' + tone : ''}`}><span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</div>;
}

function Bars({ rows, keys, height = 150 }) {
  const max = Math.max(1, ...rows.map((r) => keys.reduce((a, [k]) => a + r[k], 0)));
  return (
    <div className="ad-bars" style={{ height }}>
      {rows.map((r) => (
        <div key={r.day} className="ad-bar" title={`${d(r.day)} : ${keys.map(([k, l]) => `${l} ${r[k]}`).join(', ')}`}>
          <div className="ad-stack">{keys.map(([k, , c]) => <i key={k} style={{ height: `${(r[k] / max) * 100}%`, background: c }} />)}</div>
        </div>
      ))}
    </div>
  );
}

function Legend({ keys, rows }) {
  return <div className="ad-legend">{keys.map(([k, l, c]) => <span key={k}><i style={{ background: c }} />{l} <b>{rows.reduce((a, r) => a + r[k], 0)}</b></span>)}</div>;
}

export default function Admin() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('vue');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const load = useCallback(async () => {
    const r = await fetch('/api/admin', { cache: 'no-store' }).catch(() => null);
    if (!r) return setErr('Pas de connexion');
    if (r.status === 401) return setErr('Réservé à l’administrateur. Connecte-toi avec ton compte admin.');
    setErr(''); setData(await r.json());
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const set = async (companyId, status, install) => {
    const r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sub', companyId, status, install }) });
    if (r.ok) setData(await r.json());
  };
  if (!data) return <div className="ad"><div className="ad-in" style={{ paddingTop: 60 }}>{err || 'Chargement…'}{err && <div><a className="btn small" href="/connexion?next=/admin" style={{ marginTop: 12 }}>Se connecter</a></div>}</div></div>;
  const t = data.totals;
  const owners = data.drivers.filter((x) => x.role === 'owner');
  const list = data.drivers.filter((x) => `${x.name} ${x.email} ${x.city} ${x.company} ${x.phone}`.toLowerCase().includes(q.toLowerCase()))
    .filter((x) => filter === 'all' || (filter === 'nocard' ? x.sub === 'trial' && !x.paid : filter === 'card' ? x.paid && x.sub === 'trial' : x.sub === filter));
  const fmax = Math.max(1, ...data.funnel.map(([, v]) => v));
  const rides = data.rides.map((r) => ({ ...r, other: Math.max(0, r.total - r.direct - r.hotel) }));
  const RK = [['direct', 'Directes', '#2ee6a8'], ['hotel', 'Établissements', '#5fb3ff'], ['other', 'Autres', '#3a434c']];
  return (
    <div className="ad">
      <header className="ad-top">
        <div className="ad-in ad-row">
          <div><b className="ad-title">Tableau de bord</b><span className="ad-live"><i />En direct, mis à jour {ago(data.updated)}</span></div>
          <nav className="ad-tabs">
            {[['vue', 'Vue d’ensemble'], ['chauffeurs', `Chauffeurs (${owners.length})`], ['hotels', `Établissements (${data.partners.length})`], ['parrainage', 'Parrainage']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
          </nav>
        </div>
      </header>
      {err && <div className="ad-in ad-err">{err}</div>}

      {tab === 'vue' && (
        <div className="ad-in ad-col">
          <div className="ad-hero">
            <div><span>Revenu mensuel</span><b>{eur(t.mrr)}</b><small>{eur(t.arr)} sur un an · {eur(t.mrrNext)} de plus quand les essais avec carte passeront payants</small></div>
            <div className="ad-seats"><span>Places de lancement</span><b>{t.seats - t.seatsLeft}<em> / {t.seats}</em></b><div className="ad-meter"><i style={{ width: `${((t.seats - t.seatsLeft) / Math.max(1, t.seats)) * 100}%` }} /></div><small>{t.seatsLeft} restantes à {t.launchPrice} €, ensuite {t.price} €</small></div>
          </div>

          <div className="ad-kpis">
            <Kpi label="Payants" value={t.paying} tone="mint" />
            <Kpi label="Essai avec carte" value={t.trialCard} />
            <Kpi label="Essai sans carte" value={t.trialNoCard} tone={t.trialNoCard ? 'warn' : ''} />
            <Kpi label="Impayés" value={t.pastDue} tone={t.pastDue ? 'red' : ''} />
            <Kpi label="Résiliés" value={t.cancelled} />
            <Kpi label="Conversion" value={t.conversion === null ? '—' : `${t.conversion} %`} sub="payants / essais terminés" />
          </div>

          <div className="ad-grid2">
            <section className="ad-panel">
              <h3>Du compte au paiement</h3>
              <div className="ad-funnel">
                {data.funnel.map(([l, v], i) => (
                  <div key={l}><span>{l}</span><div className="ad-fbar"><i style={{ width: `${(v / fmax) * 100}%`, opacity: 1 - i * 0.2 }} /></div><b>{v}</b></div>
                ))}
              </div>
              <h3 style={{ marginTop: 28 }}>Fin d’essai dans les 7 jours</h3>
              {data.soon.length === 0 ? <p className="ad-empty">Aucun essai ne se termine cette semaine.</p> : data.soon.map((s) => (
                <div key={s.companyId} className="ad-line"><span>{s.name}</span><span className={s.card ? 'ok' : 'nok'}>{s.card ? 'Carte enregistrée' : 'Pas de carte'}</span><b>{d(s.ends)}</b></div>
              ))}
            </section>
            <section className="ad-panel">
              <h3>Inscriptions, 30 derniers jours</h3>
              <Bars rows={data.signups} keys={[['drivers', 'Chauffeurs', '#2ee6a8'], ['partners', 'Établissements', '#7d8b99']]} />
              <Legend rows={data.signups} keys={[['drivers', 'Chauffeurs', '#2ee6a8'], ['partners', 'Établissements', '#7d8b99']]} />
            </section>
          </div>

          <section className="ad-panel">
            <div className="ad-row"><h3>Courses sur l’appli, 30 derniers jours</h3><span className="ad-muted">{eur(t.rideRevenue30)} encaissés par les chauffeurs, sans commission</span></div>
            <Bars height={190} rows={rides} keys={RK} />
            <Legend rows={rides} keys={RK} />
          </section>

          <div className="ad-kpis">
            <Kpi label="Établissements" value={t.partners} />
            <Kpi label="Courses (30 j)" value={t.bookings30} sub={`${t.done30} terminées`} />
            <Kpi label="Filleuls" value={t.referred} sub={`${t.rewarded} mois offerts`} />
            <Kpi label="Voitures actives (7 j)" value={t.cars} />
            <Kpi label="Notifications activées" value={t.push} />
            <Kpi label="Tentatives bloquées (24 h)" value={t.blocked24} sub={t.blockedKinds.map(([k, n]) => `${k} ${n}`).join(', ') || 'aucune'} tone={t.blocked24 ? 'warn' : ''} />
          </div>

          <section className="ad-panel">
            <h3>Activité récente</h3>
            {data.feed.length === 0 ? <p className="ad-empty">Rien pour l’instant.</p> : data.feed.map((f, i) => <div key={i} className="ad-feed"><i /><span>{f.text}</span><small>{ago(f.at)}</small></div>)}
          </section>
        </div>
      )}

      {tab === 'chauffeurs' && (
        <div className="ad-in ad-col">
          <div className="ad-row ad-tools">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un nom, un e-mail, une ville…" />
            <div className="ad-chips">{[['all', 'Tous'], ['nocard', 'Sans carte'], ['card', 'Essai avec carte'], ['active', 'Payés'], ['past_due', 'Impayés'], ['cancelled', 'Résiliés']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}</div>
          </div>
          {list.length === 0 && <p className="ad-empty">Aucun chauffeur ne correspond.</p>}
          {list.map((x) => (
            <div key={x.id} className="ad-panel ad-driver">
              <div className="ad-row" style={{ alignItems: 'flex-start' }}>
                <div className="ad-who">
                  <b>{x.name || x.email}{x.role !== 'owner' && <em> (flotte)</em>}</b>
                  <span>{[x.company, x.city, x.email, x.phone].filter(Boolean).join(' · ')}</span>
                  <span>Inscrit le {d(x.since)} · voiture vue {d(x.carSeen)} · {x.push ? 'notifications activées' : 'sans notifications'} · {x.siret ? 'SIRET renseigné' : 'SIRET manquant'}</span>
                </div>
                <div className="ad-stat"><b>{x.bookings30}</b><span>courses / 30 j</span><small>{x.direct30} directes · {eur(x.revenue30)}</small></div>
              </div>
              {x.role === 'owner' && (
                <div className="ad-row ad-sub">
                  <span className={`ad-pill ${x.sub}`}>{SUB[x.sub]}{x.sub === 'trial' ? (x.paid ? ', carte enregistrée' : ', sans carte') : ''}</span>
                  <span className="ad-muted">{x.price} € / mois{x.founder ? ', prix de lancement' : ''} · essai jusqu’au {d(x.trialEnds)} · {x.referrals} filleul{x.referrals > 1 ? 's' : ''}</span>
                  <div className="ad-chips">
                    {Object.entries(SUB).map(([k, l]) => <button key={k} className={x.sub === k ? 'on' : ''} onClick={() => set(x.companyId, k)}>{l}</button>)}
                    <button className={x.install ? 'on' : ''} onClick={() => set(x.companyId, x.sub, !x.install)}>{x.install ? 'Pose payée' : 'Pose à payer'}</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'hotels' && (
        <div className="ad-in ad-col">
          {data.partners.length === 0 && <p className="ad-empty">Aucun établissement inscrit pour l’instant.</p>}
          {data.partners.map((x) => (
            <div key={x.id} className="ad-panel ad-line big"><span><b>{x.name}</b><small>{x.kind === 'entreprise' ? 'Entreprise' : 'Hôtel'} · inscrit le {d(x.created_at)}</small></span><b>{x.bookings30} <small>courses / 30 j</small></b></div>
          ))}
        </div>
      )}

      {tab === 'parrainage' && (
        <div className="ad-in ad-col">
          <div className="ad-kpis">
            <Kpi label="Filleuls inscrits" value={t.referred} />
            <Kpi label="Mois offerts gagnés" value={t.rewarded} tone="mint" />
            <Kpi label="Parrainages refusés" value={t.blocked} sub="même carte ou IBAN" tone={t.blocked ? 'warn' : ''} />
          </div>
          <section className="ad-panel">
            <h3>Meilleurs parrains</h3>
            {data.referrers.length === 0 ? <p className="ad-empty">Pas encore de parrainage.</p> : data.referrers.map((r) => (
              <div key={r.companyId} className="ad-line"><span>{r.name} <small>code {r.code}</small></span><span>{r.invited} invité{r.invited > 1 ? 's' : ''}</span><b>{r.paid} mois gagné{r.paid > 1 ? 's' : ''}</b></div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
