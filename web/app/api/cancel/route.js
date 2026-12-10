import { NextResponse } from 'next/server';
import { flag } from '@/lib/fraud';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { notifyUser } from '@/lib/push';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Annulation par le client (lien secret de sa réservation). Frais du chauffeur si la course confirmée commence dans moins de 2 h.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'cancel', 20, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(b.booking || '')) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  const svc = serviceClient();
  const { data: bk } = await svc.from('bookings').select('*').eq('id', b.booking).maybeSingle();
  if (!bk || !['pending', 'accepted'].includes(bk.status)) return NextResponse.json({ error: 'Cette course ne peut plus être annulée' }, { status: 400 });
  // une course acceptée dont l'heure est passée ne s'annule plus (elle a pu avoir lieu)
  if (bk.status === 'accepted' && Date.parse(bk.pickup_at) < Date.now()) { await flag('cancel-late-try', { userId: bk.driver_id, bookingId: bk.id }); return NextResponse.json({ error: 'L’heure de la course est passée : contactez votre chauffeur' }, { status: 400 }); }
  const { data: r } = await svc.from('rates').select('cancel_fee').eq('driver_id', bk.driver_id).maybeSingle();
  const late = bk.status === 'accepted' && Date.parse(bk.pickup_at) - Date.now() < 2 * 36e5;
  const fee = late ? Number(r?.cancel_fee || 0) : 0;
  if (b.check) return NextResponse.json({ fee });
  await svc.from('bookings').update({ status: 'cancelled', price_detail: { ...(bk.price_detail || {}), cancelFee: fee } }).eq('id', bk.id);
  await svc.from('booking_messages').insert({ booking_id: bk.id, sender: 'system', body: fee ? `Annulée par le client. Frais d'annulation : ${fee} €.` : 'Annulée par le client.' });
  // plus aucune offre en cours pour cette course, et l'établissement est prévenu
  await svc.from('booking_offers').update({ status: 'expired' }).eq('booking_id', bk.id).in('status', ['waiting', 'offered']);
  await svc.from('ride_swaps').delete().eq('booking_id', bk.id);
  if (bk.partner_id) {
    const { data: staff } = await svc.from('partner_members').select('user_id').eq('partner_id', bk.partner_id);
    for (const s of staff || []) await notifyUser(s.user_id, { title: `${bk.guest_name || 'Votre client'} a annulé sa course`, body: new Date(bk.pickup_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit' }), url: '/hotel?tab=rides' }).catch(() => {});
  }
  if (bk.driver_id) await notifyUser(bk.driver_id, { title: 'Course annulée par le client', body: `${bk.guest_name || 'Client'} · ${new Date(bk.pickup_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit' })}${fee ? ` · frais ${fee} €` : ''}`, url: '/app?tab=resa' }).catch(() => {});
  return NextResponse.json({ ok: true, fee });
}
