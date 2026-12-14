import { NextResponse } from 'next/server';
import { serviceClient, userClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { vapidKeys, notifyUser } from '@/lib/push';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!configured) return notConfigured();
  return NextResponse.json({ publicKey: (await vapidKeys()).publicKey });
}

// Abonnement aux notifications : chauffeur / hôtel connecté, ou client pour sa course (lien secret).
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'push', 30, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  if (b.test) {
    const { data: { user } } = await (await userClient()).auth.getUser();
    if (!user) return NextResponse.json({ error: 'Connecte-toi' }, { status: 401 });
    const sent = await notifyUser(user.id, { title: 'Nouvelle réservation (test)', body: 'Les notifications HMZ Drive marchent sur ce téléphone.', url: '/app', tag: 'test', kind: 'resa' });
    return NextResponse.json({ sent });
  }
  const s = b.subscription;
  if (!s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth || !/^https:\/\//.test(s.endpoint)) return NextResponse.json({ error: 'Abonnement invalide' }, { status: 400 });
  const row = { endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, user_id: null, booking_id: null };
  if (b.booking && /^[0-9a-f-]{36}$/.test(b.booking)) {
    const { data } = await serviceClient().from('bookings').select('id').eq('id', b.booking).maybeSingle();
    if (!data) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
    row.booking_id = data.id;
  } else {
    const { data: { user } } = await (await userClient()).auth.getUser();
    if (!user) return NextResponse.json({ error: 'Connecte-toi' }, { status: 401 });
    row.user_id = user.id;
  }
  const { error } = await serviceClient().from('push_subscriptions').upsert(row, { onConflict: 'endpoint,booking_id' });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
