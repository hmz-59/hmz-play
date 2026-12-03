import { NextResponse } from 'next/server';
import { createDriver } from '@/lib/db';
import { withSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  try {
    const d = await createDriver(b);
    return withSession(NextResponse.json({ ok: true }), d.id);
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
