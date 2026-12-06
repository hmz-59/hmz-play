import { NextResponse } from 'next/server';
import { userClient, configured } from '@/lib/supa';
import { clean } from '@/lib/db';
import { notConfigured } from '@/lib/auth';
import { limit, sameOrigin, forbidden, logSecurity, ipOf } from '@/lib/guard';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'signup', 6, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  // champ piège invisible : seuls les robots le remplissent
  if (b.website) { await logSecurity('signup-bot', ipOf(req)); return NextResponse.json({ ok: true, confirm: true }); }
  if (String(b.password || '').length > 200) return NextResponse.json({ error: 'Mot de passe trop long' }, { status: 400 });
  const email = clean(b.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Adresse e-mail invalide' }, { status: 400 });
  if (String(b.password || '').length < 8) return NextResponse.json({ error: 'Mot de passe : 8 caractères minimum' }, { status: 400 });
  const sb = await userClient();
  const { data, error } = await sb.auth.signUp({
    email, password: String(b.password),
    options: {
      emailRedirectTo: `${new URL(req.url).origin}/auth/callback${b.type === 'hotel' ? '?next=/hotel' : ''}`,
      data: { role: b.type === 'hotel' ? 'partner' : 'driver', first_name: clean(b.firstName, 40), last_name: clean(b.lastName, 40), phone: clean(b.phone, 30), partner_name: clean(b.partnerName, 100), hotel_code: b.type === 'hotel' ? '' : clean(b.hotelCode, 12).toUpperCase(), ref_code: b.type === 'hotel' ? '' : clean(b.refCode, 12).toUpperCase(), staff_code: b.type === 'hotel' ? clean(b.staffCode, 12).toUpperCase() : '', partner_kind: ['hotel', 'restaurant', 'bar', 'sante', 'entreprise', 'evenement', 'conciergerie', 'autre'].includes(b.partnerKind) ? b.partnerKind : 'hotel' },
    },
  });
  if (error) return NextResponse.json({ error: error.message.includes('registered') ? 'Un compte existe déjà avec cet e-mail' : error.message }, { status: 400 });
  return NextResponse.json({ ok: true, confirm: !data.session });
}
