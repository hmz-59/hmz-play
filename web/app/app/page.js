'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { profit } from '@/lib/route';
import Chat from '@/components/Chat';
import { enablePush, pushState } from '@/lib/pushClient';

const STATUS = { pending: 'À accepter', accepted: 'Confirmée', enroute: 'En route', arrived: 'Sur place', done: 'Terminée', refused: 'Refusée', cancelled: 'Annulée par le client' };
const OPEN = ['pending', 'accepted', 'enroute', 'arrived'];
const COLOR = { pending: 'var(--orange)', refused: 'var(--red)', cancelled: 'var(--red)' };
const fmtDate = (d) => { try { return new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); } catch { return d; } };
const euros = (n) => `${Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
const post = (body) => fetch('/api/driver', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export default function DriverApp() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('home');
  const [err, setErr] = useState('');
  const [draft, setDraft] = useState(null);

  useEffect(() => { const t = new URLSearchParams(location.search).get('tab'); if (t) setTab(t); }, []);

  // Affichage instantané : la dernière version connue s'affiche tout de suite, puis se met à jour.
  const busy = useRef(false);
  const seq = useRef(0);
  const keep = (j) => { setData(j); try { localStorage.setItem('hmz_snap', JSON.stringify({ at: Date.now(), j })); } catch {} };
  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem('hmz_snap') || 'null'); if (c && Date.now() - c.at < 864e5) setData((d) => d || c.j); } catch {}
  }, []);
  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true; const n = ++seq.current;
    const r = await fetch('/api/driver', { cache: 'no-store' }).catch(() => null);
    busy.current = false;
    if (!r) return setErr('Pas de connexion');
    if (r.status === 401) { try { localStorage.removeItem('hmz_snap'); } catch {} location.href = '/connexion'; return; }
    const j = await r.json().catch(() => null);
    if (j && n === seq.current) { setErr(''); keep(j); }
  }, []);
  // mise à jour toutes les 10 s seulement quand l'appli est à l'écran, et tout de suite quand on y revient
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 10000);
    const back = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', back); window.addEventListener('focus', back); window.addEventListener('online', back);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); window.removeEventListener('online', back); };
  }, [load]);

  const act = useCallback(async (body) => {
    // réponse immédiate à l'écran pour les gestes courants, confirmée ensuite par le serveur
    const quick = { accept: 'accepted', refuse: 'refused', enroute: 'enroute', arrived: 'arrived' }[body.action];
    if (quick && body.id) setData((d) => (d ? { ...d, bookings: d.bookings.map((b) => (b.id === body.id ? { ...b, status: quick } : b)) } : d));
    seq.current++;
    const r = await post(body).catch(() => null);
    if (!r) { setErr('Pas de connexion'); if (quick) load(); return false; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error || 'Erreur'); if (quick) load(); return false; }
    setErr(''); keep(j); return true;
  }, [load]);

  // live position shared with the client while "en route"
  const enrouteId = data?.bookings.find((b) => b.status === 'enroute')?.id;
  const watch = useRef(null);
  useEffect(() => {
    if (!enrouteId || !navigator.geolocation) return;
    let last = 0;
    watch.current = navigator.geolocation.watchPosition((p) => {
      if (Date.now() - last < 15000) return;
      last = Date.now();
      post({ action: 'position', id: enrouteId, lat: p.coords.latitude, lon: p.coords.longitude }).catch(() => {});
    }, () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
    return () => navigator.geolocation.clearWatch(watch.current);
  }, [enrouteId]);

  if (!data) return (
    <div className="wrap" style={{ padding: 18 }}>
      {err ? <div className="muted">{err}</div> : <div className="col skel"><i style={{ height: 40, width: '55%' }} /><i style={{ height: 120 }} /><i style={{ height: 180 }} /><i style={{ height: 90 }} /></div>}
    </div>
  );
  const pending = data.bookings.filter((b) => b.status === 'pending');
  const unread = data.bookings.reduce((s, b) => s + (b.unread || 0), 0);
  const p = data.profile;
  const openDoc = (type, booking) => {
    setDraft({
      type,
      client: { name: booking?.name || '', address: '', email: booking?.email || '', siret: '' },
      lines: [{ label: booking ? `Transport de personnes le ${fmtDate(booking.date)} à ${booking.time} : ${booking.from} → ${booking.to}` : 'Transport de personnes', qty: 1, unit: booking?.price || '' }],
      bookingId: booking?.id || '', dueDays: 0, note: '', serviceDate: booking?.date || data.today,
    });
    setTab('docs');
  };

  return (
    <div className="wrap">
      <header className="row" style={{ padding: '18px 18px 8px', gap: 10 }}>
        <div className="num" style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>HMZ</div>
        <div className="grow">
          <div style={{ fontSize: 17, fontWeight: 700 }}>{hello()} {p.firstName}</div>
          <div className="small" style={{ color: data.persistent ? 'var(--accent)' : 'var(--orange)', fontWeight: 600 }}>● Synchronisé avec la voiture</div>
        </div>
      </header>
      {err && <div style={{ margin: '0 16px', color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
      <main className="col grow" style={{ padding: '8px 16px 16px' }}>
        {!data.complete && tab !== 'profil' && (
          <div className="warn">Complète ton profil (entreprise, SIRET, carte VTC, véhicule) : il sert aux bons de commande et aux factures.
            <div><button className="btn small" style={{ marginTop: 8 }} onClick={() => setTab('profil')}>Compléter mon profil</button></div>
          </div>
        )}
        <BillingBanner b={data.billing} go={setTab} />
        {tab === 'home' && <Home data={data} pending={pending} act={act} go={setTab} />}
        {tab === 'resa' && <Bookings data={data} act={act} openDoc={openDoc} />}
        {tab === 'clients' && <Clients data={data} />}
        {tab === 'docs' && <Docs data={data} act={act} draft={draft} setDraft={setDraft} openDoc={openDoc} />}
        {tab === 'profil' && <Profile data={data} act={act} />}
      </main>
      <nav className="tabs" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        {[['home', 'Accueil'], ['resa', 'Résas'], ['clients', 'Clients'], ['docs', 'Compta'], ['profil', 'Profil']].map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {label}{id === 'resa' && (pending.length + unread) > 0 && <span className="dot">{pending.length + unread}</span>}
          </button>
        ))}
      </nav>
    </div>
  );
}

function hello() { const h = new Date().getHours(); return h >= 5 && h < 18 ? 'Bonjour' : 'Bonsoir'; }

// ---------------- Accueil ----------------
// Bandeau en haut de l'accueil tant que les notifications ne sont pas actives sur ce téléphone (un seul appui).
function PushBanner() {
  const [st, setSt] = useState('on');
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
    setIos(iPhone && !standalone);
    pushState().then(setSt);
  }, []);
  if (st === 'on' || st === 'denied') return null;
  if (ios) return (
    <div className="card col" style={{ borderColor: 'var(--orange)' }}>
      <div style={{ fontWeight: 700 }}>Recevoir les réservations en notification</div>
      <div className="small">Sur iPhone : touche <b>Partager</b> (le carré avec la flèche) → <b>Sur l'écran d'accueil</b>, puis ouvre l'appli depuis sa nouvelle icône. Le bouton pour activer les notifications apparaîtra ici.</div>
    </div>
  );
  return (
    <button type="button" className="btn main full" onClick={async () => { const r = await enablePush(); setSt(r.ok ? 'on' : 'denied'); }}>
      🔔 Activer les notifications (réservations, messages, rappels)
    </button>
  );
}

function Home({ data, pending, act, go }) {
  const { day, profile } = data;
  const [adding, setAdding] = useState(false);
  const pct = Math.min(100, Math.round((day.total / (profile.goal || 1)) * 100));
  const upcoming = data.bookings.filter((b) => ['accepted', 'enroute', 'arrived'].includes(b.status)).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  return (
    <>
      <PushBanner />
      <div className="card">
        <div className="label">Aujourd'hui</div>
        <div className="row" style={{ alignItems: 'baseline' }}><div className="num" style={{ fontSize: 44 }}>{euros(day.total)}</div><div className="muted">/ {profile.goal} €</div></div>
        <div className="bar"><div style={{ width: `${pct}%` }} /></div>
        <div className="muted small" style={{ marginTop: 8 }}>{day.count} course{day.count > 1 ? 's' : ''} · facturé ce mois : {euros(data.stats.monthInvoiced)}</div>
        {!adding ? (
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn light grow" onClick={() => setAdding(true)}>+ Course</button>
            {day.count > 0 && <button className="btn grow" onClick={() => act({ action: 'undo' })}>Annuler</button>}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, marginTop: 12 }}>
            {[10, 15, 20, 25, 30, 40, 50, 70].map((v) => <button key={v} className="btn small" onClick={() => { act({ action: 'ride', amount: v, from: 'phone' }); setAdding(false); }}>{v} €</button>)}
          </div>
        )}
      </div>
      {pending.length > 0 && (
        <div className="card hi">
          <div className="label" style={{ color: 'var(--accent)' }}>{pending.length} demande{pending.length > 1 ? 's' : ''} à accepter</div>
          <BookingLine b={pending[0]} />
          <button className="btn main full" style={{ marginTop: 10 }} onClick={() => go('resa')}>Voir et répondre</button>
        </div>
      )}
      <div className="card">
        <div className="label">Prochaines courses</div>
        {upcoming.length === 0 && <div className="muted" style={{ marginTop: 6 }}>Aucune pour l'instant.</div>}
        {upcoming.slice(0, 3).map((b) => <BookingLine key={b.id} b={b} />)}
      </div>
    </>
  );
}

function BookingLine({ b }) {
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 17, fontWeight: 600 }}>{fmtDate(b.date)} · {b.time} · {b.name}{b.price ? ` · ${b.price} €` : ''}</div>
      <div className="muted small">{b.from} → {b.to}{b.min ? ` · ${b.min} min · ${String(b.km).replace('.', ',')} km` : ''}{b.passengers > 1 ? ` · ${b.passengers} pers.` : ''}{b.flight ? ` · vol/train ${b.flight}` : ''}{b.weekly ? ' · chaque semaine' : ''}{b.lang === 'en' ? ' · EN' : ''}</div>
      {b.note && <div className="muted small">« {b.note} »</div>}
    </div>
  );
}

// ---------------- Réservations ----------------
const VERDICT = { rentable: ['Rentable', 'var(--accent)', 'var(--on-accent)'], moyen: ['Moyen', 'var(--orange)', '#2a1a00'], peu_rentable: ['Peu rentable', 'var(--red)', '#2a0a07'] };

function Profit({ b, price, approach, rates }) {
  if (!b.km || !price) return null;
  const p = profit({ price: Number(price), km: b.km, min: b.min || 0, approachKm: approach?.km || 0, approachMin: approach?.min || 0 }, rates);
  const [label, color, on] = VERDICT[p.verdict];
  return (
    <div style={{ marginTop: 10, borderRadius: 14, padding: '10px 12px', border: `1.5px solid ${color}`, display: 'flex', gap: 10, alignItems: 'center' }}>
      <span style={{ background: color, color: on, borderRadius: 10, padding: '5px 9px', fontWeight: 700, fontSize: 14 }}>{label}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700 }}>≈ {p.hourly} €/h net · {String(p.net.toFixed(2)).replace('.', ',')} € gagnés</div>
        <div className="muted small">{p.minutes} min au total{approach ? ` (approche ${approach.min} min)` : ''} · {p.km} km · frais {String(p.costs.toFixed(2)).replace('.', ',')} €</div>
      </div>
    </div>
  );
}

function useApproach(list) {
  const [approach, setApproach] = useState({});
  const ids = list.filter((b) => b.fromLat && !approach[b.id]).map((b) => b.id).join(',');
  useEffect(() => {
    if (!ids || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      const out = {};
      for (const b of list.filter((x) => ids.split(',').includes(x.id))) {
        const r = await fetch(`https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&start=${me.lon},${me.lat}&end=${b.fromLon},${b.fromLat}&profile=car&optimization=fastest&distanceUnit=kilometer&timeUnit=minute&getSteps=false`).then((x) => x.json()).catch(() => null);
        if (r && Number.isFinite(r.distance)) out[b.id] = { km: Math.round(r.distance * 10) / 10, min: Math.round(r.duration) };
      }
      setApproach((a) => ({ ...a, ...out }));
    }, () => {}, { timeout: 8000, maximumAge: 120000 });
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  return approach;
}

const QUICK_DRIVER = ['Je suis en route', 'Je suis devant', "J'ai 5 min de retard", 'Je vous vois'];

function BookingChat({ b, act }) {
  const [open, setOpen] = useState(b.unread > 0);
  useEffect(() => { if (open && b.unread) act({ action: 'read', id: b.id }); }, [open, b.unread]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!['pending', 'accepted', 'enroute', 'arrived', 'done'].includes(b.status)) return null;
  return (
    <div style={{ marginTop: 8 }}>
      <button type="button" className="btn ghost small full" onClick={() => setOpen(!open)}>
        Messages{b.messages.filter((m) => m.sender !== 'system').length ? ` (${b.messages.filter((m) => m.sender !== 'system').length})` : ''}{b.unread ? ` · ${b.unread} non lu${b.unread > 1 ? 's' : ''}` : ''}
      </button>
      {open && <div style={{ marginTop: 8 }}><Chat me="driver" messages={b.messages} quick={QUICK_DRIVER} onSend={(body, quick) => act({ action: 'message', id: b.id, body, quick })} placeholder="Écrire au client…" /></div>}
    </div>
  );
}

function Week({ data }) {
  const days = [...Array(7)].map((_, i) => { const d = new Date(`${data.today}T12:00`); d.setDate(d.getDate() + i); return d.toLocaleDateString('fr-CA'); });
  const rides = data.bookings.filter((b) => ['accepted', 'enroute', 'arrived', 'pending'].includes(b.status));
  return days.map((d) => {
    const list = rides.filter((b) => b.date === d).sort((a, b) => a.time.localeCompare(b.time));
    const total = list.filter((b) => b.status !== 'pending').reduce((s, b) => s + Number(b.price || 0), 0);
    return (
      <div key={d} className="card">
        <div className="row"><span className="grow" style={{ fontWeight: 700, textTransform: 'capitalize' }}>{d === data.today ? "Aujourd'hui" : fmtDate(d)}</span><span className="muted small">{list.length ? `${list.length} course${list.length > 1 ? 's' : ''}${total ? ` · ${euros(total)}` : ''}` : 'Libre'}</span></div>
        {list.map((b) => (
          <div key={b.id} className="row small" style={{ marginTop: 6, gap: 8 }}>
            <span className="num" style={{ width: 48 }}>{b.time}</span>
            <span className="grow" style={{ minWidth: 0 }}>{b.name} · {b.from} → {b.to}</span>
            <span style={{ color: b.status === 'pending' ? 'var(--orange)' : 'var(--accent)', fontWeight: 700 }}>{b.status === 'pending' ? 'à accepter' : b.price ? `${b.price} €` : ''}</span>
          </div>
        ))}
      </div>
    );
  });
}

function Bookings({ data, act, openDoc }) {
  const [prices, setPrices] = useState({});
  const approach = useApproach(data.bookings.filter((b) => b.status === 'pending'));
  const [qr, setQr] = useState('');
  const [filter, setFilter] = useState('open');
  const link = typeof window !== 'undefined' ? `${location.origin}/r/${data.profile.slug}` : '';
  useEffect(() => { if (link) QRCode.toDataURL(link, { margin: 1, width: 320 }).then(setQr).catch(() => {}); }, [link]);
  const share = () => { if (navigator.share) navigator.share({ title: `Réserver ${data.profile.firstName}`, url: link }).catch(() => {}); else navigator.clipboard?.writeText(link); };
  const list = filter === 'week' ? [] : data.bookings.filter((b) => (filter === 'open' ? OPEN.includes(b.status) : !OPEN.includes(b.status)));
  const go = (b) => {
    if (!navigator.geolocation) return act({ action: 'enroute', id: b.id });
    navigator.geolocation.getCurrentPosition((pos) => act({ action: 'enroute', id: b.id, lat: pos.coords.latitude, lon: pos.coords.longitude }), () => act({ action: 'enroute', id: b.id }), { timeout: 8000 });
  };
  return (
    <>
      <div className="section-title">Réservations</div>
      <div className="seg">{[['open', 'À venir'], ['week', 'Semaine'], ['past', 'Historique']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}</div>
      {filter === 'week' && <Week data={data} />}
      {filter !== 'week' && list.length === 0 && <div className="muted">Rien ici pour l'instant.</div>}
      {list.map((b) => (
        <div key={b.id} className={`card${b.status === 'pending' ? ' hi' : ''}`}>
          <div className="row"><span className="status grow" style={{ color: COLOR[b.status] || 'var(--accent)' }}>{b.offer ? 'Offre à prendre' : STATUS[b.status]}</span><span className="muted small">{b.partner ? b.partner.name : ({ nfc: 'Carte NFC', qr: 'QR code', client: 'Appli client' }[b.source] || 'Lien')}</span></div>
          <BookingLine b={b} />
          <div className="muted small">{b.phone}{b.bon ? ` · Bon ${b.bon.num}` : ''}</div>
          {b.offer && (
            <>
              <div className="warn" style={{ marginTop: 8 }}>Offre de {b.partner?.name} · client {b.name}{b.room ? `, ch. ${b.room}` : ''} · réponds avant {new Date(b.offer.expiresAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, sinon elle passe au chauffeur suivant.</div>
              <Profit b={b} price={b.estimate} approach={approach[b.id]} rates={data.profile.rates} />
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn main grow" onClick={() => act({ action: 'offer', id: b.id, accept: true })}>Je prends{b.estimate ? ` · ${b.estimate} €` : ''}</button>
                <button className="btn danger grow" onClick={() => act({ action: 'offer', id: b.id, accept: false })}>Je passe</button>
              </div>
            </>
          )}
          {b.status === 'pending' && !b.offer && (
            <>
              <Profit b={b} price={prices[b.id] ?? b.estimate} approach={approach[b.id]} rates={data.profile.rates} />
              <label className="field" style={{ marginTop: 10 }}>Prix de la course (€){b.estimate ? ` · estimé ${b.estimate} €` : ''}<input inputMode="numeric" placeholder={b.estimate ? String(b.estimate) : 'ex. 32'} value={prices[b.id] ?? ''} onChange={(e) => setPrices({ ...prices, [b.id]: e.target.value.replace(/\D/g, '') })} /></label>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn main grow" onClick={() => act({ action: 'accept', id: b.id, price: prices[b.id] })}>Accepter</button>
                <button className="btn danger grow" onClick={() => act({ action: 'refuse', id: b.id })}>Refuser</button>
              </div>
              <button className="btn ghost full small" style={{ marginTop: 8 }} onClick={() => openDoc('devis', { ...b, price: prices[b.id] || b.price })}>Faire un devis</button>
              {(() => {
                const mates = [...data.team.colleagues.filter((c) => c.status === 'accepted'), ...data.team.fleet].filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i);
                return mates.length > 0 && (
                  <select className="btn ghost small full" style={{ marginTop: 8 }} value="" onChange={(e) => e.target.value && act({ action: 'transfer', id: b.id, toDriverId: e.target.value })}>
                    <option value="">Pas dispo ? Confier à un collègue…</option>
                    {mates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                );
              })()}
            </>
          )}
          {['accepted', 'enroute', 'arrived'].includes(b.status) && (
            <div className="col" style={{ gap: 8, marginTop: 10 }}>
              <div className="row">
                {b.status === 'accepted' && <button className="btn main grow" onClick={() => go(b)}>Je pars le chercher</button>}
                {b.status === 'enroute' && <button className="btn main grow" onClick={() => act({ action: 'arrived', id: b.id })}>Je suis arrivé</button>}
                {b.status !== 'arrived' && <a className="btn grow" href={`tel:${b.phone}`}>Appeler</a>}
              </div>
              {b.status === 'arrived' && (
                <>
                  <label className="field">{data.profile.company.kind === 'taxi' ? 'Montant au taximètre (€)' : 'Prix final (€)'}<input id={`final-${b.id}`} inputMode="decimal" defaultValue={b.price ?? ''} /></label>
                  <div className="label">Course terminée : payée en</div>
                  <div className="row">
                    {[['cash', 'Espèces'], ['card', 'Carte'], ['transfer', 'Virement']].map(([k, l]) => <button key={k} className="btn main grow small" onClick={() => act({ action: 'done', id: b.id, payment: k, price: (document.getElementById(`final-${b.id}`)?.value || '').replace(',', '.') })}>{l}</button>)}
                  </div>
                </>
              )}
              <a className="btn ghost small" href={`/bon?id=${b.id}`}>Bon de commande {b.bon?.num}</a>
              {b.status === 'enroute' && <div className="muted small">Ta position est partagée avec le client tant que cette page reste ouverte.</div>}
            </div>
          )}
          {b.status === 'done' && (
            <div className="row" style={{ marginTop: 10 }}>
              {b.noteNum ? <a className="btn grow" href={`/doc?n=${encodeURIComponent(b.noteNum)}`}>Note {b.noteNum}</a> : <button className="btn grow" onClick={() => openDoc('facture', b)}>Faire la note</button>}
              {b.bon && <a className="btn ghost grow" href={`/bon?id=${b.id}`}>Bon de commande</a>}
            </div>
          )}
          <BookingChat b={b} act={act} />
        </div>
      ))}
      <div className="card" style={{ background: 'var(--text)', color: '#07090b' }}>
        <div style={{ fontWeight: 700 }}>Ton lien de réservation</div>
        <div className="small" style={{ color: '#3d4652', wordBreak: 'break-all' }}>{link}</div>
        {qr && <img src={qr} alt="QR code de réservation" style={{ width: 170, height: 170, display: 'block', margin: '12px auto' }} />}
        <div className="row">
          <button className="btn grow" style={{ background: '#07090b', color: '#f4f6f8' }} onClick={share}>Partager</button>
          <a className="btn grow" style={{ background: '#e3e8ee', color: '#07090b' }} href="/carte">Carte QR / NFC</a>
        </div>
      </div>
    </>
  );
}

// ---------------- Clients ----------------
function Clients({ data }) {
  return (
    <>
      <div className="section-title">Mes clients</div>
      <div className="muted small">Les clients qui t'ont réservé en direct, du plus fidèle au moins fidèle.</div>
      {data.clients.length === 0 && <div className="muted">Tes clients apparaîtront ici après leur première réservation.</div>}
      {data.clients.map((c) => (
        <div key={c.phone || c.name} className="card row" style={{ gap: 12 }}>
          <div className="num" style={{ width: 42, height: 42, borderRadius: 99, background: 'var(--chip)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{(c.name || '?')[0].toUpperCase()}</div>
          <div className="grow" style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{c.name}</div><div className="muted small">{c.route}</div>{c.spent > 0 && <div className="muted small">{euros(c.spent)} au total</div>}</div>
          <div className="col" style={{ gap: 6, alignItems: 'flex-end' }}><span className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>{c.count} résa{c.count > 1 ? 's' : ''}</span><a className="btn small" href={`tel:${c.phone}`}>Appeler</a></div>
        </div>
      ))}
    </>
  );
}

// ---------------- Devis & factures ----------------
function Docs({ data, act, draft, setDraft, openDoc }) {
  const [filter, setFilter] = useState('facture');
  const vat = data.profile.company?.vat === 'assujetti' ? 10 : 0;
  const list = ['facture', 'devis'].includes(filter) ? data.docs.filter((x) => (filter === 'devis' ? x.type === 'devis' : x.type !== 'devis')) : [];
  const due = data.docs.filter((x) => x.type !== 'devis' && x.type !== 'avoir' && x.status !== 'payée').reduce((s, x) => s + x.totalTTC, 0);
  const exportCsv = () => {
    const rows = [['Numéro', 'Type', 'Date', 'Client', 'SIRET client', 'Total HT', 'TVA', 'Total TTC', 'Statut'], ...data.docs.map((x) => [x.num, x.type, x.date, x.client.name, x.client.siret, x.totalHT, x.tva, x.totalTTC, x.status].map((v) => String(v ?? '').replace('.', ',')))];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' }));
    a.download = `hmz-devis-factures-${data.today}.csv`; a.click();
  };
  if (draft) return <DocEditor draft={draft} setDraft={setDraft} vat={vat} act={act} />;
  return (
    <>
      <div className="section-title">Devis & factures</div>
      <div className="row">
        <button className="btn main grow" onClick={() => openDoc('facture')}>Nouvelle facture</button>
        <button className="btn grow" onClick={() => openDoc('devis')}>Nouveau devis</button>
      </div>
      {(data.partners || []).filter((x) => x.status === 'accepted' && x.monthly_billing).map((x) => (
        <div key={x.id} className="card row" style={{ gap: 10 }}>
          <div className="grow"><div style={{ fontWeight: 600 }}>{x.name}</div><div className="muted small">Facturé au mois : toutes les courses terminées pas encore facturées.</div></div>
          <button className="btn small" onClick={() => act({ action: 'billPartner', partnerId: x.id })}>Facture du mois</button>
        </div>
      ))}
      <div className="row"><span className="muted small grow">Reste à encaisser : {euros(due)}</span><button className="btn ghost small" onClick={exportCsv} disabled={!data.docs.length}>Export comptable</button></div>
      <div className="seg">
        {[['facture', 'Factures'], ['devis', 'Devis'], ['depenses', 'Dépenses'], ['chiffre', 'Chiffre']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {filter === 'depenses' && <Expenses data={data} act={act} />}
      {filter === 'chiffre' && <Revenue data={data} />}
      {['facture', 'devis'].includes(filter) && list.length === 0 && <div className="muted">Aucun document. Astuce : depuis une réservation, « Facturer » ou « Faire un devis » remplit tout tout seul.</div>}
      {list.map((x) => (
        <div key={x.num} className="card">
          <div className="row"><span className="muted small grow" style={{ fontWeight: 700 }}>{x.num} · {fmtDate(x.date)}</span><span className="num" style={{ fontSize: 18 }}>{euros(x.totalTTC)}</span></div>
          <div style={{ fontWeight: 600 }}>{x.client.name}</div>
          <div className="muted small">{x.lines[0]?.label}{x.lines.length > 1 ? ` (+${x.lines.length - 1})` : ''}</div>
          <div className="status" style={{ color: x.status === 'payée' || x.status === 'accepté' ? 'var(--accent)' : x.status === 'refusé' ? 'var(--red)' : 'var(--orange)', marginTop: 4 }}>{x.status}{x.fromDevis ? ` · depuis ${x.fromDevis}` : ''}</div>
          <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <a className="btn grow small" href={`/doc?n=${encodeURIComponent(x.num)}`}>Voir / PDF</a>
            {x.type !== 'devis' && <button className={`btn grow small${x.status === 'payée' ? ' main' : ''}`} onClick={() => act({ action: 'docStatus', num: x.num })}>{x.status === 'payée' ? 'Payée ✓' : 'Marquer payée'}</button>}
            {x.type === 'devis' && x.status === 'envoyé' && <button className="btn main grow small" onClick={() => act({ action: 'convert', num: x.num })}>Accepté → facture</button>}
            {x.type === 'devis' && x.status === 'envoyé' && <button className="btn danger small" onClick={() => act({ action: 'docStatus', num: x.num, status: 'refusé' })}>Refusé</button>}
          </div>
        </div>
      ))}
    </>
  );
}

function DocEditor({ draft, setDraft, vat, act }) {
  const [busy, setBusy] = useState(false);
  const setClient = (k, v) => setDraft({ ...draft, client: { ...draft.client, [k]: v } });
  const setLine = (i, k, v) => setDraft({ ...draft, lines: draft.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) });
  const n = (v) => Number(String(v).replace(',', '.')) || 0;
  const ht = draft.lines.reduce((s, l) => s + n(l.qty) * n(l.unit), 0);
  const tva = Math.round(ht * vat) / 100;
  const save = async () => { setBusy(true); const ok = await act({ action: 'doc', ...draft }); setBusy(false); if (ok) setDraft(null); };
  return (
    <form className="col" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="row"><div className="section-title grow">{draft.type === 'devis' ? 'Nouveau devis' : 'Nouvelle facture'}</div><button type="button" className="btn ghost small" onClick={() => setDraft(null)}>Fermer</button></div>
      <div className="seg"><button type="button" className={draft.type === 'facture' ? 'on' : ''} onClick={() => setDraft({ ...draft, type: 'facture' })}>Facture</button><button type="button" className={draft.type === 'devis' ? 'on' : ''} onClick={() => setDraft({ ...draft, type: 'devis' })}>Devis</button></div>
      <div className="card col">
        <div className="label">Client</div>
        <label className="field">Nom ou société<input required value={draft.client.name} onChange={(e) => setClient('name', e.target.value)} /></label>
        <label className="field">Adresse (obligatoire pour un pro)<input value={draft.client.address} onChange={(e) => setClient('address', e.target.value)} /></label>
        <div className="row">
          <label className="field grow">E-mail<input type="email" value={draft.client.email} onChange={(e) => setClient('email', e.target.value)} /></label>
          <label className="field grow">SIRET (pro)<input value={draft.client.siret} onChange={(e) => setClient('siret', e.target.value)} /></label>
        </div>
      </div>
      <div className="card col">
        <div className="label">Prestations</div>
        {draft.lines.map((l, i) => (
          <div key={i} className="col" style={{ gap: 6, paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
            <label className="field">Désignation<input required value={l.label} onChange={(e) => setLine(i, 'label', e.target.value)} /></label>
            <div className="row">
              <label className="field" style={{ width: 90 }}>Qté<input inputMode="decimal" value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} /></label>
              <label className="field grow">Prix unitaire{vat ? ' HT' : ''} (€)<input required inputMode="decimal" value={l.unit} onChange={(e) => setLine(i, 'unit', e.target.value)} /></label>
              {draft.lines.length > 1 && <button type="button" className="btn danger small" style={{ alignSelf: 'flex-end' }} onClick={() => setDraft({ ...draft, lines: draft.lines.filter((_, j) => j !== i) })}>×</button>}
            </div>
          </div>
        ))}
        <button type="button" className="btn ghost small" onClick={() => setDraft({ ...draft, lines: [...draft.lines, { label: '', qty: 1, unit: '' }] })}>+ Ajouter une ligne</button>
      </div>
      <div className="card col">
        <div className="row">
          <label className="field grow">Date de la prestation<input type="date" value={draft.serviceDate} onChange={(e) => setDraft({ ...draft, serviceDate: e.target.value })} /></label>
          {draft.type === 'facture' && <label className="field grow">Paiement<select value={draft.dueDays} onChange={(e) => setDraft({ ...draft, dueDays: Number(e.target.value) })}><option value={0}>À réception</option><option value={15}>15 jours</option><option value={30}>30 jours</option></select></label>}
        </div>
        <label className="field">Note (facultatif)<input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></label>
        <div className="row" style={{ justifyContent: 'space-between' }}><span className="muted small">{vat ? `HT ${euros(ht)} · TVA 10 % ${euros(tva)}` : 'TVA non applicable (franchise)'}</span><span className="num" style={{ fontSize: 22 }}>{euros(ht + tva)}</span></div>
      </div>
      <button className="btn main big full" disabled={busy}>{busy ? '…' : draft.type === 'devis' ? 'Créer le devis' : 'Créer la facture'}</button>
      <div className="muted small">Numérotation automatique et continue. Les mentions légales viennent de ton profil.</div>
    </form>
  );
}

// ---------------- Dépenses et chiffre ----------------
const CATS = [['carburant', 'Carburant'], ['recharge', 'Recharge'], ['peage', 'Péage'], ['parking', 'Parking'], ['entretien', 'Entretien'], ['lavage', 'Lavage'], ['assurance', 'Assurance'], ['telephone', 'Téléphone'], ['autre', 'Autre']];
const monthName = (m) => new Date(`${m}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

function Expenses({ data, act }) {
  const [f, setF] = useState({ category: 'carburant', amount: '', note: '', date: data.today });
  const month = data.today.slice(0, 7);
  const cur = data.expenses.filter((e) => e.date.startsWith(month));
  const byCat = CATS.map(([k, l]) => [l, cur.filter((e) => e.category === k).reduce((a, e) => a + e.amount, 0)]).filter((x) => x[1] > 0);
  return (
    <>
      <form className="card col" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'expense', ...f })) setF({ ...f, amount: '', note: '' }); }}>
        <div className="label">Ajouter une dépense</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{CATS.map(([k, l]) => <button type="button" key={k} className={`btn small${f.category === k ? ' main' : ''}`} onClick={() => setF({ ...f, category: k })}>{l}</button>)}</div>
        <div className="row">
          <label className="field grow">Montant (€)<input required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
          <label className="field grow">Date<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        </div>
        <label className="field">Note (facultatif)<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <button className="btn main full">Ajouter</button>
      </form>
      <div className="card">
        <div className="label">Ce mois-ci : {euros(cur.reduce((a, e) => a + e.amount, 0))}</div>
        {byCat.map(([l, v]) => <div key={l} className="row small"><span className="grow">{l}</span><b>{euros(v)}</b></div>)}
      </div>
      {data.expenses.slice(0, 40).map((e) => (
        <div key={e.id} className="card row" style={{ gap: 10 }}>
          <div className="grow"><div style={{ fontWeight: 600 }}>{CATS.find((c) => c[0] === e.category)?.[1]} · {euros(e.amount)}</div><div className="muted small">{fmtDate(e.date)}{e.note ? ` · ${e.note}` : ''}</div></div>
          <button className="btn danger small" onClick={() => act({ action: 'expenseDelete', expenseId: e.id })} aria-label="Supprimer">×</button>
        </div>
      ))}
    </>
  );
}

function Revenue({ data }) {
  const [cur, ...past] = data.revenue;
  const Row = ({ r }) => (
    <div className="card">
      <div className="row"><span className="grow" style={{ fontWeight: 700, textTransform: 'capitalize' }}>{monthName(r.month)}</span><span className="num" style={{ fontSize: 22 }}>{euros(r.total)}</span></div>
      <div className="muted small">Notes et factures encaissées {euros(r.invoiced)}{r.directNoDoc ? ` · courses directes sans note ${euros(r.directNoDoc)}` : ''} · courses notées à la main {euros(r.quick)}</div>
      <div className="muted small">Dépenses {euros(r.spent)} · reste {euros(r.total - r.spent)}</div>
    </div>
  );
  return (
    <>
      <div className="warn">Chiffre d'affaires encaissé, à reporter sur ta déclaration URSSAF du mois (ou du trimestre). Les dépenses ne se déduisent pas en micro-entreprise : elles sont là pour ton suivi.</div>
      <Row r={cur} />
      <div className="label" style={{ marginTop: 4 }}>Mois précédents</div>
      {past.map((r) => <Row key={r.month} r={r} />)}
    </>
  );
}

function Team({ data, act }) {
  const t = data.team;
  const [col, setCol] = useState('');
  const [code, setCode] = useState('');
  return (
    <div className="card col">
      <div className="label">Équipe</div>
      <div style={{ fontWeight: 600 }}>Collègues de confiance</div>
      <div className="muted small">Pour vous passer des courses et vous écrire. Ajoute un collègue avec son lien de réservation, il accepte.</div>
      {t.colleagues.map((c) => (
        <div key={c.id} className="row" style={{ gap: 8 }}>
          <div className="grow"><div>{c.name}</div><div className="muted small">{c.status === 'accepted' ? 'Collègue' : c.incoming ? 'Te demande en collègue' : 'Demande envoyée'}</div></div>
          {c.status !== 'accepted' && c.incoming && <button type="button" className="btn main small" onClick={() => act({ action: 'colleague', userId: c.id, accept: true })}>Accepter</button>}
          <button type="button" className="btn danger small" onClick={() => act({ action: 'colleague', userId: c.id, accept: false })}>×</button>
        </div>
      ))}
      <div className="row">
        <input value={col} onChange={(e) => setCol(e.target.value)} placeholder="Lien de réservation du collègue" style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 12, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 10px', fontSize: 15 }} />
        <button type="button" className="btn small" onClick={async () => { if (await act({ action: 'colleague', code: col })) setCol(''); }}>Ajouter</button>
      </div>
      <div style={{ fontWeight: 600, marginTop: 8 }}>Flotte · {t.companyName}</div>
      {t.role === 'owner' ? (
        <>
          <div className="muted small">Tu es le patron. Tes chauffeurs rejoignent la flotte avec ce code (dans leur Profil) :</div>
          {t.joinCode ? <div className="num" style={{ fontSize: 28, letterSpacing: 3 }}>{t.joinCode}</div> : null}
          <button type="button" className="btn ghost small" onClick={() => act({ action: 'fleetCode' })}>{t.joinCode ? 'Changer le code' : 'Créer un code de flotte'}</button>
          {t.fleet.map((d) => <div key={d.id} className="row small"><span className="grow">{d.name}</span><span>{euros(d.today)} aujourd'hui{d.active ? ` · ${d.active} course${d.active > 1 ? 's' : ''} en cours` : ''}</span></div>)}
        </>
      ) : <div className="muted small">Tu fais partie de cette flotte.</div>}
      {(t.role !== 'owner' || t.fleetSize <= 1) && (
        <div className="row">
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Code de flotte d'un patron" style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 12, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 10px', fontSize: 15 }} />
          <button type="button" className="btn small" onClick={() => act({ action: 'joinFleet', code })}>Rejoindre</button>
        </div>
      )}
    </div>
  );
}

// ---------------- Suivi du véhicule ----------------
const hm = (min) => (min ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : '—');
const PRESETS = [['Vidange', 15000, 12], ['Pneus', 40000, ''], ['Plaquettes de frein', 30000, ''], ['Courroie / distribution', 100000, 72], ['Révision', 15000, 12]];

function Recap({ p, prev }) {
  if (!p) return null;
  const diff = (k) => { if (!prev || !prev[k]) return null; const d = Math.round(((p[k] - prev[k]) / prev[k]) * 100); return <span style={{ color: d >= 0 ? 'var(--accent)' : 'var(--red)', fontSize: 12 }}> {d >= 0 ? '+' : ''}{d} %</span>; };
  const Cell = ({ l, v, k }) => <div className="card" style={{ padding: 10 }}><div className="muted small">{l}</div><div className="num" style={{ fontSize: 20 }}>{v}{k && diff(k)}</div></div>;
  return (
    <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(2, 1fr)' }}>
      <Cell l="Kilomètres" v={`${p.km} km`} k="km" />
      <Cell l="Chiffre" v={euros(p.revenue)} k="revenue" />
      <Cell l="Courses" v={p.rides} k="rides" />
      <Cell l="Rapporte par km" v={p.perKm != null ? `${String(p.perKm).replace('.', ',')} €` : '—'} />
      <Cell l="Km à vide" v={p.kmEmpty != null ? `${p.kmEmpty} km (${p.emptyPct} %)` : '—'} />
      <Cell l="Temps de conduite" v={hm(p.driveMin)} />
      <Cell l="Carburant / recharge" v={euros(p.fuel)} />
      <Cell l="Coût par km" v={p.costPerKm != null ? `${String(p.costPerKm).replace('.', ',')} €` : '—'} />
      <Cell l="Moyenne par jour roulé" v={p.kmPerDay != null ? `${p.kmPerDay} km` : '—'} />
      <Cell l="Reste après dépenses" v={euros(p.net)} />
    </div>
  );
}

function VehicleCard({ data, act }) {
  const c = data.car;
  const [per, setPer] = useState('week');
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState(() => ({ odometer: c?.odometer ?? '', fuelL100: c?.fuelL100 ?? '', insuranceUntil: c?.insuranceUntil || '', ctUntil: c?.ctUntil || '' }));
  const [m, setM] = useState(null);
  const [dayEdit, setDayEdit] = useState(null);
  if (!c) return null;
  const P = { week: [c.week, c.lastWeek, 'Cette semaine'], lastWeek: [c.lastWeek, null, 'Semaine dernière'], month: [c.month, c.lastMonth, 'Ce mois-ci'], lastMonth: [c.lastMonth, null, 'Mois dernier'], year: [c.year, null, 'Depuis janvier'] }[per];
  const max = Math.max(1, ...c.days.map((d) => d.km));
  const COL = { late: 'var(--red)', soon: 'var(--orange)', ok: 'var(--accent)' };
  return (
    <div className="card col">
      <div className="row"><div className="label grow">Mon véhicule</div>{c.alerts > 0 && <span className="small" style={{ color: 'var(--orange)', fontWeight: 700 }}>{c.alerts} à prévoir</span>}</div>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div className="grow"><div className="muted small">Compteur</div><div className="num" style={{ fontSize: 26 }}>{c.odometer != null ? `${c.odometer.toLocaleString('fr-FR')} km` : '—'}</div></div>
        <div className="grow"><div className="muted small">Aujourd'hui</div><div className="num" style={{ fontSize: 26 }}>{c.today.km} km</div><div className="muted small">{hm(c.today.driveMin)} de conduite</div></div>
      </div>
      {c.odometer == null && <div className="warn">Entre le kilométrage affiché au compteur : ensuite l'appli de la voiture ajoute les km chaque jour toute seule.</div>}

      <div className="muted small">14 derniers jours</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 90 }}>
        {c.days.map((d) => (
          <button key={d.day} type="button" title={`${fmtDate(d.day)} : ${d.km} km`} onClick={() => setDayEdit({ day: d.day, km: d.manual ? d.km : '' , auto: d.auto })}
            style={{ flex: 1, height: `${Math.max(3, (d.km / max) * 100)}%`, background: d.day === data.today ? 'var(--accent)' : d.manual ? 'var(--orange)' : '#3a444f', border: 0, borderRadius: 4, padding: 0, cursor: 'pointer' }} />
        ))}
      </div>
      {dayEdit && (
        <div className="row" style={{ gap: 6 }}>
          <span className="small grow">{fmtDate(dayEdit.day)} · compté par la voiture : {dayEdit.auto} km</span>
          <input inputMode="decimal" placeholder="Corriger" value={dayEdit.km} onChange={(e) => setDayEdit({ ...dayEdit, km: e.target.value })} style={{ width: 90, height: 40, borderRadius: 10, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 8px' }} />
          <button type="button" className="btn small main" onClick={async () => { if (await act({ action: 'dayKm', day: dayEdit.day, km: dayEdit.km })) setDayEdit(null); }}>OK</button>
        </div>
      )}

      <div className="seg" style={{ flexWrap: 'wrap' }}>{[['week', 'Semaine'], ['lastWeek', 'Sem. dernière'], ['month', 'Mois'], ['lastMonth', 'Mois dernier'], ['year', 'Année']].map(([k, l]) => <button key={k} type="button" className={per === k ? 'on' : ''} onClick={() => setPer(k)}>{l}</button>)}</div>
      <div className="muted small">{P[2]} · du {fmtDate(P[0].from)} au {fmtDate(P[0].to)}{P[1] ? ' · comparé à la période d’avant' : ''}</div>
      <Recap p={P[0]} prev={P[1]} />
      <div className="muted small">Le récap de la semaine arrive chaque lundi matin et celui du mois le 1er, en notification.</div>

      <div className="label" style={{ marginTop: 8 }}>Entretien et papiers</div>
      {[...c.papers, ...c.maintenance].length === 0 && <div className="muted small">Ajoute la vidange, les pneus… L'appli te prévient avant l'échéance (1 000 km ou 30 jours avant).</div>}
      {c.papers.map((x) => <div key={x.label} className="row small"><span className="grow">{x.label}</span><span style={{ color: COL[x.state], fontWeight: 600 }}>{x.daysLeft <= 0 ? 'expiré' : `dans ${x.daysLeft} j`} · {fmtDate(x.until)}</span></div>)}
      {c.maintenance.map((x) => (
        <div key={x.id} className="row small" style={{ gap: 6 }}>
          <span className="grow">{x.label}<span className="muted"> · {[x.everyKm && `tous les ${x.everyKm.toLocaleString('fr-FR')} km`, x.everyMonths && `tous les ${x.everyMonths} mois`].filter(Boolean).join(' ou ')}</span></span>
          <span style={{ color: COL[x.state], fontWeight: 600 }}>{x.kmLeft != null ? (x.kmLeft <= 0 ? `dépassé de ${-x.kmLeft} km` : `dans ${x.kmLeft.toLocaleString('fr-FR')} km`) : x.daysLeft != null ? `dans ${x.daysLeft} j` : 'à renseigner'}</span>
          <button type="button" className="btn small" onClick={() => act({ action: 'maintDone', maintId: x.id })}>Fait</button>
          <button type="button" className="btn small" onClick={() => setM({ ...x })}>✎</button>
        </div>
      ))}
      {m ? (
        <div className="card col" style={{ background: '#0d1115' }}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{PRESETS.map(([l, k, mo]) => <button key={l} type="button" className="btn small" onClick={() => setM({ ...m, label: l, everyKm: k, everyMonths: mo })}>{l}</button>)}</div>
          <label className="field">Nom<input value={m.label || ''} onChange={(e) => setM({ ...m, label: e.target.value })} /></label>
          <div className="row">
            <label className="field grow">Tous les … km<input inputMode="numeric" value={m.everyKm ?? ''} onChange={(e) => setM({ ...m, everyKm: e.target.value })} /></label>
            <label className="field grow">ou tous les … mois<input inputMode="numeric" value={m.everyMonths ?? ''} onChange={(e) => setM({ ...m, everyMonths: e.target.value })} /></label>
          </div>
          <div className="row">
            <label className="field grow">Dernière fois à (km)<input inputMode="numeric" value={m.lastKm ?? ''} onChange={(e) => setM({ ...m, lastKm: e.target.value })} /></label>
            <label className="field grow">le<input type="date" value={m.lastOn || ''} onChange={(e) => setM({ ...m, lastOn: e.target.value })} /></label>
          </div>
          <div className="row">
            <button type="button" className="btn main grow" onClick={async () => { if (await act({ action: 'maint', item: m })) setM(null); }}>Enregistrer</button>
            {m.id && <button type="button" className="btn danger" onClick={async () => { if (await act({ action: 'maintDelete', maintId: m.id })) setM(null); }}>Supprimer</button>}
            <button type="button" className="btn" onClick={() => setM(null)}>Annuler</button>
          </div>
        </div>
      ) : <button type="button" className="btn full" onClick={() => setM({ label: '', lastKm: c.odometer ?? '', lastOn: data.today })}>+ Ajouter un entretien</button>}

      {edit ? (
        <div className="col">
          <label className="field">Kilométrage au compteur aujourd'hui<input inputMode="numeric" value={f.odometer} onChange={(e) => setF({ ...f, odometer: e.target.value })} /></label>
          <label className="field">Consommation moyenne (L ou kWh / 100 km)<input inputMode="decimal" value={f.fuelL100} onChange={(e) => setF({ ...f, fuelL100: e.target.value })} /></label>
          <div className="row">
            <label className="field grow">Assurance jusqu'au<input type="date" value={f.insuranceUntil} onChange={(e) => setF({ ...f, insuranceUntil: e.target.value })} /></label>
            <label className="field grow">Contrôle technique avant le<input type="date" value={f.ctUntil} onChange={(e) => setF({ ...f, ctUntil: e.target.value })} /></label>
          </div>
          <button type="button" className="btn main full" onClick={async () => { if (await act({ action: 'car', car: f })) setEdit(false); }}>Enregistrer</button>
        </div>
      ) : <button type="button" className="btn full" onClick={() => setEdit(true)}>Compteur, consommation, assurance, contrôle technique</button>}
    </div>
  );
}

// ---------------- Abonnement et parrainage ----------------
const centsFr = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: c % 100 ? 2 : 0 }) + ' €';
const dayFr = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '');

async function billingGo(action, setMsg) {
  setMsg('');
  const r = await fetch('/api/billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => null);
  if (!r) return setMsg('Pas de connexion');
  const j = await r.json().catch(() => ({}));
  if (j.url) location.href = j.url; else setMsg(j.error || 'Erreur');
}

function BillingBanner({ b, go }) {
  if (!b || !b.stripeReady || b.hasPayment) return null;
  if (b.locked) return <ActivateCard b={b} />;
  return null;
}

function ActivateCard({ b }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fresh = !b.hasPayment && b.status === 'trial';
  return (
    <div className="card hi col" style={{ gap: 10 }}>
      <div className="label" style={{ color: 'var(--accent)' }}>{fresh ? 'Active ton mois offert' : 'Paiement à mettre à jour'}</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{fresh ? '0 € aujourd’hui. Puis ' + centsFr(b.priceCents) + ' par mois.' : 'Ton abonnement est en pause.'}</div>
      <div className="muted small">{fresh ? 'Enregistre ta carte ou ton IBAN pour commencer. Rien n’est prélevé pendant 30 jours, et tu peux arrêter avant sans rien payer.' : 'Le dernier prélèvement n’est pas passé. Mets à jour ta carte ou ton IBAN pour accepter de nouvelles courses.'}</div>
      {b.founder && <div className="small" style={{ color: 'var(--accent)' }}>Tu fais partie des 100 premiers : {centsFr(b.priceCents)} par mois, garanti tant que tu restes abonné.</div>}
      <button type="button" className="btn main big full" disabled={busy} onClick={async () => { setBusy(true); await billingGo(b.hasPayment ? 'portal' : 'checkout', setMsg); setBusy(false); }}>{busy ? '…' : fresh ? 'Activer mon mois offert' : 'Mettre à jour mon paiement'}</button>
      {msg && <div className="warn">{msg}</div>}
    </div>
  );
}

function BillingCard({ b }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  if (!b) return null;
  const run = async (a) => { setBusy(true); await billingGo(a, setMsg); setBusy(false); };
  const state = b.hasPayment
    ? (b.status === 'past_due' ? 'Paiement refusé : mets à jour ta carte ou ton IBAN.' : b.inTrial ? `Paiement enregistré. Premier prélèvement le ${dayFr(b.trialEndsAt)}.` : `Abonnement actif${b.periodEnd ? `, prochain prélèvement le ${dayFr(b.periodEnd)}` : ''}.`)
    : b.inTrial ? `Mois offert jusqu’au ${dayFr(b.trialEndsAt)} (${b.daysLeft} jour${b.daysLeft > 1 ? 's' : ''}).`
    : b.status === 'active' ? 'Abonnement actif.' : 'Mois offert terminé.';
  return (
    <div className="card col">
      <div className="label">Mon abonnement</div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <div className="num" style={{ fontSize: 30 }}>{centsFr(b.priceCents)}</div><div className="muted">/ mois</div>
        {b.founder && <span className="badge" style={{ background: 'rgba(46,230,168,.15)', color: 'var(--accent)', marginLeft: 'auto' }}>Prix de lancement à vie</span>}
      </div>
      <div className="small" style={{ color: b.status === 'past_due' || b.locked ? 'var(--orange)' : 'var(--text)' }}>{state}</div>
      {b.freeMonths > 0 && <div className="small" style={{ color: 'var(--accent)' }}>{b.freeMonths} mois offert{b.freeMonths > 1 ? 's' : ''} grâce au parrainage.</div>}
      {b.stripeReady
        ? (b.hasPayment
          ? <button type="button" className="btn full" disabled={busy} onClick={() => run('portal')}>Gérer mon paiement ou arrêter</button>
          : <button type="button" className="btn main full" disabled={busy} onClick={() => run('checkout')}>{busy ? '…' : 'Ajouter ma carte ou mon IBAN'}</button>)
        : <div className="muted small">Le paiement en ligne arrive bientôt. Profite de ton mois offert.</div>}
      {!b.hasPayment && b.stripeReady && <div className="muted small">0 € aujourd’hui : rien n’est prélevé avant la fin de ton mois offert. Tu peux arrêter à tout moment.</div>}
      <div className="muted small">Code promo ? Tu peux le saisir sur la page de paiement.</div>
      {msg && <div className="warn">{msg}</div>}
    </div>
  );
}

function ReferralCard({ b, act }) {
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  if (!b?.code) return null;
  const link = `${typeof window !== 'undefined' ? location.origin : ''}/?ref=${b.code}`;
  const text = `Je t’invite sur HMZ Pro, l’appli des chauffeurs VTC et taxis sans commission. Premier mois offert avec mon code ${b.code} : ${link}`;
  const share = () => { if (navigator.share) navigator.share({ title: 'HMZ Pro', text }).catch(() => {}); else { navigator.clipboard?.writeText(text); setCopied(true); } };
  return (
    <div className="card col">
      <div className="label">Parrainage</div>
      <div className="small">Un collègue s’inscrit avec ton code et paie son premier mois : ton mois suivant est offert. Sans limite.</div>
      <div className="row" style={{ background: '#0d1115', borderRadius: 14, padding: '10px 14px', justifyContent: 'space-between' }}>
        <div className="num" style={{ fontSize: 28, letterSpacing: 4 }}>{b.code}</div>
        <button type="button" className="btn small" onClick={() => { navigator.clipboard?.writeText(b.code); setCopied(true); }}>{copied ? 'Copié ✓' : 'Copier'}</button>
      </div>
      <div className="row">
        <a className="btn main grow" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        <a className="btn grow" href={`sms:?&body=${encodeURIComponent(text)}`}>SMS</a>
        <button type="button" className="btn grow" onClick={share}>Partager</button>
      </div>
      <div className="row" style={{ gap: 16 }}>
        <div><div className="num" style={{ fontSize: 22 }}>{b.referred}</div><div className="muted small">inscrit{b.referred > 1 ? 's' : ''}</div></div>
        <div><div className="num" style={{ fontSize: 22, color: 'var(--accent)' }}>{b.rewarded}</div><div className="muted small">mois gagné{b.rewarded > 1 ? 's' : ''}</div></div>
      </div>
      <details><summary className="muted small">On m’a donné un code de parrainage</summary>
        <div className="row" style={{ marginTop: 8 }}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} placeholder="Code" style={{ flex: 1, height: 46, borderRadius: 14, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 12px', fontSize: 16, letterSpacing: 2 }} />
          <button type="button" className="btn main" onClick={async () => { if (await act({ action: 'referral', code })) setCode(''); }}>Valider</button>
        </div>
      </details>
    </div>
  );
}

// ---------------- Vérification du compte ----------------
const VSTATE = { none: ['À faire', 'var(--orange)'], pending: ['En cours de vérification', 'var(--orange)'], verified: ['Compte vérifié', 'var(--accent)'], rejected: ['À corriger', 'var(--red)'] };
const DSTATE = { pending: ['Envoyé, en attente', 'var(--muted)'], ok: ['Validé', 'var(--accent)'], rejected: ['Refusé', 'var(--red)'] };

function VerifyCard({ v, reload }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [exp, setExp] = useState({});
  if (!v) return null;
  const send = async (kind, file) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setMsg('Fichier trop lourd (8 Mo maximum)'); return; }
    setBusy(kind); setMsg('');
    const fd = new FormData(); fd.append('kind', kind); fd.append('file', file); if (exp[kind]) fd.append('expires', exp[kind]);
    const r = await fetch('/api/documents', { method: 'POST', body: fd }).catch(() => null);
    setBusy('');
    if (!r) return setMsg('Pas de connexion');
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(j.error || 'Erreur'); 
    reload();
  };
  const [st, color] = VSTATE[v.status] || VSTATE.none;
  return (
    <div className={`card col${v.status === 'verified' ? '' : ' hi'}`}>
      <div className="row"><div className="label grow">Vérification de mon compte</div><span className="small" style={{ color, fontWeight: 700 }}>{st}</span></div>
      {v.status !== 'verified' && <div className="muted small">Les hôtels et établissements ne travaillent qu’avec des chauffeurs vérifiés. Envoie une photo nette de chaque pièce. Elles restent privées : seule l’équipe {''}HMZ Pro les voit.</div>}
      {v.note && <div className="warn">{v.note}</div>}
      {v.list.map((d) => {
        const ds = d.doc ? DSTATE[d.doc.status] : null;
        return (
          <div key={d.kind} className="col" style={{ gap: 6, padding: '10px 0', borderTop: '1px solid #1c2229' }}>
            <div className="row"><div className="grow" style={{ fontWeight: 600, fontSize: 14 }}>{d.label}</div>{ds && <span className="small" style={{ color: ds[1], fontWeight: 600 }}>{ds[0]}</span>}</div>
            {d.doc?.status === 'rejected' && d.doc.reason && <div className="small" style={{ color: 'var(--red)' }}>{d.doc.reason}</div>}
            {d.doc?.status !== 'ok' && (
              <div className="row">
                {d.expires && <input type="date" aria-label="Valable jusqu’au" title="Valable jusqu’au" value={exp[d.kind] || ''} onChange={(e) => setExp({ ...exp, [d.kind]: e.target.value })} style={{ height: 40, borderRadius: 12, border: '1px solid #232a32', background: '#0b0f13', color: 'var(--text)', padding: '0 8px', fontSize: 14 }} />}
                <label className={`btn small${d.doc ? '' : ' main'}`} style={{ cursor: 'pointer' }}>
                  {busy === d.kind ? 'Envoi…' : d.doc ? 'Remplacer' : 'Envoyer'}
                  <input type="file" accept="image/*,application/pdf" capture={d.kind.startsWith('photo') ? 'environment' : undefined} hidden onChange={(e) => send(d.kind, e.target.files?.[0])} />
                </label>
              </div>
            )}
          </div>
        );
      })}
      {msg && <div className="warn">{msg}</div>}
    </div>
  );
}

function JoinHotel({ act }) {
  const [code, setCode] = useState('');
  const [ok, setOk] = useState(false);
  return (
    <form className="card col" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'joinHotel', code })) { setOk(true); setCode(''); } }}>
      <div className="label">Rejoindre un hôtel</div>
      <div className="muted small">Un hôtel ou une entreprise t'a donné son code : entre-le pour recevoir ses courses.</div>
      <div className="row"><input value={code} onChange={(e) => { setOk(false); setCode(e.target.value.toUpperCase()); }} placeholder="Code à 6 caractères" maxLength={12} style={{ flex: 1, height: 46, borderRadius: 14, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 12px', fontSize: 16, letterSpacing: 2 }} /><button className="btn main">{ok ? 'Relié ✓' : 'Valider'}</button></div>
    </form>
  );
}

// ---------------- Alertes et rappels ----------------
const OFFS = [[120, '2 h'], [90, '1 h 30'], [60, '1 h'], [30, '30 min'], [15, '15 min'], [10, '10 min'], [5, '5 min']];
const ROFFS = [[1440, 'La veille'], [120, '2 h'], [60, '1 h'], [30, '30 min'], [15, '15 min'], [5, '5 min']];

function AlertsCard({ data, act }) {
  const [a, setA] = useState(data.profile.alerts);
  const [push, setPush] = useState('…');
  const [saved, setSaved] = useState(false);
  useEffect(() => { pushState().then(setPush); }, []);
  const tog = (k) => { setSaved(false); setA({ ...a, [k]: !a[k] }); };
  const multi = (k, v) => { setSaved(false); const cur = a[k] || []; setA({ ...a, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }); };
  const on = async () => { const r = await enablePush(); setPush(r.ok ? 'on' : r.error === 'ios' ? 'unsupported' : r.error); };
  const Chip = ({ on: o, children, onClick }) => <button type="button" className={`btn small${o ? ' main' : ''}`} onClick={onClick}>{children}</button>;
  return (
    <div className="card col">
      <div className="label">Alertes et rappels</div>
      {push === 'on' ? <div className="small" style={{ color: 'var(--accent)', fontWeight: 600 }}>● Notifications activées sur ce téléphone</div>
        : push === 'unsupported' ? <div className="warn">Sur iPhone : ajoute d'abord l'appli à l'écran d'accueil (Partager → « Sur l'écran d'accueil »), ouvre-la depuis l'icône, puis reviens ici.</div>
        : <button type="button" className="btn main full" onClick={on}>Activer les notifications sur ce téléphone</button>}
      {push === 'denied' && <div className="warn">Notifications bloquées : autorise-les dans les réglages du navigateur.</div>}
      <div className="muted small">Réservations, messages et offres d'hôtels arrivent toujours. Choisis en plus :</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <Chip on={a.shows} onClick={() => tog('shows')}>Spectacles et concerts</Chip>
        <Chip on={a.matches} onClick={() => tog('matches')}>Matchs</Chip>
        <Chip on={a.trains} onClick={() => tog('trains')}>Trains</Chip>
        <Chip on={a.flights} onClick={() => tog('flights')}>Avions</Chip>
      </div>
      <div className="muted small">Me prévenir avant (plusieurs choix possibles, aucun = pas d'alerte)</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{OFFS.map(([v, l]) => <Chip key={v} on={a.offsets?.includes(v)} onClick={() => multi('offsets', v)}>{l}</Chip>)}</div>
      <label className="check"><input type="checkbox" checked={a.reminders} onChange={() => tog('reminders')} />Rappels de mes courses</label>
      {a.reminders && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{ROFFS.map(([v, l]) => <Chip key={v} on={a.reminderOffsets?.includes(v)} onClick={() => multi('reminderOffsets', v)}>{l}</Chip>)}</div>}
      <label className="check"><input type="checkbox" checked={a.push} onChange={() => tog('push')} />Recevoir les alertes et rappels sur le téléphone</label>
      <button type="button" className="btn full" onClick={async () => { if (await act({ action: 'alerts', alerts: a })) setSaved(true); }}>{saved ? 'Enregistré ✓' : 'Enregistrer mes alertes'}</button>
      <div className="muted small">L'écran de la voiture reprend les mêmes choix.</div>
    </div>
  );
}

// ---------------- Profil ----------------
function Profile({ data, act }) {
  const [p, setP] = useState(() => JSON.parse(JSON.stringify(data.profile)));
  const [saved, setSaved] = useState(false);
  const up = (fn) => { setSaved(false); setP((x) => fn(JSON.parse(JSON.stringify(x)))); };
  const set = (k, v) => up((x) => { x[k] = v; return x; });
  const setC = (k, v) => up((x) => { x.company[k] = v; return x; });
  const setR = (k, v) => up((x) => { x.rates[k] = v; return x; });
  const setV = (i, k, v) => up((x) => { x.vehicles[i][k] = v; return x; });
  const save = async () => { if (await act({ action: 'profile', profile: p })) setSaved(true); };
  const logout = async () => { try { localStorage.removeItem('hmz_snap'); } catch {} await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/connexion'; };
  const inp = { height: 44, borderRadius: 12, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 10px', minWidth: 0, fontSize: 15 };
  return (
    <form className="col" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <BillingCard b={data.billing} />
      <VerifyCard v={data.verification} reload={() => act({ action: 'noop' })} />
      <ReferralCard b={data.billing} act={act} />
      <div className="section-title">Mon profil</div>

      <div className="card col">
        <div className="label">Identité</div>
        <div className="row">
          <label className="field grow">Prénom<input value={p.firstName} onChange={(e) => set('firstName', e.target.value)} /></label>
          <label className="field grow">Nom<input value={p.lastName} onChange={(e) => set('lastName', e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="field grow">Téléphone<input type="tel" value={p.phone} onChange={(e) => set('phone', e.target.value)} /></label>
          <label className="field grow">Ville<input value={p.city} onChange={(e) => set('city', e.target.value)} placeholder="Lille" /></label>
        </div>
        <div className="muted small">E-mail du compte : {p.email}</div>
      </div>

      <div className="card col">
        <div className="label">Entreprise (bons de commande et factures)</div>
        <label className="field">Nom commercial ou raison sociale<input value={p.company.name} onChange={(e) => setC('name', e.target.value)} placeholder="ex. HMZ Drive" /></label>
        <div className="seg"><button type="button" className={p.company.status === 'micro' ? 'on' : ''} onClick={() => setC('status', 'micro')}>Micro-entreprise</button><button type="button" className={p.company.status === 'societe' ? 'on' : ''} onClick={() => setC('status', 'societe')}>Société</button></div>
        <label className="field">SIRET<input inputMode="numeric" value={p.company.siret} onChange={(e) => setC('siret', e.target.value)} /></label>
        <label className="field">Adresse<input value={p.company.address} onChange={(e) => setC('address', e.target.value)} /></label>
        <div className="seg"><button type="button" className={p.company.vat === 'franchise' ? 'on' : ''} onClick={() => setC('vat', 'franchise')}>Sans TVA (franchise)</button><button type="button" className={p.company.vat === 'assujetti' ? 'on' : ''} onClick={() => setC('vat', 'assujetti')}>Avec TVA (10 %)</button></div>
        {p.company.vat === 'assujetti' && <label className="field">N° de TVA intracommunautaire<input value={p.company.vatNumber} onChange={(e) => setC('vatNumber', e.target.value)} /></label>}
      </div>

      <div className="card col">
        <div className="label">Mon activité</div>
        <div className="seg"><button type="button" className={p.company.kind !== 'taxi' ? 'on' : ''} onClick={() => setC('kind', 'vtc')}>Chauffeur VTC</button><button type="button" className={p.company.kind === 'taxi' ? 'on' : ''} onClick={() => setC('kind', 'taxi')}>Taxi</button></div>
        <label className="field">N° de carte professionnelle {p.company.kind === 'taxi' ? 'taxi' : 'VTC'}<input value={p.vtcCard} onChange={(e) => set('vtcCard', e.target.value)} /></label>
        {p.company.kind === 'taxi' ? <>
          <div className="row">
            <label className="field grow">N° d'autorisation de stationnement (ADS)<input value={p.company.ads} onChange={(e) => setC('ads', e.target.value)} /></label>
            <label className="field grow">Commune de rattachement<input value={p.company.adsCommune} onChange={(e) => setC('adsCommune', e.target.value)} /></label>
          </div>
          <label className="field">Adresse pour les réclamations (affichée sur la note)<input value={p.company.claimAddress} onChange={(e) => setC('claimAddress', e.target.value)} placeholder="ex. DDPP du Nord, adresse de la préfecture" /></label>
          <div className="muted small">Taxi : le prix affiché aux clients est une estimation au tarif préfectoral, le taximètre fait foi. À la fin de la course, entre le montant du compteur.</div>
        </> : <label className="field">N° d'inscription au registre VTC (EVTC)<input value={p.evtc} onChange={(e) => set('evtc', e.target.value)} /></label>}
        <label className="field">Assurance (compagnie et n° de contrat)<input value={p.insurance} onChange={(e) => set('insurance', e.target.value)} /></label>
      </div>

      <div className="card col">
        <div className="label">Véhicules</div>
        {p.vehicles.map((v, i) => (
          <div key={v.id || i} className="col" style={{ gap: 6, paddingBottom: 10, borderBottom: '1px solid var(--line)' }}>
            <div className="row">
              <label className="field grow">Marque<input value={v.brand} onChange={(e) => setV(i, 'brand', e.target.value)} placeholder="Toyota" /></label>
              <label className="field grow">Modèle<input value={v.model} onChange={(e) => setV(i, 'model', e.target.value)} placeholder="Prius" /></label>
            </div>
            <div className="row">
              <label className="field grow">Immatriculation<input value={v.plate} onChange={(e) => setV(i, 'plate', e.target.value)} placeholder="AB-123-CD" /></label>
              <label className="field grow">Couleur<input value={v.color} onChange={(e) => setV(i, 'color', e.target.value)} /></label>
            </div>
            <div className="row">
              <label className="field grow">Places passagers<input inputMode="numeric" value={v.seats} onChange={(e) => setV(i, 'seats', e.target.value)} /></label>
              <label className="field grow">Énergie<select value={v.energy || ''} onChange={(e) => setV(i, 'energy', e.target.value)}><option value="">—</option><option>Hybride</option><option>Électrique</option><option>Essence</option><option>Diesel</option></select></label>
            </div>
            <button type="button" className="btn danger small" onClick={() => up((x) => { x.vehicles.splice(i, 1); return x; })}>Retirer ce véhicule</button>
          </div>
        ))}
        <button type="button" className="btn ghost small" onClick={() => up((x) => { x.vehicles.push({ brand: '', model: '', plate: '', color: '', seats: 4, energy: '' }); return x; })}>+ Ajouter un véhicule</button>
      </div>

      <div className="card col">
        <div className="label">{p.company.kind === 'taxi' ? 'Tarif préfectoral (pour les estimations)' : 'Tarifs (indicatifs pour le client)'}</div>
        <div className="row">
          <label className="field grow">Prise en charge<input inputMode="decimal" value={p.rates.pickup} onChange={(e) => setR('pickup', e.target.value)} /></label>
          <label className="field grow">€ / km<input inputMode="decimal" value={p.rates.perKm} onChange={(e) => setR('perKm', e.target.value)} /></label>
          <label className="field grow">Minimum<input inputMode="decimal" value={p.rates.minimum} onChange={(e) => setR('minimum', e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="field grow">Majoration nuit 22 h–6 h (%)<input inputMode="numeric" value={p.rates.nightPct} onChange={(e) => setR('nightPct', e.target.value)} /></label>
          {p.company.kind === 'taxi'
            ? <label className="field grow">Supplément réservation (€)<input inputMode="decimal" value={p.rates.bookingFee} onChange={(e) => setR('bookingFee', e.target.value)} /></label>
            : <label className="field grow">Majoration dimanche (%)<input inputMode="numeric" value={p.rates.sundayPct} onChange={(e) => setR('sundayPct', e.target.value)} /></label>}
        </div>
        <label className="field">Frais si le client annule moins de 2 h avant (€, 0 = gratuit)<input inputMode="decimal" value={p.rates.cancelFee} onChange={(e) => setR('cancelFee', e.target.value)} /></label>
        <div className="small muted">Forfaits (ex. « Lille → Lesquin »). Le prix estimé les applique tout seul quand le trajet correspond.</div>
        {p.rates.fixed.map((f, i) => (
          <div key={i} className="row">
            <input className="grow" style={inp} value={f.label} placeholder="Trajet" onChange={(e) => up((x) => { x.rates.fixed[i].label = e.target.value; return x; })} />
            <input style={{ ...inp, width: 80 }} inputMode="decimal" value={f.price} placeholder="€" onChange={(e) => up((x) => { x.rates.fixed[i].price = e.target.value; return x; })} />
            <button type="button" className="btn danger small" onClick={() => up((x) => { x.rates.fixed.splice(i, 1); return x; })}>×</button>
          </div>
        ))}
        <button type="button" className="btn ghost small" onClick={() => up((x) => { x.rates.fixed.push({ label: '', price: '' }); return x; })}>+ Ajouter un forfait</button>
        {p.company.kind === 'taxi'
          ? ((Number(p.rates.pickup) > 4.48 || Number(p.rates.perKm) > 1.3 || Number(p.rates.nightPct) > 50) && <div className="warn">Plafonds nationaux 2026 : 4,48 € de prise en charge, 1,30 €/km, nuit +50 % maximum. Entre le tarif de ton arrêté préfectoral.</div>)
          : ((Number(p.rates.perKm) < 1.5 || Number(p.rates.minimum) < 12) && <div className="warn">Tarif conseillé HMZ : 1,50 €/km et 12 € minimum. C'est toi qui décides.</div>)}
      </div>

      <div className="card col">
        <div className="label">Rentabilité des courses</div>
        <div className="row">
          <label className="field grow">Coût au km (€)<input inputMode="decimal" value={p.rates.costPerKm} onChange={(e) => setR('costPerKm', e.target.value)} /></label>
          <label className="field grow">Objectif (€/h net)<input inputMode="decimal" value={p.rates.targetHourly} onChange={(e) => setR('targetHourly', e.target.value)} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={p.rates.countReturn} onChange={(e) => setR('countReturn', e.target.checked)} />Compter le retour à vide</label>
        <label className="check"><input type="checkbox" checked={p.rates.notesAlways} onChange={(e) => setR('notesAlways', e.target.checked)} />Faire une note même sous 25 €</label>
      </div>

      <div className="card col">
        <div className="label">Mode client et objectif</div>
        <div className="row">
          <label className="field grow">Wi-Fi : nom<input value={p.wifiName} onChange={(e) => set('wifiName', e.target.value)} /></label>
          <label className="field grow">Wi-Fi : mot de passe<input value={p.wifiCode} onChange={(e) => set('wifiCode', e.target.value)} /></label>
        </div>
        <label className="field">Lien pour laisser un avis Google<input type="url" value={p.googleReview} onChange={(e) => set('googleReview', e.target.value)} placeholder="https://g.page/r/…" /></label>
        <label className="field">Objectif du jour (€)<input inputMode="numeric" value={p.goal} onChange={(e) => set('goal', e.target.value)} /></label>
      </div>

      <button className="btn main big full">{saved ? 'Enregistré ✓' : 'Enregistrer mon profil'}</button>

      <VehicleCard data={data} act={act} />

      <AlertsCard data={data} act={act} />

      <JoinHotel act={act} />

      <Team data={data} act={act} />

      <div className="card col">
        <div className="label">Mes hôtels et entreprises partenaires</div>
        {(data.partners || []).length === 0 && <div className="muted small">Un hôtel peut t'inviter avec ton lien de réservation. Tu recevras alors ses courses.</div>}
        {(data.partners || []).map((x) => (
          <div key={x.id} className="row" style={{ gap: 8 }}>
            <div className="grow"><div style={{ fontWeight: 600 }}>{x.name}</div><div className="muted small">{x.status === 'accepted' ? 'Partenaire' : 'Invitation reçue'}</div></div>
            {x.status !== 'accepted' && <button type="button" className="btn main small" onClick={() => act({ action: 'partner', partnerId: x.id, accept: true })}>Accepter</button>}
            <button type="button" className="btn danger small" onClick={() => act({ action: 'partner', partnerId: x.id, accept: false })}>{x.status === 'accepted' ? 'Quitter' : 'Refuser'}</button>
          </div>
        ))}
      </div>

      <div className="card col">
        <div className="label">Relier ma voiture</div>
        <div className="muted small">Sur l'écran de la voiture, touche « Relier mon téléphone » : un code à 6 chiffres et un QR code s'affichent. Scanne le QR code avec ton téléphone, ou entre le code ici. Une seule fois : la voiture reste reliée.</div>
        <a className="btn main full" href="/relier">Entrer le code de la voiture</a>
        <details><summary className="muted small">Liaison manuelle (ancienne méthode)</summary>
          <div className="muted small">Adresse <b>{typeof window !== 'undefined' ? location.host : ''}</b> et code :</div>
          <div className="num" style={{ fontSize: 26, letterSpacing: 4 }}>{data.profile.carKey}</div>
        </details>
        <button type="button" className="btn ghost small" onClick={() => act({ action: 'carkey' })}>Changer le code (déconnecte l'ancienne voiture)</button>
        <a className="btn small" href="/voiture">Ouvrir l'écran voiture dans ce navigateur</a>
      </div>
      <button type="button" className="btn danger full" onClick={logout}>Se déconnecter</button>
    </form>
  );
}
