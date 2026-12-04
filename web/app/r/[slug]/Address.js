'use client';
import { useEffect, useRef, useState } from 'react';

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
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20, background: '#fff', border: '1px solid #c9d1db', borderRadius: 14, marginTop: 4, overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,.12)' }}>
          {list.map((x) => (
            <button type="button" key={x.text} onMouseDown={(e) => { e.preventDefault(); onChange(x); setOpen(false); }}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px', border: 'none', borderBottom: '1px solid #eef2f6', background: '#fff', color: '#07090b', fontSize: 15, minHeight: 44 }}>
              {x.text}
            </button>
          ))}
        </div>
      )}
    </label>
  );
}
