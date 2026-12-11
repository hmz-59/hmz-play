import { NextResponse } from 'next/server';
import { userClient } from '@/lib/supa';
import { sameOrigin, forbidden } from '@/lib/guard';

export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  await (await userClient()).auth.signOut();
  return NextResponse.json({ ok: true });
}
