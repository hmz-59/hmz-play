import { NextResponse } from 'next/server';
import { driverOfBooking, getDriver, getBookings, publicDriver } from '@/lib/db';

export const dynamic = 'force-dynamic';

// The client's page: has the driver answered, is he on his way, where is he.
export async function GET(req) {
  const id = new URL(req.url).searchParams.get('id');
  const driverId = await driverOfBooking(id);
  if (!driverId) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 });
  const [d, list] = await Promise.all([getDriver(driverId), getBookings(driverId)]);
  const b = list.find((x) => x.id === id);
  if (!b || !d) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 });
  const live = b.status === 'enroute' && b.pos && Date.now() - Date.parse(b.pos.at) < 10 * 60e3 ? b.pos : null;
  return NextResponse.json({ status: b.status, price: b.price ?? null, driver: publicDriver(d), pos: live, bon: b.bon?.num || null });
}
