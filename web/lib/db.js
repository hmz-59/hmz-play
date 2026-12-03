import crypto from 'crypto';
import { getJSON, setJSON, persistent } from './store';

// ---------- helpers ----------
export const today = () => new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }); // YYYY-MM-DD
export const nowIso = () => new Date().toISOString();
export const rid = (n = 8) => crypto.randomBytes(n).toString('hex').slice(0, n);
export function clean(s, max = 120) { return String(s ?? '').replace(/[<>]/g, '').trim().slice(0, max); }
export const num = (v, def = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : def; };

function slugify(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'chauffeur';
}

// ---------- passwords & sessions ----------
const SECRET = process.env.AUTH_SECRET || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || 'hmz-dev-secret';

export function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(pw, salt, 32).toString('hex') };
}
export function checkPassword(pw, user) {
  const { hash } = hashPassword(pw, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'));
}
export function signSession(id, days = 60) {
  const exp = Date.now() + days * 864e5;
  const body = `${id}.${exp}`;
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('hex').slice(0, 32);
  return `${body}.${sig}`;
}
export function readSession(token) {
  const [id, exp, sig] = String(token || '').split('.');
  if (!id || !exp || !sig || Number(exp) < Date.now()) return null;
  const good = crypto.createHmac('sha256', SECRET).update(`${id}.${exp}`).digest('hex').slice(0, 32);
  return good === sig ? id : null;
}

// ---------- drivers ----------
export const emptyProfile = () => ({
  firstName: '', lastName: '', phone: '', email: '',
  company: { name: '', status: 'micro', siret: '', address: '', vat: 'franchise', vatNumber: '' },
  vtcCard: '', evtc: '', insurance: '',
  vehicles: [], // { id, brand, model, plate, color, seats, energy }
  rates: { pickup: 8, perKm: 1.8, minimum: 15, fixed: [] }, // fixed: { label, price }
  goal: 250, googleReview: '', wifiName: '', wifiCode: '', city: '',
});

export const getDriver = (id) => getJSON(`drv:${id}`, null);
export const saveDriver = (d) => setJSON(`drv:${d.id}`, d);
export const driverBySlug = async (slug) => { const id = await getJSON(`slug:${clean(slug, 40).toLowerCase()}`, null); return id ? getDriver(id) : null; };
export const driverByCarKey = async (key) => { const id = await getJSON(`carkey:${clean(key, 40).toUpperCase()}`, null); return id ? getDriver(id) : null; };

// In production, accounts need the database (Upstash Redis on Vercel): never keep them in memory.
function needDb() {
  if (process.env.NODE_ENV === 'production' && !persistent && !process.env.HMZ_ALLOW_MEMORY) {
    throw new Error('Base de données absente : ajoute Upstash Redis au projet Vercel, puis redéploie.');
  }
}

export async function createDriver({ email, password, firstName, lastName, phone }) {
  needDb();
  const mail = clean(email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) throw new Error('Adresse e-mail invalide');
  if (String(password || '').length < 8) throw new Error('Mot de passe : 8 caractères minimum');
  if (await getJSON(`user:${mail}`, null)) throw new Error('Un compte existe déjà avec cet e-mail');
  const id = rid(12);
  let base = slugify(clean(firstName, 40) || mail.split('@')[0]);
  let slug = base; let i = 2;
  while (await getJSON(`slug:${slug}`, null)) slug = `${base}-${i++}`;
  const carKey = newCarKey();
  const d = { id, slug, carKey, createdAt: nowIso(), ...emptyProfile(), firstName: clean(firstName, 40), lastName: clean(lastName, 40), phone: clean(phone, 30), email: mail };
  await setJSON(`user:${mail}`, { id, ...hashPassword(String(password)) });
  await setJSON(`slug:${slug}`, id);
  await setJSON(`carkey:${carKey}`, id);
  await saveDriver(d);
  return d;
}

export function newCarKey() { return crypto.randomBytes(4).toString('hex').toUpperCase(); }

export async function login(email, password) {
  needDb();
  const u = await getJSON(`user:${clean(email, 120).toLowerCase()}`, null);
  if (!u || !checkPassword(String(password || ''), u)) throw new Error('E-mail ou mot de passe incorrect');
  return getDriver(u.id);
}

// public card of a driver (what a client sees)
export function publicDriver(d) {
  const v = d.vehicles?.[0];
  return {
    slug: d.slug, name: d.firstName || 'Chauffeur', city: d.city || '',
    car: v ? `${v.brand} ${v.model}`.trim() : '', color: v?.color || '', seats: v?.seats || '',
    googleReview: d.googleReview || '',
    rates: d.rates,
  };
}

// ---------- per-driver data ----------
const k = (id, what) => `d:${id}:${what}`;
export const getBookings = (id) => getJSON(k(id, 'bookings'), []);
export const saveBookings = (id, list) => setJSON(k(id, 'bookings'), list.slice(-1000));
export const getDay = (id, date = today()) => getJSON(k(id, `day:${date}`), { rides: [] });
export const saveDay = (id, day, date = today()) => setJSON(k(id, `day:${date}`), day);
export const getDocs = (id) => getJSON(k(id, 'docs'), []);
export const saveDocs = (id, list) => setJSON(k(id, 'docs'), list);

// numbered sequences per year: BC (bons de commande), D (devis), F (factures) — never reused
export async function nextNumber(id, prefix) {
  const year = today().slice(0, 4);
  const key = k(id, `seq:${prefix}:${year}`);
  const n = (await getJSON(key, 0)) + 1;
  await setJSON(key, n);
  return `${prefix}-${year}-${String(n).padStart(4, '0')}`;
}

// a booking id is global, so the client page can find it without knowing the driver
export const indexBooking = (bookingId, driverId) => setJSON(`bk:${bookingId}`, driverId);
export const driverOfBooking = (bookingId) => getJSON(`bk:${clean(bookingId, 40)}`, null);
