import { NextResponse } from 'next/server';
import { userClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Nouveau mot de passe, une fois la session ouverte par le lien reçu par e-mail.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'password', 10, 900); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  const password = String(b.password || '');
  if (password.length < 8 || password.length > 72) return NextResponse.json({ error: '8 caractères minimum' }, { status: 400 });
  const sb = await userClient();
  // lien reçu par e-mail : le jeton est vérifié ici, au moment d'enregistrer (un simple aperçu du lien ne le consomme pas)
  const token = String(b.token_hash || '');
  if (token) {
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(token)) return NextResponse.json({ error: 'Lien invalide' }, { status: 400 });
    const { error: e } = await sb.auth.verifyOtp({ token_hash: token, type: b.type === 'invite' ? 'invite' : 'recovery' });
    if (e) return NextResponse.json({ error: 'Ce lien a expiré ou a déjà servi : redemande un e-mail depuis la page de connexion (« Mot de passe oublié »).' }, { status: 401 });
  }
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Lien expiré : redemande un e-mail depuis la page de connexion.' }, { status: 401 });
  const { error } = await sb.auth.updateUser({ password });
  if (error) return NextResponse.json({ error: /different|same/i.test(error.message) ? 'Choisis un mot de passe différent de l’ancien.' : 'Impossible de changer le mot de passe, réessaie.' }, { status: 400 });
  const { data: p } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle();
  return NextResponse.json({ ok: true, home: p?.role === 'partner' ? '/hotel' : p?.role === 'admin' ? '/admin' : '/app' });
}
