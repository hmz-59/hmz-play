import { NextResponse } from 'next/server';
import { userClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { clean } from '@/lib/db';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Mot de passe oublié : envoie un lien par e-mail. Réponse identique que le compte existe ou non.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'reset', 10, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  const email = clean(b.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'E-mail invalide' }, { status: 400 });
  { const r = await limit(req, 'reset-mail', 5, 3600, email); if (r) return r; }
  const origin = new URL(req.url).origin;
  await (await userClient()).auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/connexion/nouveau` }).catch(() => {});
  return NextResponse.json({ ok: true });
}
