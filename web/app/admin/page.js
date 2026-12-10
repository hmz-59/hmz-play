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
  const [mfa, setMfa] = useState('');
  const [enroll, setEnroll] = useState(null);
  const [code, setCode] = useState('');
  const [mfaErr, setMfaErr] = useState('');
  const mfaPost = async (body) => {
    setMfaErr('');
    const r = await fetch('/api/admin/mfa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: 'Pas de connexion' };
    if (!r?.ok) { setMfaErr(j.error || 'Erreur'); return null; }
    return j;
  };
  const verifyCode = async (e) => { e.preventDefault(); if (await mfaPost({ action: 'verify', code, factorId: enroll?.factorId })) { setCode(''); setEnroll(null); load(); } };
  const act = async (body) => {
    const r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.ok) setData(await r.json());
    else { const j = await r.json().catch(() => ({})); alert(j.error || 'Action impossible'); }
  };
  const load = useCallback(async () => {
    const r = await fetch('/api/admin', { cache: 'no-store' }).catch(() => null);
    if (!r) return setErr('Pas de connexion');
    if (r.status === 401) { const j = await r.json().catch(() => ({})); if (j.mfa) { setMfa(j.mfa === 'setup' ? 'setup' : 'verify'); return; } return setErr('Réservé à l’administrateur. Connecte-toi avec ton compte admin.'); }
    setErr(''); setMfa(''); setData(await r.json());
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const set = async (companyId, status, install) => {
    const r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sub', companyId, status, install }) });
    if (r.ok) setData(await r.json());
  };
  const codeForm = (
    <form onSubmit={verifyCode} className="ad-mfa">
      <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="Code à 6 chiffres" />
      <button className="btn main">Valider</button>
      {mfaErr && <div className="ad-err">{mfaErr}</div>}
    </form>
  );
  if (mfa === 'setup') return (
    <div className="ad"><div className="ad-in ad-col" style={{ maxWidth: 520, paddingTop: 80 }}>
      <b className="ad-title">Active la double authentification</b>
      <p className="ad-muted">Obligatoire pour accéder à l’admin. Installe Google Authenticator (ou une appli équivalente) sur ton téléphone.</p>
      {!enroll ? <button className="btn main" onClick={async () => { const j = await mfaPost({ action: 'enroll' }); if (j) setEnroll(j); }}>Afficher le QR code</button> : (
        <div className="ad-col" style={{ paddingTop: 0 }}>
          <img src={enroll.qr} alt="QR code à scanner" width={200} height={200} style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
          <span className="ad-muted">Scanne le QR code, puis entre le code à 6 chiffres. Clé manuelle : <code>{enroll.secret}</code></span>
          {codeForm}
        </div>
      )}
      {mfaErr && !enroll && <div className="ad-err">{mfaErr}</div>}
    </div></div>
  );
  if (mfa === 'verify') return <div className="ad"><div className="ad-in ad-col" style={{ maxWidth: 440, paddingTop: 80 }}><b className="ad-title">Double authentification</b><p className="ad-muted">Entre le code affiché dans ton application d’authentification.</p>{codeForm}</div></div>;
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
            {[['vue', 'Vue d’ensemble'], ['fraude', `Fraude (${(data.fraud || []).filter((x) => !x.resolved).length})`], ['verif', `Vérifications (${data.verifications.filter((v) => v.status === 'pending').length})`], ['chauffeurs', `Chauffeurs (${owners.length})`], ['hotels', `Établissements (${data.partners.length})`], ['pack', `Pack (${data.waitlist.length})`], ['nfc', `Cartes NFC (${data.nfc.filter((n) => n.status === 'to_send').length})`], ['parrainage', 'Parrainage'], ['enquete', `Enquête (${data.survey.length})`]].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
          </nav>
        </div>
      </header>
      {err && <div className="ad-in ad-err">{err}</div>}

      {data && !data.mfaOn && (
        <div className="ad-in"><div className="ad-panel ad-warnbox">
          <b>Protège ton accès admin avec la double authentification.</b>
          {!enroll ? <button className="btn main small" onClick={async () => { const j = await mfaPost({ action: 'enroll' }); if (j) setEnroll(j); }}>Activer</button> : (
            <div className="ad-row" style={{ alignItems: 'flex-start' }}>
              <img src={enroll.qr} alt="QR code à scanner" width={180} height={180} style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
              <div className="ad-col" style={{ paddingTop: 0, flex: 1 }}>
                <span className="ad-muted">Scanne ce QR code avec Google Authenticator ou une appli équivalente, puis entre le code affiché. Clé manuelle : <code>{enroll.secret}</code></span>
                {codeForm}
              </div>
            </div>
          )}
          {mfaErr && !enroll && <div className="ad-err">{mfaErr}</div>}
        </div></div>
      )}

      {tab === 'vue' && (
        <div className="ad-in ad-col">
          <div className="ad-hero">
            <div><span>Revenu mensuel</span><b>{eur(t.mrr)}</b><small>{eur(t.arr)} sur un an · {eur(t.mrrNext)} de plus quand les essais avec carte passeront payants</small></div>
            <div className="ad-seats"><span>Places de lancement</span><b>{t.seats - t.seatsLeft}<em> / {t.seats}</em></b><div className="ad-meter"><i style={{ width: `${((t.seats - t.seatsLeft) / Math.max(1, t.seats)) * 100}%` }} /></div><small>{t.seatsLeft} restantes à {t.launchPrice} €, ensuite {t.price} €</small>
              <small style={{ display: 'block', marginTop: 8 }}>Gratuit : {t.freeRides} courses reçues{t.freeDays ? ` ou ${t.freeDays} jours, au premier des deux` : ', sans limite de temps'}.{' '}
                <button type="button" style={{ background: "none", border: 0, padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", font: "inherit" }} onClick={() => { const v = prompt('Limite en jours après l’inscription (vide = aucune limite)', t.freeDays || ''); if (v !== null) act({ action: 'freeDays', days: v.trim() === '' ? null : Number(v) }); }}>Modifier</button></small></div>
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
                  <span className="ad-muted">{x.price} € / mois{x.founder ? ', prix de lancement' : ''} · {x.freeForever ? 'offert à vie' : x.duplicateOf ? `compte en double de ${x.duplicateOf} : pas de courses gratuites` : 'gratuit jusqu’à 10 courses reçues'} · {x.referrals} filleul{x.referrals > 1 ? 's' : ''}</span>
                  <div className="ad-chips">
                    {Object.entries(SUB).map(([k, l]) => <button key={k} className={x.sub === k ? 'on' : ''} onClick={() => set(x.companyId, k)}>{l}</button>)}
                    <button className={x.install ? 'on' : ''} onClick={() => set(x.companyId, x.sub, !x.install)}>{x.install ? 'Pose payée' : 'Pose à payer'}</button>
                    <button className={x.freeForever ? 'on' : ''} onClick={() => act({ action: 'free', companyId: x.companyId, on: !x.freeForever })}>{x.freeForever ? 'Offert à vie' : 'Offrir à vie'}</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'fraude' && (
        <div className="ad-in ad-col">
          <div className="ad-panel">
            <b>Comptes à risque</b>
            {owners.filter((x) => x.risk > 0 || x.suspended).sort((a, b) => b.risk - a.risk).map((x) => (
              <div key={x.id} className="ad-row" style={{ marginTop: 10 }}>
                <div className="ad-who"><b>{x.name || x.email}</b><span>{x.suspended ? `Suspendu : ${x.suspendedReason}` : `Score de risque ${x.risk} (${x.risk >= 6 ? 'élevé' : x.risk >= 3 ? 'moyen' : 'faible'})`}</span></div>
                <div className="ad-chips"><button onClick={() => { if (x.suspended) act({ action: 'suspend', userId: x.id, on: false }); else { const reason = prompt('Motif de la suspension (gardé dans l’admin)', 'Tentative de fraude'); if (reason !== null) act({ action: 'suspend', userId: x.id, on: true, reason }); } }}>{x.suspended ? 'Réactiver' : 'Suspendre'}</button></div>
              </div>
            ))}
            {owners.filter((x) => x.risk > 0 || x.suspended).length === 0 && <p className="ad-empty">Aucun compte à risque.</p>}
          </div>
          <div className="ad-panel">
            <b>Alertes</b>
            {(data.fraud || []).length === 0 && <p className="ad-empty">Aucune alerte sur 60 jours.</p>}
            {(data.fraud || []).map((x) => (
              <div key={x.id} className="ad-row" style={{ marginTop: 10, opacity: x.resolved ? 0.5 : 1 }}>
                <span className="ad-pill" style={{ background: x.severity === 3 ? 'rgba(255,107,94,.18)' : x.severity === 2 ? 'rgba(255,159,10,.18)' : 'rgba(255,255,255,.08)', color: x.severity === 3 ? '#ff6b5e' : x.severity === 2 ? '#ff9f0a' : 'inherit' }}>{x.severity === 3 ? 'Grave' : x.severity === 2 ? 'Suspect' : 'À surveiller'}</span>
                <div className="ad-who" style={{ flex: 1 }}><b>{x.label}</b><span>{[x.name, x.detail, ago(x.at)].filter(Boolean).join(' · ')}</span></div>
                {!x.resolved && <div className="ad-chips"><button onClick={() => act({ action: 'fraudResolve', id: x.id })}>Traité</button></div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'verif' && (
        <div className="ad-in ad-col">
          {data.verifications.length === 0 && <p className="ad-empty">Aucune pièce envoyée pour l’instant.</p>}
          {data.verifications.map((v) => (
            <div key={v.driverId} className="ad-panel ad-driver">
              <div className="ad-row"><div className="ad-who"><b>{v.name}</b><span>{[v.email, v.phone, v.company, v.siret ? `SIRET ${v.siret}` : 'SIRET manquant'].filter(Boolean).join(' · ')}</span>{v.duplicateOf && <span style={{ color: '#ff6b5e', fontWeight: 600 }}>Compte en double de {v.duplicateOf}</span>}<span style={{ fontSize: 12, opacity: 0.8 }}>Vérifie que le nom et la photo des pièces correspondent à ce compte, et que la personne du selfie tient bien sa carte.</span></div><span className={`ad-pill ${v.status === 'verified' ? 'active' : v.status === 'rejected' ? 'past_due' : 'trial'}`}>{{ verified: 'Vérifié', rejected: 'À corriger', pending: 'À vérifier', none: 'Rien envoyé' }[v.status]}</span></div>
              <div className="ad-docs">
                {v.docs.map((x) => (
                  <div key={x.id} className="ad-doc">
                    <a href={x.url || '#'} target="_blank" rel="noreferrer noopener">{x.mime.startsWith('image/') && x.url && !x.mime.includes('heic') ? <img src={x.url} alt={x.kind} /> : <span className="ad-file">{x.mime === 'application/pdf' ? 'PDF' : 'Ouvrir'}</span>}</a>
                    <b>{x.kind.replace(/_/g, ' ')}</b>
                    {x.reused && <small style={{ color: '#ff6b5e', fontWeight: 600 }}>Même fichier qu’un autre chauffeur : refuser</small>}
                    <small>{x.expires ? `valable jusqu’au ${d(x.expires)} · ` : ''}envoyé {ago(x.at)}</small>
                    <div className="ad-chips">
                      <button className={x.status === 'ok' ? 'on' : ''} onClick={() => act({ action: 'doc', id: x.id, ok: true })}>Valide</button>
                      <button className={x.status === 'rejected' ? 'on' : ''} onClick={() => { const reason = prompt('Pourquoi ? (vu par le chauffeur)', 'Photo floue ou incomplète'); if (reason !== null) act({ action: 'doc', id: x.id, ok: false, reason }); }}>Refuser</button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="ad-chips">
                <button className={v.status === 'verified' ? 'on' : ''} onClick={() => act({ action: 'verify', driverId: v.driverId, status: 'verified' })}>Valider le chauffeur</button>
                <button className={v.status === 'rejected' ? 'on' : ''} onClick={() => { const note = prompt('Message au chauffeur', 'Des pièces sont à corriger'); if (note !== null) act({ action: 'verify', driverId: v.driverId, status: 'rejected', note }); }}>Demander des corrections</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'nfc' && (
        <div className="ad-in ad-col">
          <p className="ad-muted">Une carte NFC est offerte à chaque chauffeur après son premier paiement. Ceux qui attendent la leur :</p>
          {data.nfc.length === 0 && <p className="ad-empty">Aucune carte à envoyer pour l’instant.</p>}
          {data.nfc.map((n) => (
            <div key={n.companyId} className="ad-panel ad-line big">
              <span><b>{n.name}</b><small>{[n.address || 'Adresse non renseignée', n.phone, n.email].filter(Boolean).join(' · ')}</small></span>
              <div className="ad-chips"><button className={n.status === 'sent' ? 'on' : ''} onClick={() => act({ action: 'nfc', companyId: n.companyId, sent: n.status !== 'sent' })}>{n.status === 'sent' ? `Envoyée le ${d(n.sentAt)}` : 'Marquer envoyée'}</button></div>
            </div>
          ))}
        </div>
      )}

      {tab === 'pack' && (
        <div className="ad-in ad-col">
          <div className="ad-kpis">
            <Kpi label="Inscrits" value={data.waitlist.length} tone="mint" />
            <Kpi label="Pack complet" value={data.waitlist.filter((w) => w.product === 'pack').length} />
            <Kpi label="Boîtier seul" value={data.waitlist.filter((w) => w.product === 'boitier').length} />
            <Kpi label="Tablette seule" value={data.waitlist.filter((w) => w.product === 'tablette').length} />
            <Kpi label="Ont déjà CarPlay" value={data.waitlist.filter((w) => w.has_carplay === 'oui').length} />
          </div>
          <section className="ad-panel">
            <h3>Liste d’attente</h3>
            {data.waitlist.length === 0 ? <p className="ad-empty">Personne pour l’instant.</p> : data.waitlist.map((w, i) => (
              <div key={i} className="ad-line"><span>{w.name} <small>{[w.email, w.phone, w.city].filter(Boolean).join(' · ')}</small></span><span className="ad-muted">{w.car || '—'}{w.has_carplay ? ` · CarPlay : ${w.has_carplay.replace('_', ' ')}` : ''}</span><b>{{ pack: 'Pack', boitier: 'Boîtier', tablette: 'Tablette' }[w.product]}</b></div>
            ))}
          </section>
        </div>
      )}

      {tab === 'enquete' && (() => {
        const S = data.survey, n = S.length || 1;
        const HOWL = { taxi: 'Taxi', vtc: 'VTC habituel', appli: 'Appli (Uber…)', plateforme: 'Plateforme transferts', client: 'Le client seul', autre: 'Autre' }, PAINL = { dispo: 'Pas de voiture', attente: 'Attente', prix: 'Prix', langue: 'Langue', nuit: 'Réception débordée', suivi: 'Pas de suivi', aucun: 'Aucun' };
        const count = (k, v) => S.filter((x) => (Array.isArray(x.answers[k]) ? x.answers[k].includes(v) : x.answers[k] === v)).length;
        return (
          <div className="ad-in ad-col">
            <div className="ad-kpis">
              <Kpi label="Réponses" value={S.length} tone="mint" />
              <Kpi label="Prêts à tester" value={count('test', 'oui')} sub={`+ ${count('test', 'peutetre')} peut-être`} />
              <Kpi label="Ont déjà un outil payant" value={count('tool', 'payant')} />
              <Kpi label="Plus de 10 voitures / sem." value={count('volume', '11-30') + count('volume', '30+')} />
            </div>
            <div className="ad-grid2">
              <section className="ad-panel"><h3>Comment ils commandent aujourd’hui</h3>{Object.entries(HOWL).map(([k, l]) => <div key={k} className="ad-line"><span>{l}</span><b>{count('how', k)} <small>{Math.round(count('how', k) / n * 100)} %</small></b></div>)}</section>
              <section className="ad-panel"><h3>Ce qui leur pose problème</h3>{Object.entries(PAINL).map(([k, l]) => <div key={k} className="ad-line"><span>{l}</span><b>{count('pains', k)} <small>{Math.round(count('pains', k) / n * 100)} %</small></b></div>)}</section>
            </div>
            <section className="ad-panel">
              <h3>Toutes les réponses</h3>
              <p className="ad-muted">Lien à envoyer : {typeof location !== 'undefined' ? location.origin : ''}/enquete (ajoute ?s=nom pour savoir d’où vient la réponse)</p>
              {S.length === 0 ? <p className="ad-empty">Aucune réponse pour l’instant.</p> : S.map((x) => (
                <div key={x.id} className="ad-line"><span><b>{x.name}</b> <small>{[x.city, x.rooms && `${x.rooms} ch.`, x.contact, x.source].filter(Boolean).join(' · ')}</small><br /><small>{(x.answers.how || []).map((h) => HOWL[h]).join(', ')}{x.answers.volume ? ` · ${x.answers.volume} / sem.` : ''}{x.answers.pains?.length ? ` · ${x.answers.pains.map((p) => PAINL[p]).join(', ')}` : ''}{x.answers.toolName ? ` · outil : ${x.answers.toolName}` : ''}{x.answers.comment ? ` · « ${x.answers.comment} »` : ''}</small></span><b>{{ oui: 'Prêt à tester', peutetre: 'Peut-être', non: 'Non' }[x.answers.test] || '—'}</b></div>
              ))}
            </section>
          </div>
        );
      })()}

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
