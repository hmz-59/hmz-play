import { getJSON, setJSON } from './store';

// V1: one driver, set in the Vercel environment variables.
export function driver() {
  return {
    slug: (process.env.DRIVER_SLUG || 'hamza').toLowerCase(),
    name: process.env.DRIVER_NAME || 'Hamza',
    car: process.env.DRIVER_CAR || 'Toyota Prius',
    city: process.env.DRIVER_CITY || 'Lille',
    goal: Number(process.env.DRIVER_GOAL || 250),
    // legal mentions printed on invoices
    legalName: process.env.DRIVER_LEGAL_NAME || '[NOM ET PRÉNOM]',
    siret: process.env.DRIVER_SIRET || '[SIRET]',
    address: process.env.DRIVER_ADDRESS || '[ADRESSE]',
    vtcCard: process.env.DRIVER_VTC_CARD || '[N° CARTE VTC]',
    vatNote: process.env.DRIVER_VAT_NOTE || 'TVA non applicable, art. 293 B du CGI',
  };
}

// No PIN set on the server = driver space closed (never a default PIN in production).
export const pinSet = () => Boolean(process.env.DRIVER_PIN || process.env.NODE_ENV !== 'production');
export function pinOk(req) {
  const pin = process.env.DRIVER_PIN || (process.env.NODE_ENV !== 'production' ? '1234' : null);
  return Boolean(pin) && req.headers.get('x-hmz-pin') === pin;
}

export const today = () => new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }); // YYYY-MM-DD
const k = (slug, what) => `d:${slug}:${what}`;

export const getBookings = (slug) => getJSON(k(slug, 'bookings'), []);
export const saveBookings = (slug, list) => setJSON(k(slug, 'bookings'), list.slice(-500));
export const getDay = (slug, date = today()) => getJSON(k(slug, `day:${date}`), { rides: [] });
export const saveDay = (slug, day, date = today()) => setJSON(k(slug, `day:${date}`), day);
export const getInvoices = (slug) => getJSON(k(slug, 'invoices'), []);
export const saveInvoices = (slug, list) => setJSON(k(slug, 'invoices'), list);

export const id = () => Math.random().toString(36).slice(2, 10);

export function clean(s, max = 120) {
  return String(s ?? '').replace(/[<>]/g, '').trim().slice(0, max);
}
