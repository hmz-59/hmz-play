import { NextResponse } from 'next/server';
import { userClient } from '@/lib/supa';

export async function POST() {
  await (await userClient()).auth.signOut();
  return NextResponse.json({ ok: true });
}
