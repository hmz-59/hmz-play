'use client';
// Données de l'appli client, gardées sur le téléphone du client (aucun compte à créer).
// hmz-me : coordonnées, adresses enregistrées, préférences de trajet. hmz-mine : chauffeurs et courses.
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein ou privé */ } };

export const getMe = () => ({ name: '', phone: '', email: '', places: [], prefs: [], ...read('hmz-me', {}) });
export const saveMe = (me) => write('hmz-me', me);
export const getMine = () => ({ drivers: [], bookings: [], ...read('hmz-mine', {}) });
export const saveMine = (m) => write('hmz-mine', m);

// Adresses enregistrées : Maison et Travail toujours proposées, puis les autres.
export const PLACE_KINDS = [['home', 'Maison'], ['work', 'Travail']];
export const placeLabel = (p) => p.label || PLACE_KINDS.find((k) => k[0] === p.kind)?.[1] || 'Adresse';

// Trajets les plus fréquents (même départ et arrivée), du plus fréquent au moins fréquent.
export function topRoutes(bookings, n = 3) {
  const c = {};
  for (const b of bookings) {
    if (!b.from || !b.to || ['refused', 'cancelled'].includes(b.status)) continue;
    const k = `${b.slug}|${b.from}|${b.to}`;
    (c[k] ||= { slug: b.slug, from: b.from, to: b.to, time: b.time, driver: b.driver, count: 0 }).count += 1;
  }
  // une seule puce par destination (la plus fréquente)
  return Object.values(c).sort((a, b) => b.count - a.count).filter((r, i, all) => all.findIndex((x) => x.to === r.to) === i).slice(0, n);
}

// Lien de réservation pré-rempli chez un chauffeur.
export const bookUrl = (slug, { from = '', to = '', time = '' } = {}) => {
  const q = new URLSearchParams({ src: 'client' });
  if (from) q.set('from', from); if (to) q.set('to', to); if (time) q.set('time', time);
  return `/r/${slug}?${q}`;
};
const short = (s) => String(s || '').split(',')[0];
export { short };

// « 2026-12-13 23:30 » -> « dim. 13 déc., 23:30 » (les anciennes courses gardent leur libellé)
export const fmtWhen = (w) => {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(String(w || ''));
  if (!m) return w || '';
  const d = new Date(`${m[1]}T12:00:00`);
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}, ${m[2]}`;
};
