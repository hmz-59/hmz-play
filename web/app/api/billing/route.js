import { NextResponse } from 'next/server';
import { authDriver, unauthorized, notConfigured } from '@/lib/auth';
import { configured, serviceClient } from '@/lib/supa';
import { ensureDriver } from '@/lib/db';
import { stripeClient } from '@/lib/billing';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// action "checkout" : enregistre la carte ou l'IBAN, premier prélèvement à la fin de l'essai.
// action "portal" : le chauffeur gère ou arrête son abonnement.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'billing', 15, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const ctx = await authDriver(req);
  if (!ctx || ctx.car) return unauthorized();
  const st = stripeClient();
  if (!st) return NextResponse.json({ error: 'Le paiement en ligne arrive très bientôt. Ton essai gratuit continue en attendant.' }, { status: 503 });
  const { action } = await req.json().catch(() => ({}));
  const origin = new URL(req.url).origin;
  const svc = serviceClient();
  const m = await ensureDriver(ctx.uid, ctx.user);
  const { data: s } = await svc.from('subscriptions').select('*').eq('company_id', m.company_id).single();
  try {
    let customer = s.stripe_customer;
    if (!customer) {
      const { data: p } = await svc.from('profiles').select('first_name, last_name, email, phone').eq('id', ctx.uid).single();
      const c = await st.customers.create({ email: p?.email || ctx.user?.email, name: `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || undefined, phone: p?.phone || undefined, metadata: { company_id: m.company_id } });
      customer = c.id;
      await svc.from('subscriptions').update({ stripe_customer: customer }).eq('company_id', m.company_id);
    }
    if (action === 'portal') {
      const ses = await st.billingPortal.sessions.create({ customer, return_url: `${origin}/app?tab=profil` });
      return NextResponse.json({ url: ses.url });
    }
    if (s.stripe_subscription && s.status !== 'cancelled') return NextResponse.json({ error: 'Ton abonnement est déjà en place' }, { status: 400 });
    // gratuit jusqu'aux premières courses reçues par l'app : carte enregistrée avant, premier prélèvement dans 30 jours ;
    // après, prélèvement immédiat. Pas de nouvel essai pour un compte qui a déjà eu un abonnement.
    const { data: set } = await svc.from('billing_settings').select('free_rides').eq('id', 1).maybeSingle();
    const { data: got } = await svc.rpc('rides_received', { c: m.company_id });
    if (s.free_forever) return NextResponse.json({ error: 'Ton compte est offert à vie : rien à payer.' }, { status: 400 });
    const stillFree = (Number(got) || 0) < (set?.free_rides ?? 10);
    const now = Date.now() / 1000;
    const trialEnd = stillFree && !s.stripe_subscription ? Math.floor(now + 30 * 86400) : undefined;
    const ses = await st.checkout.sessions.create({
      mode: 'subscription',
      customer,
      payment_method_types: ['card', 'sepa_debit'],
      line_items: [{ quantity: 1, price_data: { currency: 'eur', unit_amount: s.price_cents, recurring: { interval: 'month' }, product_data: { name: s.founder ? 'Abonnement chauffeur (prix de lancement)' : 'Abonnement chauffeur' } } }],
      subscription_data: { ...(trialEnd ? { trial_end: trialEnd } : {}), metadata: { company_id: m.company_id } },
      metadata: { company_id: m.company_id },
      locale: 'fr',
      allow_promotion_codes: true,
      success_url: `${origin}/app?tab=profil&abo=ok`,
      cancel_url: `${origin}/app?tab=profil`,
    });
    return NextResponse.json({ url: ses.url });
  } catch (e) {
    return NextResponse.json({ error: e.message || 'Paiement indisponible' }, { status: 500 });
  }
}
