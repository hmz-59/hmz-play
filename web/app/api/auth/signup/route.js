import { NextResponse } from 'next/server';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { flag } from '@/lib/fraud';
import { clean } from '@/lib/db';
import { notConfigured } from '@/lib/auth';
import { TERMS_VERSION } from '@/lib/brand';
import { limit, sameOrigin, forbidden, logSecurity, ipOf } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const TEMP = new Set(['yopmail.com', 'yopmail.fr', 'yopmail.net', 'mailinator.com', 'guerrillamail.com', 'guerrillamail.info', 'sharklasers.com', 'grr.la', '10minutemail.com', '10minutemail.net', 'temp-mail.org', 'tempmail.com', 'tempmail.net', 'temp-mail.io', 'trashmail.com', 'trashmail.fr', 'jetable.org', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'mailnesia.com', 'mintemail.com', 'throwawaymail.com', 'fakeinbox.com', 'mohmal.com', 'emailondeck.com', 'tempail.com', 'burnermail.io', 'mailpoof.com', 'spambox.us', 'moakt.com', 'tmail.ws', 'tmpmail.org', 'tmpmail.net', 'linshiyou.com', 'mail.tm', 'inboxkitten.com', 'mytemp.email', 'yopmail.org', 'cool.fr.nf', 'jetable.fr.nf', 'nospam.ze.tc', 'nomail.xl.cx', 'mega.zik.dj', 'speed.1s.fr', 'courriel.fr.nf', 'moncourrier.fr.nf', 'monemail.fr.nf', 'monmail.fr.nf']);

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
  // adresses jetables refusées : chaque compte doit être rattaché à une vraie personne
  if (TEMP.has(email.split('@')[1])) { await flag('signup-temp-mail', { detail: email }); return NextResponse.json({ error: 'Utilise ton adresse e-mail habituelle (les adresses temporaires ne sont pas acceptées)' }, { status: 400 }); }
  if (b.terms !== true) return NextResponse.json({ error: 'Merci d’accepter les conditions générales' }, { status: 400 });
  if (b.type !== 'hotel' && b.certify !== true) return NextResponse.json({ error: 'Merci de certifier ta situation de chauffeur professionnel' }, { status: 400 });
  if (String(b.password || '').length < 8) return NextResponse.json({ error: 'Mot de passe : 8 caractères minimum' }, { status: 400 });
  if (b.type !== 'hotel') {
    // chauffeurs : 2 inscriptions par jour et par connexion, un numéro de téléphone = un seul compte
    { const r = await limit(req, 'signup-driver', 2, 86400); if (r) return r; }
    const phone = clean(b.phone, 30);
    if (!phone || phone.replace(/\D/g, '').length < 9) return NextResponse.json({ error: 'Numéro de téléphone obligatoire' }, { status: 400 });
    const { data: taken } = await serviceClient().rpc('phone_taken', { phone });
    if (taken) { await flag('signup-phone-taken', { detail: `${phone} · ${email}` }); return NextResponse.json({ error: 'Un compte existe déjà avec ce numéro de téléphone. Un seul compte par chauffeur : connecte-toi ou contacte le support.' }, { status: 400 }); }
  }
  const sb = await userClient();
  const { data, error } = await sb.auth.signUp({
    email, password: String(b.password),
    options: {
      emailRedirectTo: `${new URL(req.url).origin}/auth/callback${b.type === 'hotel' ? '?next=/hotel' : ''}`,
      data: { terms_version: TERMS_VERSION, terms_at: new Date().toISOString(), terms_ip: ipOf(req), terms_ua: (req.headers.get('user-agent') || '').slice(0, 200), certified: b.type !== 'hotel', role: b.type === 'hotel' ? 'partner' : 'driver', first_name: clean(b.firstName, 40), last_name: clean(b.lastName, 40), phone: clean(b.phone, 30), partner_name: clean(b.partnerName, 100), hotel_code: b.type === 'hotel' ? '' : clean(b.hotelCode, 12).toUpperCase(), ref_code: b.type === 'hotel' ? '' : clean(b.refCode, 12).toUpperCase(), staff_code: b.type === 'hotel' ? clean(b.staffCode, 12).toUpperCase() : '', partner_kind: ['hotel', 'restaurant', 'bar', 'sante', 'entreprise', 'evenement', 'conciergerie', 'autre'].includes(b.partnerKind) ? b.partnerKind : 'hotel' },
    },
  });
  if (error) return NextResponse.json({ error: error.message.includes('registered') ? 'Un compte existe déjà avec cet e-mail' : error.message }, { status: 400 });
  return NextResponse.json({ ok: true, confirm: !data.session });
}
