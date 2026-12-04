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
  return { km: r.km, min: r.min, price: e.price, detail: e.detail, from: A, to: B };
}
