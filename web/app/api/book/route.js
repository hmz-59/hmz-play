import { NextResponse } from 'next/server';
import { driver, getBookings, saveBookings, id, clean } from '@/lib/driver';

export const dynamic = 'force-dynamic';

// A client books from the QR code / NFC card. No payment: the client pays on board.
export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  const d = driver();
  if (clean(b.slug, 40).toLowerCase() !== d.slug) return NextResponse.json({ error: 'Chauffeur introuvable' }, { status: 404 });
  const booking = {
    id: id(),
    from: clean(b.from), to: clean(b.to), date: clean(b.date, 20), time: clean(b.time, 10),
    name: clean(b.name, 60), phone: clean(b.phone, 30), note: clean(b.note, 300),
    source: clean(b.source, 20) || 'qr',
    status: 'pending', createdAt: new Date().toISOString(),
  };
  if (!booking.from || !booking.to || !booking.date || !booking.time || !booking.name || !booking.phone) {
    return NextResponse.json({ error: 'Merci de remplir tous les champs' }, { status: 400 });
  }
  const list = await getBookings(d.slug);
  list.push(booking);
  await saveBookings(d.slug, list);
  return NextResponse.json({ id: booking.id });
}
