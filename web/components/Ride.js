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
  for (let z = 16; z >= 10; z--) {
    const ps = points.map((p) => px(p.lat, p.lon, z));
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
    if (Math.max(...xs) - Math.min(...xs) < w - 110 && Math.max(...ys) - Math.min(...ys) < h - 100) {
      return { z, cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
    }
  }
  const p = px(points[0].lat, points[0].lon, 10);
  return { z: 10, cx: p.x, cy: p.y };
}

export function MiniMap({ car, pickup, arrived = false, height = 230, lang = 'fr' }) {
  const en = lang === 'en';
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
      tiles.push(<img key={`${tx}-${ty}`} alt="" draggable="false" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} src={`https://tile.openstreetmap.org/${vv.z}/${((tx % n) + n) % n}/${ty}.png`} style={{ left: tx * T - ox, top: ty * T - oy }} />);
    }
  }
  const at = (p) => { const q = px(p.lat, p.lon, vv.z); return { x: q.x - ox, y: q.y - oy }; };
  const c = car && at(car), u = pickup && at(pickup);
  return (
    <div className="rd-map" ref={box} style={{ height }} role="img" aria-label={en ? (arrived ? 'Your driver is at the pick-up point' : 'Your driver’s position on the map') : (arrived ? 'Votre chauffeur est arrivé au point de prise en charge' : 'Position de votre chauffeur sur la carte')}>
      <div className="rd-tiles" aria-hidden="true">{tiles}</div>
      {c && u && !arrived && (
        <svg className="rd-line" width={w} height={height} aria-hidden="true">
          <line x1={c.x} y1={c.y} x2={u.x} y2={u.y} />
        </svg>
      )}
      {u && <div className="rd-me" style={{ left: u.x, top: u.y }} aria-hidden="true"><span>{en ? 'You' : 'Vous'}</span></div>}
      {c && <div className={`rd-car${arrived ? ' here' : ''}`} style={{ left: c.x, top: c.y }} aria-hidden="true"><i /></div>}
      <a className="rd-attr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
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
export function CarSpot({ d, plate, arrived, lang = 'fr' }) {
  const en = lang === 'en';
  if (!d) return null;
  const sw = swatch(d.color);
  return (
    <div className={`rd-spot${arrived ? ' on' : ''}`}>
      <div className="rd-spot-car">
        {sw && <span className="rd-swatch" style={{ background: sw }} aria-hidden="true" />}
        <div style={{ minWidth: 0 }}>
          <small>{arrived ? (en ? 'Spot your car' : 'Repérez votre voiture') : (en ? 'Your car' : 'Votre voiture')}</small>
          <b>{[d.car, d.color && d.color.toLowerCase()].filter(Boolean).join(' ') || (en ? 'Driver’s car' : 'Voiture du chauffeur')}</b>
        </div>
      </div>
      <Plate plate={plate} />
    </div>
  );
}

// Bloc d'approche : temps estimé, distance, carte.
export function Approach({ s, d, lang = 'fr' }) {
  const en = lang === 'en';
  const who = d?.name || (en ? 'Your driver' : 'Votre chauffeur');
  const live = s.status === 'enroute' && s.pos;
  const arrived = s.status === 'arrived';
  const km = live && s.pickup ? distKm(s.pos, s.pickup) : null;
  const near = km !== null && km < 0.25;
  return (
    <section className="rd-approach">
      {(live || arrived) && (
        <div className="rd-eta" aria-live="polite">
          {arrived ? <><b>{en ? 'Here' : 'Il est là'}</b><span>{en ? `${who} is waiting at the pick-up point.` : `${who} vous attend au point de prise en charge.`}</span></>
            : near ? <><b>{en ? 'Arriving' : 'Il arrive'}</b><span>{en ? 'A few seconds, get ready.' : 'Quelques secondes, préparez-vous.'}</span></>
              : km !== null ? <><b>{etaMin(km)} min</b><span>{en ? `approx., ${km < 1 ? `${Math.round(km * 1000 / 50) * 50} m` : `${km.toFixed(1)} km`} away` : `environ, à ${km < 1 ? `${Math.round(km * 1000 / 50) * 50} m` : `${km.toFixed(1).replace('.', ',')} km`} de vous`}</span></>
                : <><b>{en ? 'On the way' : 'En route'}</b><span>{en ? `${who} is coming to you.` : `${who} vient vers vous.`}</span></>}
        </div>
      )}
      {(live || (arrived && s.pickup)) && <MiniMap car={live ? s.pos : s.pickup} pickup={s.pickup} arrived={arrived} lang={lang} />}
      <CarSpot d={d} plate={s.plate} arrived={arrived} lang={lang} />
    </section>
  );
}

// Préférences de trajet : envoyées une fois au chauffeur, en un geste.
export const PREFS = [
  ['calme', ['Trajet calme', 'Quiet ride'], 'Pour ce trajet, je préfère le calme, merci.'],
  ['parler', ['Discussion volontiers', 'Happy to chat'], 'Je discute volontiers pendant le trajet.'],
  ['frais', ['Plutôt frais', 'Cooler'], 'Je préfère une température plutôt fraîche.'],
  ['chaud', ['Plutôt chaud', 'Warmer'], 'Je préfère une température plutôt chaude.'],
  ['musique', ['Musique douce', 'Soft music'], 'Une musique douce me convient très bien.'],
  ['silence', ['Sans musique', 'No music'], 'Je préfère sans musique, merci.'],
  ['bagages', ['J’ai des bagages', 'I have luggage'], 'J’ai des bagages, merci de prévoir le coffre.'],
];
export const PAIRS = { calme: 'parler', parler: 'calme', frais: 'chaud', chaud: 'frais', musique: 'silence', silence: 'musique' };
export function RidePrefs({ id, name, onSend, lang = 'fr' }) {
  const en = lang === 'en';
  const key = `hmz-prefs-${id}`;
  const [on, setOn] = useState([]);
  const [busy, setBusy] = useState('');
  // les préférences du compte client ont déjà été transmises avec la réservation : affichées comme choisies
  useEffect(() => { try { const mine = JSON.parse(localStorage.getItem('hmz-me') || '{}').prefs || []; setOn([...new Set([...mine, ...JSON.parse(localStorage.getItem(key) || '[]')])]); } catch { /* rien */ } }, [key]);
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
      <div className="pp-card-h"><b>{en ? 'Your ride, your way' : 'Votre trajet, à votre façon'}</b></div>
      <p className="pp-note" style={{ marginTop: -6 }}>{en ? `One tap, and ${name || 'your driver'} knows before picking you up.` : `Un geste, et ${name || 'votre chauffeur'} le sait avant de vous prendre.`}</p>
      <div className="rd-prefs">
        {PREFS.map(([k, l, text]) => (
          <button key={k} type="button" aria-pressed={on.includes(k)} disabled={Boolean(busy)} onClick={() => pick(k, text)}>{l[en ? 1 : 0]}</button>
        ))}
      </div>
    </section>
  );
}

// Partager le suivi à un proche (sécurité, retrouvailles à l'arrivée).
export function ShareTrip({ id, lang = 'fr' }) {
  const en = lang === 'en';
  const [done, setDone] = useState(false);
  const share = async () => {
    try {
      const r = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ booking: id }) });
      const { url } = await r.json();
      if (!url) return;
      if (navigator.share) await navigator.share({ title: en ? 'My ride, live' : 'Mon trajet en direct', text: en ? 'Follow my ride live:' : 'Suivez mon trajet en direct :', url });
      else { await navigator.clipboard.writeText(url); setDone(true); }
    } catch { /* annulé */ }
  };
  return (
    <button type="button" className="rd-share" onClick={share}>
      <b>{en ? 'Share my ride' : 'Partager mon trajet'}</b>
      <span>{done ? (en ? 'Link copied: send it to someone close.' : 'Lien copié : envoyez-le à un proche.') : (en ? 'Someone close follows your arrival live.' : 'Un proche suit votre arrivée en direct.')}</span>
    </button>
  );
}

// Salutation selon l'heure, à Paris.
export function greet(first) {
  const h = Number(new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }));
  const g = h >= 18 || h < 5 ? 'Bonsoir' : 'Bonjour';
  return first ? `${g} ${first}` : g;
}
