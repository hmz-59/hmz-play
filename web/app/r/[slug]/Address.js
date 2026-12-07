'use client';
import { useEffect, useRef, useState } from 'react';
import '../../client-ui.css';

// Champ d'adresse avec suggestions (Géoplateforme IGN : adresses, gares, aéroports, hôtels…)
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
      const r = await fetch(`https://data.geopf.fr/geocodage/completion?text=${encodeURIComponent(v)}&maximumResponses=5`).then((x) => x.json()).catch(() => null);
      setList((r?.results || []).map((x) => ({ text: x.fulltext, lat: x.y, lon: x.x })));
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
