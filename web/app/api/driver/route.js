import { NextResponse } from 'next/server';
import {
  getBookings, saveBookings, getDay, saveDay, getDocs, saveDocs, saveDriver, nextNumber, newCarKey,
  clean, num, today, nowIso, rid, emptyProfile,
} from '@/lib/db';
import { setJSON } from '@/lib/store';
import { persistent } from '@/lib/store';
import { authDriver, unauthorized } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const bad = (msg, status = 400) => NextResponse.json({ error: msg }, { status });

async function snapshot(d) {
  const [bookings, day, docs] = await Promise.all([getBookings(d.id), getDay(d.id), getDocs(d.id)]);
  const clients = {};
  for (const b of bookings) {
    if (b.status === 'refused') continue;
    const key = b.phone || b.name;
    const c = (clients[key] = clients[key] || { name: b.name, phone: b.phone, email: b.email || '', count: 0, last: b.date, routes: {}, spent: 0 });
    c.count += 1;
    if (b.date > c.last) c.last = b.date;
    if (b.status === 'done' && b.price) c.spent += b.price;
    const r = `${b.from} → ${b.to}`;
    c.routes[r] = (c.routes[r] || 0) + 1;
  }
  const { hash, salt, ...profile } = d; // never sent anyway, kept out by design
  const total = day.rides.reduce((s, r) => s + r.amount, 0);
  const month = today().slice(0, 7);
  const monthInvoiced = docs.filter((x) => x.type === 'facture' && x.date.startsWith(month)).reduce((s, x) => s + x.totalTTC, 0);
  return {
    profile, persistent, today: today(),
    complete: Boolean(d.firstName && d.lastName && d.company?.siret && d.vtcCard && d.vehicles?.length),
    day: { total, count: day.rides.length, rides: day.rides },
    bookings: [...bookings].reverse(),
    docs: [...docs].reverse(),
    stats: { monthInvoiced },
    clients: Object.values(clients)
      .map((c) => ({ ...c, route: Object.entries(c.routes).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }))
      .sort((a, b) => b.count - a.count),
  };
}

export async function GET(req) {
  const d = await authDriver(req);
  if (!d) return unauthorized();
  return NextResponse.json(await snapshot(d));
}

// ---- documents (devis / factures) ----
function computeDoc(d, input) {
  const vatRate = d.company?.vat === 'assujetti' ? 10 : 0; // transport de personnes : TVA 10 %
  const lines = (Array.isArray(input.lines) ? input.lines : []).slice(0, 30)
    .map((l) => ({ label: clean(l.label, 160), qty: Math.max(0, num(l.qty, 1)), unit: Math.max(0, num(l.unit, 0)) }))
    .filter((l) => l.label && l.qty > 0);
  if (!lines.length) throw new Error('Ajoute au moins une ligne');
  const round = (x) => Math.round(x * 100) / 100;
  const totalHT = round(lines.reduce((s, l) => s + l.qty * l.unit, 0));
  const tva = round((totalHT * vatRate) / 100);
  return {
    client: {
      name: clean(input.client?.name, 100), address: clean(input.client?.address, 200),
      email: clean(input.client?.email, 120), siret: clean(input.client?.siret, 20),
    },
    lines, vatRate, totalHT, tva, totalTTC: round(totalHT + tva),
    serviceDate: clean(input.serviceDate, 10) || today(),
    dueDays: Math.min(60, Math.max(0, Number(input.dueDays ?? 0))),
    pro: Boolean(input.client?.siret || input.pro),
    note: clean(input.note, 300),
  };
}

const PROFILE_TEXT = ['firstName', 'lastName', 'phone', 'vtcCard', 'evtc', 'insurance', 'googleReview', 'wifiName', 'wifiCode', 'city'];

export async function POST(req) {
  let d = await authDriver(req);
  if (!d) return unauthorized();
  const a = await req.json().catch(() => ({}));
  try {
    switch (a.action) {
      // ---- bookings ----
      case 'accept': case 'refuse': case 'enroute': case 'arrived': case 'done': case 'position': {
        const list = await getBookings(d.id);
        const b = list.find((x) => x.id === a.id);
        if (!b) return bad('Réservation introuvable', 404);
        if (a.action === 'position') {
          if (b.status === 'enroute') b.pos = { lat: num(a.lat), lon: num(a.lon), at: nowIso() };
        } else if (a.action === 'accept') {
          b.status = 'accepted';
          if (a.price !== undefined && a.price !== '') b.price = Math.max(0, Math.round(num(a.price)));
          b.answeredAt = nowIso();
          // bon de commande: proof of the prior booking, numbered, created once
          if (!b.bon) b.bon = { num: await nextNumber(d.id, 'BC'), at: nowIso() };
        } else if (a.action === 'refuse') {
          b.status = 'refused'; b.answeredAt = nowIso();
        } else if (a.action === 'enroute') {
          b.status = 'enroute';
          if (a.lat) b.pos = { lat: num(a.lat), lon: num(a.lon), at: nowIso() };
        } else if (a.action === 'arrived') {
          b.status = 'arrived'; b.arrivedAt = nowIso();
        } else if (a.action === 'done') {
          b.status = 'done'; b.doneAt = nowIso(); delete b.pos;
          if (b.price) { const day = await getDay(d.id); day.rides.push({ at: nowIso(), amount: b.price, from: 'resa', booking: b.id }); await saveDay(d.id, day); }
        }
        await saveBookings(d.id, list);
        break;
      }
      case 'ride': {
        const amount = Math.round(num(a.amount));
        if (!(amount > 0 && amount < 5000)) return bad('Montant invalide');
        const day = await getDay(d.id);
        day.rides.push({ at: nowIso(), amount, from: clean(a.from, 10) || 'phone' });
        await saveDay(d.id, day);
        break;
      }
      case 'undo': {
        const day = await getDay(d.id); day.rides.pop(); await saveDay(d.id, day); break;
      }
      // ---- profile ----
      case 'profile': {
        const p = a.profile || {};
        for (const f of PROFILE_TEXT) if (p[f] !== undefined) d[f] = clean(p[f], 160);
        if (p.goal !== undefined) d.goal = Math.max(10, Math.min(5000, Math.round(num(p.goal, 250))));
        if (p.company) {
          const c = p.company;
          d.company = {
            ...emptyProfile().company, ...d.company,
            name: clean(c.name, 100), status: c.status === 'societe' ? 'societe' : 'micro',
            siret: clean(c.siret, 20).replace(/\s/g, ''), address: clean(c.address, 200),
            vat: c.vat === 'assujetti' ? 'assujetti' : 'franchise', vatNumber: clean(c.vatNumber, 20),
          };
        }
        if (Array.isArray(p.vehicles)) {
          d.vehicles = p.vehicles.slice(0, 5).map((v) => ({
            id: clean(v.id, 12) || rid(6), brand: clean(v.brand, 30), model: clean(v.model, 40), plate: clean(v.plate, 12).toUpperCase(),
            color: clean(v.color, 20), seats: Math.min(8, Math.max(1, Number(v.seats) || 4)), energy: clean(v.energy, 20),
          })).filter((v) => v.brand || v.plate);
        }
        if (p.rates) {
          d.rates = {
            pickup: Math.max(0, num(p.rates.pickup, 0)), perKm: Math.max(0, num(p.rates.perKm, 0)), minimum: Math.max(0, num(p.rates.minimum, 0)),
            fixed: (p.rates.fixed || []).slice(0, 12).map((f) => ({ label: clean(f.label, 60), price: Math.max(0, num(f.price, 0)) })).filter((f) => f.label),
          };
        }
        await saveDriver(d);
        break;
      }
      case 'carkey': {
        const key = newCarKey();
        await setJSON(`carkey:${d.carKey}`, null);
        await setJSON(`carkey:${key}`, d.id);
        d.carKey = key;
        await saveDriver(d);
        break;
      }
      // ---- documents ----
      case 'doc': {
        const type = a.type === 'devis' ? 'devis' : 'facture';
        const body = computeDoc(d, a);
        if (!body.client.name) return bad('Nom du client obligatoire');
        const docs = await getDocs(d.id);
        const docNum = await nextNumber(d.id, type === 'devis' ? 'D' : 'F');
        docs.push({
          num: docNum, type, date: today(), ...body, bookingId: clean(a.bookingId, 20) || null,
          status: type === 'devis' ? 'envoyé' : 'à encaisser', validDays: 30, createdAt: nowIso(),
        });
        await saveDocs(d.id, docs);
        break;
      }
      case 'convert': { // devis accepté -> facture (les numéros de facture restent continus)
        const docs = await getDocs(d.id);
        const q = docs.find((x) => x.num === a.num && x.type === 'devis');
        if (!q) return bad('Devis introuvable', 404);
        q.status = 'accepté';
        const fnum = await nextNumber(d.id, 'F');
        docs.push({ ...q, num: fnum, type: 'facture', date: today(), status: 'à encaisser', fromDevis: q.num, createdAt: nowIso() });
        await saveDocs(d.id, docs);
        break;
      }
      case 'docStatus': {
        const docs = await getDocs(d.id);
        const x = docs.find((y) => y.num === a.num);
        if (!x) return bad('Document introuvable', 404);
        if (x.type === 'facture') { x.status = x.status === 'payée' ? 'à encaisser' : 'payée'; x.paidAt = x.status === 'payée' ? today() : null; }
        else x.status = ['envoyé', 'accepté', 'refusé'].includes(a.status) ? a.status : x.status;
        await saveDocs(d.id, docs);
        break;
      }
      default:
        return bad('Action inconnue');
    }
  } catch (e) {
    return bad(e.message || 'Erreur');
  }
  return NextResponse.json(await snapshot(d));
}
