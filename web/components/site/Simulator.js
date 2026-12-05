'use client';
import { useState } from 'react';

const eur = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

function Field({ id, label, value, set, step, unit, min = 0, max }) {
  return (
    <label className="pm-sim-f" htmlFor={id}>
      <span>{label}</span>
      <div><input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={(e) => set(e.target.value)} /><em>{unit}</em></div>
    </label>
  );
}

export default function Simulator() {
  const [pickup, setPickup] = useState('5');
  const [perKm, setPerKm] = useState('1.80');
  const [minimum, setMinimum] = useState('15');
  const [km, setKm] = useState('12');
  const n = (v) => Math.max(0, parseFloat(String(v).replace(',', '.')) || 0);
  const base = n(pickup) + n(km) * n(perKm);
  const price = Math.max(base, n(minimum));
  const platform = price * 0.75;
  return (
    <div className="pm-sim">
      <div className="pm-sim-in">
        <Field id="s-pickup" label="Prise en charge" value={pickup} set={setPickup} step="0.5" unit="€" />
        <Field id="s-km" label="Prix au kilomètre" value={perKm} set={setPerKm} step="0.05" unit="€/km" />
        <Field id="s-min" label="Course minimum" value={minimum} set={setMinimum} step="1" unit="€" />
        <Field id="s-dist" label="Distance de la course" value={km} set={setKm} step="1" unit="km" />
      </div>
      <div className="pm-sim-out" aria-live="polite">
        <small>Prix affiché au client</small>
        <b>{eur(price)}</b>
        <p>{base < n(minimum) ? `Votre minimum s’applique (le calcul donne ${eur(base)}).` : `${eur(n(pickup))} + ${n(km)} km × ${eur(n(perKm))}`}</p>
        <div className="pm-sim-cmp">
          <div><span>Avec l’appli</span><strong>{eur(price)}</strong><i style={{ width: '100%' }} /></div>
          <div><span>Avec une commission de 25 %</span><strong>{eur(platform)}</strong><i className="g" style={{ width: '75%' }} /></div>
        </div>
      </div>
    </div>
  );
}
