import { NextResponse } from 'next/server';
import { userClient, configured } from '@/lib/supa';
import { TERMS_VERSION } from '@/lib/brand';
import { sameOrigin, forbidden, limit, ipOf } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Conditions acceptées par l'utilisateur connecté : à jour ou non.
export async function GET() {
  if (!configured) return NextResponse.json({ ok: true });
  const { data: { user } } = await (await userClient()).auth.getUser();
  if (!user) return NextResponse.json({ ok: true });
  const m = user.user_metadata || {};
  return NextResponse.json({ ok: m.terms_version === TERMS_VERSION, version: TERMS_VERSION, driver: m.role !== 'partner' });
}

// Acceptation de la version en cours : horodatée, avec IP et navigateur (preuve).
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'terms', 10, 3600); if (r) return r; }
  const b = await req.json().catch(() => ({}));
  if (b.terms !== true) return NextResponse.json({ error: 'Merci d’accepter les conditions' }, { status: 400 });
  const sb = await userClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Non connecté' }, { status: 401 });
  const driver = (user.user_metadata || {}).role !== 'partner';
  if (driver && b.certify !== true) return NextResponse.json({ error: 'Merci de certifier ta situation de chauffeur professionnel' }, { status: 400 });
  const { error } = await sb.auth.updateUser({ data: { terms_version: TERMS_VERSION, terms_at: new Date().toISOString(), terms_ip: ipOf(req), terms_ua: (req.headers.get('user-agent') || '').slice(0, 200), ...(driver ? { certified: true } : {}) } });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
