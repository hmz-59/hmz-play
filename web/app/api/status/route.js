import { NextResponse } from 'next/server';
import { driver, getBookings } from '@/lib/driver';

export const dynamic = 'force-dynamic';

// The client's page asks whether the driver has answered.
export async function GET(req) {
  const sp = new URL(req.url).searchParams;
  const d = driver();
  const b = (await getBookings(d.slug)).find((x) => x.id === sp.get('id'));
  if (!b) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 });
  return NextResponse.json({ status: b.status, price: b.price ?? null });
}
