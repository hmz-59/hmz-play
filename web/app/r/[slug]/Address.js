'use client';
import { useEffect, useRef, useState } from 'react';
import '../../client-ui.css';

// Champ d'adresse avec suggestions (Géoplateforme IGN : adresses, gares, aéroports, hôtels…)
const BE = /bruxelles|brussel|zaventem|charleroi|belgique|belgium|tournai|mouscron|courtrai|kortrijk|gand\b|gent\b|anvers|antwerp|li[eè]ge|namur|ypres|ieper|ostende|oostende|bruges|brugge|\bmons(?![- ]en)\b/i;

export default function Address({ label, value, placeholder, onChange, required }) {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const t = useRef(null);
  useEffect(() => () => clearTimeout(t.current), []);
  const type = (v) => {
    onChange({ text: v, lat: null, lon: null });
    clearTimeout(t.current);
    if (v.trim().length < 3) { setList([]); return; }
    t.current = setTimeout(async () => {
      // France : base officielle IGN ; Belgique et ailleurs (Zaventem, Charleroi, Bruxelles…) : OpenStreetMap
      const be = BE.test(v);
      const [r, o] = await Promise.all([
        be ? null : fetch(`https://data.geopf.fr/geocodage/completion?text=${encodeURIComponent(v)}&maximumResponses=5`).then((x) => x.json()).catch(() => null),
        fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(v)}&limit=4&lat=50.63&lon=3.06&lang=fr`).then((x) => x.json()).catch(() => null),
      ]);
      const fr = (r?.results || []).map((x) => ({ text: x.fulltext, lat: x.y, lon: x.x }));
      const osm = (o?.features || []).filter((f) => be || f.properties.countrycode !== 'FR').map((f) => {
        const p = f.properties; const where = [p.postcode, p.city].filter(Boolean).join(' ');
        return { text: [p.name || [p.housenumber, p.street].filter(Boolean).join(' '), where, p.countrycode && p.countrycode !== 'FR' ? p.country : ''].filter(Boolean).join(', '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
      });
      setList([...(be ? osm : fr), ...(be ? [] : osm.slice(0, 2))].slice(0, 6));
      setOpen(true);
    }, 250);
  };
  return (
    <label className="field" style={{ position: 'relative' }}>
      {label}
      <input required={required} value={value} placeholder={placeholder} autoComplete="off" onChange={(e) => type(e.target.value)} onFocus={() => list.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && list.length > 0 && (
        <div className="cu-suggest" role="listbox">
          {list.map((x) => (
            <button type="button" role="option" aria-selected="false" key={x.text} onMouseDown={(e) => { e.preventDefault(); onChange(x); setOpen(false); }}>
              {x.text}
            </button>
          ))}
        </div>
      )}
    </label>
  );
}
