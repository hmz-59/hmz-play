import { NextResponse } from 'next/server';
import { driverBySlug, getBookings, saveBookings, indexBooking, rid, clean, nowIso } from '@/lib/db';

export const dynamic = 'force-dynamic';

// A client books from the QR code / NFC card / "Mes chauffeurs". No payment: paid on board.
export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  const d = await driverBySlug(b.slug);
  if (!d) return NextResponse.json({ error: 'Chauffeur introuvable' }, { status: 404 });
  const booking = {
    id: rid(10),
    from: clean(b.from), to: clean(b.to), date: clean(b.date, 10), time: clean(b.time, 5),
    name: clean(b.name, 60), phone: clean(b.phone, 30), email: clean(b.email, 120),
    passengers: Math.min(8, Math.max(1, Number(b.passengers) || 1)),
    flight: clean(b.flight, 20), note: clean(b.note, 300),
    weekly: Boolean(b.weekly), lang: b.lang === 'en' ? 'en' : 'fr',
    source: ['qr', 'nfc', 'client', 'lien'].includes(b.source) ? b.source : 'lien',
    status: 'pending', createdAt: nowIso(),
  };
  if (!booking.from || !booking.to || !/^\d{4}-\d{2}-\d{2}$/.test(booking.date) || !/^\d{2}:\d{2}$/.test(booking.time) || !booking.name || !booking.phone) {
    return NextResponse.json({ error: b.lang === 'en' ? 'Please fill in all fields' : 'Merci de remplir tous les champs' }, { status: 400 });
  }
  const list = await getBookings(d.id);
  list.push(booking);
  await saveBookings(d.id, list);
  await indexBooking(booking.id, d.id);
  return NextResponse.json({ id: booking.id });
}
