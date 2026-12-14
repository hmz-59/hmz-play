'use client';
import { useEffect, useState } from 'react';
import InstallApp, { importBooking, isInstalled } from '@/components/InstallApp';
import AddressBook from '@/components/AddressBook';
import { brandStyle } from '@/components/brandStyle';
import { IClose } from '@/components/ppIcons';
import { PREFS, PAIRS } from '@/components/Ride';
import Onboarding, { onboardingSteps } from '@/components/Onboarding';
import { enablePush, pushState } from '@/lib/pushClient';
import Address from '../r/[slug]/Address';
import { getMe, saveMe, getMine, saveMine, PLACE_KINDS, placeLabel, topRoutes, bookUrl, short, fmtWhen } from '@/lib/clientStore';
import '../particulier.css';

const LABEL = { pending: 'En attente de réponse', accepted: 'Confirmée', enroute: 'Chauffeur en route', arrived: 'Chauffeur sur place', done: 'Effectuée', refused: 'Indisponible', cancelled: 'Annulée' };
const FINAL = ['done', 'refused', 'cancelled'];
const tone = (st) => (['refused', 'cancelled'].includes(st) ? 'bad' : st === 'pending' ? 'wait' : 'ok');

// L'appli du client : réserver son chauffeur en un geste, suivre ses courses, retrouver ses reçus.
// Tout est gardé sur son téléphone : pas de compte, pas de mot de passe.
export default function ClientSpace() {
  const [mine, setMine] = useState(null);
  const [me, setMe] = useState(getMe);
  const [tab, setTab] = useState('home');
  const [app, setApp] = useState(false);
  const [perms, setPerms] = useState(false);

  useEffect(() => {
    setApp(isInstalled());
    const q = new URLSearchParams(location.search);
    if (q.get('tab')) setTab(q.get('tab'));
    // accueil du client : nom, installation, autorisations (étapes déjà faites sautées)
    if (!q.get('d') && !q.get('b') && onboardingSteps().length) setPerms(true);
    // premier lancement de l'appli installée : on retrouve le chauffeur et la réservation du client
    const d = q.get('d'), b = q.get('b');
    if (d || b) {
      (async () => {
        if (b) await importBooking(b);
        if (d) {
          const r = await fetch(`/api/public?slug=${encodeURIComponent(d)}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
          if (r) {
            const m = getMine();
            m.drivers = [{ slug: r.slug, name: r.name, car: r.car, city: r.city, googleReview: r.googleReview, appPct: r.appPct || 0 }, ...m.drivers.filter((x) => x.slug !== r.slug)];
            saveMine(m);
          }
        }
        history.replaceState(null, '', '/client');
        location.reload();
      })();
      return;
    }
    const m = getMine();
    setMe(getMe());
    setMine(m);
    // statut à jour des courses en cours
    Promise.all(m.bookings.map(async (x) => {
      if (FINAL.includes(x.status)) return x;
      const r = await fetch(`/api/status?id=${x.id}`, { cache: 'no-store' }).catch(() => null);
      if (!r || !r.ok) return x;
      const j = await r.json();
      return { ...x, status: j.status, price: j.price, payMode: j.payMode, place: j.place };
    })).then((bookings) => {
      const n = { ...m, bookings }; setMine(n); saveMine(n);
      // notifications déjà autorisées : chaque course en cours est suivie sur ce téléphone
      pushState().then((st) => { if (st === 'on' || (typeof Notification !== 'undefined' && Notification.permission === 'granted')) bookings.filter((b) => !FINAL.includes(b.status)).forEach((b) => enablePush(b.id).catch(() => {})); });
    });
  }, []);

  if (!mine) return <div className="cu pp" style={brandStyle(null)} />;
  const updMe = (n) => { setMe(n); saveMe(n); };
  const updMine = (n) => { setMine(n); saveMine(n); };
  const go = (t) => { setTab(t); window.scrollTo({ top: 0 }); };
  const unread = mine.bookings.filter((b) => !FINAL.includes(b.status)).length;

  return (
    <div className="cu pp cl" style={brandStyle(null)}>
      {perms && <Onboarding driver={mine.drivers[0]?.name} onDone={() => { setPerms(false); setMe(getMe()); mine.bookings.filter((b) => !FINAL.includes(b.status)).forEach((b) => enablePush(b.id).catch(() => {})); }} />}
      {tab === 'home' && <Home mine={mine} me={me} app={app} go={go} />}
      {tab === 'rides' && <Rides mine={mine} />}
      {tab === 'me' && <Account me={me} updMe={updMe} mine={mine} updMine={updMine} />}
      <nav className="cl-tabs" aria-label="Navigation">
        {[['home', 'Accueil', 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z'], ['rides', 'Courses', 'M4 6h16M4 12h16M4 18h10'], ['me', 'Compte', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0']].map(([id, l, d]) => (
          <button key={id} type="button" className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
            <span className="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>{id === 'rides' && unread > 0 && <em>{unread}</em>}</span>{l}
          </button>
        ))}
      </nav>
    </div>
  );
}

// ---------- Accueil : où allez-vous ? ----------
function Home({ mine, me, app, go }) {
  const drv = mine.drivers[0];
  const first = (me.name || '').trim().split(' ')[0];
  const live = mine.bookings.filter((b) => !FINAL.includes(b.status));
  const next = live[0];
  const routes = topRoutes(mine.bookings);
  const best = Math.max(0, ...mine.drivers.map((x) => Number(x.appPct) || 0));
  const places = me.places || [];
  return (
    <>
      <header className="pp-hero">
        <div className="pp-hero-top"><span className="pp-kicker">{drv ? `Votre chauffeur : ${drv.name}` : 'Mes chauffeurs'}</span>{app && best > 0 && <span className="pp-live"><i />Remise appli −{best} %</span>}</div>
        <div className="pp-status">
          <h1>{first ? `Bonjour ${first}` : 'Bonjour'}</h1>
          <p>{drv ? 'Où allez-vous ?' : 'Vos chauffeurs habituels en un geste, vos courses suivies en direct.'}</p>
        </div>
      </header>

      <div className="pp-sheet short cl-sheet mo-view">
        {drv ? (
          <section className="pp-card first cl-where">
            <a className="cl-search" href={bookUrl(drv.slug)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg><span>Où allez-vous ?</span></a>
            {(places.length > 0 || routes.length > 0) && (
              <div className="cl-quick">
                {places.map((p) => (
                  <a key={p.id} href={bookUrl(drv.slug, { to: p.text })} className="cl-chip"><PlaceIco kind={p.kind} /><span><b>{placeLabel(p)}</b><small>{short(p.text)}</small></span></a>
                ))}
                {routes.map((r) => (
                  <a key={`${r.from}${r.to}`} href={bookUrl(r.slug, r)} className="cl-chip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" /></svg><span><b>{short(r.to)}</b><small>depuis {short(r.from)}</small></span></a>
                ))}
              </div>
            )}
            {places.length === 0 && <button type="button" className="cl-hint" onClick={() => go('me')}>+ Enregistrer Maison et Travail pour réserver encore plus vite</button>}
          </section>
        ) : (
          <div className="pp-card first pp-empty">Approchez votre téléphone de la carte dans la voiture de votre chauffeur, ou ouvrez le lien qu’il vous a envoyé : il apparaîtra ici et vous le réserverez en un geste.</div>
        )}

        {next && (
          <a className="pp-next" href={`/suivi/${next.id}`}>
            <small>Prochaine course · {LABEL[next.status] || next.status}</small>
            <b>{short(next.from)} → {short(next.to)}</b>
            <span>{[fmtWhen(next.when), next.driver].filter(Boolean).join(' · ')}</span>
          </a>
        )}

        {mine.drivers.length > 0 && (
          <>
            <h2 className="pp-h2">{mine.drivers.length > 1 ? 'Mes chauffeurs' : 'Mon chauffeur'}</h2>
            <div className="pp-drivers">
              {mine.drivers.map((d) => (
                <div key={d.slug} className="pp-dcard">
                  <span className="mono" aria-hidden="true">{d.name[0]}</span>
                  <b>{d.name}</b>
                  <span>{[d.car, d.city].filter(Boolean).join(' · ')}</span>
                  {d.appPct > 0 && <small className="deal">{app ? `−${d.appPct} % sur vos courses réservées ici` : `−${d.appPct} % en réservant depuis l’appli`}</small>}
                  <div className="row"><a href={bookUrl(d.slug)} className="cu-btn brand">Réserver</a></div>
                </div>
              ))}
            </div>
          </>
        )}

        {!app && <InstallApp promo={best} driver={drv?.name} start={drv ? { d: drv.slug } : null} persistent={best > 0} />}
        <AddressBook driver={drv?.slug} />
      </div>
    </>
  );
}

function PlaceIco({ kind }) {
  const d = kind === 'home' ? 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' : kind === 'work' ? 'M4 8h16v11H4zM9 8V5h6v3' : 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}

// ---------- Courses : à venir, historique, reçus, avis ----------
function Rides({ mine }) {
  const live = mine.bookings.filter((b) => !FINAL.includes(b.status));
  const past = mine.bookings.filter((b) => FINAL.includes(b.status));
  const [busy, setBusy] = useState('');
  const receipt = async (b) => {
    setBusy(b.id);
    const r = await fetch('/api/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: b.id }) }).catch(() => null);
    setBusy('');
    const j = r ? await r.json().catch(() => ({})) : {};
    if (j.url) location.href = j.url; else alert(j.error || 'Reçu indisponible pour le moment, réessayez.');
  };
  const priceTxt = (b) => (b.price && !['cancelled', 'refused'].includes(b.status) ? `${Number(b.price).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €${b.payMode && b.payMode !== 'driver' ? `, réglé par ${b.place || 'l’établissement'}` : ''}` : '');
  const Ride = ({ b }) => (
    <div className="pp-ride">
      <b>{short(b.from)} → {short(b.to)}</b>
      <span>{[fmtWhen(b.when), b.driver, priceTxt(b)].filter(Boolean).join(' · ')}</span>
      <div className="side"><span className={`cu-pill ${tone(b.status)}`}>{LABEL[b.status] || b.status}</span></div>
      <div className="links">
        {!FINAL.includes(b.status) && <a href={`/suivi/${b.id}`}>Suivre</a>}
        {b.status === 'done' && <a href={`/suivi/${b.id}#avis`}>Noter la course</a>}
        {b.status === 'done' && <button type="button" onClick={() => receipt(b)} disabled={busy === b.id}>{busy === b.id ? 'Reçu…' : 'Reçu'}</button>}
        {b.from && b.slug && <a href={bookUrl(b.slug, b)}>Refaire</a>}
      </div>
    </div>
  );
  return (
    <>
      <header className="pp-hero cl-hero-s"><div className="pp-status"><h1>Mes courses</h1><p>{live.length ? `${live.length} à venir` : 'Aucune course à venir'}{past.length ? ` · ${past.length} passée${past.length > 1 ? 's' : ''}` : ''}</p></div></header>
      <div className="pp-sheet short cl-sheet mo-view">
        {mine.bookings.length === 0 && <div className="pp-card first pp-empty">Vos courses apparaîtront ici dès votre première réservation, avec le suivi en direct et les reçus.</div>}
        {live.length > 0 && <><h2 className="pp-h2">À venir</h2><div className="pp-rides">{live.map((b) => <Ride key={b.id} b={b} />)}</div></>}
        {past.length > 0 && <><h2 className="pp-h2">Historique</h2><div className="pp-rides">{past.map((b) => <Ride key={b.id} b={b} />)}</div></>}
      </div>
    </>
  );
}

// ---------- Compte : coordonnées, adresses, préférences, chauffeurs ----------
function Account({ me, updMe, mine, updMine }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(me);
  const [adding, setAdding] = useState(null);
  const places = me.places || [];
  const prefs = me.prefs || [];
  const togglePref = (k) => {
    const on = prefs.includes(k);
    updMe({ ...me, prefs: on ? prefs.filter((x) => x !== k) : [...prefs.filter((x) => x !== PAIRS[k]), k] });
  };
  const savePlace = () => {
    if (!adding?.text) return;
    const rest = places.filter((p) => p.id !== adding.id && !(adding.kind !== 'other' && p.kind === adding.kind));
    updMe({ ...me, places: [...rest, { ...adding, id: adding.id || String(Date.now()) }].sort((a, b) => ['home', 'work', 'other'].indexOf(a.kind) - ['home', 'work', 'other'].indexOf(b.kind)) });
    setAdding(null);
  };
  const missing = PLACE_KINDS.filter(([k]) => !places.some((p) => p.kind === k));
  return (
    <>
      <header className="pp-hero cl-hero-s"><div className="pp-status"><h1>Mon compte</h1><p>Gardé sur ce téléphone : pas de mot de passe.</p></div></header>
      <div className="pp-sheet short cl-sheet mo-view">
        <section className="pp-card first">
          <div className="pp-card-h"><b>Mes coordonnées</b><button className="cu-btn quiet sm" onClick={() => { if (edit) { updMe({ ...me, name: draft.name, phone: draft.phone, email: draft.email }); setEdit(false); } else { setDraft(me); setEdit(true); } }}>{edit ? 'Enregistrer' : 'Modifier'}</button></div>
          {edit ? (
            <>
              <label className="field">Prénom et nom<input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoComplete="name" /></label>
              <label className="field">Téléphone<input type="tel" value={draft.phone || ''} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} autoComplete="tel" /></label>
              <label className="field">E-mail (pour les reçus)<input type="email" value={draft.email || ''} onChange={(e) => setDraft({ ...draft, email: e.target.value })} autoComplete="email" /></label>
            </>
          ) : <p className="pp-note" style={{ fontSize: 15 }}>{[me.name, me.phone, me.email].filter(Boolean).join(' · ') || 'Remplies automatiquement à votre première réservation.'}</p>}
        </section>

        <section className="pp-card">
          <div className="pp-card-h"><b>Mes adresses</b></div>
          <p className="pp-note" style={{ marginTop: -6 }}>Elles apparaissent en un geste quand vous réservez.</p>
          <div className="cl-places">
            {places.map((p) => (
              <div key={p.id} className="cl-place">
                <PlaceIco kind={p.kind} />
                <button type="button" className="t" onClick={() => setAdding(p)}><b>{placeLabel(p)}</b><small>{p.text}</small></button>
                <button type="button" className="pp-x" aria-label={`Supprimer ${placeLabel(p)}`} onClick={() => updMe({ ...me, places: places.filter((x) => x.id !== p.id) })}><IClose /></button>
              </div>
            ))}
            {!adding && (
              <div className="cl-add">
                {missing.map(([k, l]) => <button key={k} type="button" className="cu-btn quiet sm" onClick={() => setAdding({ kind: k, text: '' })}>+ {l}</button>)}
                <button type="button" className="cu-btn quiet sm" onClick={() => setAdding({ kind: 'other', label: '', text: '' })}>+ Autre adresse</button>
              </div>
            )}
            {adding && (
              <div className="cl-edit">
                {adding.kind === 'other' && <label className="field">Nom (ex. Salle de sport, Parents)<input value={adding.label || ''} onChange={(e) => setAdding({ ...adding, label: e.target.value })} /></label>}
                <Address label={adding.kind === 'other' ? 'Adresse' : placeLabel(adding)} value={adding.text} placeholder="Numéro, rue, ville" onChange={(x) => setAdding({ ...adding, text: x.text, lat: x.lat, lon: x.lon })} />
                <div className="row" style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="cu-btn brand sm" disabled={!adding.text || (adding.kind === 'other' && !adding.label)} onClick={savePlace}>Enregistrer</button>
                  <button type="button" className="cu-btn quiet sm" onClick={() => setAdding(null)}>Annuler</button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="pp-card">
          <div className="pp-card-h"><b>Mes préférences de trajet</b></div>
          <p className="pp-note" style={{ marginTop: -6 }}>Transmises automatiquement à votre chauffeur à chaque réservation.</p>
          <div className="rd-prefs">
            {PREFS.filter(([k]) => k !== 'bagages').map(([k, l]) => <button key={k} type="button" aria-pressed={prefs.includes(k)} onClick={() => togglePref(k)}>{l[0]}</button>)}
          </div>
        </section>

        {mine.drivers.length > 0 && (
          <section className="pp-card">
            <div className="pp-card-h"><b>Mes chauffeurs</b></div>
            {mine.drivers.map((d) => (
              <div key={d.slug} className="cl-place">
                <span className="cl-mono" aria-hidden="true">{d.name[0]}</span>
                <a className="t" href={bookUrl(d.slug)}><b>{d.name}</b><small>{[d.car, d.city].filter(Boolean).join(' · ')}</small></a>
                <button type="button" className="pp-x" aria-label={`Retirer ${d.name}`} onClick={() => { if (confirm(`Retirer ${d.name} de vos chauffeurs ?`)) updMine({ ...mine, drivers: mine.drivers.filter((x) => x.slug !== d.slug) }); }}><IClose /></button>
              </div>
            ))}
          </section>
        )}

        <button type="button" className="cu-btn text full" onClick={() => {
          if (!window.confirm('Effacer de ce téléphone votre nom, vos adresses, vos chauffeurs et l’historique de vos courses ?')) return;
          try { Object.keys(localStorage).filter((k) => k.startsWith('hmz')).forEach((k) => localStorage.removeItem(k)); } catch { /* rien */ }
          location.href = '/client';
        }}>Effacer mes données de ce téléphone</button>
        <p className="pp-fine">Vos informations restent sur ce téléphone et ne servent qu’à vos réservations. <a href="/confidentialite">Confidentialité</a> · <a href="/conditions">Conditions</a></p>
      </div>
    </>
  );
}
