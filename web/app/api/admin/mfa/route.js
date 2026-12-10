import { BRAND } from '@/lib/brand';
import { NextResponse } from 'next/server';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { notConfigured, unauthorized } from '@/lib/auth';
import { limit, sameOrigin, forbidden, logSecurity, ipOf } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Double authentification de l'admin (application type Google Authenticator).
// enroll : crée le QR code · verify : vérifie un code à 6 chiffres et renforce la session.
export async function POST(req) {
  if (!configured) return notConfigured();
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'mfa', 10, 900); if (r) return r; }
  const sb = await userClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return unauthorized();
  const { data: p } = await serviceClient().from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (p?.role !== 'admin') return unauthorized();
  const a = await req.json().catch(() => ({}));
  const { data: f } = await sb.auth.mfa.listFactors();
  const verified = (f?.totp || []).find((x) => x.status === 'verified');
  if (a.action === 'enroll') {
    if (verified) return NextResponse.json({ error: 'Déjà activée' }, { status: 400 });
    for (const old of (f?.all || []).filter((x) => x.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: old.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `${BRAND} admin` });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  if (a.action === 'verify') {
    const factorId = a.factorId || verified?.id;
    const code = String(a.code || '').replace(/\D/g, '').slice(0, 6);
    if (!factorId || code.length !== 6) return NextResponse.json({ error: 'Code à 6 chiffres' }, { status: 400 });
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) { await logSecurity('mfa-fail', ipOf(req), user.email); return NextResponse.json({ error: 'Code incorrect' }, { status: 401 }); }
    await logSecurity('mfa-ok', ipOf(req), user.email);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
}
