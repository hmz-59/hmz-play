import { NextResponse } from 'next/server';
import { docsFor } from '@/lib/docs';
import { TERMS_VERSION } from '@/lib/brand';
import { FRAUD } from '@/lib/fraud';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { notConfigured, unauthorized } from '@/lib/auth';
import { logSecurity, ipOf, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Admin : rôle « admin » + double authentification si elle est activée sur le compte.
async function admin() {
  const sb = await userClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await serviceClient().from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (data?.role !== 'admin') return null;
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  // double authentification obligatoire : sans elle, l'admin ne voit rien d'autre que l'écran d'activation
  if (aal?.nextLevel !== 'aal2') return { setup: true };
  if (aal?.currentLevel !== 'aal2') return { mfa: true };
  return { ...user, mfaOn: aal?.nextLevel === 'aal2' };
}
const mfaNeeded = () => NextResponse.json({ error: 'Code de double authentification requis', mfa: 'verify' }, { status: 401 });

// Tableau de bord du propriétaire du produit : chauffeurs, abonnements, hôtels, activité.
export async function GET() {
  if (!configured) return notConfigured();
  const me = await admin();
  if (!me) return unauthorized();
  if (me.setup) return NextResponse.json({ error: 'Active la double authentification', mfa: 'setup' }, { status: 401 });
  if (me.mfa) return mfaNeeded();
  const svc = serviceClient();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [members, profiles, companies, subs, bookings, partners, devices, pushes] = await Promise.all([
    svc.from('company_members').select('company_id, user_id, role, slug, city, joined_at, suspended_at, suspended_reason').eq('active', true),
    svc.from('profiles').select('id, first_name, last_name, email, phone, role, created_at'),
    svc.from('companies').select('id, name, siret, address'),
    svc.from('subscriptions').select('*'),
    svc.from('bookings').select('driver_id, status, source, price_final, price_estimate, created_at, partner_id').gte('created_at', since),
    svc.from('partners').select('id, name, kind, created_at'),
    svc.from('devices').select('driver_id, last_seen'),
    svc.from('push_subscriptions').select('user_id'),
  ]).then((r) => r.map((x) => x.data || []));
  const drivers = members.map((m) => {
    const p = profiles.find((x) => x.id === m.user_id) || {}; const co = companies.find((x) => x.id === m.company_id) || {};
    const s = subs.find((x) => x.company_id === m.company_id) || {}; const bk = bookings.filter((b) => b.driver_id === m.user_id);
    const car = devices.find((d) => d.driver_id === m.user_id);
    return {
      id: m.user_id, companyId: m.company_id, name: `${p.first_name || ''} ${p.last_name || ''}`.trim(), email: p.email, phone: p.phone, slug: m.slug, city: m.city,
      company: co.name, siret: co.siret, role: m.role, since: p.created_at, sub: s.status || 'trial', install: Boolean(s.install_paid), founder: Boolean(s.founder), price: (s.price_cents || 0) / 100, trialEnds: s.trial_ends_at || null, referrals: subs.filter((x) => x.referred_by === m.company_id).length, paid: Boolean(s.stripe_subscription), freeForever: Boolean(s.free_forever),
      bookings30: bk.length, done30: bk.filter((b) => b.status === 'done').length, direct30: bk.filter((b) => ['qr', 'nfc', 'link', 'client_app'].includes(b.source)).length,
      revenue30: bk.filter((b) => b.status === 'done').reduce((a, b) => a + Number(b.price_final ?? b.price_estimate ?? 0), 0),
      carSeen: car?.last_seen || null, push: pushes.some((x) => x.user_id === m.user_id), suspended: Boolean(m.suspended_at), suspendedReason: m.suspended_reason || '',
    };
  }).sort((a, b) => (b.since || '').localeCompare(a.since || ''));
  // anti-triche : comptes qui reprennent le SIRET, le registre VTC, la carte pro ou le téléphone d'un compte plus ancien
  await Promise.all(drivers.filter((x) => x.role === 'owner').map(async (x) => {
    const { data: dup } = await svc.rpc('duplicate_of', { c: x.companyId });
    if (dup) x.duplicateOf = drivers.find((y) => y.companyId === dup && y.role === 'owner')?.name || 'un autre compte';
  }));
  const DAY = 864e5, now = Date.now();
  const dayKey = (t) => new Date(t).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
  const days = (n) => [...Array(n)].map((_, i) => dayKey(now - (n - 1 - i) * DAY));
  const ownerSubs = subs.filter((s) => members.some((m) => m.company_id === s.company_id && m.role === 'owner'));
  const withCard = (s) => Boolean(s.stripe_subscription) && ['trial', 'active'].includes(s.status);
  const active = ownerSubs.filter((s) => s.status === 'active');
  const trialCard = ownerSubs.filter((s) => s.status === 'trial' && s.stripe_subscription);
  const trialNoCard = ownerSubs.filter((s) => s.status === 'trial' && !s.stripe_subscription);
  const pastDue = ownerSubs.filter((s) => s.status === 'past_due');
  const cancelled = ownerSubs.filter((s) => s.status === 'cancelled');
  const mrr = active.reduce((a, s) => a + s.price_cents, 0) / 100;
  const mrrNext = trialCard.reduce((a, s) => a + s.price_cents, 0) / 100;
  const decided = active.length + cancelled.length + pastDue.length;
  const { data: sec } = await svc.from('security_events').select('kind, at').gte('at', new Date(now - DAY).toISOString()).limit(2000);
  const [{ data: vdocs }, { data: vstate }] = await Promise.all([
    svc.from('driver_documents').select('*').order('uploaded_at', { ascending: false }).limit(500),
    svc.from('driver_verification').select('*'),
  ]);
  const toCheck = [...new Set((vdocs || []).map((x) => x.driver_id))];
  const verifications = await Promise.all(toCheck.map(async (id) => {
    const docs = (vdocs || []).filter((x) => x.driver_id === id);
    // anti-usurpation : la même photo ou le même fichier déjà envoyé par un autre chauffeur
    const signed = await Promise.all(docs.map(async (x) => ({ id: x.id, kind: x.kind, status: x.status, reason: x.reason, expires: x.expires_on, at: x.uploaded_at, mime: x.mime,
      reused: (vdocs || []).some((y) => y.sha256 === x.sha256 && y.driver_id !== id),
      url: (await svc.storage.from('driver-docs').createSignedUrl(x.path, 300)).data?.signedUrl || null })));
    const p = profiles.find((y) => y.id === id) || {};
    const vs = (vstate || []).find((y) => y.driver_id === id);
    const dm = drivers.find((y) => y.id === id) || {};
    return { driverId: id, phone: p.phone || '', siret: dm.siret || '', company: dm.company || '', duplicateOf: dm.duplicateOf || null, name: `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.email, email: p.email, status: vs?.status || 'pending', note: vs?.note || '', docs: signed };
  }));
  // détection de fraude : alertes ouvertes et score de risque par compte
  const { data: fe } = await svc.from('fraud_events').select('*').gte('at', new Date(now - 60 * DAY).toISOString()).order('at', { ascending: false }).limit(400);
  const who = (uid) => { const p = profiles.find((y) => y.id === uid); return p ? `${p.first_name || ''} ${p.last_name || ''}`.trim() || p.email : null; };
  const fraud = (fe || []).map((x) => ({ id: x.id, kind: x.kind, label: (FRAUD[x.kind] || [x.kind])[0], severity: x.severity, userId: x.user_id, name: who(x.user_id), companyId: drivers.find((y) => y.id === x.user_id)?.companyId || null, bookingId: x.booking_id, detail: x.detail, at: x.at, resolved: Boolean(x.resolved_at) }));
  const risk = {}; for (const x of fraud) if (!x.resolved && x.userId) risk[x.userId] = (risk[x.userId] || 0) + x.severity;
  drivers.forEach((x) => { x.risk = risk[x.id] || 0; });
  const { data: survey } = await svc.from('survey_answers').select('*').order('created_at', { ascending: false }).limit(500);
  const { data: wl } = await svc.from('waitlist').select('product, name, email, phone, city, car, has_carplay, created_at').order('created_at', { ascending: false }).limit(1000);
  const settings = (await svc.from('billing_settings').select('*').eq('id', 1).maybeSingle()).data || { launch_seats: 100 };
  const founders = subs.filter((s) => s.founder).length;
  const referred = subs.filter((s) => s.referred_by);
  const driverName = (cid) => drivers.find((d) => d.companyId === cid && d.role === 'owner')?.name || '—';
  const signups = days(30).map((k) => ({ day: k, drivers: profiles.filter((p) => ['driver', 'admin'].includes(p.role) && p.created_at && dayKey(p.created_at) === k).length, partners: partners.filter((x) => x.created_at && dayKey(x.created_at) === k).length }));
  const rides = days(30).map((k) => { const bk = bookings.filter((b) => dayKey(b.created_at) === k); return { day: k, total: bk.length, done: bk.filter((b) => b.status === 'done').length, direct: bk.filter((b) => ['qr', 'nfc', 'link', 'client_app'].includes(b.source)).length, hotel: bk.filter((b) => b.partner_id).length }; });
  const soon = ownerSubs.filter((s) => s.status === 'trial' && s.trial_ends_at && new Date(s.trial_ends_at) - now < 7 * DAY && new Date(s.trial_ends_at) > now)
    .map((s) => ({ companyId: s.company_id, name: driverName(s.company_id), ends: s.trial_ends_at, card: Boolean(s.stripe_subscription) })).sort((x, y) => x.ends.localeCompare(y.ends));
  const parents = {};
  referred.forEach((s) => { const k = s.referred_by; parents[k] = parents[k] || { companyId: k, name: driverName(k), code: subs.find((x) => x.company_id === k)?.referral_code, invited: 0, paid: 0, blocked: 0 }; parents[k].invited++; if (s.referral_rewarded && !s.referral_blocked) parents[k].paid++; if (s.referral_blocked) parents[k].blocked++; });
  const feed = [
    ...profiles.filter((p) => p.created_at && ['driver', 'admin', 'partner'].includes(p.role)).map((p) => ({ at: p.created_at, text: `${`${p.first_name || ''} ${p.last_name || ''}`.trim() || p.email} s’est inscrit${p.role === 'partner' ? ' (établissement)' : ''}` })),
    ...bookings.filter((b) => b.status === 'done').map((b) => ({ at: b.created_at, text: `Course terminée : ${Number(b.price_final ?? b.price_estimate ?? 0).toLocaleString('fr-FR')} €` })),
  ].sort((x, y) => y.at.localeCompare(x.at)).slice(0, 25);
  return NextResponse.json({
    totals: {
      drivers: ownerSubs.length, trialNoCard: trialNoCard.length, trialCard: trialCard.length, paying: active.length, pastDue: pastDue.length, cancelled: cancelled.length,
      mrr, mrrNext, arr: mrr * 12, conversion: decided ? Math.round((active.length / decided) * 100) : null,
      freeDays: settings.free_days || null, freeRides: settings.free_rides ?? 10, seats: settings.launch_seats, seatsLeft: Math.max(0, settings.launch_seats - founders), launchPrice: (settings.launch_price_cents || 0) / 100, price: (settings.price_cents || 0) / 100,
      partners: partners.length, bookings30: bookings.length, done30: bookings.filter((b) => b.status === 'done').length,
      direct30: bookings.filter((b) => ['qr', 'nfc', 'link', 'client_app'].includes(b.source)).length, hotel30: bookings.filter((b) => b.partner_id).length,
      rideRevenue30: bookings.filter((b) => b.status === 'done').reduce((a, b) => a + Number(b.price_final ?? b.price_estimate ?? 0), 0),
      referred: referred.length, rewarded: referred.filter((s) => s.referral_rewarded && !s.referral_blocked).length, blocked: referred.filter((s) => s.referral_blocked).length,
      blocked24: (sec || []).length, blockedKinds: Object.entries((sec || []).reduce((a, e) => ({ ...a, [e.kind]: (a[e.kind] || 0) + 1 }), {})),
      cars: devices.filter((x) => x.last_seen && now - new Date(x.last_seen) < 7 * DAY).length, push: new Set(pushes.map((x) => x.user_id)).size,
    },
    funnel: [['Inscrits', ownerSubs.length], ['Paiement enregistré', ownerSubs.filter(withCard).length + pastDue.length], ['Payants', active.length]],
    nfc: ownerSubs.filter((s) => s.nfc_status && s.nfc_status !== 'none').map((s) => {
      const c = companies.find((x) => x.id === s.company_id) || {};
      const d = drivers.find((x) => x.companyId === s.company_id && x.role === 'owner') || {};
      return { companyId: s.company_id, name: d.name || c.name, phone: d.phone, email: d.email, address: c.address || '', status: s.nfc_status, sentAt: s.nfc_sent_at };
    }),
    waitlist: wl || [],
    survey: survey || [],
    verifications: verifications.sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1)), mfaOn: Boolean(me.mfaOn),
    fraud, signups, rides, soon, referrers: Object.values(parents).sort((x, y) => y.paid - x.paid || y.invited - x.invited), feed, updated: new Date().toISOString(),
    drivers, partners: partners.map((x) => ({ ...x, bookings30: bookings.filter((b) => b.partner_id === x.id).length })),
  });
}

export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  if (!configured) return notConfigured();
  const a = await req.json().catch(() => ({}));
  const me = await admin();
  if (!me) return unauthorized();
  if (me.setup || me.mfa) return mfaNeeded();
  await logSecurity('admin', ipOf(req), JSON.stringify({ by: me?.email, ...a }).slice(0, 200));
  const svc = serviceClient();
  if (a.action === 'nfc' && a.companyId) {
    await svc.from('subscriptions').update({ nfc_status: a.sent ? 'sent' : 'to_send', nfc_sent_at: a.sent ? new Date().toISOString() : null }).eq('company_id', a.companyId);
  }
  if (a.action === 'doc' && a.id) {
    await svc.from('driver_documents').update({ status: a.ok ? 'ok' : 'rejected', reason: a.ok ? null : String(a.reason || 'Pièce illisible ou non conforme').slice(0, 200), reviewed_at: new Date().toISOString(), reviewed_by: me.id }).eq('id', a.id);
  }
  if (a.action === 'verify' && a.driverId && a.status === 'verified') {
    // intransigeant : on ne valide un chauffeur que si toutes les pièces obligatoires sont validées et à jour
    const { data: mem } = await svc.from('company_members').select('company_id').eq('user_id', a.driverId).limit(1).maybeSingle();
    const { data: co } = mem ? await svc.from('companies').select('kind').eq('id', mem.company_id).maybeSingle() : { data: null };
    const { data: dd } = await svc.from('driver_documents').select('kind, status, expires_on').eq('driver_id', a.driverId);
    const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
    const miss = docsFor(co?.kind).filter((x) => !x.optional).filter((x) => { const g = (dd || []).find((y) => y.kind === x.kind); return !g || g.status !== 'ok' || (g.expires_on && g.expires_on <= today); });
    const { data: dupOf } = mem ? await svc.rpc('duplicate_of', { c: mem.company_id }) : { data: null };
    if (dupOf) return NextResponse.json({ error: 'Impossible de valider : ce compte reprend l’identité, la carte bancaire ou l’appareil d’un autre compte.' }, { status: 400 });
    const { data: au } = await svc.auth.admin.getUserById(a.driverId);
    const um = au?.user?.user_metadata || {};
    if (um.terms_version !== TERMS_VERSION || um.certified !== true) return NextResponse.json({ error: 'Impossible de valider : le chauffeur n’a pas encore accepté les conditions en vigueur ni certifié sa situation (il le fera à sa prochaine connexion).' }, { status: 400 });
    if (miss.length) return NextResponse.json({ error: `Impossible de valider : pièces manquantes, refusées ou expirées (${miss.map((x) => x.label).join(', ')}). Valide d’abord chaque pièce.` }, { status: 400 });
  }
  if (a.action === 'verify' && a.driverId && ['verified', 'rejected', 'pending'].includes(a.status)) {
    await svc.from('driver_verification').upsert({ driver_id: a.driverId, status: a.status, note: a.status === 'rejected' ? String(a.note || 'Des pièces sont à corriger').slice(0, 300) : null, verified_at: a.status === 'verified' ? new Date().toISOString() : null, verified_by: a.status === 'verified' ? me.id : null, updated_at: new Date().toISOString() });
  }
  if (a.action === 'fraudResolve' && a.id) {
    await svc.from('fraud_events').update({ resolved_at: new Date().toISOString(), resolved_by: me.id }).eq('id', Number(a.id));
  }
  if (a.action === 'suspend' && a.userId) {
    await svc.from('company_members').update(a.on ? { suspended_at: new Date().toISOString(), suspended_reason: String(a.reason || 'Fraude').slice(0, 200) } : { suspended_at: null, suspended_reason: null }).eq('user_id', a.userId);
    if (a.on) await svc.from('driver_sessions').update({ revoked: true }).eq('user_id', a.userId);
  }
  if (a.action === 'freeDays') {
    const n = Number(a.days);
    await svc.from('billing_settings').update({ free_days: Number.isInteger(n) && n >= 1 && n <= 365 ? n : null }).eq('id', 1);
  }
  if (a.action === 'free' && a.companyId) {
    await serviceClient().from('subscriptions').update({ free_forever: Boolean(a.on) }).eq('company_id', a.companyId);
  }
  if (a.action === 'sub' && ['trial', 'active', 'past_due', 'cancelled'].includes(a.status)) {
    await serviceClient().from('subscriptions').upsert({ company_id: a.companyId, status: a.status, ...(a.install !== undefined ? { install_paid: Boolean(a.install) } : {}) });
  }
  return GET();
}
