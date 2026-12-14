// Adresses et itinéraires : Géoplateforme de l'IGN (gratuite, sans clé), repli sur OSRM.
const GEO = 'https://data.geopf.fr/geocodage/search';
const IGN_ROUTE = 'https://data.geopf.fr/navigation/itineraire';

// Gares, aéroports, hôpitaux… : l'index « adresses » les confond avec des rues (« Gare Lille Flandres » → square de Flandre),
// on cherche donc d'abord dans les lieux (index poi), puis dans les adresses.
const POI = /\b(gare|a[ée]roport|airport|station|stade|chu|h[ôo]pital|clinique|h[ôo]tel|z[ée]nith|mus[ée]e|universit[ée]|campus|parc|centre commercial)\b/i;
// distance à vol d'oiseau, en km
export function crowKm(a, b) {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
async function ign(text, index, near) {
  const cp = String(text).match(/\b\d{5}\b/)?.[0];
  const bias = near ? `&lat=${near.lat}&lon=${near.lon}` : '';
  const url = (withCp) => `${GEO}?q=${encodeURIComponent(text)}&limit=5${index ? `&index=${index}` : ''}${bias}${withCp && cp && index !== 'poi' ? `&postcode=${cp}` : ''}`;
  let r = await fetch(url(true), { next: { revalidate: 86400 } }).then((x) => x.json()).catch(() => null);
  if (!r?.features?.length && cp) r = await fetch(url(false), { next: { revalidate: 86400 } }).then((x) => x.json()).catch(() => null);
  const list = (r?.features || []).map((f) => ({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], label: f.properties.label || text, score: f.properties.score || 0, cp: f.properties.postcode }));
  if (!list.length) return null;
  // un code postal écrit par le client prime ; sinon, à score proche, le résultat le plus près de la zone du chauffeur
  const withCp = cp ? list.filter((x) => x.cp === cp) : [];
  const pool = withCp.length ? withCp : list;
  const best = pool[0].score;
  const close = pool.filter((x) => x.score >= best - 0.15);
  if (near) close.sort((x, y) => crowKm(x, near) - crowKm(y, near));
  return close[0];
}
// near : point de repère (ville du chauffeur), pour départager les homonymes (« Mairie », « Gare »…)
const BE = /bruxelles|brussel|zaventem|charleroi|belgique|belgium|tournai|mouscron|courtrai|kortrijk|gand\b|gent\b|anvers|antwerp|li[eè]ge|namur|ypres|ieper|ostende|oostende|bruges|brugge|\bmons(?![- ]en)\b/i;
async function photon(text, near) {
  const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=1&lang=fr${near ? `&lat=${near.lat}&lon=${near.lon}` : ''}`, { next: { revalidate: 86400 } }).then((x) => x.json()).catch(() => null);
  const f = r?.features?.[0];
  return f ? { lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], label: f.properties.name || text, score: 1 } : null;
}
export async function geocode(text, near) {
  // Belgique (Zaventem, Charleroi, Bruxelles…) : la base IGN ne couvre que la France
  if (BE.test(text) && !/\bmons[- ]en[- ]bar/i.test(text)) { const b = await photon(text, near); if (b) return b; }
  if (POI.test(text)) { const p = await ign(text, 'poi', near); if (p && (!near || crowKm(p, near) < 300)) return p; }
  const g = await ign(text, null, near);
  if (g && g.score >= 0.45) return g;
  return (await photon(text, near)) || g;
}

// stops : arrêts intermédiaires, dans l'ordre
export async function route(a, b, stops = []) {
  const via = stops.length ? `&intermediates=${stops.map((x) => `${x.lon},${x.lat}`).join('|')}` : '';
  const q = `resource=bdtopo-osrm&start=${a.lon},${a.lat}&end=${b.lon},${b.lat}${via}&profile=car&optimization=fastest&distanceUnit=kilometer&timeUnit=minute&getSteps=false&geometryFormat=polyline`;
  const r = await fetch(`${IGN_ROUTE}?${q}`, { next: { revalidate: 3600 } }).then((x) => x.json()).catch(() => null);
  if (r && Number.isFinite(r.distance)) return { km: Math.round(r.distance * 10) / 10, min: Math.max(1, Math.round(r.duration)) };
  const o = await fetch(`https://router.project-osrm.org/route/v1/driving/${[a, ...stops, b].map((x) => `${x.lon},${x.lat}`).join(';')}?overview=false`).then((x) => x.json()).catch(() => null);
  const rt = o?.routes?.[0];
  return rt ? { km: Math.round(rt.distance / 100) / 10, min: Math.max(1, Math.round(rt.duration / 60)) } : null;
}

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const words = (s) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2);

// forfait du chauffeur qui correspond au trajet (« Lille → Lesquin » : un mot de chaque côté)
export function matchFixed(fixed, from, to) {
  for (const f of fixed || []) {
    const [a, b] = String(f.label).split(/→|->|>/).map((x) => x.trim());
    if (!a || !b) continue;
    const ok = (side, txt) => words(side).some((w) => norm(txt).includes(w));
    if ((ok(a, from) && ok(b, to)) || (ok(a, to) && ok(b, from))) return f;
  }
  return null;
}

// Prix estimé : forfait, sinon prise en charge + km × prix au km (+ majorations), jamais sous le minimum, arrondi à l'euro.
export function estimate(rates, fixed, { km, from, to, pickupAt }) {
  const f = matchFixed(fixed, from, to);
  if (f) return { price: Math.round(Number(f.price)), detail: { fixed: f.label, km } };
  const pickup = Number(rates?.pickup ?? 0), perKm = Number(rates?.per_km ?? rates?.perKm ?? 1.5), minimum = Number(rates?.minimum ?? 12);
  let base = pickup + km * perKm;
  const s = rates?.surcharges || {};
  const extras = [];
  if (pickupAt) {
    const d = new Date(pickupAt);
    const hm = d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
    const day = d.toLocaleDateString('en-US', { timeZone: 'Europe/Paris', weekday: 'short' });
    const n = s.night;
    if (n?.pct && n.from && n.to && (n.from > n.to ? hm >= n.from || hm < n.to : hm >= n.from && hm < n.to)) { extras.push({ label: 'Nuit', pct: n.pct }); }
    if (s.sunday_pct && day === 'Sun') extras.push({ label: 'Dimanche', pct: s.sunday_pct });
  }
  base *= 1 + extras.reduce((a, e) => a + Number(e.pct) / 100, 0);
  const booking = s.taxi ? Number(s.booking || 0) : 0; // taxi : supplément réservation du tarif préfectoral
  const price = Math.round(Math.max(minimum, base) + booking);
  return { price, detail: { pickup, perKm, km, minimum, extras, booking, taxi: Boolean(s.taxi), applied: base < minimum ? 'minimum' : 'km' } };
}

// rentabilité pour le chauffeur
export function profit({ price, km, min, approachKm = 0, approachMin = 0 }, r) {
  const cpk = Number(r?.costPerKm ?? r?.cost_per_km ?? 0.15), target = Number(r?.targetHourly ?? r?.target_hourly ?? 30), ret = Boolean(r?.countReturn ?? r?.count_return);
  const tKm = km + approachKm + (ret ? km : 0), tMin = Math.max(1, min + approachMin + (ret ? min : 0));
  const costs = Math.round(tKm * cpk * 100) / 100, net = Math.round((price - costs) * 100) / 100, hourly = Math.round((net / tMin) * 60);
  return { km: Math.round(tKm * 10) / 10, minutes: tMin, costs, net, hourly, target, verdict: hourly >= target ? 'rentable' : hourly >= 0.7 * target ? 'moyen' : 'peu_rentable' };
}
