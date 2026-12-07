'use client';
import { useEffect, useState } from 'react';
import { safeImg } from './brandStyle';
import '../app/particulier.css';

// Le carnet d'adresses : les meilleurs établissements partenaires, avec leur photo, et une voiture pour y aller.
export default function AddressBook({ driver }) {
  const [places, setPlaces] = useState(null);
  useEffect(() => { fetch('/api/adresses?all=1').then((r) => r.json()).then((j) => setPlaces(j.places || [])).catch(() => setPlaces([])); }, []);
  if (!places?.length) return null;
  const hit = (p) => fetch('/api/adresses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }), keepalive: true }).catch(() => {});
  const maps = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name} ${p.address}`)}`;
  return (
    <section className="ab" aria-label="Le carnet d’adresses">
      <div className="ab-head">
        <h2 className="pp-h2" style={{ margin: 0 }}>Le carnet d’adresses</h2>
        <p>Les adresses que nos chauffeurs recommandent, et une voiture pour y aller.</p>
      </div>
      <div className="ab-rail">
        {places.map((p) => {
          const cover = safeImg(p.cover); const logo = safeImg(p.logo);
          return (
            <article key={p.id} className="ab-card">
              <div className={`ab-photo${cover ? '' : ' plain'}`} style={cover ? { backgroundImage: `url("${cover}")` } : { background: p.color || '#1f3a33' }}>
                {!cover && <span className="ab-initial" aria-hidden="true">{p.name[0]}</span>}
                <span className="ab-kind">{p.kind}</span>
                {logo && <span className="ab-logo"><img src={logo} alt="" /></span>}
              </div>
              <div className="ab-body">
                <b className="ab-name">{p.name}</b>
                {p.blurb && <p className="ab-blurb">{p.blurb}</p>}
                <small className="ab-addr">{p.address}</small>
                <div className="ab-actions">
                  {driver
                    ? <a className="cu-btn brand sm" href={`/r/${driver}?to=${encodeURIComponent(p.address)}&src=carnet`} onClick={() => hit(p)}>Y aller en voiture</a>
                    : null}
                  <a className="cu-btn quiet sm" href={maps(p)} target="_blank" rel="noopener" onClick={() => hit(p)}>Itinéraire</a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
