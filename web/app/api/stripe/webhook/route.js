import { NextResponse } from 'next/server';
import { serviceClient } from '@/lib/supa';
import { stripeClient, rewardReferrer, STATUS, fingerprintOf } from '@/lib/billing';

export const dynamic = 'force-dynamic';

const iso = (t) => (t ? new Date(t * 1000).toISOString() : null);

async function companyFor(svc, sub) {
  if (sub.metadata?.company_id) return sub.metadata.company_id;
  const { data } = await svc.from('subscriptions').select('company_id').eq('stripe_customer', sub.customer).maybeSingle();
  return data?.company_id;
}

async function syncSub(svc, sub) {
  const cid = await companyFor(svc, sub);
  if (!cid) return;
  const fp = await fingerprintOf(sub).catch(() => null);
  await svc.from('subscriptions').update({
    stripe_subscription: sub.id,
    stripe_customer: sub.customer,
    status: STATUS[sub.status] || 'past_due',
    current_period_end: iso(sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end),
    ...(sub.trial_end ? { trial_ends_at: iso(sub.trial_end) } : {}),
    ...(fp ? { pm_fingerprint: fp } : {}),
  }).eq('company_id', cid);
}

export async function POST(req) {
  const st = stripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!st || !secret) return NextResponse.json({ error: 'Stripe non configuré' }, { status: 503 });
  let ev;
  try { ev = st.webhooks.constructEvent(await req.text(), req.headers.get('stripe-signature'), secret); }
  catch { return NextResponse.json({ error: 'Signature invalide' }, { status: 400 }); }
  const svc = serviceClient();
  // déjà traité (Stripe renvoie parfois le même message) : on ne refait rien
  const { error: dup } = await svc.from('stripe_events').insert({ id: ev.id, type: ev.type });
  if (dup) return NextResponse.json({ received: true, duplicate: true });
  const o = ev.data.object;
  try {
    if (ev.type === 'checkout.session.completed' && o.subscription) {
      await syncSub(svc, await st.subscriptions.retrieve(o.subscription));
    } else if (ev.type.startsWith('customer.subscription.')) {
      await syncSub(svc, o);
    } else if (ev.type === 'invoice.paid' && o.amount_paid > 0) {
      const { data } = await svc.from('subscriptions').select('company_id').eq('stripe_customer', o.customer).maybeSingle();
      if (data) {
        await svc.from('subscriptions').update({ status: 'active' }).eq('company_id', data.company_id);
        // premier paiement : la carte NFC offerte part à l'envoi
        await svc.from('subscriptions').update({ nfc_status: 'to_send' }).eq('company_id', data.company_id).eq('nfc_status', 'none');
        await rewardReferrer(data.company_id);
      }
    } else if (ev.type === 'invoice.payment_failed') {
      await svc.from('subscriptions').update({ status: 'past_due' }).eq('stripe_customer', o.customer);
    }
  } catch (e) {
    await svc.from('stripe_events').delete().eq('id', ev.id); // Stripe réessaiera
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
