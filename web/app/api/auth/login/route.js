import { NextResponse } from 'next/server';
import { userClient, configured } from '@/lib/supa';
import { clean } from '@/lib/db';
import { notConfigured } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  const { error } = await userClient().auth.signInWithPassword({ email: clean(b.email, 120).toLowerCase(), password: String(b.password || '') });
  if (error) {
    const msg = /confirm/i.test(error.message) ? 'Confirme d’abord ton e-mail (lien reçu à l’inscription)' : 'E-mail ou mot de passe incorrect';
    return NextResponse.json({ error: msg }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
