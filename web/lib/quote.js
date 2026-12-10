import { clean, num, parisToISO } from './db';
import { geocode, route, estimate } from './route';

export async function quote(d, b) {
  const from = clean(b.from, 200), to = clean(b.to, 200);
  if (!from || !to) return null;
  const A = b.fromLat ? { lat: num(b.fromLat), lon: num(b.fromLon) } : await geocode(from);
  const B = b.toLat ? { lat: num(b.toLat), lon: num(b.toLon) } : await geocode(to);
  if (!A || !B) return null;
  const r = await route(A, B);
  if (!r) return null;
  const pickupAt = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') && /^\d{2}:\d{2}$/.test(b.time || '') ? parisToISO(b.date, b.time) : null;
  const e = estimate(d.rates, d.public.rates.fixed, { km: r.km, from, to, pickupAt });
  // remise « appli » : réservation faite depuis l'appli client installée (réglée par le chauffeur, 10 % par défaut)
  const pct = Number(d.public.appPct) || 0;
  const app = b.app === true && pct > 0;
  const price = app ? Math.max(1, Math.round(e.price * (1 - pct / 100))) : e.price;
  return { km: r.km, min: r.min, price, full: e.price, appPct: pct, app, detail: app ? { ...e.detail, app: pct } : e.detail, from: A, to: B };
}
