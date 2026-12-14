import { NextResponse } from 'next/server';
import { driverBySlug, clean } from '@/lib/db';
import { serviceClient, configured } from '@/lib/supa';
import { notifyUser } from '@/lib/push';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const SRC = { qr: 'qr', nfc: 'nfc', lien: 'link', client: 'client_app' };

// Un client termine le tuto sur la page d'un chauffeur : il rejoint la liste « Mes clients » et le chauffeur est prévenu.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'signup', 10, 3600); if (r) return r; }
  if (!configured) return NextResponse.json({ ok: false });
  const b = await req.json().catch(() => ({}));
  const name = clean(b.name, 80), phone = clean(b.phone, 30);
  if (!name || String(phone).replace(/\D/g, '').length < 9) return NextResponse.json({ ok: false }, { status: 400 });
  const d = await driverBySlug(clean(b.slug, 60) || '');
  if (!d) return NextResponse.json({ ok: false }, { status: 404 });
  const { data } = await serviceClient().from('client_signups')
    .upsert({ driver_id: d.member.user_id, name, phone, source: SRC[b.source] || 'link' }, { onConflict: 'driver_id,phone', ignoreDuplicates: true })
    .select('id');
  if (data?.length) {
    await notifyUser(d.member.user_id, { title: `Nouveau client : ${name}`, body: `${phone} vient de s’inscrire sur votre appli de réservation.`, url: '/app?tab=moi', tag: `client-${data[0].id}` }).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
