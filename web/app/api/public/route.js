import { NextResponse } from 'next/server';
import { driverBySlug, publicDriver } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const d = await driverBySlug(new URL(req.url).searchParams.get('slug'));
  if (!d) return NextResponse.json({ error: 'Chauffeur introuvable' }, { status: 404 });
  return NextResponse.json(publicDriver(d));
}
