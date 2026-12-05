import { NextResponse } from 'next/server';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { notConfigured, unauthorized } from '@/lib/auth';

export const dynamic = 'force-dynamic';

async function admin() {
  const { data: { user } } = await userClient().auth.getUser();
  if (!user) return null;
  const { data } = await serviceClient().from('profiles').select('role').eq('id', user.id).maybeSingle();
  return data?.role === 'admin' ? user : null;
}

// Tableau de bord du propriétaire du produit : chauffeurs, abonnements, hôtels, activité.
export async function GET() {
  if (!configured) return notConfigured();
  if (!(await admin())) return unauthorized();
  const svc = serviceClient();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [members, profiles, companies, subs, bookings, partners, devices, pushes] = await Promise.all([
    svc.from('company_members').select('company_id, user_id, role, slug, city, joined_at').eq('active', true),
    svc.from('profiles').select('id, first_name, last_name, email, phone, role, created_at'),
    svc.from('companies').select('id, name, siret'),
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
      company: co.name, siret: co.siret, role: m.role, since: p.created_at, sub: s.status || 'trial', install: Boolean(s.install_paid), founder: Boolean(s.founder), price: (s.price_cents || 0) / 100, trialEnds: s.trial_ends_at || null, referrals: subs.filter((x) => x.referred_by === m.company_id).length, paid: Boolean(s.stripe_subscription),
      bookings30: bk.length, done30: bk.filter((b) => b.status === 'done').length, direct30: bk.filter((b) => ['qr', 'nfc', 'link', 'client_app'].includes(b.source)).length,
      revenue30: bk.filter((b) => b.status === 'done').reduce((a, b) => a + Number(b.price_final ?? b.price_estimate ?? 0), 0),
      carSeen: car?.last_seen || null, push: pushes.some((x) => x.user_id === m.user_id),
    };
  }).sort((a, b) => (b.since || '').localeCompare(a.since || ''));
  const paying = new Set(subs.filter((s) => s.status === 'active').map((s) => s.company_id));
  const seats = drivers.filter((d) => paying.has(d.companyId)).length;
  return NextResponse.json({
    totals: { drivers: drivers.length, paying: seats, mrr: seats * 30, partners: partners.length, bookings30: bookings.length, direct30: drivers.reduce((a, d) => a + d.direct30, 0) },
    drivers, partners: partners.map((x) => ({ ...x, bookings30: bookings.filter((b) => b.partner_id === x.id).length })),
  });
}

export async function POST(req) {
  if (!configured) return notConfigured();
  if (!(await admin())) return unauthorized();
  const a = await req.json().catch(() => ({}));
  if (a.action === 'sub' && ['trial', 'active', 'past_due', 'cancelled'].includes(a.status)) {
    await serviceClient().from('subscriptions').upsert({ company_id: a.companyId, status: a.status, ...(a.install !== undefined ? { install_paid: Boolean(a.install) } : {}) });
  }
  return GET();
}
