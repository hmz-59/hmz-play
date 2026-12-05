import { NextResponse } from 'next/server';
import { driverBySlug } from '@/lib/db';
import { configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { limit } from '@/lib/guard';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  { const r = await limit(req, 'public', 300, 600); if (r) return r; }
  if (!configured) return notConfigured();
  let d;
  try { d = await driverBySlug(new URL(req.url).searchParams.get('slug') || ''); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
  if (!d) return NextResponse.json({ error: 'Chauffeur introuvable' }, { status: 404 });
  return NextResponse.json(d.public);
}
