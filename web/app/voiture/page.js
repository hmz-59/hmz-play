'use client';
import { BRAND } from '@/lib/brand';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDriver, setKey } from '@/lib/carkey';

// The car screen in a browser: same data as the phone, new bookings pop up with a sound.
const euros = (n) => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} €`;
const short = (d) => d.slice(5).split('-').reverse().join('/');

function chime() {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1320].forEach((f, i) => {
      const o = a.createOscillator(); const g = a.createGain();
      o.frequency.value = f; o.connect(g); g.connect(a.destination);
      g.gain.setValueAtTime(0.2, a.currentTime + i * 0.18); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + i * 0.18 + 0.3);
      o.start(a.currentTime + i * 0.18); o.stop(a.currentTime + i * 0.18 + 0.32);
    });
  } catch {}
}

export default function Car() {
  const [ready, setReady] = useState(false);
  const [needKey, setNeedKey] = useState(false);
  const [k, setK] = useState('');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [pop, setPop] = useState(null);
  const [folded, setFolded] = useState(false);
  const [adding, setAdding] = useState(false);
  const seen = useRef(null);

  const apply = useCallback((j) => {
    setData(j);
    const pend = j.bookings.filter((b) => b.status === 'pending');
    if (seen.current) {
      const fresh = pend.find((b) => !seen.current.has(b.id));
      if (fresh) { setPop(fresh); setFolded(false); chime(); }
    }
    seen.current = new Set(pend.map((b) => b.id));
  }, []);

  const load = useCallback(async () => {
    const r = await fetchDriver();
    setReady(true);
    if (r.offline) return setErr('Hors ligne');
    if (r.unauthorized) { setKey(''); setNeedKey(true); return; }
    if (r.error) return setErr(r.error);
    setErr(''); setNeedKey(false); apply(r.data);
  }, [apply]);

  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  const act = async (body) => { const r = await fetchDriver(body); if (r.data) apply(r.data); };

  if (!ready) return null;
  if (needKey) {
    return (
      <form className="wrap col" style={{ padding: 24, justifyContent: 'center' }} onSubmit={(e) => { e.preventDefault(); setKey(k.trim()); load(); }}>
        <div className="num" style={{ fontSize: 36 }}>{BRAND} · voiture</div>
        <div className="muted">Entre le code de liaison affiché dans ton appli chauffeur (onglet Profil).</div>
        <label className="field">Code de liaison<input value={k} onChange={(e) => setK(e.target.value.toUpperCase())} autoFocus autoCapitalize="characters" /></label>
        {err && <div style={{ color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
        <button className="btn main big full">Relier la voiture</button>
      </form>
    );
  }
  if (!data) return <div style={{ padding: 24 }} className="muted">{err || 'Chargement…'}</div>;

  const pend = data.bookings.filter((b) => b.status === 'pending');
  const active = data.bookings.find((b) => ['enroute', 'arrived'].includes(b.status));
  const next = active || data.bookings.filter((b) => b.status === 'accepted').sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
  const pct = Math.min(100, Math.round((data.day.total / (data.profile.goal || 1)) * 100));
  const now = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#dfe6ec', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#5b6773', fontSize: 18, fontWeight: 600, paddingRight: folded ? 0 : 400 }}>
        Ici, ton GPS (Waze ou Google Maps) en plein écran
      </div>

      {pop && (
        <div style={{ position: 'absolute', left: 24, top: 24, width: 420, background: '#07090b', border: '2px solid var(--accent)', borderRadius: 22, padding: 18, boxShadow: '0 10px 40px rgba(0,0,0,.35)', zIndex: 5 }}>
          <div className="label" style={{ color: 'var(--accent)' }}>Nouvelle réservation</div>
          <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{short(pop.date)} · {pop.time} · {pop.name}</div>
          <div className="muted">{pop.from} → {pop.to}</div>
          {pop.note && <div className="muted small">« {pop.note} »</div>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn main grow" onClick={() => { act({ action: 'accept', id: pop.id }); setPop(null); }}>Accepter</button>
            <button className="btn grow" onClick={() => { act({ action: 'refuse', id: pop.id }); setPop(null); }}>Refuser</button>
            <button className="btn" onClick={() => setPop(null)}>Plus tard</button>
          </div>
        </div>
      )}

      {folded ? (
        <button onClick={() => setFolded(false)} style={{ position: 'absolute', right: 16, top: '40%', width: 80, border: 'none', borderRadius: 20, background: 'rgba(7,9,11,.92)', color: 'var(--text)', padding: '12px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <span className="num" style={{ width: 38, height: 38, borderRadius: 11, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>HMZ</span>
          <span style={{ fontWeight: 700 }}>{euros(data.day.total)}</span>
          {pend.length > 0 && <span className="dot" style={{ position: 'static' }}>{pend.length}</span>}
        </button>
      ) : (
        <aside style={{ position: 'absolute', top: 16, right: 16, bottom: 16, width: 384, background: 'rgba(7,9,11,.94)', borderRadius: 24, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
          <div className="row">
            <div className="num" style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--accent)', color: 'var(--on-accent)', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>HMZ</div>
            <div className="grow" style={{ fontWeight: 600 }}>En ligne · {now}</div>
            <span className="small" style={{ color: err ? 'var(--orange)' : 'var(--accent)', fontWeight: 700 }}>{err ? '● Hors ligne' : '● Téléphone relié'}</span>
            <button className="btn" style={{ width: 44, padding: 0 }} onClick={() => setFolded(true)} aria-label="Replier">›</button>
          </div>
          <div className="card">
            <div className="row"><span className="label grow">Ma journée</span><span className="muted small">{data.day.count} courses</span></div>
            <div className="row" style={{ alignItems: 'baseline' }}><span className="num" style={{ fontSize: 42 }}>{euros(data.day.total)}</span><span className="muted">/ {data.profile.goal} €</span></div>
            <div className="bar"><div style={{ width: `${pct}%` }} /></div>
            {!adding ? (
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn light grow" onClick={() => setAdding(true)}>+ Course</button>
                {data.day.count > 0 && <button className="btn grow" onClick={() => act({ action: 'undo' })}>Annuler</button>}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 6, marginTop: 10 }}>
                {[10, 15, 20, 25, 30, 40, 50, 70].map((v) => <button key={v} className="btn" onClick={() => { act({ action: 'ride', amount: v, from: 'car' }); setAdding(false); }}>{v} €</button>)}
              </div>
            )}
          </div>
          {pend.length > 0 ? (
            <div className="card hi">
              <div className="label" style={{ color: 'var(--accent)' }}>{pend.length} demande{pend.length > 1 ? 's' : ''} à accepter</div>
              <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>{short(pend[0].date)} · {pend[0].time} · {pend[0].name}</div>
              <div className="muted small">{pend[0].from} → {pend[0].to}</div>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn main grow" onClick={() => act({ action: 'accept', id: pend[0].id })}>Accepter</button>
                <button className="btn grow" onClick={() => act({ action: 'refuse', id: pend[0].id })}>Refuser</button>
              </div>
            </div>
          ) : (
            <div className="card">
              <div className="label">{active ? "Course en cours" : "Prochaine réservation"}</div>
              {next ? <>
                <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>{short(next.date)} · {next.time} · {next.name}{next.price ? ` · ${next.price} €` : ''}</div>
                <div className="muted small">{next.from} → {next.to}{next.flight ? ` · ${next.flight}` : ''}</div>
                <div className="row" style={{ marginTop: 10 }}>
                  {next.status === 'accepted' && <button className="btn main grow small" onClick={() => act({ action: 'enroute', id: next.id })}>Je pars</button>}
                  {next.status === 'enroute' && <button className="btn main grow small" onClick={() => act({ action: 'arrived', id: next.id })}>Arrivé</button>}
                  {next.status === 'arrived' && <button className="btn main grow small" onClick={() => act({ action: 'done', id: next.id })}>Terminée</button>}
                  {next.bon && <a className="btn grow small" href={`/bon?id=${next.id}`}>Bon {next.bon.num}</a>}
                </div>
              </> : <div className="muted" style={{ marginTop: 4 }}>Aucune pour l'instant.</div>}
            </div>
          )}
          <div className="card">
            <div className="label" style={{ color: 'var(--orange)' }}>Alertes de demande</div>
            <div className="muted small" style={{ marginTop: 4 }}>Trains, avions et fins d’événements : dans l’appli {BRAND} de l’autoradio.</div>
          </div>
          <div className="row" style={{ marginTop: 'auto' }}>
            <a className="btn main grow" href="/voiture/client" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>Mode client</a>
          </div>
        </aside>
      )}
    </div>
  );
}
