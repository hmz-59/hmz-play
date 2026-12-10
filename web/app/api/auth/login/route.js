import { NextResponse } from 'next/server';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { flag } from '@/lib/fraud';
import { clean } from '@/lib/db';
import { notConfigured, deviceConflict } from '@/lib/auth';
import { logSecurity, ipOf } from '@/lib/guard';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'login', 20, 900); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  { const r = await limit(req, 'login-mail', 8, 900, clean(b.email, 120).toLowerCase()); if (r) return r; }
  const sb = await userClient();
  const { data, error } = await sb.auth.signInWithPassword({ email: clean(b.email, 120).toLowerCase(), password: String(b.password || '') });
  if (error) {
    if (!/confirm/i.test(error.message)) {
      await logSecurity('login-fail', ipOf(req), clean(b.email, 120).toLowerCase()).catch(() => {});
      const { count } = await serviceClient().from('security_events').select('id', { count: 'exact', head: true }).eq('kind', 'login-fail').eq('detail', clean(b.email, 120).toLowerCase()).gte('at', new Date(Date.now() - 36e5).toISOString());
      if ((count || 0) >= 5) await flag('login-fail', { detail: clean(b.email, 120).toLowerCase() });
    }
    const msg = /confirm/i.test(error.message) ? 'Confirme d’abord ton e-mail (lien reçu à l’inscription)' : 'E-mail ou mot de passe incorrect';
    return NextResponse.json({ error: msg }, { status: 401 });
  }
  const { data: p } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  // anti-fraude : un appareil ne sert qu'à un seul compte chauffeur
  if (p?.role === 'driver' && await deviceConflict(data.user.id)) {
    await flag('device-shared', { userId: data.user.id, detail: 'à la connexion' });
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    return NextResponse.json({ error: 'Cet appareil est déjà utilisé par un autre compte chauffeur. Un compte par chauffeur et par téléphone : contacte le support si c’est une erreur.' }, { status: 403 });
  }
  return NextResponse.json({ ok: true, home: p?.role === 'partner' ? '/hotel' : p?.role === 'admin' ? '/admin' : '/app' });
}
