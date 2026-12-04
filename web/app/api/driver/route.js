import { NextResponse } from 'next/server';
import { snapshot, act } from '@/lib/db';
import { authDriver, unauthorized, notConfigured } from '@/lib/auth';
import { configured } from '@/lib/supa';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  if (!configured) return notConfigured();
  const ctx = await authDriver(req);
  if (!ctx) return unauthorized();
  try { return NextResponse.json(await snapshot(ctx)); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  if (!configured) return notConfigured();
  const ctx = await authDriver(req);
  if (!ctx) return unauthorized();
  const a = await req.json().catch(() => ({}));
  try { await act(ctx, a); }
  catch (e) { return NextResponse.json({ error: e.message || 'Erreur' }, { status: 400 }); }
  return NextResponse.json(await snapshot(ctx));
}
