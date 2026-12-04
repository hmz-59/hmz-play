import { NextResponse } from 'next/server';
import { driverBySlug } from '@/lib/db';
import { configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  if (!configured) return notConfigured();
  const d = await driverBySlug(new URL(req.url).searchParams.get('slug') || '');
  if (!d) return NextResponse.json({ error: 'Chauffeur introuvable' }, { status: 404 });
  return NextResponse.json(d.public);
}
