import Stripe from 'stripe';
import { serviceClient } from './supa';
import { flag } from './fraud';

// Paiement : actif dès que les clés Stripe sont posées sur Vercel (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET).
export const stripeReady = Boolean(process.env.STRIPE_SECRET_KEY);
let stripe;
export function stripeClient() {
  if (!stripeReady) return null;
  if (!stripe) stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  return stripe;
}

const DAY = 86400000;

// État de l'abonnement montré au chauffeur.
export async function billingFor(companyId) {
  const svc = serviceClient();
  const { data: s } = await svc.from('subscriptions').select('*').eq('company_id', companyId).maybeSingle();
  if (!s) return null;
  const { data: kids } = await svc.from('subscriptions').select('referral_rewarded').eq('referred_by', companyId);
  const { data: owner } = await svc.from('company_members').select('user_id').eq('company_id', companyId).eq('role', 'owner').maybeSingle();
  const { data: viaHotel } = owner ? await svc.from('partner_drivers').select('partner_id').eq('driver_id', owner.user_id).eq('via_invite', true).limit(1) : { data: [] };
  const trialEnd = s.trial_ends_at ? new Date(s.trial_ends_at).getTime() : 0;
  // gratuit tant que l'app ne lui a pas envoyé ses premières courses (10 par défaut) ; certains chauffeurs gratuits à vie
  const { data: set } = await svc.from('billing_settings').select('free_rides, free_days').eq('id', 1).maybeSingle();
  // anti-triche : un compte en double (même SIRET, registre VTC, carte pro ou téléphone qu'un compte plus ancien) n'a pas de courses gratuites
  const { data: dupOf } = await svc.rpc('duplicate_of', { c: companyId });
  const duplicate = Boolean(dupOf) && !s.free_forever;
  const freeRides = duplicate ? 0 : (set?.free_rides ?? 10);
  // limite dans le temps (réglée dans l'admin, vide = aucune) : « 10 courses ou N jours, au premier des deux »
  const { data: co } = await svc.from('companies').select('created_at').eq('id', companyId).maybeSingle();
  const freeUntil = set?.free_days && co?.created_at ? new Date(co.created_at).getTime() + set.free_days * DAY : null;
  const timeOver = Boolean(freeUntil && Date.now() > freeUntil);
  const { data: got } = await svc.rpc('rides_received', { c: companyId });
  const received = Number(got) || 0;
  const freeForever = Boolean(s.free_forever);
  const paying = s.status === 'active' || Boolean(s.stripe_subscription && ['trial', 'active'].includes(s.status));
  const inTrial = !paying && (freeForever || (received < freeRides && !timeOver));
  return {
    status: s.status,
    founder: s.founder,
    priceCents: s.price_cents,
    trialEndsAt: s.trial_ends_at,
    daysLeft: inTrial && trialEnd > Date.now() ? Math.ceil((trialEnd - Date.now()) / DAY) : 0,
    inTrial,
    paying,
    freeForever,
    freeRides,
    received,
    ridesLeft: Math.max(0, freeRides - received),
    freeUntil: freeUntil ? new Date(freeUntil).toISOString() : null,
    duplicate,
    hasPayment: Boolean(s.stripe_subscription),
    periodEnd: s.current_period_end,
    code: s.referral_code,
    referred: (kids || []).length,
    rewarded: (kids || []).filter((k) => k.referral_rewarded).length,
    freeMonths: s.free_months,
    invited: Boolean(s.referred_by) || Boolean(viaHotel?.length),
    nfc: s.nfc_status,
    stripeReady,
    // carte ou IBAN exigés : tant qu'aucun moyen de paiement n'est enregistré, pas de nouvelles courses
    // (un statut « Payé » posé à la main dans l'admin débloque toujours)
    locked: stripeReady && !paying && !freeForever && (received >= freeRides || timeOver),
    blocked: s.referral_blocked || null,
  };
}

// Un filleul vient de payer son premier mois : le parrain gagne un mois.
export async function rewardReferrer(childCompanyId) {
  const svc = serviceClient();
  const { data: child } = await svc.from('subscriptions').select('referred_by, referral_rewarded').eq('company_id', childCompanyId).maybeSingle();
  if (!child?.referred_by || child.referral_rewarded) return false;
  const { data: done } = await svc.from('subscriptions').update({ referral_rewarded: true }).eq('company_id', childCompanyId).eq('referral_rewarded', false).select('company_id');
  if (!done?.length) return false; // déjà traité ailleurs
  const { data: p } = await svc.from('subscriptions').select('*').eq('company_id', child.referred_by).maybeSingle();
  if (!p) return false;
  // même carte ou même IBAN que le parrain : c'est la même personne, pas de récompense
  const { data: c } = await svc.from('subscriptions').select('pm_fingerprint').eq('company_id', childCompanyId).maybeSingle();
  if (c?.pm_fingerprint && p.pm_fingerprint && c.pm_fingerprint === p.pm_fingerprint) {
    await svc.from('subscriptions').update({ referral_blocked: 'même moyen de paiement que le parrain' }).eq('company_id', childCompanyId);
    const { data: o } = await svc.from('company_members').select('user_id').eq('company_id', childCompanyId).eq('role', 'owner').maybeSingle();
    await flag('referral-abuse', { userId: o?.user_id || null });
    return false;
  }
  const st = stripeClient();
  if (st && p.stripe_customer && p.stripe_subscription) {
    // crédit sur le compte Stripe du parrain : sa prochaine facture est réglée par ce crédit
    await st.customers.createBalanceTransaction(p.stripe_customer, { amount: -p.price_cents, currency: 'eur', description: 'Parrainage : un mois offert' });
    await svc.from('subscriptions').update({ free_months: p.free_months + 1 }).eq('company_id', p.company_id);
  } else {
    // pas encore de paiement en place : on prolonge son mois offert de 30 jours
    const base = Math.max(Date.now(), p.trial_ends_at ? new Date(p.trial_ends_at).getTime() : 0);
    await svc.from('subscriptions').update({ free_months: p.free_months + 1, trial_ends_at: new Date(base + 30 * DAY).toISOString() }).eq('company_id', p.company_id);
  }
  return true;
}

// Empreinte de la carte ou de l'IBAN (identique si c'est le même moyen de paiement, sans le stocker).
export async function fingerprintOf(sub) {
  const st = stripeClient();
  let pm = sub.default_payment_method;
  if (pm && typeof pm === 'string') pm = await st.paymentMethods.retrieve(pm);
  if (!pm) {
    const cust = await st.customers.retrieve(sub.customer, { expand: ['invoice_settings.default_payment_method'] });
    pm = cust?.invoice_settings?.default_payment_method;
  }
  return pm?.card?.fingerprint || pm?.sepa_debit?.fingerprint || null;
}

export const STATUS = { trialing: 'trial', active: 'active', past_due: 'past_due', unpaid: 'past_due', incomplete: 'past_due', incomplete_expired: 'cancelled', canceled: 'cancelled', paused: 'past_due' };

export async function seatsLeft() {
  try {
    const { data, error } = await serviceClient().rpc('launch_seats_left');
    if (error) return null;
    return Number(data);
  } catch { return null; }
}
