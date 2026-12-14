import { clean, num, parisToISO } from './db';
import { geocode, route, estimate, crowKm } from './route';

export async function quote(d, b) {
  const from = clean(b.from, 200), to = clean(b.to, 200);
  if (!from || !to) return null;
  // repère : la ville du chauffeur (Lille par défaut), pour ne jamais confondre deux lieux du même nom
  const near = (await geocode(d.public?.city || d.member?.city || 'Lille').catch(() => null)) || { lat: 50.6292, lon: 3.0573 };
  const [gA, gB] = await Promise.all([geocode(from, near), geocode(to, near)]);
  // la position choisie dans les suggestions est gardée si elle correspond à l'adresse écrite (moins de 25 km d'écart)
  const pick = (lat, lon, g) => {
    const c = lat ? { lat: num(lat), lon: num(lon) } : null;
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lon) && (!g || crowKm(c, g) < 25)) return c;
    return g || c;
  };
  const A = pick(b.fromLat, b.fromLon, gA), B = pick(b.toLat, b.toLon, gB);
  if (!A || !B) return null;
  // arrêts intermédiaires (3 au plus), dans l'ordre : le prix suit le trajet réel
  const raw = (Array.isArray(b.stops) ? b.stops : []).slice(0, 3).map((x) => ({ text: clean(x?.text, 200), lat: x?.lat, lon: x?.lon })).filter((x) => x.text);
  const stops = (await Promise.all(raw.map(async (x) => { const g = await geocode(x.text, near); const p = pick(x.lat, x.lon, g); return p ? { text: x.text, lat: p.lat, lon: p.lon } : null; }))).filter(Boolean);
  const r = await route(A, B, stops);
  if (!r) return null;
  const pickupAt = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') && /^\d{2}:\d{2}$/.test(b.time || '') ? parisToISO(b.date, b.time) : null;
  const e = estimate(d.rates, stops.length ? [] : d.public.rates.fixed, { km: r.km, from, to, pickupAt });
  // remise « appli » : réservation faite depuis l'appli client installée (réglée par le chauffeur, 10 % par défaut)
  const pct = Number(d.public.appPct) || 0;
  const app = b.app === true && pct > 0;
  const price = app ? Math.max(1, Math.round(e.price * (1 - pct / 100))) : e.price;
  const far = r.km > 250;
  return { far, km: r.km, min: r.min, price, full: e.price, appPct: pct, app, detail: { ...e.detail, ...(app ? { app: pct } : {}), ...(stops.length ? { stops: stops.length } : {}) }, from: A, to: B, stops };
}
