import { NextResponse } from 'next/server';
import { driver } from '@/lib/driver';

export const dynamic = 'force-dynamic';

export function GET() {
  const d = driver();
  return NextResponse.json({ name: d.name, car: d.car, city: d.city, slug: d.slug });
}
