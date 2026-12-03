import { NextResponse } from 'next/server';
import {
  driver, pinOk, pinSet, today, getBookings, saveBookings, getDay, saveDay, getInvoices, saveInvoices, clean,
} from '@/lib/driver';
import { persistent } from '@/lib/store';

export const dynamic = 'force-dynamic';

const deny = () => pinSet()
  ? NextResponse.json({ error: 'Code PIN incorrect' }, { status: 401 })
  : NextResponse.json({ error: 'Espace chauffeur fermé : ajoute DRIVER_PIN dans Vercel' }, { status: 401 });

async function snapshot() {
  const d = driver();
  const [bookings, day, invoices] = await Promise.all([getBookings(d.slug), getDay(d.slug), getInvoices(d.slug)]);
  const total = day.rides.reduce((s, r) => s + r.amount, 0);
  const clients = {};
  for (const b of bookings) {
    if (b.status === 'refused') continue;
    const key = b.phone || b.name;
    clients[key] = clients[key] || { name: b.name, phone: b.phone, count: 0, last: b.date, routes: {} };
    clients[key].count += 1;
    clients[key].last = b.date > clients[key].last ? b.date : clients[key].last;
    const r = `${b.from} → ${b.to}`;
    clients[key].routes[r] = (clients[key].routes[r] || 0) + 1;
  }
  return {
    driver: { name: d.name, car: d.car, slug: d.slug, goal: d.goal, city: d.city, legalName: d.legalName, siret: d.siret, address: d.address, vtcCard: d.vtcCard, vatNote: d.vatNote },
    persistent,
    today: today(),
    day: { total, count: day.rides.length, rides: day.rides },
    bookings: [...bookings].reverse(),
    invoices: [...invoices].reverse(),
    clients: Object.values(clients)
      .map((c) => ({ ...c, route: Object.entries(c.routes).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }))
      .sort((a, b) => b.count - a.count),
  };
}

export async function GET(req) {
  if (!pinOk(req)) return deny();
  return NextResponse.json(await snapshot());
}

export async function POST(req) {
  if (!pinOk(req)) return deny();
  const d = driver();
  const a = await req.json().catch(() => ({}));
  switch (a.action) {
    case 'accept':
    case 'refuse':
    case 'done': {
      const list = await getBookings(d.slug);
      const b = list.find((x) => x.id === a.id);
      if (!b) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 });
      b.status = a.action === 'accept' ? 'accepted' : a.action === 'refuse' ? 'refused' : 'done';
      if (a.price != null && a.price !== '') b.price = Math.max(0, Math.round(Number(a.price)));
      b.answeredAt = new Date().toISOString();
      await saveBookings(d.slug, list);
      break;
    }
    case 'ride': {
      const amount = Math.round(Number(a.amount));
      if (!(amount > 0 && amount < 2000)) return NextResponse.json({ error: 'Montant invalide' }, { status: 400 });
      const day = await getDay(d.slug);
      day.rides.push({ at: new Date().toISOString(), amount, from: clean(a.from, 10) || 'phone' });
      await saveDay(d.slug, day);
      break;
    }
    case 'undo': {
      const day = await getDay(d.slug);
      day.rides.pop();
      await saveDay(d.slug, day);
      break;
    }
    case 'invoice': {
      const amount = Number(String(a.amount).replace(',', '.'));
      const client = clean(a.client, 80);
      if (!client || !(amount > 0)) return NextResponse.json({ error: 'Client et montant obligatoires' }, { status: 400 });
      const list = await getInvoices(d.slug);
      const year = today().slice(0, 4);
      const n = list.filter((i) => i.num.startsWith(`F-${year}-`)).length + 1;
      list.push({
        num: `F-${year}-${String(n).padStart(3, '0')}`, date: today(), client,
        clientAddress: clean(a.clientAddress, 160), label: clean(a.label, 160) || 'Transport de personnes',
        amount: Math.round(amount * 100) / 100, paid: false,
      });
      await saveInvoices(d.slug, list);
      break;
    }
    case 'paid': {
      const list = await getInvoices(d.slug);
      const inv = list.find((i) => i.num === a.num);
      if (inv) inv.paid = !inv.paid;
      await saveInvoices(d.slug, list);
      break;
    }
    default:
      return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
  }
  return NextResponse.json(await snapshot());
}
