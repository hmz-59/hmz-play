import { NextResponse } from 'next/server';
import { userClient, configured } from '@/lib/supa';
import { notConfigured, unauthorized } from '@/lib/auth';
import { partnerSnapshot, partnerAct } from '@/lib/partner';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

async function me() {
  const { data: { user } } = await (await userClient()).auth.getUser();
  return user;
}

export async function GET() {
  if (!configured) return notConfigured();
  const user = await me(); if (!user) return unauthorized();
  try { return NextResponse.json(await partnerSnapshot(user.id, user)); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'partner', 120, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const user = await me(); if (!user) return unauthorized();
  const a = await req.json().catch(() => ({}));
  try { await partnerAct(user.id, user, a); }
  catch (e) { return NextResponse.json({ error: e.message }, { status: 400 }); }
  return NextResponse.json(await partnerSnapshot(user.id, user));
}
