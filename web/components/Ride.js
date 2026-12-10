'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

// Le suivi « premium » côté client : mini-carte où la voiture glisse jusqu'à vous, temps d'arrivée,
// plaque façon vraie plaque, repère couleur de la voiture, préférences de trajet et partage à un proche.

const T = 256;
const px = (lat, lon, z) => {
  const n = 2 ** z * T, s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};
export const distKm = (a, b) => {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
// En ville : trajet réel ≈ 1,35 × la ligne droite, à ≈ 27 km/h de moyenne.
export const etaMin = (km) => Math.max(1, Math.round(((km * 1.35) / 27) * 60));

function view(points, w, h) {
  for (let z = 17; z >= 10; z--) {
    const ps = points.map((p) => px(p.lat, p.lon, z));
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    if (Math.max(...xs) - Math.min(...xs) < w - 110 && Math.max(...ys) - Math.min(...ys) < h - 100) {
      return { z, cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
    }
  }
  const p = px(points[0].lat, points[0].lon, 10);
  return { z: 10, cx: p.x, cy: p.y };
}

export function MiniMap({ car, pickup, arrived = false, height = 230 }) {
  const box = useRef(null);
  const [w, setW] = useState(360);
  const [v, setV] = useState(null);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 360)); ro.observe(el); setW(el.clientWidth || 360);
    return () => ro.disconnect();
  }, []);
  const points = [car, pickup].filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon));
  // la carte ne bouge que si la voiture sort du cadre : sinon c'est la voiture qui glisse
  useEffect(() => {
    if (!points.length) return;
    if (v && v.w === w) {
      const out = points.some((p) => { const q = px(p.lat, p.lon, v.z); return Math.abs(q.x - v.cx) > w / 2 - 40 || Math.abs(q.y - v.cy) > height / 2 - 40; });
      if (!out) return;
    }
    setV({ ...view(points, w, height), w });
  }, [car?.lat, car?.lon, pickup?.lat, pickup?.lon, w]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!points.length) return null;
  const vv = v || { ...view(points, w, height), w };
  const ox = vv.cx - w / 2, oy = vv.cy - height / 2;
  const tiles = [];
  const n = 2 ** vv.z;
  for (let tx = Math.floor(ox / T); tx <= Math.floor((ox + w) / T); tx++) {
    for (let ty = Math.floor(oy / T); ty <= Math.floor((oy + height) / T); ty++) {
      if (ty < 0 || ty >= n) continue;
      const sub = 'abcd'[(tx + ty) & 3];
      tiles.push(<img key={`${tx}-${ty}`} alt="" draggable="false" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} src={`https://${sub}.basemaps.cartocdn.com/light_all/${vv.z}/${((tx % n) + n) % n}/${ty}@2x.png`} style={{ left: tx * T - ox, top: ty * T - oy }} />);
    }
  }
  const at = (p) => { const q = px(p.lat, p.lon, vv.z); return { x: q.x - ox, y: q.y - oy }; };
  const c = car && at(car), u = pickup && at(pickup);
  return (
    <div className="rd-map" ref={box} style={{ height }} role="img" aria-label={arrived ? 'Votre chauffeur est arrivé au point de prise en charge' : 'Position de votre chauffeur sur la carte'}>
      <div className="rd-tiles" aria-hidden="true">{tiles}</div>
      {c && u && !arrived && (
        <svg className="rd-line" width={w} height={height} aria-hidden="true">
          <line x1={c.x} y1={c.y} x2={u.x} y2={u.y} />
        </svg>
      )}
      {u && <div className="rd-me" style={{ left: u.x, top: u.y }} aria-hidden="true"><span>Vous</span></div>}
      {c && <div className={`rd-car${arrived ? ' here' : ''}`} style={{ left: c.x, top: c.y }} aria-hidden="true"><i /></div>}
      <small className="rd-attr">© OpenStreetMap © CARTO</small>
    </div>
  );
}

const COLORS = { noir: '#15171a', noire: '#15171a', black: '#15171a', blanc: '#f4f4f2', blanche: '#f4f4f2', white: '#f4f4f2', gris: '#8a8f96', grise: '#8a8f96', grey: '#8a8f96', gray: '#8a8f96', argent: '#c4c8cc', silver: '#c4c8cc', bleu: '#1f4e8c', bleue: '#1f4e8c', blue: '#1f4e8c', rouge: '#a3201d', red: '#a3201d', vert: '#2f5d3a', verte: '#2f5d3a', green: '#2f5d3a', beige: '#d6c6a5', marron: '#5a3d2b', brown: '#5a3d2b', bordeaux: '#5c1424' };
const swatch = (c) => COLORS[(c || '').toLowerCase().split(/\s+/)[0]] || null;

// Plaque d'immatriculation française : bande bleue « F », caractères noirs sur fond blanc.
export function Plate({ plate }) {
  if (!plate) return null;
  return <span className="rd-plate" aria-label={`Plaque ${plate}`}><i aria-hidden="true">F</i>{plate}</span>;
}

// Ce que le client voit pour reconnaître la voiture.
export function CarSpot({ d, plate, arrived }) {
  if (!d) return null;
  const sw = swatch(d.color);
  return (
    <div className={`rd-spot${arrived ? ' on' : ''}`}>
      <div className="rd-spot-car">
        {sw && <span className="rd-swatch" style={{ background: sw }} aria-hidden="true" />}
        <div style={{ minWidth: 0 }}>
          <small>{arrived ? 'Repérez votre voiture' : 'Votre voiture'}</small>
          <b>{[d.car, d.color && d.color.toLowerCase()].filter(Boolean).join(' ') || 'Voiture du chauffeur'}</b>
        </div>
      </div>
      <Plate plate={plate} />
    </div>
  );
}

// Bloc d'approche : temps estimé, distance, carte.
export function Approach({ s, d }) {
  const live = s.status === 'enroute' && s.pos;
  const arrived = s.status === 'arrived';
  const km = live && s.pickup ? distKm(s.pos, s.pickup) : null;
  const near = km !== null && km < 0.25;
  return (
    <section className="rd-approach">
      {(live || arrived) && (
        <div className="rd-eta" aria-live="polite">
          {arrived ? <><b>Il est là</b><span>{d?.name || 'Votre chauffeur'} vous attend au point de prise en charge.</span></>
            : near ? <><b>Il arrive</b><span>Quelques secondes, préparez-vous.</span></>
              : km !== null ? <><b>{etaMin(km)} min</b><span>environ, à {km < 1 ? `${Math.round(km * 1000 / 50) * 50} m` : `${km.toFixed(1).replace('.', ',')} km`} de vous</span></>
                : <><b>En route</b><span>{d?.name || 'Votre chauffeur'} vient vers vous.</span></>}
        </div>
      )}
      {(live || (arrived && s.pickup)) && <MiniMap car={live ? s.pos : s.pickup} pickup={s.pickup} arrived={arrived} />}
      <CarSpot d={d} plate={s.plate} arrived={arrived} />
    </section>
  );
}

// Préférences de trajet : envoyées une fois au chauffeur, en un geste.
const PREFS = [
  ['calme', 'Trajet calme', 'Pour ce trajet, je préfère le calme, merci.'],
  ['parler', 'Discussion volontiers', 'Je discute volontiers pendant le trajet.'],
  ['frais', 'Plutôt frais', 'Je préfère une température plutôt fraîche.'],
  ['chaud', 'Plutôt chaud', 'Je préfère une température plutôt chaude.'],
  ['musique', 'Musique douce', 'Une musique douce me convient très bien.'],
  ['silence', 'Sans musique', 'Je préfère sans musique, merci.'],
  ['bagages', 'J’ai des bagages', 'J’ai des bagages, merci de prévoir le coffre.'],
];
const PAIRS = { calme: 'parler', parler: 'calme', frais: 'chaud', chaud: 'frais', musique: 'silence', silence: 'musique' };
export function RidePrefs({ id, name, onSend }) {
  const key = `hmz-prefs-${id}`;
  const [on, setOn] = useState([]);
  const [busy, setBusy] = useState('');
  useEffect(() => { try { setOn(JSON.parse(localStorage.getItem(key) || '[]')); } catch { /* rien */ } }, [key]);
  const pick = async (k, text) => {
    if (on.includes(k) || busy) return;
    setBusy(k);
    const ok = await onSend(text, true);
    setBusy('');
    if (!ok) return;
    const n = [...on.filter((x) => x !== PAIRS[k]), k];
    setOn(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* rien */ }
  };
  return (
    <section className="pp-card">
      <div className="pp-card-h"><b>Votre trajet, à votre façon</b></div>
      <p className="pp-note" style={{ marginTop: -6 }}>Un geste, et {name || 'votre chauffeur'} le sait avant de vous prendre.</p>
      <div className="rd-prefs">
        {PREFS.map(([k, l, text]) => (
          <button key={k} type="button" aria-pressed={on.includes(k)} disabled={Boolean(busy)} onClick={() => pick(k, text)}>{l}</button>
        ))}
      </div>
    </section>
  );
}

// Partager le suivi à un proche (sécurité, retrouvailles à l'arrivée).
export function ShareTrip({ id }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = `${location.origin}/suivi/${id}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Mon trajet en direct', text: 'Suivez mon trajet en direct :', url });
      else { await navigator.clipboard.writeText(url); setDone(true); }
    } catch { /* annulé */ }
  };
  return (
    <button type="button" className="rd-share" onClick={share}>
      <b>Partager mon trajet</b>
      <span>{done ? 'Lien copié : envoyez-le à un proche.' : 'Un proche suit votre arrivée en direct.'}</span>
    </button>
  );
}

// Salutation selon l'heure, à Paris.
export function greet(first) {
  const h = Number(new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }));
  const g = h >= 18 || h < 5 ? 'Bonsoir' : 'Bonjour';
  return first ? `${g} ${first}` : g;
}
