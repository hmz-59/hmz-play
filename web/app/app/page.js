'use client';
import { BRAND } from '@/lib/brand';
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { profit } from '@/lib/route';
import Chat from '@/components/Chat';
import BonDoc from '@/components/BonDoc';
import { Count, useToast } from '@/components/Motion';
import { enablePush, pushState, syncPush, testPush } from '@/lib/pushClient';
import { ring, unlockAudio } from '@/lib/ring';
import { demoData, demoIncoming } from '@/lib/demoDriver';
import { UpdateBanner, VersionLine } from '@/components/AppUpdate';
import './app.css';

const STATUS = { pending: 'À accepter', accepted: 'Confirmée', enroute: 'En route', arrived: 'Sur place', done: 'Terminée', refused: 'Refusée', cancelled: 'Annulée par le client' };
const OPEN = ['pending', 'accepted', 'enroute', 'arrived'];
const COLOR = { pending: 'var(--orange)', refused: 'var(--red)', cancelled: 'var(--red)' };
const fmtDate = (d) => { try { return new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); } catch { return d; } };
const euros = (n) => `${Number(n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
const post = (body) => fetch('/api/driver', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export default function DriverApp() {
  const [data, setData] = useState(null);
  const [tab, setTabRaw] = useState('home');
  const setTab = useCallback((t) => { setTabRaw(t); if (typeof window !== 'undefined') window.scrollTo(0, 0); }, []);
  const [err, setErr] = useState('');
  const [toastNode, toast] = useToast();
  const [draft, setDraft] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [rideId, setRideId] = useState(null);
  const [driveId, setDriveId] = useState(null);
  const [bonId, setBonId] = useState(null);
  // bon de commande ouvrable de partout (carte, mode conduite) : contrôle routier en un geste
  useEffect(() => { const f = (e) => setBonId(e.detail); window.addEventListener('hmz-bon', f); return () => window.removeEventListener('hmz-bon', f); }, []);

  useEffect(() => { const t = new URLSearchParams(location.search).get('tab'); if (t) setTab(t); }, []);

  // Affichage instantané : la dernière version connue s'affiche tout de suite, puis se met à jour.
  const busy = useRef(false);
  const seq = useRef(0);
  const keep = (j) => { setData(j); try { localStorage.setItem('hmz_snap', JSON.stringify({ at: Date.now(), j })); } catch {} };
  useEffect(() => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('demo') === '1') {
      // démo : une nouvelle course arrive 6 s après l'ouverture (touchez l'écran avant pour autoriser le son)
      const t = setTimeout(() => setData((d) => (d ? { ...d, bookings: [demoIncoming(), ...d.bookings] } : d)), 6000);
      return () => clearTimeout(t);
    }
    try { const c = JSON.parse(localStorage.getItem('hmz_snap') || 'null'); if (c && Date.now() - c.at < 864e5) setData((d) => d || c.j); } catch {}
  }, []);
  const lastFull = useRef(0);
  const pace = useRef(45000);
  const demo = useRef(typeof window !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1');
  const load = useCallback(async (full) => {
    if (demo.current) { setData((d) => d?.demo ? d : demoData()); return; }
    if (busy.current) return;
    const wantFull = full || Date.now() - lastFull.current > 60000;
    busy.current = true; const n = ++seq.current;
    const r = await fetch(wantFull ? '/api/driver' : '/api/driver?light=1', { cache: 'no-store' }).catch(() => null);
    busy.current = false;
    if (!r) return setErr('Pas de connexion');
    if (r.status === 401) { try { localStorage.removeItem('hmz_snap'); } catch {} location.href = '/connexion'; return; }
    const j = await r.json().catch(() => null);
    if (!j || n !== seq.current || j.error) return;
    setErr('');
    if (!j.light) { lastFull.current = Date.now(); keep(j); return; }
    // mise à jour légère : on remplace les courses en cours ; si une course a disparu (terminée ailleurs, annulée), on recharge tout
    let missing = false;
    setData((d) => {
      if (!d) return d;
      const fresh = new Map(j.bookings.map((b) => [b.id, b]));
      missing = d.bookings.some((b) => OPEN.includes(b.status) && !fresh.has(b.id));
      const rest = d.bookings.filter((b) => !fresh.has(b.id) && !OPEN.includes(b.status));
      const next = { ...d, day: j.day, today: j.today, bookings: [...j.bookings, ...rest] };
      try { localStorage.setItem('hmz_snap', JSON.stringify({ at: Date.now(), j: next })); } catch {}
      return next;
    });
    if (missing) { lastFull.current = 0; }
  }, []);
  // mise à jour toutes les 10 s seulement quand l'appli est à l'écran, complète toutes les minutes et au retour
  useEffect(() => {
    load(true);
    // rythme adapté : 10 s pendant une course, 20 s s'il y a une demande, 45 s sinon (les notifications réveillent l'appli tout de suite)
    let t; const loop = () => { t = setTimeout(() => { if (document.visibilityState === 'visible') load(false); loop(); }, pace.current); }; loop();
    const back = () => { if (document.visibilityState === 'visible') load(true); };
    document.addEventListener('visibilitychange', back); window.addEventListener('focus', back); window.addEventListener('online', back);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); window.removeEventListener('online', back); };
  }, [load]);

  const act = useCallback(async (body) => {
    try { navigator.vibrate?.(12); } catch { /* rien */ }
    // refus : on demande d'abord le motif, transmis au client
    if (body.action === 'refuse' && body.reason === undefined) { ringUntil.current = 0; setIncoming(null); setRefusing(body.id); return false; }
    if (body.action === 'cancel' && body.reason === undefined) { setRefusing(body.id); return false; }
    // réponse immédiate à l'écran pour les gestes courants, confirmée ensuite par le serveur
    if (['accept', 'refuse', 'offer', 'change'].includes(body.action)) { ringUntil.current = 0; setIncoming(null); }
    const quick = { accept: 'accepted', refuse: 'refused', enroute: 'enroute', arrived: 'arrived' }[body.action];
    if (quick && body.id) setData((d) => (d ? { ...d, bookings: d.bookings.map((b) => (b.id === body.id ? { ...b, status: quick } : b)) } : d));
    if (demo.current) {
      // démo : tout se passe sur l'écran, rien n'est envoyé
      const st = { done: 'done', cancel: 'cancelled', refuse: 'refused' }[body.action];
      setData((d) => (d ? { ...d, bookings: d.bookings.map((b) => (b.id !== body.id ? b : {
        ...b, ...(st ? { status: st } : {}),
        ...(body.action === 'accept' ? { price: Number(body.price) || b.estimate, answeredAt: new Date().toISOString(), bon: { num: 'BC-2026-0044', at: new Date().toISOString() } } : {}),
        ...(body.action === 'done' ? { payment: body.payment, price: Number(body.price) || b.price, noteNum: 'N-2026-0033', doneAt: new Date().toISOString() } : {}),
        ...(body.action === 'read' ? { unread: 0 } : {}),
      })) } : d));
      const T = { accept: 'Course acceptée, le client est prévenu', refuse: 'Demande refusée, le client est prévenu', cancel: 'Course annulée, le client est prévenu', enroute: 'En route : le client vous suit en direct', arrived: 'Client à bord', done: 'Course terminée', message: 'Message envoyé' };
      if (T[body.action]) toast(T[body.action]);
      return true;
    }
    seq.current++;
    const r = await post(body).catch(() => null);
    if (!r) { setErr('Pas de connexion'); if (quick) load(true); return false; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error || 'Erreur'); if (quick) load(true); return false; }
    setErr(''); lastFull.current = Date.now(); keep(j);
    const DONE = { accept: 'Course acceptée, le client est prévenu', refuse: 'Demande refusée', enroute: 'En route : le client vous suit en direct', arrived: 'Client prévenu : vous êtes arrivé', done: 'Course terminée', message: 'Message envoyé', profile: 'Enregistré', ride: 'Course ajoutée', expense: 'Dépense ajoutée', offer: body.accept ? 'Course prise' : 'Offre passée', change: body.accept ? 'Changement accepté, le client est prévenu' : 'Changement refusé, le client est prévenu', swap: 'Course proposée aux collègues', transfer: 'Course confiée' };
    if (DONE[body.action]) toast(DONE[body.action]);
    return true;
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sonnerie : une nouvelle demande fait sonner l'appli ouverte, et ça recommence toutes les 15 s (2 min max) tant qu'elle attend.
  useEffect(() => { syncPush().catch(() => {}); const u = () => unlockAudio(); ['pointerdown', 'touchend', 'click'].forEach((e) => document.addEventListener(e, u, { passive: true })); return () => ['pointerdown', 'touchend', 'click'].forEach((e) => document.removeEventListener(e, u)); }, []);
  const seen = useRef(null);
  const ringUntil = useRef(0);
  const [incoming, setIncoming] = useState(null);
  const [refusing, setRefusing] = useState(null);
  pace.current = (data?.bookings || []).some((b) => b.status === 'enroute' || b.status === 'arrived') ? 10000 : (data?.bookings || []).some((b) => b.status === 'pending') ? 20000 : 45000;
  const hasData = Boolean(data);
  const pendingIds = (data?.bookings || []).filter((b) => b.status === 'pending' || b.change).map((b) => `${b.id}${b.change ? ':c' : ''}`).join(',');
  useEffect(() => {
    if (!hasData) return;
    const ids = pendingIds ? pendingIds.split(',') : [];
    if (seen.current === null) { seen.current = new Set(ids); if (!ids.length) return; }
    const fresh = ids.filter((id) => !seen.current.has(id));
    ids.forEach((id) => seen.current.add(id));
    if (fresh.length) { ringUntil.current = Date.now() + 90000; ring(); const r = fresh.find((x) => !x.endsWith(':c')); if (r) setIncoming(r); }
  }, [pendingIds, hasData]);
  useEffect(() => {
    if (!pendingIds) { ringUntil.current = 0; return; }
    const t = setInterval(() => { if (Date.now() < ringUntil.current && document.visibilityState === 'visible') ring(); }, 4000);
    return () => clearInterval(t);
  }, [pendingIds]);
  // une notification reçue pendant que l'appli est ouverte : mise à jour immédiate
  useEffect(() => {
    const onMsg = (e) => { if (e.data?.type === 'push') load(true); };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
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
      lines: [{ label: booking ? `Transport de personnes le ${fmtDate(booking.date)} à ${booking.time} : ${[booking.from, ...(booking.stops || []).map((x) => x.text), booking.to].join(' → ')}` : 'Transport de personnes', qty: 1, unit: booking?.price || '' }],
      bookingId: booking?.id || '', dueDays: 0, note: '', serviceDate: booking?.date || data.today,
    });
    setTab('docs');
  };

  const sheetTitle = SHEETS[sheet]?.[0];
  const ride = rideId ? data.bookings.find((b) => b.id === rideId) : null;
  const incomingRide = incoming ? data.bookings.find((b) => b.id === incoming && b.status === 'pending') : null;
  const bonRide = bonId ? data.bookings.find((b) => b.id === bonId && b.bon) : null;
  const drive = driveId ? data.bookings.find((b) => b.id === driveId && LIVE.includes(b.status)) : null;
  return (
    <div className="dv">
      <header className="dv-top">
        <button type="button" className="dv-me" onClick={() => setTab('profil')} aria-label="Mon compte">{(p.firstName || '?')[0].toUpperCase()}{(p.lastName || '')[0]?.toUpperCase()}</button>
        <div className="dv-hello">
          <b>{hello()} {p.firstName}</b>
          <span className={data.verification?.status === 'verified' ? 'on' : ''}><i />{data.verification?.status === 'verified' ? 'Compte vérifié' : 'Compte non vérifié'}</span>
        </div>
        <button type="button" className="dv-iconbtn" onClick={() => setSheet('qr')} aria-label="Mon QR code"><Ico n="qr" /></button>
      </header>
      {err && <div className="dv-err" role="alert">{err}<button type="button" onClick={() => setErr('')} aria-label="Fermer">×</button></div>}
      <main className="dv-main">
        <div key={tab} className="mo-view dv-view">
        {tab === 'home' && <Home data={data} pending={pending} act={act} go={setTab} open={setSheet} openRide={setRideId} openDrive={setDriveId} />}
        {tab === 'resa' && <Bookings data={data} act={act} openRide={setRideId} />}
        {tab === 'clients' && <Clients data={data} />}
        {tab === 'docs' && <Docs data={data} act={act} draft={draft} setDraft={setDraft} openDoc={openDoc} open={setSheet} />}
        {tab === 'profil' && <Me data={data} open={setSheet} />}
        </div>
      </main>
      {toastNode}
      <nav className="dv-nav" aria-label="Navigation">
        {[['home', 'Accueil', 'home'], ['resa', 'Courses', 'cal'], ['clients', 'Clients', 'users'], ['docs', 'Argent', 'wallet'], ['profil', 'Moi', 'user']].map(([id, label, ic]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
            <Ico n={ic} /><span>{label}</span>{id === 'resa' && (pending.length + unread) > 0 && <em>{pending.length + unread}</em>}
          </button>
        ))}
      </nav>
      {refusing && data?.bookings?.find((x) => x.id === refusing) && <RefuseSheet b={data.bookings.find((x) => x.id === refusing)} hasMates={(data.team?.colleagues || []).some((c) => c.status === 'accepted')} act={act} close={() => setRefusing(null)} />}
      {incomingRide && <Incoming b={incomingRide} rates={data.profile?.rates} past={incomingRide.phone ? data.bookings.filter((x) => x.phone === incomingRide.phone && x.status === 'done').length : 0} act={act} later={() => { ringUntil.current = 0; setIncoming(null); }} open={() => { ringUntil.current = 0; setIncoming(null); setRideId(incomingRide.id); }} />}
      {drive && <DriveMode b={drive} act={act} close={() => setDriveId(null)} openRide={setRideId} />}
      {ride && (
        <Sheet title={ride.status === 'pending' ? 'Nouvelle demande' : 'Course'} onClose={() => setRideId(null)}>
          <RideDetail key={ride.id} b={ride} data={data} act={act} openDoc={openDoc} close={() => setRideId(null)} openBon={setBonId} />
        </Sheet>
      )}
      {bonRide && (
        <Sheet top title={`Bon de commande ${bonRide.bon.num}`} onClose={() => setBonId(null)}>
          <div className="dv-bon"><BonDoc b={bonRide} d={data.profile} /></div>
          <button type="button" className="btn main full noprint" onClick={() => window.print()}><Ico n="receipt" />Imprimer ou enregistrer en PDF</button>
          <p className="dv-muted small noprint">À montrer en cas de contrôle : ce bon prouve que la course a été réservée à l’avance.</p>
        </Sheet>
      )}
      {sheet && (
        <Sheet title={sheetTitle} onClose={() => setSheet(null)}>
          <SheetBody id={sheet} data={data} act={act} close={() => setSheet(null)} />
        </Sheet>
      )}
    </div>
  );
}

function hello() { const h = new Date().getHours(); return h >= 5 && h < 18 ? 'Bonjour' : 'Bonsoir'; }

// ---------------- Icônes ----------------
const IC = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7V6a2 2 0 0 1 2-2h11M16 13.5h2',
  user: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM3 22a9 9 0 0 1 18 0',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2zM16 16h2v2h-2z',
  chev: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  bell: 'M6 9a6 6 0 0 1 12 0c0 6 3 8 3 8H3s3-2 3-8M10 21a2 2 0 0 0 4 0',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  gift: 'M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9S10 4 7.5 5.5 9 9 12 9zm0 0s2-5 4.5-3.5S15 9 12 9z',
  id: 'M3 5h18v14H3zM8 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 16a3 3 0 0 1 6 0M14 9h5M14 13h4',
  building: 'M4 21V5l8-3v19M12 8h8v13M8 8h0M8 12h0M8 16h0M16 12h0M16 16h0M2 21h20',
  badge: 'M12 2l2.5 3.5L19 6l-1 4.5 2 4-4 1.5-1.5 4.5L12 18l-3.5 2.5L7 16 3 14.5l2-4L4 6l4.5-.5z',
  car: 'M5 11l2-5h10l2 5M3 11h18v6H3zM7 17v2M17 17v2M7 14h.01M17 14h.01',
  euro: 'M18 6a7 7 0 1 0 0 12M4 10h10M4 14h10',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  screen: 'M3 5h18v12H3zM8 21h8M12 17v4',
  hotel: 'M3 21V8l9-5 9 5v13M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01',
  team: 'M17 20a5 5 0 0 0-10 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20a4 4 0 0 0-3-3.8M2 20a4 4 0 0 1 3-3.8',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  plus: 'M12 5v14M5 12h14',
  doc: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6',
  out: 'M15 3h5v18h-5M10 17l5-5-5-5M15 12H3',
  phone: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.6 3.6a1 1 0 0 1-.25 1z',
  nav: 'M3 11l18-8-8 18-2-8z',
  msg: 'M4 5h16v11H9l-5 4z',
  share: 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6',
  receipt: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6',
  check: 'M5 12l5 5L20 7',
};
function Ico({ n }) { return <svg className="dv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d={IC[n]} /></svg>; }

// ---------------- Feuille plein écran (pages du compte, QR, formulaires) ----------------
function Sheet({ title, onClose, children, top }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className={`dv-sheet${top ? ' top' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <header><button type="button" className="dv-iconbtn" onClick={onClose} aria-label="Retour"><Ico n="back" /></button><b>{title}</b><span /></header>
      <div className="dv-sheet-body">{children}</div>
    </div>
  );
}

// Mes clients : inscrits via ma page (tuto terminé) et clients qui ont déjà réservé, avec leurs courses
function ClientsSheet({ data }) {
  const n = (x) => String(x || '').replace(/\D/g, '').slice(-9);
  const by = new Map();
  for (const c of data.clients || []) by.set(n(c.phone), { name: c.name, phone: c.phone, since: c.created_at, source: c.source, rides: 0, done: 0 });
  for (const b of data.bookings || []) {
    if (!b.phone) continue;
    const k = n(b.phone); const c = by.get(k) || { name: b.name, phone: b.phone, since: null, source: b.source, rides: 0, done: 0 };
    c.rides += 1; if (b.status === 'done') c.done += 1; by.set(k, c);
  }
  const list = [...by.values()].sort((a, b) => (b.since || '').localeCompare(a.since || '') || b.rides - a.rides);
  const SRC = { qr: 'carte (QR)', nfc: 'carte NFC', link: 'lien', client_app: 'appli' };
  if (!list.length) return <p className="dv-muted">Aucun client pour l’instant. Dès qu’une personne termine le tuto sur votre page, elle apparaît ici et vous êtes prévenu.</p>;
  return (
    <div className="dv-list dv-clients">
      <p className="dv-muted small" style={{ margin: '0 0 6px' }}>{list.length} client{list.length > 1 ? 's' : ''} · {list.filter((c) => !c.rides).length} pas encore de course</p>
      {list.map((c) => (
        <div key={n(c.phone)} className="dv-client">
          <span className="dv-inc-av" aria-hidden="true">{(c.name || '?')[0].toUpperCase()}</span>
          <div className="t">
            <b>{c.name}</b>
            <small>{c.rides ? `${c.done} course${c.done > 1 ? 's' : ''} faite${c.done > 1 ? 's' : ''}${c.rides > c.done ? ` · ${c.rides - c.done} à venir` : ''}` : 'Inscrit, pas encore de course'}{c.since ? ` · depuis le ${new Date(c.since).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : ''}{c.source && SRC[c.source] ? ` · via ${SRC[c.source]}` : ''}</small>
          </div>
          <a className="dv-inc-call" href={`tel:${c.phone}`} aria-label={`Appeler ${c.name}`}><Ico n="phone" /></a>
          <a className="dv-inc-call" href={`sms:${c.phone}`} aria-label={`Écrire à ${c.name}`}><Ico n="msg" /></a>
        </div>
      ))}
    </div>
  );
}

const SHEETS = {
  avis: ['Mes avis clients'], qr: ['Mon QR code et mon lien'], course: ['Ajouter une course'], depense: ['Ajouter une dépense'],
  abonnement: ['Mon abonnement'], verif: ['Vérification du compte'], parrainage: ['Parrainage'], clients: ['Mes clients'],
  identite: ['Identité'], entreprise: ['Entreprise'], activite: ['Carte pro et activité'], vehicules: ['Véhicules'],
  pro: ['Mes infos pro'], prix: ['Tarifs et rentabilité'], tarifs: ['Mes tarifs'], rentabilite: ['Rentabilité des courses'], client: ['Mode client et objectif'],
  suivi: ['Suivi du véhicule'], alertes: ['Alertes et rappels'], hotels: ['Hôtels et établissements'], equipe: ['Équipe et flotte'], voiture: ['Écran de la voiture'],
};

function SheetBody({ id, data, act, close }) {
  if (id === 'avis') return <ReviewsSheet data={data} />;
  if (id === 'qr') return <QrSheet data={data} />;
  if (id === 'course') return <QuickRide act={act} close={close} />;
  if (id === 'depense') return <ExpenseForm data={data} act={act} done={close} />;
  if (id === 'abonnement') return <BillingCard b={data.billing} />;
  if (id === 'verif') return <VerifyCard v={data.verification} reload={() => act({ action: 'noop' })} />;
  if (id === 'parrainage') return <ReferralCard b={data.billing} act={act} />;
  if (id === 'clients') return <ClientsSheet data={data} />;
  if (id === 'suivi') return <VehicleCard data={data} act={act} />;
  if (id === 'alertes') return <AlertsCard data={data} act={act} />;
  if (id === 'equipe') return <Team data={data} act={act} />;
  if (id === 'hotels') return <HotelsSheet data={data} act={act} />;
  if (id === 'voiture') return <CarLinkSheet data={data} act={act} />;
  return <ProfileForm section={id} data={data} act={act} close={close} />;
}

// ---------------- Accueil ----------------
function useSetup(data) {
  const [push, setPush] = useState('on');
  useEffect(() => { pushState().then(setPush); }, []);
  const p = data.profile; const b = data.billing; const v = data.verification;
  const steps = [
    ['entreprise', 'Entreprise et SIRET', Boolean(p.company?.siret), 'building'],
    ['activite', 'Carte professionnelle', Boolean(p.vtcCard), 'id'],
    ['vehicules', 'Véhicule', p.vehicles.length > 0, 'car'],
    ['verif', 'Vérification du compte', v?.status === 'verified' || v?.status === 'pending', 'shield'],
    ['alertes', 'Notifications sur ce téléphone', push === 'on', 'bell'],
  ];
  if (b?.stripeReady && b.locked) steps.unshift(['abonnement', 'Continuer mon abonnement', false, 'card']);
  return steps;
}

// Confier une course : à un collègue précis, ou à tous (le premier qui la prend l'a).
function HandOff({ b, data, act, label }) {
  const mates = [...data.team.colleagues.filter((c) => c.status === 'accepted'), ...data.team.fleet].filter((x, i, arr) => x.id !== data.profile.id && arr.findIndex((y) => y.id === x.id) === i);
  const offered = (data.swaps || []).some((x) => x.mine && x.id === b.id);
  if (offered) return <button type="button" className="dv-tool" onClick={() => act({ action: 'swapCancel', id: b.id })}><Ico n="users" />Proposée · Retirer</button>;
  if (!mates.length) return null;
  const pick = (v) => {
    if (!v) return;
    if (v === '__all') { if (window.confirm('Proposer cette course à tous tes collègues ? Le premier qui la prend l’a, tu es prévenu.')) act({ action: 'swap', id: b.id }); return; }
    const who = mates.find((x) => x.id === v)?.name || 'ce collègue';
    if (window.confirm(`Confier cette course à ${who} ? Il est prévenu, et le client voit le nouveau chauffeur.`)) act({ action: 'transfer', id: b.id, toDriverId: v });
  };
  return (
    <select className="dv-tool" value="" aria-label={label} onChange={(e) => pick(e.target.value)}>
      <option value="">{label}</option>
      <option value="__all">Tous mes collègues (le 1er qui la prend)</option>
      {mates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
}

// Courses que les collègues proposent : un geste pour la prendre.
function SwapBoard({ data, act }) {
  const list = (data.swaps || []).filter((x) => !x.mine);
  if (!list.length) return null;
  return (
    <section className="dv-card dv-alert">
      <div className="dv-card-h"><b>{list.length > 1 ? `${list.length} courses proposées par tes collègues` : 'Une course proposée par un collègue'}</b></div>
      {list.map((x) => (
        <div key={x.id} className="col" style={{ gap: 8, padding: '6px 0' }}>
          <div className="row" style={{ alignItems: 'baseline' }}>
            <b className="grow">{x.time} · {x.date === data.today ? 'aujourd’hui' : new Date(`${x.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
            {x.price ? <b>{x.price} €</b> : null}
          </div>
          <div className="dv-muted small">{x.pickup} → {x.dropoff} · proposée par {x.from}</div>
          <button type="button" className="btn main full" onClick={() => act({ action: 'swapTake', id: x.id })}>Je la prends</button>
        </div>
      ))}
    </section>
  );
}

// Micro-entreprise : ce qu'il faut mettre de côté pour l'Urssaf sur ce qui a été encaissé ce mois-ci (estimation).
function TaxCard({ data }) {
  const [vl, setVl] = useState(false);
  useEffect(() => { try { setVl(localStorage.getItem('hmz-vl') === '1'); } catch { /* rien */ } }, []);
  if (data.profile.company.status !== 'micro') return null;
  const ca = data.revenue?.[0]?.total || 0;
  const cfp = data.profile.company.kind === 'taxi' ? 0.3 : 0.1;
  const rate = 21.2 + cfp + (vl ? 1.7 : 0);
  const toggle = () => { const v = !vl; setVl(v); try { localStorage.setItem('hmz-vl', v ? '1' : '0'); } catch { /* rien */ } };
  return (
    <section className="dv-card">
      <div className="dv-card-h"><b>À mettre de côté pour l’Urssaf</b><b>{euros(Math.round(ca * rate) / 100)}</b></div>
      <p className="dv-muted small">Sur {euros(ca)} encaissés ce mois-ci : cotisations 21,2 % + formation {String(cfp).replace('.', ',')} %{vl ? ' + impôt 1,7 % (versement libératoire)' : ''}. Estimation hors ACRE, à vérifier sur votre espace Urssaf.</p>
      <label className="check"><input type="checkbox" checked={vl} onChange={toggle} />J’ai choisi le versement libératoire de l’impôt</label>
    </section>
  );
}

// Bandeau en haut de l'accueil tant que ce téléphone ne reçoit pas les nouvelles courses.
function PushBanner() {
  const [st, setSt] = useState('on');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setSt); }, []);
  if (st === 'on') return null;
  const ios = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const go = async () => {
    setBusy(true); setWhy('');
    const r = await enablePush();
    setBusy(false);
    if (r.ok) { setSt('on'); ring(); return; }
    setSt(r.error === 'ios' ? 'unsupported' : r.error === 'denied' ? 'denied' : st);
    if (r.error === 'server' || r.error === 'login') setWhy(r.error === 'login' ? 'Reconnecte-toi puis réessaie.' : `Ça n’a pas marché${r.msg ? ` (${r.msg})` : ''}. Réessaie.`);
  };
  return (
    <section className="dv-card dv-alert dv-push">
      <div className="dv-card-h"><b><Ico n="bell" /> Active les notifications</b></div>
      {st === 'unsupported' ? (
        <p className="dv-muted">{ios ? 'Sur iPhone : touche Partager (carré avec flèche) → « Sur l’écran d’accueil », puis ouvre HMZ Drive depuis son icône. Le bouton apparaîtra ici.' : 'Installe l’appli sur l’écran d’accueil (menu ⋮ → « Installer l’application »), puis ouvre-la depuis son icône.'}</p>
      ) : st === 'denied' ? (
        <p className="dv-muted">Les notifications sont bloquées pour HMZ Drive. {ios ? 'Réglages → Notifications → HMZ Drive → Autoriser.' : 'Touche le cadenas à côté de l’adresse (ou Paramètres → Applis → HMZ Drive) → Notifications → Autoriser.'} Puis reviens ici.</p>
      ) : (
        <>
          <p className="dv-muted">Sans ça, tu ne seras pas prévenu quand un client réserve.</p>
          <button type="button" className="btn main full" onClick={go} disabled={busy}>{busy ? '…' : 'Activer les notifications'}</button>
        </>
      )}
      {why && <div className="warn">{why}</div>}
    </section>
  );
}

function Home({ data, pending, act, go, open, openRide, openDrive }) {
  const { day, profile } = data;
  const steps = useSetup(data);
  const todo = steps.filter((s) => !s[2]);
  const pct = Math.min(100, Math.round((day.total / (profile.goal || 1)) * 100));
  const upcoming = data.bookings.filter((b) => LIVE.includes(b.status)).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  // la course du moment : en route / sur place, sinon la prochaine confirmée dans les 2 h
  const soon = (b) => (new Date(`${b.date}T${b.time}`) - Date.now()) / 60000;
  const now = upcoming.find((b) => b.status !== 'accepted') || upcoming.find((b) => soon(b) < 120);
  const rest = upcoming.filter((b) => b !== now);
  const m = now ? Math.round(soon(now)) : 0;
  const nowTitle = !now ? '' : now.status === 'enroute' ? 'En route vers le client' : now.status === 'arrived' ? 'Client à bord' : m <= 0 ? 'C’est l’heure' : `Prochaine course dans ${m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`}`;
  return (
    <>
      {!data.demo && <PushBanner />}
      <UpdateBanner />
      {data.billing?.locked && <ActivateCard b={data.billing} />}

      {now && (
        <section className="dv-card dv-now">
          <div className="dv-card-h"><b>{nowTitle}</b>{now.status !== 'accepted' ? <span className="dv-live"><i />En direct</span> : <span className="dv-muted">{origin(now)}</span>}</div>
          <RideRow b={now} onOpen={() => openRide(now.id)} />
          <ChangeBox b={now} act={act} />
          <NextStep b={now} act={act} onOpen={() => openRide(now.id)} />
          <QuickBar b={now} onOpen={() => openRide(now.id)} />
          <button type="button" className="btn light full" onClick={() => openDrive(now.id)}><Ico n="car" />Mode conduite</button>
        </section>
      )}

      {pending.length > 0 && (
        <section className="dv-card dv-alert">
          <div className="dv-card-h"><b>{pending.length} demande{pending.length > 1 ? 's' : ''} à accepter</b><span className="dv-pill orange">Nouveau</span></div>
          <RideRow b={pending[0]} onOpen={() => openRide(pending[0].id)} />
          <NextStep b={pending[0]} act={act} />
          <button type="button" className="dv-link" style={{ alignSelf: 'center' }} onClick={() => (pending.length > 1 ? go('resa') : openRide(pending[0].id))}>{pending.length > 1 ? `Voir les ${pending.length} demandes` : 'Changer le prix ou voir le détail'}</button>
        </section>
      )}

      <section className="dv-card dv-today">
        <div className="dv-card-h"><span className="dv-muted">Aujourd’hui</span><span className="dv-muted">Objectif {profile.goal} €</span></div>
        <div className="dv-big"><Count value={day.total} format={euros} /></div>
        <div className="dv-progress"><i style={{ width: `${pct}%` }} /></div>
        <div className="dv-stats">
          <div><b>{day.count}</b><span>course{day.count > 1 ? 's' : ''}</span></div>
          {data.car?.today?.km ? <div><b>{data.car.today.km} km</b><span>roulés</span></div> : <div><b>{euros(Math.max(0, (profile.goal || 0) - day.total))}</b><span>restant</span></div>}
          <div><b>{pct} %</b><span>de l’objectif</span></div>
        </div>
        <div className="dv-actions">
          <button className="btn grow" onClick={() => open('course')}><Ico n="plus" />Course</button>
          <button className="btn grow" onClick={() => open('depense')}><Ico n="euro" />Dépense</button>
        </div>
        {day.count > 0 && <button type="button" className="dv-link" style={{ alignSelf: 'center' }} onClick={() => { if (window.confirm('Annuler la dernière course ajoutée ?')) act({ action: 'undo' }); }}>Annuler la dernière</button>}
      </section>

      <SwapBoard data={data} act={act} />
      <section className="dv-card">
        <div className="dv-card-h"><b>{now ? 'Ensuite' : 'Prochaines courses'}</b>{rest.length > 3 && <button type="button" className="dv-link" onClick={() => go('resa')}>Tout voir</button>}</div>
        {rest.length === 0 ? <p className="dv-empty">{now ? 'Rien d’autre de prévu.' : 'Aucune course prévue. Partage ton QR code pour que tes clients te réservent.'}</p> : rest.slice(0, 3).map((b) => <RideRow key={b.id} b={b} onOpen={() => openRide(b.id)} />)}
        {!now && rest.length === 0 && <button type="button" className="btn main full" onClick={() => open('qr')}><Ico n="qr" />Mon QR code</button>}
      </section>

      {todo.length > 0 && (
        <section className="dv-card">
          <div className="dv-card-h"><b>Pour bien démarrer</b><span className="dv-count">{steps.length - todo.length}/{steps.length}</span></div>
          <div className="dv-progress"><i style={{ width: `${((steps.length - todo.length) / steps.length) * 100}%` }} /></div>
          <div className="dv-list">
            {todo.slice(0, 4).map(([k, l, , ic]) => (
              <button type="button" key={k} className="dv-row" onClick={() => open(k)}><span className="dv-row-ico warn"><Ico n={ic} /></span><span className="dv-row-t">{l}</span><Ico n="chev" /></button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

const PILL = { pending: ['À accepter', 'orange'], accepted: ['Confirmée', 'mint'], enroute: ['En route', 'mint'], arrived: ['Sur place', 'mint'], done: ['Terminée', ''], refused: ['Refusée', 'red'], cancelled: ['Annulée', 'red'] };

function RideRow({ b, onOpen }) {
  const [l, c] = PILL[b.status] || ['', ''];
  const Tag = onOpen ? 'button' : 'div';
  return (
    <Tag {...(onOpen ? { type: 'button', onClick: onOpen, 'aria-label': `Course de ${b.name} à ${b.time}` } : {})} className={`dv-ride${onOpen ? ' tap' : ''}`}>
      <div className="dv-ride-time"><b>{b.time}</b><span>{b.date === new Date().toLocaleDateString('fr-CA') ? 'Auj.' : fmtDate(b.date).split(' ').slice(0, 2).join(' ')}</span></div>
      <div className="dv-ride-main">
        <div className="dv-ride-top"><b>{b.name}</b>{b.price ? <span className="dv-price">{b.price} €</span> : null}</div>
        <div className="dv-route"><span><i />{b.from}</span>{(b.stops || []).map((x, i) => <span key={i} className="stop"><i className="via" />{x.text}</span>)}<span><i className="to" />{b.to}</span></div>
        <div className="dv-chips">
          {l && <span className={`dv-pill ${c}`}>{l}</span>}
          {b.min ? <span className="dv-chip">{b.min} min · {String(b.km).replace('.', ',')} km</span> : null}
          {b.passengers > 1 && <span className="dv-chip">{b.passengers} pers.</span>}
          {b.payWish && <span className="dv-chip">{b.payWish === 'card' ? 'Paie par carte' : 'Paie en espèces'}</span>}
          {b.flight && <span className="dv-chip">{b.flight}</span>}
          {b.weekly && <span className="dv-chip">Chaque semaine</span>}
        </div>
        {b.note && <div className="dv-note">« {b.note} »</div>}
      </div>
    </Tag>
  );
}


function QuickRide({ act, close }) {
  const [v, setV] = useState('');
  const add = async (amount) => { if (await act({ action: 'ride', amount, from: 'phone' })) close(); };
  return (
    <div className="col">
      <p className="dv-muted">Une course faite hors de l’appli (plateforme, client de passage). Elle compte dans ta journée.</p>
      <div className="dv-amounts">{[10, 15, 20, 25, 30, 40, 50, 70].map((x) => <button key={x} type="button" onClick={() => add(x)}>{x} €</button>)}</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (Number(v) > 0) add(Number(String(v).replace(',', '.'))); }}>
        <label className="field grow">Autre montant (€)<input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} /></label>
        <button className="btn main" style={{ alignSelf: 'flex-end' }}>Ajouter</button>
      </form>
    </div>
  );
}

function ReviewsSheet({ data }) {
  const r = data.reviews || { avg: 0, count: 0, items: [] };
  const link = typeof window !== 'undefined' ? `${location.origin}/r/${data.profile.slug}` : '';
  return (
    <div className="col">
      <section className="dv-card dv-today">
        <span className="dv-muted">Ta note</span>
        <div className="dv-big">{r.count ? `★ ${String(r.avg).replace('.', ',')}` : '—'}</div>
        <span className="dv-muted">{r.count ? `${r.count} avis de clients` : 'Pas encore d’avis'}</span>
      </section>
      <p className="dv-muted small">Après chaque course terminée, le client reçoit une notification et un e-mail pour te noter. Ta note et les derniers commentaires s’affichent sur ta page de réservation : <a href={link} style={{ color: 'var(--accent)' }}>voir ma page</a>.</p>
      {r.items.length === 0 ? <div className="dv-card"><p className="dv-empty">Les commentaires de tes clients apparaîtront ici.</p></div> : (
        <div className="dv-card">
          {r.items.map((x, i) => (
            <div key={i} className="dv-review">
              <div><span className="dv-stars">{'★'.repeat(x.rating)}<i>{'★'.repeat(5 - x.rating)}</i></span><small>{x.name} · {new Date(x.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</small></div>
              <p>{x.comment}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function QrSheet({ data }) {
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const link = typeof window !== 'undefined' ? `${location.origin}/r/${data.profile.slug}` : '';
  useEffect(() => { if (link) QRCode.toDataURL(`${link}?src=qr`, { margin: 1, width: 480 }).then(setQr).catch(() => {}); }, [link]);
  const share = () => { if (navigator.share) navigator.share({ title: `Réserver ${data.profile.firstName}`, url: link }).catch(() => {}); else { navigator.clipboard?.writeText(link); setCopied(true); } };
  return (
    <div className="col" style={{ alignItems: 'stretch' }}>
      <div className="dv-qr">{qr ? <img src={qr} alt="QR code de réservation" /> : <i />}<b>{data.profile.firstName} {data.profile.lastName}</b><span>Scannez pour réserver</span></div>
      <div className="dv-linkbox"><span>{link}</span></div>
      <div className="row">
        <button type="button" className="btn main grow" onClick={share}><Ico n="share" />{copied ? 'Lien copié' : 'Partager'}</button>
        <a className="btn grow" href={`https://wa.me/?text=${encodeURIComponent(`Réservez-moi directement ici : ${link}`)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
      <a className="btn ghost full" href="/carte">Imprimer ma carte QR / NFC</a>
      <p className="dv-muted small">Colle ce QR code dans ta voiture : chaque client qui le scanne peut te réserver directement la prochaine fois.</p>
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

const CHAT = ['pending', 'accepted', 'enroute', 'arrived', 'done'];

function Week({ data, openRide }) {
  const days = [...Array(14)].map((_, i) => { const d = new Date(`${data.today}T12:00`); d.setDate(d.getDate() + i); return d.toLocaleDateString('fr-CA'); });
  const [sel, setSel] = useState(data.today);
  const rides = data.bookings.filter((b) => ['accepted', 'enroute', 'arrived', 'pending'].includes(b.status));
  const list = rides.filter((b) => b.date === sel).sort((a, b) => a.time.localeCompare(b.time));
  const total = list.filter((b) => b.status !== 'pending').reduce((s, b) => s + Number(b.price || 0), 0);
  return (
    <>
      <div className="dv-days" role="tablist" aria-label="Jours">
        {days.map((d) => {
          const dt = new Date(`${d}T12:00`); const n = rides.filter((b) => b.date === d).length;
          return (
            <button key={d} type="button" role="tab" aria-selected={sel === d} className={sel === d ? 'on' : ''} onClick={() => setSel(d)}>
              <span>{dt.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</span><b>{dt.getDate()}</b><i className={n ? 'has' : ''}>{n || ''}</i>
            </button>
          );
        })}
      </div>
      <div className="dv-card">
        <div className="dv-card-h"><b style={{ textTransform: 'capitalize' }}>{sel === data.today ? 'Aujourd’hui' : new Date(`${sel}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</b><span className="dv-muted">{list.length ? `${list.length} course${list.length > 1 ? 's' : ''}${total ? ` · ${euros(total)}` : ''}` : 'Journée libre'}</span></div>
        {list.length === 0 ? <p className="dv-empty">Aucune course ce jour-là.</p> : list.map((b) => <RideRow key={b.id} b={b} onOpen={() => openRide(b.id)} />)}
      </div>
    </>
  );
}

// Lance une course : on partage la position de départ si le téléphone la donne.
function startRide(act, b) {
  if (!navigator.geolocation) return act({ action: 'enroute', id: b.id });
  navigator.geolocation.getCurrentPosition((pos) => act({ action: 'enroute', id: b.id, lat: pos.coords.latitude, lon: pos.coords.longitude }), () => act({ action: 'enroute', id: b.id }), { timeout: 8000 });
}
const LIVE = ['accepted', 'enroute', 'arrived'];
const SRC = { nfc: 'Carte NFC', qr: 'QR code', client: 'Espace client', link: 'Lien', client_app: 'Espace client' };
const origin = (b) => (b.offer ? 'Offre d’un établissement' : b.partner ? b.partner.name : SRC[b.source] || 'Réservation');

// GPS : vers le client tant qu'il n'est pas à bord, puis vers la destination.
function navLinks(b) {
  const toDest = b.status === 'arrived';
  const q = toDest ? b.to : b.from;
  const ll = !toDest && b.fromLat ? `${b.fromLat},${b.fromLon}` : '';
  return {
    label: toDest ? 'Vers la destination' : 'Vers le client',
    waze: toDest && b.stops?.[0] ? (b.stops[0].lat ? `https://waze.com/ul?ll=${b.stops[0].lat},${b.stops[0].lon}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(b.stops[0].text)}&navigate=yes`) : ll ? `https://waze.com/ul?ll=${ll}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(q || '')}&navigate=yes`,
    // client à bord : l'itinéraire passe par les arrêts (Google Maps les enchaîne ; Waze va au prochain)
    maps: `https://www.google.com/maps/dir/?api=1&destination=${ll || encodeURIComponent(q || '')}${toDest && b.stops?.length ? `&waypoints=${encodeURIComponent(b.stops.map((x) => (x.lat ? `${x.lat},${x.lon}` : x.text)).join('|'))}` : ''}&travelmode=driving`,
  };
}

// La seule action à faire maintenant sur une course.
function NextStep({ b, act, onOpen }) {
  const price = b.price ?? b.estimate;
  if (b.status === 'pending' && b.offer) return (
    <div className="dv-actions">
      <button className="btn main grow" onClick={() => act({ action: 'offer', id: b.id, accept: true })}>Je prends{b.estimate ? ` · ${b.estimate} €` : ''}</button>
      <button className="btn grow" onClick={() => act({ action: 'offer', id: b.id, accept: false })}>Je passe</button>
    </div>
  );
  if (b.status === 'pending') return (
    <div className="dv-actions">
      <button className="btn main grow" onClick={() => act({ action: 'accept', id: b.id, price })}>Accepter{price ? ` · ${price} €` : ''}</button>
      <button className="btn grow" onClick={() => act({ action: 'refuse', id: b.id })}>Refuser</button>
    </div>
  );
  const late = dueHint(b);
  const wrap = (btn) => (late ? <div className="dv-due"><span className="dv-due-t"><i aria-hidden="true" />{late}</span>{btn}</div> : btn);
  if (b.status === 'accepted') return wrap(<button className={`btn main full${late ? ' pulse' : ''}`} onClick={() => startRide(act, b)}>Je pars le chercher</button>);
  if (b.status === 'enroute') return wrap(<button className={`btn main full${late ? ' pulse' : ''}`} onClick={() => act({ action: 'arrived', id: b.id })}>Client à bord</button>);
  if (b.status === 'arrived') return wrap(<button className={`btn main full${late ? ' pulse' : ''}`} onClick={onOpen}>Terminer la course</button>);
  return null;
}

// Rappel visible quand l'étape suivante tarde (partir, prise en charge, fin de course) : rien ne s'oublie.
function dueHint(b) {
  const t = b.date && b.time ? Date.parse(`${b.date}T${b.time}:00`) : NaN;
  if (!Number.isFinite(t)) return '';
  const now = Date.now(), m = (now - t) / 60e3;
  if (b.status === 'accepted' && m >= -20) return m >= 0 ? `Prise en charge prévue à ${b.time} : partez maintenant` : `Départ conseillé : prise en charge dans ${Math.ceil(-m)} min`;
  if (b.status === 'enroute' && m >= 5) return 'Client à bord ? Validez la prise en charge';
  if (b.status === 'arrived' && m >= (Number(b.min) || 20) + 10) return 'Arrivé ? Terminez la course et notez le paiement';
  return '';
}

const openBon = (id) => window.dispatchEvent(new CustomEvent('hmz-bon', { detail: id }));

// Raccourcis du bas d'une carte : appeler, itinéraire, détail (avec les messages non lus).
function QuickBar({ b, onOpen }) {
  const nav = navLinks(b);
  const live = LIVE.includes(b.status);
  return (
    <div className="dv-quick">
      {live && b.phone && <a href={`tel:${b.phone}`}><Ico n="phone" />Appeler</a>}
      {live && <a href={nav.waze} target="_blank" rel="noreferrer"><Ico n="nav" />Itinéraire</a>}
      {b.bon && <button type="button" onClick={() => openBon(b.id)}><Ico n="receipt" />Bon</button>}
      <button type="button" onClick={onOpen}>{b.unread ? <em>{b.unread}</em> : <Ico n="msg" />}Détail</button>
    </div>
  );
}

// Le client a demandé un changement après acceptation (arrêt ajouté) : accepter le nouveau prix ou refuser.
function ChangeBox({ b, act }) {
  if (!b.change) return null;
  const names = b.change.stops.map((x) => x.text).join(' · ') || 'Retirer les arrêts';
  return (
    <div className="dv-change mo-pop" role="alert">
      <b>Le client demande un changement</b>
      <span>{b.change.stops.length ? `Arrêt : ${names}` : names}</span>
      <span>Nouveau prix <strong>{b.change.price} €</strong>{b.change.was ? ` au lieu de ${b.change.was} €` : ''}{b.change.km ? ` · ${String(b.change.km).replace('.', ',')} km` : ''}</span>
      <div className="dv-actions">
        <button className="btn main grow" onClick={() => act({ action: 'change', id: b.id, accept: true })}>Accepter · {b.change.price} €</button>
        <button className="btn grow" onClick={() => act({ action: 'change', id: b.id, accept: false })}>Refuser</button>
      </div>
    </div>
  );
}

function RideCard({ b, act, onOpen }) {
  return (
    <section className={`dv-card${b.status === 'pending' ? ' dv-alert' : ''}`}>
      <div className="dv-card-h"><span className="dv-muted">{origin(b)}</span>{b.bon && <span className="dv-muted">Bon {b.bon.num}</span>}</div>
      <RideRow b={b} onOpen={onOpen} />
      <ChangeBox b={b} act={act} />
      {b.offer && <div className="warn">Réponds avant {new Date(b.offer.expiresAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, sinon l’offre passe au chauffeur suivant.</div>}
      <NextStep b={b} act={act} onOpen={onOpen} />
      <QuickBar b={b} onOpen={onOpen} />
    </section>
  );
}

// Fiche complète d'une course, ouverte depuis n'importe quel écran.
function RideDetail({ b, data, act, openDoc, close, openBon }) {
  const [price, setPrice] = useState('');
  const [final, setFinal] = useState(b.price ?? '');
  const approach = useApproach(b.status === 'pending' ? [b] : []);
  useEffect(() => { if (b.unread) act({ action: 'read', id: b.id }); }, [b.unread]); // eslint-disable-line react-hooks/exhaustive-deps
  const nav = navLinks(b);
  const live = LIVE.includes(b.status);
  const paidByPartner = b.payMode && b.payMode !== 'driver';
  // fin de course : on choisit d'abord le paiement, puis on confirme (rien ne se ferme tout seul)
  const [pay, setPay] = useState(b.payWish || '');
  const [finished, setFinished] = useState(null);
  const finish = async (payment) => { if (await act({ action: 'done', id: b.id, payment, price: String(final).replace(',', '.') })) setFinished({ payment, price: final }); };
  const tell = (ok) => ok && close();
  return (
    <div className="col dv-detail mo-view">
      <div className="dv-card">
        <div className="dv-card-h"><span className="dv-muted">{origin(b)}</span><span className="dv-muted">{fmtDate(b.date)} · {b.time}</span></div>
        <RideRow b={b} />
        <ChangeBox b={b} act={act} />
        {b.room && <div className="dv-muted small">Chambre {b.room}</div>}
        {b.partner && paidByPartner && <div className="dv-muted small" style={{ color: 'var(--accent)' }}>Réglé par {b.partner.name} sur facture mensuelle : rien à encaisser auprès du client.</div>}
        {b.network && b.offer && <div className="dv-muted small">Course du réseau : l’établissement n’a trouvé personne dans sa liste.</div>}
      </div>

      {(live || b.status === 'pending') && (
        <div className="dv-card">
          <div className="dv-card-h"><b>{nav.label}</b></div>
          <div className="dv-actions">
            <a className="btn grow" href={nav.waze} target="_blank" rel="noreferrer"><Ico n="nav" />Waze</a>
            <a className="btn grow" href={nav.maps} target="_blank" rel="noreferrer"><Ico n="nav" />Maps</a>
            {b.phone && <a className="btn grow" href={`tel:${b.phone}`}><Ico n="phone" />Appeler</a>}
          </div>
          {b.status === 'enroute' && <div className="dv-muted small">Ta position est partagée avec le client tant que l’appli reste ouverte.</div>}
        </div>
      )}

      {b.status === 'pending' && (
        <div className="dv-card">
          {b.offer ? <Profit b={b} price={b.estimate} approach={approach[b.id]} rates={data.profile.rates} /> : <>
            <Profit b={b} price={price || b.estimate} approach={approach[b.id]} rates={data.profile.rates} />
            <label className="field">Ton prix (€){b.estimate ? ` · estimé ${b.estimate} €` : ''}<input inputMode="numeric" placeholder={b.estimate ? String(b.estimate) : 'ex. 32'} value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} /></label>
          </>}
          <div className="dv-actions">
            {b.offer ? <>
              <button className="btn main grow" onClick={async () => tell(await act({ action: 'offer', id: b.id, accept: true }))}>Je prends{b.estimate ? ` · ${b.estimate} €` : ''}</button>
              <button className="btn grow" onClick={async () => tell(await act({ action: 'offer', id: b.id, accept: false }))}>Je passe</button>
            </> : <>
              <button className="btn main grow" onClick={() => act({ action: 'accept', id: b.id, price: price || b.price || b.estimate })}>Accepter{(price || b.price || b.estimate) ? ` · ${price || b.price || b.estimate} €` : ''}</button>
              <button className="btn grow" onClick={async () => tell(await act({ action: 'refuse', id: b.id }))}>Refuser</button>
            </>}
          </div>
        </div>
      )}

      {(b.status === 'accepted' || b.status === 'enroute') && <NextStep b={b} act={act} />}
      {(b.status === 'accepted' || b.status === 'enroute') && !b.offer && <button type="button" className="dv-link danger" style={{ alignSelf: 'center' }} onClick={() => act({ action: 'cancel', id: b.id })}>Annuler la course</button>}

      {b.status === 'arrived' && (
        <div className="dv-card">
          <div className="dv-card-h"><b>Fin de course</b></div>
          <label className="field">{data.profile.company.kind === 'taxi' ? 'Montant au taximètre (€)' : 'Prix final (€)'}<input inputMode="decimal" value={final} onChange={(e) => setFinal(e.target.value)} /></label>
          {paidByPartner ? <button className="btn main full" onClick={() => finish()}>Terminer (facture du mois de {b.partner?.name || 'l’établissement'})</button> : <>
            <div className="dv-muted small">Payée en :{b.payWish ? ` (le client a choisi : ${b.payWish === 'card' ? 'carte, TPE' : 'espèces'})` : ''}</div>
            <div className="dv-pay" role="radiogroup">{[['card', 'Carte (TPE)'], ['cash', 'Espèces'], ['transfer', 'Virement']].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={pay === k} className={pay === k ? 'on' : ''} onClick={() => setPay(k)}>{l}</button>)}</div>
            <button className="btn main full" disabled={!pay || !final} onClick={() => finish(pay)}>Terminer la course{final ? ` · ${final} €` : ''}</button>
          </>}
        </div>
      )}

      {finished && (
        <div className="dv-card dv-finished mo-pop" role="status">
          <span className="dv-finished-ok" aria-hidden="true">✓</span>
          <b>Course terminée</b>
          <span className="dv-muted">{finished.price ? `${finished.price} € · ` : ''}{{ card: 'payé par carte', cash: 'payé en espèces', transfer: 'virement à recevoir' }[finished.payment] || 'facturé à l’établissement'}{b.noteNum ? ` · note ${b.noteNum} créée` : ''}</span>
          <button className="btn light full" onClick={close}>Fermer</button>
        </div>
      )}
      {b.status === 'done' && !b.noteNum && <button className="btn main full" onClick={() => { close(); openDoc('facture', b); }}>Faire la note du client</button>}

      {CHAT.includes(b.status) && (
        <div className="dv-card">
          <div className="dv-card-h"><b>Messages</b></div>
          <Chat me="driver" messages={b.messages} quick={QUICK_DRIVER} onSend={(body, quick) => act({ action: 'message', id: b.id, body, quick })} placeholder="Écrire au client…" />
        </div>
      )}

      {!b.offer && (b.bon || b.noteNum || b.status === 'pending') && (
        <div className="dv-card dv-list">
          {b.bon && <button type="button" className="dv-row" onClick={() => openBon(b.id)}><span className="dv-row-ico"><Ico n="receipt" /></span><span className="dv-row-t"><b>Bon de commande</b><small>{b.bon.num} · à montrer en cas de contrôle</small></span><Ico n="chev" /></button>}
          {b.noteNum && <a className="dv-row" href={`/doc?n=${encodeURIComponent(b.noteNum)}`}><span className="dv-row-ico"><Ico n="receipt" /></span><span className="dv-row-t"><b>Note du client</b><small>{b.noteNum}</small></span><Ico n="chev" /></a>}
          {b.status === 'pending' && <button type="button" className="dv-row" onClick={() => { close(); openDoc('devis', { ...b, price: price || b.price }); }}><span className="dv-row-ico"><Ico n="euro" /></span><span className="dv-row-t"><b>Faire un devis</b><small>Envoyer un prix détaillé au client</small></span><Ico n="chev" /></button>}
        </div>
      )}
      {!b.offer && b.status === 'pending' && <HandOff b={b} data={data} act={act} label="Confier à un collègue" />}
      {!b.offer && b.status === 'accepted' && <HandOff b={b} data={data} act={act} label="Un imprévu ? Confier la course à un collègue" />}
    </div>
  );
}

// Nouvelle course : plein écran façon appel entrant, la sonnerie continue jusqu'à la réponse (90 s max).
// Tout ce qu'il faut pour décider en 3 secondes : quand, combien, rentabilité, trajet, client, paiement, précisions.
function Incoming({ b, act, later, open, past = 0, rates }) {
  const price = b.price ?? b.estimate;
  useEffect(() => { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; }, []);
  const isToday = b.date === new Date().toLocaleDateString('fr-CA');
  const startMs = b.date && b.time ? Date.parse(`${b.date}T${b.time}:00`) : NaN;
  const inMin = Number.isFinite(startMs) ? Math.round((startMs - Date.now()) / 60e3) : null;
  const soon = inMin == null ? '' : inMin <= 0 ? 'maintenant' : inMin < 60 ? `dans ${inMin} min` : inMin < 24 * 60 ? `dans ${Math.floor(inMin / 60)} h ${String(inMin % 60).padStart(2, '0')}` : '';
  const perH = price && b.min ? Math.round(price / (b.min / 60)) : null;
  const net = price && b.km ? Math.round(price - b.km * (rates?.costPerKm ?? 0.15)) : null;
  const pay = b.payWish === 'card' ? 'Carte (TPE)' : b.payWish === 'cash' ? 'Espèces' : b.payMode && b.payMode !== 'driver' ? `Facturé à ${b.partner?.name || 'l’établissement'}` : 'Non précisé';
  const facts = [
    ['Durée', b.min ? `${b.min} min` : '—'],
    ['Distance', b.km ? `${String(b.km).replace('.', ',')} km` : '—'],
    ['Passagers', String(b.passengers || 1)],
    ['Paiement', pay],
  ];
  return (
    <div className="dv-incoming" role="alertdialog" aria-modal="true" aria-label="Nouvelle course">
      <div className="dv-inc-head">
        <span className="dv-inc-dot" aria-hidden="true"><Ico n="car" /></span>
        <div><b>{b.offer ? 'Offre d’un établissement' : 'Nouvelle course'}</b><small>{origin(b)}</small></div>
      </div>

      <div className="dv-inc-top">
        <div>
          <span className="dv-inc-k">Prise en charge</span>
          <b className="dv-inc-time">{b.time}</b>
          <span className="dv-inc-sub">{isToday ? 'Aujourd’hui' : fmtDate(b.date)}{soon ? ` · ${soon}` : ''}</span>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className="dv-inc-k">Prix</span>
          <b className="dv-inc-price">{price ? `${price} €` : 'À fixer'}</b>
          {perH ? <span className="dv-inc-sub">≈ {perH} €/h{net != null ? ` · ${net} € net` : ''}</span> : null}
        </div>
      </div>

      <div className="dv-inc-route">
        <div className="r"><i /><div><small>Départ</small><span>{b.from}</span></div></div>
        {(b.stops || []).map((x, i) => <div key={i} className="r stop"><i className="via" /><div><small>Arrêt {b.stops.length > 1 ? i + 1 : ''}</small><span>{x.text}</span></div></div>)}
        <div className="r"><i className="to" /><div><small>Arrivée</small><span>{b.to}</span></div></div>
      </div>

      <div className="dv-inc-facts">{facts.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>

      <div className="dv-inc-client">
        <span className="dv-inc-av" aria-hidden="true">{(b.name || '?')[0].toUpperCase()}</span>
        <div className="t"><b>{b.name}</b><small>{past > 0 ? `Client fidèle · ${past} course${past > 1 ? 's' : ''} avec vous` : 'Nouveau client'}</small></div>
        {b.phone && <a className="dv-inc-call" href={`tel:${b.phone}`} aria-label={`Appeler ${b.name}`}><Ico n="phone" /></a>}
      </div>

      {(b.flight || b.note || b.weekly) && (
        <div className="dv-inc-notes">
          {b.flight && <span>✈︎ Vol / train : <b>{b.flight}</b></span>}
          {b.weekly && <span>↻ Course chaque semaine</span>}
          {b.note && <span>« {b.note} »</span>}
        </div>
      )}

      <div className="dv-inc-actions">
        <button className="btn" onClick={() => (b.offer ? act({ action: 'offer', id: b.id, accept: false }) : act({ action: 'refuse', id: b.id }))}>Refuser</button>
        <button className="btn main" onClick={() => (b.offer ? act({ action: 'offer', id: b.id, accept: true }) : act({ action: 'accept', id: b.id, price }))}>Accepter{price ? ` · ${price} €` : ''}</button>
      </div>
      <div className="dv-inc-more">
        <button type="button" className="dv-link" onClick={open}>Changer le prix</button>
        <button type="button" className="dv-link" onClick={later}>Répondre plus tard</button>
      </div>
    </div>
  );
}

// Refus : motif en un geste (le client le reçoit) ou, mieux, proposer la course à des collègues.
const REASONS = ['Déjà en course à cette heure', 'Trop loin de ma zone', 'Horaire impossible pour moi', 'Véhicule indisponible'];
const CANCEL_REASONS = ['Panne ou problème de véhicule', 'Imprévu personnel', 'Retard important sur la course précédente', 'Client injoignable'];
function RefuseSheet({ b, act, close, hasMates }) {
  const cancel = ['accepted', 'enroute'].includes(b.status);
  const [why, setWhy] = useState('');
  const [other, setOther] = useState('');
  const reason = why === 'autre' ? other.trim() : why;
  return (
    <div className="dv-sheet-bg" onClick={close}>
      <div className="dv-refuse" role="dialog" aria-modal="true" aria-label={cancel ? 'Annuler la course' : 'Refuser la course'} onClick={(e) => e.stopPropagation()}>
        <div className="dv-card-h"><b>{cancel ? 'Annuler' : 'Refuser'} la course de {b.name}</b><button type="button" className="dv-iconbtn" onClick={close} aria-label="Fermer">×</button></div>
        <p className="dv-muted small" style={{ margin: 0 }}>{b.time} · {b.from} → {b.to}. Le motif est envoyé au client.</p>
        <div className="dv-reasons" role="radiogroup">
          {[...(cancel ? CANCEL_REASONS : REASONS), 'autre'].map((r) => <button key={r} type="button" role="radio" aria-checked={why === r} className={why === r ? 'on' : ''} onClick={() => setWhy(r)}>{r === 'autre' ? 'Autre motif…' : r}</button>)}
        </div>
        {why === 'autre' && <label className="field">Votre motif<input autoFocus maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} placeholder="Ex. : je serai à Paris ce jour-là" /></label>}
        {hasMates && ['pending', 'accepted'].includes(b.status) && !b.offer && <button type="button" className="btn light full" onClick={() => { close(); act({ action: 'swap', id: b.id }); }}>Proposer plutôt à mes collègues</button>}
        <button type="button" className="btn danger full" disabled={!reason} onClick={() => { close(); act(b.offer ? { action: 'offer', id: b.id, accept: false } : { action: cancel ? 'cancel' : 'refuse', id: b.id, reason }); }}>{cancel ? 'Annuler et prévenir le client' : 'Refuser et prévenir le client'}</button>
      </div>
    </div>
  );
}

// Mode conduite : plein écran, gros boutons, écran maintenu allumé.
function DriveMode({ b, act, close, openRide }) {
  useEffect(() => {
    let lock = null;
    const take = () => navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    take();
    const back = () => { if (document.visibilityState === 'visible') take(); };
    document.addEventListener('visibilitychange', back); document.body.style.overflow = 'hidden';
    return () => { lock?.release?.().catch(() => {}); document.removeEventListener('visibilitychange', back); document.body.style.overflow = ''; };
  }, []);
  const [sent, setSent] = useState('');
  const nav = navLinks(b);
  const onBoard = b.status === 'arrived';
  const say = async (body) => { if (await act({ action: 'message', id: b.id, body, quick: true })) { setSent(body); setTimeout(() => setSent(''), 2500); } };
  const STEP = { accepted: 'Course confirmée', enroute: 'En route vers le client', arrived: 'Client à bord' };
  return (
    <div className="dv-drive" role="dialog" aria-modal="true" aria-label="Mode conduite">
      <header>
        <span className="dv-pill mint">{STEP[b.status] || ''}</span>
        <button type="button" className="dv-iconbtn" onClick={close} aria-label="Quitter le mode conduite">×</button>
      </header>
      <div className="dv-drive-who">
        <b>{b.name}</b>
        <span>{b.time}{b.passengers > 1 ? ` · ${b.passengers} pers.` : ''}{b.price ? ` · ${b.price} €` : ''}</span>
      </div>
      <div className="dv-drive-where">
        <small>{onBoard ? (b.stops?.length ? `Destination, via ${b.stops.length} arrêt${b.stops.length > 1 ? 's' : ''}` : 'Destination') : 'Prise en charge'}</small>
        {onBoard && (b.stops || []).map((x, i) => <span key={i} className="dv-drive-via">Arrêt {i + 1} · {x.text}</span>)}
        <b>{onBoard ? b.to : b.from}</b>
        {!onBoard && b.stops?.length > 0 && <span className="dv-drive-next">Ensuite : {b.stops.map((x, i) => `arrêt ${i + 1} (${x.text})`).join(', ')}, puis {b.to}</span>}
        {b.note && !onBoard && <em>« {b.note} »</em>}
      </div>
      {b.bon && <button type="button" className="btn light full dv-drive-bon" onClick={() => openBon(b.id)}><Ico n="receipt" />Bon de commande {b.bon.num} (contrôle)</button>}
      <div className="dv-drive-go">
        <a className="btn" href={nav.waze} target="_blank" rel="noreferrer"><Ico n="nav" />Waze</a>
        <a className="btn" href={nav.maps} target="_blank" rel="noreferrer"><Ico n="nav" />Maps</a>
        {b.phone && <a className="btn" href={`tel:${b.phone}`}><Ico n="phone" />Appeler</a>}
      </div>
      {!onBoard && (
        <div className="dv-drive-say">
          {(b.status === 'enroute' ? ['Je suis devant', "J'ai 5 min de retard", 'Je vous vois'] : ['Je suis en route', "J'ai 5 min de retard"]).map((t) => <button type="button" key={t} onClick={() => say(t)}>{sent === t ? 'Envoyé ✓' : t}</button>)}
        </div>
      )}
      <div className="dv-drive-step">
        {b.status === 'accepted' && <button className="btn main" onClick={() => startRide(act, b)}>Je pars le chercher</button>}
        {b.status === 'enroute' && <button className="btn main" onClick={() => act({ action: 'arrived', id: b.id })}>Client à bord</button>}
        {b.status === 'arrived' && <button className="btn main" onClick={() => { close(); openRide(b.id); }}>Terminer la course</button>}
      </div>
    </div>
  );
}

function Bookings({ data, act, openRide }) {
  const [filter, setFilter] = useState('open');
  const list = filter === 'week' ? [] : data.bookings.filter((b) => (filter === 'open' ? OPEN.includes(b.status) : !OPEN.includes(b.status))).sort((a, b) => (filter === 'open' ? 1 : -1) * `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  return (
    <>
      <h1 className="dv-h1">Courses</h1>
      <div className="seg">{[['open', 'À venir'], ['week', 'Agenda'], ['past', 'Historique']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}</div>
      {filter === 'week' && <Week data={data} openRide={openRide} />}
      {filter !== 'week' && list.length === 0 && <div className="dv-card"><p className="dv-empty">{filter === 'open' ? 'Aucune course à venir. Les réservations de tes clients et des hôtels arriveront ici.' : 'Pas encore d’historique.'}</p></div>}
      {filter === 'open' && list.map((b) => <RideCard key={b.id} b={b} act={act} onOpen={() => openRide(b.id)} />)}
      {filter === 'past' && list.length > 0 && <div className="dv-card">{list.map((b) => <RideRow key={b.id} b={b} onOpen={() => openRide(b.id)} />)}</div>}
    </>
  );
}

// ---------------- Clients ----------------
function Clients({ data }) {
  const [q, setQ] = useState('');
  const list = data.clients.filter((c) => `${c.name} ${c.phone} ${c.route}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <h1 className="dv-h1">Clients</h1>
      {data.clients.length > 0 && <input className="dv-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un client" aria-label="Rechercher un client" />}
      {data.clients.length === 0 ? <div className="dv-card"><p className="dv-empty">Tes clients apparaîtront ici après leur première réservation directe.</p></div> : (
        <div className="dv-card dv-list">
          {list.map((c) => (
            <div key={c.phone || c.name} className="dv-row static">
              <span className="dv-avatar">{(c.name || '?')[0].toUpperCase()}</span>
              <span className="dv-row-t"><b>{c.name}</b><small>{c.count} réservation{c.count > 1 ? 's' : ''}{c.spent > 0 ? ` · ${euros(c.spent)}` : ''}{c.route ? ` · ${c.route}` : ''}</small></span>
              {c.phone && <a className="dv-iconbtn" href={`tel:${c.phone}`} aria-label={`Appeler ${c.name}`}><Ico n="phone" /></a>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------------- Argent : factures, devis, dépenses, chiffre ----------------
function Docs({ data, act, draft, setDraft, openDoc, open }) {
  const [filter, setFilter] = useState('facture');
  const vat = data.profile.company?.vat === 'assujetti' ? 10 : 0;
  const list = ['facture', 'devis'].includes(filter) ? data.docs.filter((x) => (filter === 'devis' ? x.type === 'devis' : x.type !== 'devis')) : [];
  const due = data.docs.filter((x) => x.type !== 'devis' && x.type !== 'avoir' && x.status !== 'payée').reduce((s, x) => s + x.totalTTC, 0);
  const month = data.today.slice(0, 7);
  const spent = data.expenses.filter((e) => e.date.startsWith(month)).reduce((a, e) => a + e.amount, 0);
  const exportCsv = () => {
    const rows = [['Numéro', 'Type', 'Date', 'Client', 'SIRET client', 'Total HT', 'TVA', 'Total TTC', 'Statut'], ...data.docs.map((x) => [x.num, x.type, x.date, x.client.name, x.client.siret, x.totalHT, x.tva, x.totalTTC, x.status].map((v) => String(v ?? '').replace('.', ',')))];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' }));
    a.download = `factures-${data.today}.csv`; a.click();
  };
  if (draft) return <DocEditor draft={draft} setDraft={setDraft} vat={vat} act={act} />;
  return (
    <>
      <h1 className="dv-h1">Argent</h1>
      <section className="dv-card dv-today">
        <span className="dv-muted">Encaissé ce mois</span>
        <div className="dv-big"><Count value={data.revenue?.[0]?.total || 0} format={euros} /></div>
        <div className="dv-stats">
          <div><b>{euros(due)}</b><span>à encaisser</span></div>
          <div><b>{euros(spent)}</b><span>dépenses du mois</span></div>
        </div>
        <div className="dv-actions">
          <button className="btn main grow" onClick={() => openDoc('facture')}><Ico n="plus" />Facture</button>
          <button className="btn grow" onClick={() => openDoc('devis')}>Devis</button>
          <button className="btn grow" onClick={() => open('depense')}>Dépense</button>
        </div>
      </section>
      {(data.partners || []).filter((x) => x.status === 'accepted' && x.toBill > 0).map((x) => (
        <div key={x.id} className="dv-card dv-row static">
          <span className="dv-row-t"><b>{x.name} · {euros(x.toBill)}</b><small>Courses payées par l’établissement, pas encore facturées. Sinon, la facture part toute seule le 1er du mois.</small></span>
          <button className="btn small" onClick={() => act({ action: 'billPartner', partnerId: x.id })}>Facturer maintenant</button>
        </div>
      ))}
      <TaxCard data={data} />
      <div className="seg">
        {[['facture', 'Factures'], ['devis', 'Devis'], ['depenses', 'Dépenses'], ['chiffre', 'Chiffre']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {filter === 'depenses' && <ExpenseList data={data} act={act} />}
      {filter === 'chiffre' && <Revenue data={data} />}
      {['facture', 'devis'].includes(filter) && (list.length === 0 ? <div className="dv-card"><p className="dv-empty">Aucun document. Depuis une course terminée, « Faire la note » remplit tout automatiquement.</p></div> : (
        <div className="dv-card dv-list">
          {list.map((x) => (
            <div key={x.num} className="dv-doc">
              <div className="dv-doc-top"><span className="dv-row-t"><b>{x.client.name}</b><small>{x.num} · {fmtDate(x.date)}</small></span><b className="dv-price">{euros(x.totalTTC)}</b></div>
              <div className="dv-actions">
                <span className={`dv-pill ${x.status === 'payée' || x.status === 'accepté' ? 'mint' : x.status === 'refusé' ? 'red' : 'orange'}`}>{x.status}</span>
                <a className="btn small ghost" href={`/doc?n=${encodeURIComponent(x.num)}`}>PDF</a>
                {x.type !== 'devis' && x.status !== 'payée' && <button className="btn small" onClick={() => act({ action: 'docStatus', num: x.num })}>Marquer payée</button>}
                {x.type === 'devis' && x.status === 'envoyé' && <button className="btn main small" onClick={() => act({ action: 'convert', num: x.num })}>Accepté → facture</button>}
                {x.type === 'devis' && x.status === 'envoyé' && <button className="btn small" onClick={() => act({ action: 'docStatus', num: x.num, status: 'refusé' })}>Refusé</button>}
              </div>
            </div>
          ))}
        </div>
      ))}
      {data.docs.length > 0 && <button className="btn ghost small full" onClick={exportCsv}>Export pour le comptable (CSV)</button>}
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

function ExpenseForm({ data, act, done }) {
  const [f, setF] = useState({ category: 'carburant', amount: '', note: '', date: data.today });
  return (
    <form className="col" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'expense', ...f })) done?.(); }}>
      <div className="dv-chipset">{CATS.map(([k, l]) => <button type="button" key={k} className={f.category === k ? 'on' : ''} onClick={() => setF({ ...f, category: k })}>{l}</button>)}</div>
      <div className="row">
        <label className="field grow">Montant (€)<input required inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus /></label>
        <label className="field grow">Date<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      </div>
      <label className="field">Note (facultatif)<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      <button className="btn main big full">Ajouter la dépense</button>
    </form>
  );
}

function ExpenseList({ data, act }) {
  const month = data.today.slice(0, 7);
  const cur = data.expenses.filter((e) => e.date.startsWith(month));
  const byCat = CATS.map(([k, l]) => [l, cur.filter((e) => e.category === k).reduce((a, e) => a + e.amount, 0)]).filter((x) => x[1] > 0);
  return (
    <>
      {byCat.length > 0 && (
        <div className="dv-card">
          <div className="dv-card-h"><b>Ce mois-ci</b><b>{euros(cur.reduce((a, e) => a + e.amount, 0))}</b></div>
          {byCat.map(([l, v]) => <div key={l} className="dv-kv"><span>{l}</span><b>{euros(v)}</b></div>)}
        </div>
      )}
      {data.expenses.length === 0 ? <div className="dv-card"><p className="dv-empty">Aucune dépense. Ajoute carburant, péages ou entretien pour suivre ce qu’il te reste.</p></div> : (
        <div className="dv-card dv-list">
          {data.expenses.slice(0, 40).map((e) => (
            <div key={e.id} className="dv-row static">
              <span className="dv-row-t"><b>{CATS.find((c) => c[0] === e.category)?.[1]}</b><small>{fmtDate(e.date)}{e.note ? ` · ${e.note}` : ''}</small></span>
              <b className="dv-price">{euros(e.amount)}</b>
              <button className="dv-iconbtn" onClick={() => act({ action: 'expenseDelete', expenseId: e.id })} aria-label="Supprimer">×</button>
            </div>
          ))}
        </div>
      )}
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
      <InviteDriver data={data} act={act} company={t.companyName} />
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

// Ajouter un chauffeur : le patron crée son compte, déjà relié à la flotte. Le chauffeur reçoit un e-mail
// pour choisir son mot de passe ; le même lien peut aussi lui être envoyé par SMS ou WhatsApp.
function InviteDriver({ data, act, company }) {
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '' });
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const inv = data.invited;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const msg = inv ? `Bonjour ${f.firstName || ''}, je t'ai créé ton compte chauffeur HMZ Drive, on est déjà reliés en collègues. Choisis ton mot de passe ici, puis remplis tes infos pro (SIRET, carte VTC) : ${inv.link}` : '';
  const field = { height: 44, borderRadius: 12, border: '1px solid #2d343c', background: '#0d1115', color: 'var(--text)', padding: '0 10px', fontSize: 15, width: '100%' };
  if (!open && !inv) return <button type="button" className="btn main small" onClick={() => setOpen(true)}>+ Créer le compte d’un chauffeur indépendant</button>;
  if (inv) return (
    <div className="dv-invite">
      <b>Compte créé ✓</b>
      <span className="muted small">Il a sa propre entreprise et il est déjà ton collègue. Un e-mail est parti à {inv.email} pour choisir son mot de passe ; il remplira ensuite son SIRET et sa carte VTC. Tu peux aussi lui envoyer le lien :</span>
      <div className="row">
        {f.phone && <a className="btn small" href={`sms:${f.phone}?&body=${encodeURIComponent(msg)}`}>SMS</a>}
        <a className="btn small" href={`https://wa.me/${(f.phone || '').replace(/\D/g, '').replace(/^0/, '33')}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        <button type="button" className="btn ghost small" onClick={() => navigator.clipboard?.writeText(inv.link)}>Copier le lien</button>
      </div>
      <button type="button" className="btn ghost small" onClick={() => { setF({ firstName: '', lastName: '', email: '', phone: '' }); setOpen(false); act({ action: 'noop' }).catch(() => {}); }}>Terminé</button>
    </div>
  );
  return (
    <form className="dv-invite" onSubmit={async (e) => { e.preventDefault(); setSending(true); await act({ action: 'inviteDriver', ...f }); setSending(false); }}>
      <b>Nouveau chauffeur indépendant</b>
      <span className="muted small">Il aura son propre compte (son SIRET, ses tarifs, ses notes) et sera relié à toi en collègue.</span>
      <div className="row"><input style={field} required placeholder="Prénom" value={f.firstName} onChange={set('firstName')} /><input style={field} placeholder="Nom" value={f.lastName} onChange={set('lastName')} /></div>
      <input style={field} required type="email" placeholder="E-mail du chauffeur" value={f.email} onChange={set('email')} />
      <input style={field} type="tel" placeholder="Téléphone (pour lui envoyer le lien)" value={f.phone} onChange={set('phone')} />
      <div className="row"><button type="button" className="btn ghost small" onClick={() => setOpen(false)}>Annuler</button><button className="btn main small" disabled={sending}>{sending ? 'Création…' : 'Créer son compte'}</button></div>
    </form>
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
  const fresh = !b.hasPayment && b.status !== 'past_due';
  return (
    <div className="card hi col" style={{ gap: 10 }}>
      <div className="label" style={{ color: 'var(--accent)' }}>{fresh ? 'Tes courses gratuites sont terminées' : 'Paiement à mettre à jour'}</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{fresh ? `L’app t’a envoyé ${b.received} courses. Continue pour ${centsFr(b.priceCents)} par mois.` : 'Ton abonnement est en pause.'}</div>
      <div className="muted small">{fresh ? 'Zéro commission : tu gardes 100 % de chaque course. Sans engagement, tu arrêtes quand tu veux.' : 'Le dernier prélèvement n’est pas passé. Mets à jour ta carte ou ton IBAN pour accepter de nouvelles courses.'}</div>
      {b.founder && <div className="small" style={{ color: 'var(--accent)' }}>Tu fais partie des 100 premiers : {centsFr(b.priceCents)} par mois, garanti tant que tu restes abonné.</div>}
      <button type="button" className="btn main big full" disabled={busy} onClick={async () => { setBusy(true); await billingGo(b.hasPayment ? 'portal' : 'checkout', setMsg); setBusy(false); }}>{busy ? '…' : fresh ? 'Continuer avec ma carte ou mon IBAN' : 'Mettre à jour mon paiement'}</button>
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
    : b.freeForever ? 'Offert à vie : tu ne paies rien.'
    : b.inTrial ? `Gratuit jusqu’à ${b.freeRides} courses reçues par l’app : ${b.received} / ${b.freeRides}. Tu ne paies que si ça marche.`
    : b.status === 'active' ? 'Abonnement actif.' : 'Courses gratuites terminées.';
  return (
    <div className="card col">
      <div className="label">Mon abonnement</div>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <div className="num" style={{ fontSize: 30 }}>{centsFr(b.priceCents)}</div><div className="muted">/ mois</div>
        {b.founder && <span className="badge" style={{ background: 'rgba(210,179,122,.15)', color: 'var(--accent)', marginLeft: 'auto' }}>Prix de lancement à vie</span>}
      </div>
      <div className="small" style={{ color: b.status === 'past_due' || b.locked ? 'var(--orange)' : 'var(--text)' }}>{state}</div>
      {b.freeMonths > 0 && <div className="small" style={{ color: 'var(--accent)' }}>{b.freeMonths} mois offert{b.freeMonths > 1 ? 's' : ''} grâce au parrainage.</div>}
      {b.stripeReady
        ? (b.hasPayment
          ? <button type="button" className="btn full" disabled={busy} onClick={() => run('portal')}>Gérer mon paiement ou arrêter</button>
          : <button type="button" className="btn main full" disabled={busy} onClick={() => run('checkout')}>{busy ? '…' : 'Ajouter ma carte ou mon IBAN'}</button>)
        : <div className="muted small">Le paiement en ligne arrive bientôt. Profite de ton essai gratuit.</div>}
      {!b.hasPayment && b.stripeReady && !b.freeForever && <div className="muted small">Rien à payer tant que l’app ne t’a pas envoyé {b.freeRides} courses. Tu peux enregistrer ta carte plus tard.</div>}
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
  const text = `Je t’invite sur ${BRAND}, l’appli des chauffeurs VTC et taxis sans commission. Gratuit jusqu’à tes 10 premières courses reçues, inscris-toi avec mon code ${b.code} : ${link}`;
  const share = () => { if (navigator.share) navigator.share({ title: `${BRAND}`, text }).catch(() => {}); else { navigator.clipboard?.writeText(text); setCopied(true); } };
  return (
    <div className="card col">
      <div className="label">Parrainage</div>
      <div className="small">Ton collègue a 30 jours d’essai au lieu de 14 avec ton code. Quand il paie son premier mois, ton mois suivant est offert. Sans limite.</div>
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
      {v.status !== 'verified' && <div className="muted small">Les hôtels et établissements ne travaillent qu’avec des chauffeurs vérifiés. Envoie une photo nette de chaque pièce. Elles restent privées : seule l’équipe {BRAND} les voit.</div>}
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
const ROFFS = [[1440, 'La veille (20 h)'], [120, '2 h'], [60, '1 h'], [30, '30 min'], [15, '15 min'], [10, '10 min'], [5, '5 min']];

function AlertsCard({ data, act }) {
  const [a, setA] = useState(data.profile.alerts);
  const [push, setPush] = useState('…');
  const [saved, setSaved] = useState(false);
  useEffect(() => { pushState().then(setPush); }, []);
  const tog = (k) => { setSaved(false); setA({ ...a, [k]: !a[k] }); };
  const multi = (k, v) => { setSaved(false); const cur = a[k] || []; setA({ ...a, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }); };
  const [why, setWhy] = useState('');
  const [tested, setTested] = useState('');
  const on = async () => { setWhy(''); const r = await enablePush(); setPush(r.ok ? 'on' : r.error === 'ios' ? 'unsupported' : r.error); if (r.error === 'server' || r.error === 'login') setWhy(r.error === 'login' ? 'Reconnecte-toi puis réessaie.' : `Le téléphone n’a pas pu s’enregistrer${r.msg ? ` (${r.msg})` : ''}. Réessaie.`); };
  const test = async () => { ring(); setTested('…'); const n = await testPush(); setTested(n ? 'Notification envoyée : elle doit arriver dans quelques secondes.' : 'Aucun téléphone enregistré : touche « Activer » ci-dessous.'); if (!n) setPush('default'); };
  const Chip = ({ on: o, children, onClick }) => <button type="button" className={`btn small${o ? ' main' : ''}`} onClick={onClick}>{children}</button>;
  return (
    <div className="card col">
      <div className="label">Alertes et rappels</div>
      {push === 'on' ? <>
        <div className="small" style={{ color: 'var(--accent)', fontWeight: 600 }}>● Notifications activées sur ce téléphone</div>
        <button type="button" className="btn full" onClick={test}>Tester la sonnerie et la notification</button>
        {tested && <div className="small">{tested}</div>}
      </>
        : push === 'unsupported' ? <div className="warn">Sur iPhone : ajoute d'abord l'appli à l'écran d'accueil (Partager → « Sur l'écran d'accueil »), ouvre-la depuis l'icône, puis reviens ici.</div>
        : <button type="button" className="btn main full" onClick={on}>Activer les notifications sur ce téléphone</button>}
      {why && <div className="warn">{why}</div>}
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

// ---------------- Moi : compte et réglages ----------------
function Me({ data, open }) {
  const p = data.profile; const b = data.billing; const v = data.verification;
  const logout = async () => { try { localStorage.removeItem('hmz_snap'); } catch {} await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/connexion'; };
  const V = { verified: ['Vérifié', 'mint'], pending: ['En cours', 'orange'], rejected: ['À corriger', 'red'], none: ['À faire', 'orange'] }[v?.status || 'none'];
  const plan = b ? (b.freeForever ? 'Offert à vie' : `${centsFr(b.priceCents)} / mois${b.inTrial ? ` · gratuit encore ${b.ridesLeft} course${b.ridesLeft > 1 ? 's' : ''}` : ''}`) : '';
  const vh = p.vehicles[0];
  const Row = ({ k, ic, t, val, pill }) => (
    <button type="button" className="dv-row" onClick={() => open(k)}>
      <span className="dv-row-ico"><Ico n={ic} /></span>
      <span className="dv-row-t"><b>{t}</b>{val && <small>{val}</small>}</span>
      {pill && <span className={`dv-pill ${pill[1]}`}>{pill[0]}</span>}
      <Ico n="chev" />
    </button>
  );
  return (
    <>
      <button type="button" className="dv-card dv-profile" onClick={() => open('pro')} aria-label="Modifier mes infos pro">
        <span className="dv-avatar big">{(p.firstName || '?')[0].toUpperCase()}{(p.lastName || '')[0]?.toUpperCase()}</span>
        <div><b>{p.firstName} {p.lastName}</b><small>{p.company.kind === 'taxi' ? 'Taxi' : 'Chauffeur VTC'}{p.city ? ` · ${p.city}` : ''}</small><span className={`dv-pill ${V[1]}`}>{V[0]}</span></div>
      </button>

      <h2 className="dv-h2">Mon activité</h2>
      <div className="dv-card dv-list">
        <Row k="pro" ic="id" t="Mes infos pro" val={[p.company.siret ? 'SIRET ok' : 'SIRET à renseigner', p.vtcCard ? `Carte ${p.vtcCard}` : 'Carte pro à renseigner'].join(' · ')} />
        <Row k="prix" ic="euro" t="Tarifs et rentabilité" val={`${String(p.rates.perKm).replace('.', ',')} €/km · min. ${p.rates.minimum} € · objectif ${p.rates.targetHourly} €/h`} />
        <Row k="avis" ic="badge" t="Mes avis clients" val={data.reviews?.count ? `★ ${String(data.reviews.avg).replace('.', ',')} · ${data.reviews.count} avis` : 'Pas encore d’avis'} />
        <Row k="vehicules" ic="car" t="Véhicules" val={vh ? `${vh.brand} ${vh.model} · ${vh.plate}` : 'Aucun véhicule'} />
        {v?.status !== 'verified' && <Row k="verif" ic="shield" t="Vérification du compte" val={v?.missing ? `${v.missing} pièce${v.missing > 1 ? 's' : ''} à envoyer` : 'Pièces envoyées'} pill={V} />}
      </div>

      <h2 className="dv-h2">Outils</h2>
      <div className="dv-tiles">
        {[['clients', 'team', `Mes clients${(data.clients || []).length ? ` · ${data.clients.length}` : ''}`], ['qr', 'qr', 'QR et carte NFC'], ['suivi', 'chart', 'Entretien voiture'], ['alertes', 'bell', 'Alertes trains, vols'], ['client', 'screen', 'Mode client'], ['hotels', 'hotel', `Hôtels${(data.partners || []).filter((x) => x.status === 'accepted').length ? ` · ${(data.partners || []).filter((x) => x.status === 'accepted').length}` : ''}`], ['equipe', 'team', 'Équipe'], ['voiture', 'link', 'Écran voiture'], ['parrainage', 'gift', 'Parrainage']].map(([k, ic, t]) => (
          <button type="button" key={k} onClick={() => open(k)}><Ico n={ic} /><span>{t}</span></button>
        ))}
      </div>

      <h2 className="dv-h2">Compte</h2>
      <div className="dv-card dv-list">
        <Row k="abonnement" ic="card" t="Abonnement" val={plan} pill={b?.founder ? ['Prix de lancement', 'mint'] : null} />
      </div>

      <button type="button" className="dv-logout" onClick={logout}><Ico n="out" />Se déconnecter</button>
      <VersionLine />
      <p className="dv-muted small" style={{ textAlign: 'center' }}>{p.email}</p>
    </>
  );
}

const FORM_GROUPS = { pro: ['identite', 'entreprise', 'activite'], prix: ['tarifs', 'rentabilite'] };

function ProfileForm({ section, data, act, close }) {
  const [p, setP] = useState(() => JSON.parse(JSON.stringify(data.profile)));
  const [busy, setBusy] = useState(false);
  const up = (fn) => setP((x) => fn(JSON.parse(JSON.stringify(x))));
  const set = (k, v) => up((x) => { x[k] = v; return x; });
  const setC = (k, v) => up((x) => { x.company[k] = v; return x; });
  const setR = (k, v) => up((x) => { x.rates[k] = v; return x; });
  const setV = (i, k, v) => up((x) => { x.vehicles[i][k] = v; return x; });
  const save = async (e) => { e.preventDefault(); setBusy(true); const ok = await act({ action: 'profile', profile: p }); setBusy(false); if (ok) close(); };
  const inp = { height: 48, borderRadius: 14, border: '1px solid #232a32', background: '#0b0f13', color: 'var(--text)', padding: '0 12px', minWidth: 0, fontSize: 16 };
  const taxi = p.company.kind === 'taxi';
  const multi = Boolean(FORM_GROUPS[section]);
  const has = (k) => section === k || (FORM_GROUPS[section] || []).includes(k);
  return (
    <form className="col dv-form" onSubmit={save}>
      {has('identite') && <>{multi && <h3 className="dv-h3">Identité</h3>}
        <div className="row">
          <label className="field grow">Prénom<input value={p.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="given-name" /></label>
          <label className="field grow">Nom<input value={p.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="family-name" /></label>
        </div>
        <label className="field">Téléphone<input type="tel" value={p.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" /></label>
        <label className="field">Ville<input value={p.city} onChange={(e) => set('city', e.target.value)} placeholder="Lille" /></label>
        <p className="dv-muted small">E-mail du compte : {p.email}</p>
      </>}
      {has('entreprise') && <>{multi && <h3 className="dv-h3">Entreprise</h3>}
        <label className="field">Nom commercial ou raison sociale<input value={p.company.name} onChange={(e) => setC('name', e.target.value)} placeholder="ex. HMZ Drive" /></label>
        <div className="seg"><button type="button" className={p.company.status === 'micro' ? 'on' : ''} onClick={() => setC('status', 'micro')}>Micro-entreprise</button><button type="button" className={p.company.status === 'societe' ? 'on' : ''} onClick={() => setC('status', 'societe')}>Société</button></div>
        <label className="field">SIRET<input inputMode="numeric" value={p.company.siret} onChange={(e) => setC('siret', e.target.value)} /></label>
        <label className="field">Adresse<input value={p.company.address} onChange={(e) => setC('address', e.target.value)} autoComplete="street-address" /></label>
        <div className="seg"><button type="button" className={p.company.vat === 'franchise' ? 'on' : ''} onClick={() => setC('vat', 'franchise')}>Sans TVA</button><button type="button" className={p.company.vat === 'assujetti' ? 'on' : ''} onClick={() => setC('vat', 'assujetti')}>Avec TVA (10 %)</button></div>
        {p.company.vat === 'assujetti' && <label className="field">N° de TVA intracommunautaire<input value={p.company.vatNumber} onChange={(e) => setC('vatNumber', e.target.value)} /></label>}
        <p className="dv-muted small">Ces informations apparaissent sur tes bons de commande, notes et factures.</p>
      </>}
      {has('activite') && <>{multi && <h3 className="dv-h3">Carte pro et activité</h3>}
        <div className="seg"><button type="button" className={!taxi ? 'on' : ''} onClick={() => setC('kind', 'vtc')}>Chauffeur VTC</button><button type="button" className={taxi ? 'on' : ''} onClick={() => setC('kind', 'taxi')}>Taxi</button></div>
        <label className="field">N° de carte professionnelle {taxi ? 'taxi' : 'VTC'}<input value={p.vtcCard} onChange={(e) => set('vtcCard', e.target.value)} /></label>
        {taxi ? <>
          <label className="field">N° d’autorisation de stationnement (ADS)<input value={p.company.ads} onChange={(e) => setC('ads', e.target.value)} /></label>
          <label className="field">Commune de rattachement<input value={p.company.adsCommune} onChange={(e) => setC('adsCommune', e.target.value)} /></label>
          <label className="field">Adresse pour les réclamations<input value={p.company.claimAddress} onChange={(e) => setC('claimAddress', e.target.value)} placeholder="ex. DDPP du Nord" /></label>
        </> : <label className="field">N° d’inscription au registre VTC<input value={p.evtc} onChange={(e) => set('evtc', e.target.value)} /></label>}
        <label className="field">Assurance (compagnie et n° de contrat)<input value={p.insurance} onChange={(e) => set('insurance', e.target.value)} /></label>
      </>}
      {has('vehicules') && <>
        {p.vehicles.map((v, i) => (
          <div key={v.id || i} className="dv-card col">
            <div className="row">
              <label className="field grow">Marque<input value={v.brand} onChange={(e) => setV(i, 'brand', e.target.value)} placeholder="Toyota" /></label>
              <label className="field grow">Modèle<input value={v.model} onChange={(e) => setV(i, 'model', e.target.value)} placeholder="Prius" /></label>
            </div>
            <div className="row">
              <label className="field grow">Immatriculation<input value={v.plate} onChange={(e) => setV(i, 'plate', e.target.value.toUpperCase())} placeholder="AB-123-CD" /></label>
              <label className="field grow">Couleur<input value={v.color} onChange={(e) => setV(i, 'color', e.target.value)} /></label>
            </div>
            <div className="row">
              <label className="field grow">Places passagers<input inputMode="numeric" value={v.seats} onChange={(e) => setV(i, 'seats', e.target.value)} /></label>
              <label className="field grow">Énergie<select value={v.energy || ''} onChange={(e) => setV(i, 'energy', e.target.value)}><option value="">Choisir</option><option>Hybride</option><option>Électrique</option><option>Essence</option><option>Diesel</option></select></label>
            </div>
            <button type="button" className="btn ghost small" onClick={() => up((x) => { x.vehicles.splice(i, 1); return x; })}>Retirer ce véhicule</button>
          </div>
        ))}
        <button type="button" className="btn full" onClick={() => up((x) => { x.vehicles.push({ brand: '', model: '', plate: '', color: '', seats: 4, energy: '' }); return x; })}><Ico n="plus" />Ajouter un véhicule</button>
      </>}
      {has('tarifs') && <>{multi && <h3 className="dv-h3">Tarifs</h3>}
        <p className="dv-muted small">{taxi ? 'Ton tarif préfectoral, pour les estimations. Le taximètre fait foi.' : 'Le client voit le prix calculé avec ces tarifs avant de réserver.'}</p>
        <div className="row">
          <label className="field grow">Prise en charge (€)<input inputMode="decimal" value={p.rates.pickup} onChange={(e) => setR('pickup', e.target.value)} /></label>
          <label className="field grow">Prix au km (€)<input inputMode="decimal" value={p.rates.perKm} onChange={(e) => setR('perKm', e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="field grow">Course minimum (€)<input inputMode="decimal" value={p.rates.minimum} onChange={(e) => setR('minimum', e.target.value)} /></label>
          <label className="field grow">Nuit 22 h–6 h (+ %)<input inputMode="numeric" value={p.rates.nightPct} onChange={(e) => setR('nightPct', e.target.value)} /></label>
          <label className="field grow">Remise appli client (%)<input inputMode="numeric" value={p.rates.appPct ?? 10} onChange={(e) => setR('appPct', e.target.value)} /></label>
        </div>
        {taxi ? <label className="field">Supplément réservation (€)<input inputMode="decimal" value={p.rates.bookingFee} onChange={(e) => setR('bookingFee', e.target.value)} /></label>
          : <label className="field">Dimanche (+ %)<input inputMode="numeric" value={p.rates.sundayPct} onChange={(e) => setR('sundayPct', e.target.value)} /></label>}
        <label className="field">Frais d’annulation à moins de 2 h (€, 0 = gratuit)<input inputMode="decimal" value={p.rates.cancelFee} onChange={(e) => setR('cancelFee', e.target.value)} /></label>
        <div className="dv-card col">
          <b>Forfaits</b>
          <p className="dv-muted small">Ex. « Lille → Lesquin ». Appliqués automatiquement quand le trajet correspond.</p>
          {p.rates.fixed.map((f, i) => (
            <div key={i} className="row">
              <input className="grow" style={inp} value={f.label} placeholder="Trajet" onChange={(e) => up((x) => { x.rates.fixed[i].label = e.target.value; return x; })} />
              <input style={{ ...inp, width: 88 }} inputMode="decimal" value={f.price} placeholder="€" onChange={(e) => up((x) => { x.rates.fixed[i].price = e.target.value; return x; })} />
              <button type="button" className="dv-iconbtn" onClick={() => up((x) => { x.rates.fixed.splice(i, 1); return x; })} aria-label="Retirer">×</button>
            </div>
          ))}
          <button type="button" className="btn ghost small" onClick={() => up((x) => { x.rates.fixed.push({ label: '', price: '' }); return x; })}><Ico n="plus" />Ajouter un forfait</button>
        </div>
        {taxi
          ? ((Number(p.rates.pickup) > 4.48 || Number(p.rates.perKm) > 1.3 || Number(p.rates.nightPct) > 50) && <div className="warn">Plafonds nationaux 2026 : 4,48 € de prise en charge, 1,30 €/km, nuit +50 % maximum.</div>)
          : ((Number(p.rates.perKm) < 1.5 || Number(p.rates.minimum) < 12) && <div className="warn">Tarif conseillé : 1,50 €/km et 12 € minimum. C’est toi qui décides.</div>)}
      </>}
      {has('rentabilite') && <>{multi && <h3 className="dv-h3">Rentabilité</h3>}
        <p className="dv-muted small">Sert à dire si une demande est rentable avant de l’accepter.</p>
        <div className="row">
          <label className="field grow">Coût au km (€)<input inputMode="decimal" value={p.rates.costPerKm} onChange={(e) => setR('costPerKm', e.target.value)} /></label>
          <label className="field grow">Objectif (€/h net)<input inputMode="decimal" value={p.rates.targetHourly} onChange={(e) => setR('targetHourly', e.target.value)} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={p.rates.countReturn} onChange={(e) => setR('countReturn', e.target.checked)} />Compter le retour à vide</label>
        <label className="check"><input type="checkbox" checked={p.rates.notesAlways} onChange={(e) => setR('notesAlways', e.target.checked)} />Faire une note même sous 25 €</label>
      </>}
      {has('client') && <>
        <p className="dv-muted small">Ce que voit ton passager sur l’écran de la voiture.</p>
        <div className="row">
          <label className="field grow">Wi-Fi : nom<input value={p.wifiName} onChange={(e) => set('wifiName', e.target.value)} /></label>
          <label className="field grow">Mot de passe<input value={p.wifiCode} onChange={(e) => set('wifiCode', e.target.value)} /></label>
        </div>
        <label className="field">Lien pour un avis Google<input type="url" value={p.googleReview} onChange={(e) => set('googleReview', e.target.value)} placeholder="https://g.page/r/…" /></label>
        <label className="field">Objectif du jour (€)<input inputMode="numeric" value={p.goal} onChange={(e) => set('goal', e.target.value)} /></label>
      </>}
      <div className="dv-savebar"><button className="btn main big full" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button></div>
    </form>
  );
}

function HotelsSheet({ data, act }) {
  const on = data.profile.networkOk !== false;
  return (
    <div className="col">
      <JoinHotel act={act} />
      <div className="dv-card">
        <label className="check"><input type="checkbox" checked={on} onChange={() => act({ action: 'network', on: !on })} />Recevoir les courses du réseau : quand un établissement ne trouve personne dans sa liste, la course est proposée aux chauffeurs vérifiés.</label>
        {data.verification?.status !== 'verified' && <p className="dv-muted small">Réservé aux comptes vérifiés : envoie tes pièces dans « Vérification du compte ».</p>}
      </div>
      <div className="dv-card dv-list">
        {(data.partners || []).length === 0 && <p className="dv-empty">Un hôtel peut t’inviter avec ton lien ou te donner son code. Tu recevras alors ses courses.</p>}
        {(data.partners || []).map((x) => (
          <div key={x.id} className="dv-row static">
            <span className="dv-row-t"><b>{x.name}</b><small>{x.status === 'accepted' ? 'Partenaire' : 'Invitation reçue'}</small></span>
            {x.status !== 'accepted' && <button type="button" className="btn main small" onClick={() => act({ action: 'partner', partnerId: x.id, accept: true })}>Accepter</button>}
            <button type="button" className="btn small" onClick={() => act({ action: 'partner', partnerId: x.id, accept: false })}>{x.status === 'accepted' ? 'Quitter' : 'Refuser'}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function CarLinkSheet({ data, act }) {
  return (
    <div className="col">
      <p className="dv-muted">Sur l’écran de la voiture, touche « Relier mon téléphone » : un code à 6 chiffres et un QR code s’affichent. Scanne le QR code, ou entre le code. Une seule fois : la voiture reste reliée.</p>
      <a className="btn main big full" href="/relier">Entrer le code de la voiture</a>
      <a className="btn full" href="/voiture">Ouvrir l’écran voiture dans ce navigateur</a>
      <details className="dv-card"><summary className="dv-muted small">Liaison manuelle (ancienne méthode)</summary>
        <p className="dv-muted small">Adresse <b>{typeof window !== 'undefined' ? location.host : ''}</b> et code :</p>
        <div className="num" style={{ fontSize: 26, letterSpacing: 4 }}>{data.profile.carKey}</div>
        <button type="button" className="btn ghost small" onClick={() => act({ action: 'carkey' })}>Changer le code (déconnecte l’ancienne voiture)</button>
      </details>
    </div>
  );
}
