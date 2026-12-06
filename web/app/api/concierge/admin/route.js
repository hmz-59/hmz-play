import { NextResponse } from 'next/server';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { notConfigured, unauthorized } from '@/lib/auth';
import { clean } from '@/lib/db';
import { aiOn } from '@/lib/ai';
import { siteText, prepareFiche, cleanServices, answerRequest } from '@/lib/concierge';
import { partnerSnapshot } from '@/lib/partner';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Réglages du concierge et demandes des clients, côté établissement.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'cc-admin', 120, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const { data: { user } } = await (await userClient()).auth.getUser();
  if (!user) return unauthorized();
  const svc = serviceClient();
  const { data: pm } = await svc.from('partner_members').select('partner_id, is_admin').eq('user_id', user.id).maybeSingle();
  if (!pm) return forbidden();
  const P = pm.partner_id;
  const a = await req.json().catch(() => ({}));
  const admin = () => { if (!pm.is_admin) throw new Error('Réservé à l’administrateur'); };
  try {
    switch (a.action) {
      case 'prepare': { // l'IA lit le site et prépare la fiche, que l'établissement relit
        admin();
        if (!aiOn) throw new Error('L’assistant n’est pas encore activé');
        { const r = await limit(req, 'cc-prepare', 6, 3600, P); if (r) return r; }
        const { data: p } = await svc.from('partners').select('name, kind, address').eq('id', P).single();
        const text = await siteText(a.website || '');
        if (!text || text.length < 200) throw new Error('Je n’arrive pas à lire ce site. Vérifiez l’adresse, ou écrivez la fiche vous-même.');
        const f = await prepareFiche(p, text);
        if (!f) throw new Error('Réessayez dans un instant');
        return NextResponse.json({ draft: f });
      }
      case 'save': {
        admin();
        const review = clean(a.googleReview, 300);
        const bookingUrl = clean(a.bookingUrl, 300);
        await svc.from('partners').update({
          concierge_on: a.on !== false, concierge_info: clean(a.info, 6000) || null, concierge_services: cleanServices(a.services),
          website: clean(a.website, 200) || null, google_review_url: /^https:\/\//.test(review) ? review : null,
          booking_url: /^https:\/\//.test(bookingUrl) ? bookingUrl : null,
        }).eq('id', P).then(({ error }) => { if (error) throw new Error(error.message); });
        break;
      }
      case 'requestDone':
        await answerRequest(P, Number(a.id), a.reply, Boolean(a.addToFiche), a.amount);
        break;
      case 'requestUndo':
        await svc.from('guest_requests').update({ status: 'new', done_at: null }).eq('id', Number(a.id)).eq('partner_id', P);
        break;
      default: throw new Error('Action inconnue');
    }
  } catch (e) { return NextResponse.json({ error: e.message }, { status: 400 }); }
  return NextResponse.json(await partnerSnapshot(user.id, user));
}
