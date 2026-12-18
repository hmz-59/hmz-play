import { NextResponse } from 'next/server';
import { snapshot, liveSnapshot, act } from '@/lib/db';
import { authDriver, unauthorized, notConfigured } from '@/lib/auth';
import { configured } from '@/lib/supa';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  if (!configured) return notConfigured();
  const ctx = await authDriver(req);
  if (!ctx) return unauthorized();
  const light = new URL(req.url).searchParams.get('light') === '1' && !ctx.car;
  try { return NextResponse.json(light ? await liveSnapshot(ctx) : await snapshot(ctx)); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'driver', 300, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const ctx = await authDriver(req);
  if (!ctx) return unauthorized();
  const a = await req.json().catch(() => ({}));
  if (a.action === 'referral') { const r = await limit(req, 'referral', 5, 3600, ctx.uid); if (r) return r; }
  let res;
  try { res = await act(ctx, a); }
  catch (e) { return NextResponse.json({ error: e.message || 'Erreur' }, { status: 400 }); }
  const snap = await snapshot(ctx);
  return NextResponse.json(res && typeof res === 'object' && !Array.isArray(res) && res.invited ? { ...snap, invited: res.invited } : snap);
}
