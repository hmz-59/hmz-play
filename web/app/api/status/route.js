import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { driverBySlug, clean } from '@/lib/db';
import { notConfigured } from '@/lib/auth';
import { limit } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Suivi côté client : réponse du chauffeur, en route (position), arrivé, terminé.
export async function GET(req) {
  { const r = await limit(req, 'status', 600, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const svc = serviceClient();
  // lien de partage à un proche : lecture seule, sans annulation, messages ni téléphone
  const t = clean(new URL(req.url).searchParams.get('t'), 40);
  let id = clean(new URL(req.url).searchParams.get('id'), 40);
  const view = Boolean(t);
  if (view) {
    if (!/^[0-9a-f]{32}$/.test(t)) return NextResponse.json({ error: 'Lien introuvable' }, { status: 404 });
    const { data: ev } = await svc.from('booking_events').select('booking_id').eq('type', 'share').eq('data->>token', t).maybeSingle();
    if (!ev) return NextResponse.json({ error: 'Lien introuvable' }, { status: 404 });
    id = ev.booking_id;
  }
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 });
  const { data: b } = await svc.from('bookings').select('id, status, price_estimate, price_final, driver_id, pay_mode, partner_id, from_address, to_address, stops, change_request, pickup_at, from_lat, from_lon, refuse_reason').eq('id', id).maybeSingle();
  if (!b) return NextResponse.json({ error: 'Réservation introuvable' }, { status: 404 });
  // course en attente : le relais vers le réseau avance aussi quand le client suit sa course
  if (b.status === 'pending' && !b.driver_id) {
    try { await svc.rpc('advance_offers'); } catch { /* rien */ }
    const { pushOffers } = await import('@/lib/notify');
    await pushOffers().catch(() => {});
    const { data: nb } = await svc.from('bookings').select('status, driver_id').eq('id', id).maybeSingle();
    if (nb) Object.assign(b, nb);
  }
  const showCar = ['accepted', 'enroute', 'arrived'].includes(b.status) && b.driver_id;
  const [{ data: m }, { data: pos }, { data: bon }, { data: rv }, { data: pa }, { data: veh }] = await Promise.all([
    b.driver_id ? svc.from('company_members').select('slug').eq('user_id', b.driver_id).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    b.status === 'enroute' ? svc.from('live_positions').select('lat, lon, at').eq('booking_id', id).maybeSingle() : Promise.resolve({ data: null }),
    svc.from('documents').select('number').eq('booking_id', id).eq('type', 'bon').maybeSingle(),
    b.status === 'done' ? svc.from('booking_reviews').select('rating').eq('booking_id', id).maybeSingle() : Promise.resolve({ data: null }),
    b.partner_id ? svc.from('partners').select('name, google_review_url, brand_color, logo_url, cover_url').eq('id', b.partner_id).maybeSingle() : Promise.resolve({ data: null }),
    // la plaque n'est montrée qu'au client dont la course est confirmée, pour qu'il repère la voiture
    showCar ? svc.from('vehicles').select('plate').eq('driver_id', b.driver_id).limit(1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const d = m ? await driverBySlug(m.slug) : null;
  const fresh = pos && Date.now() - Date.parse(pos.at) < 10 * 60e3 ? { lat: pos.lat, lon: pos.lon, at: pos.at } : null;
  if (view) {
    // le proche voit l'arrivée, la voiture et la destination ; plus rien une fois la course finie depuis 2 h
    if (['done', 'cancelled', 'refused'].includes(b.status) && Date.now() - Date.parse(b.pickup_at) > 2 * 36e5) return NextResponse.json({ error: 'Ce trajet est terminé' }, { status: 410 });
    return NextResponse.json({ view: true, status: b.status, driver: d?.public ? { name: d.public.name, car: d.public.car, color: d.public.color } : null, pos: fresh, to: b.to_address, at: b.pickup_at, pickup: b.from_lat && b.from_lon ? { lat: Number(b.from_lat), lon: Number(b.from_lon) } : null, plate: veh?.plate || null });
  }
  return NextResponse.json({ status: b.status, reason: ['refused', 'cancelled'].includes(b.status) ? b.refuse_reason || null : null, price: b.price_final ?? b.price_estimate ?? null, driver: d?.public || null, pos: fresh, bon: bon?.number || null, payMode: b.pay_mode || 'driver', place: pa?.name || null, placeReview: pa?.google_review_url || null, reviewed: Boolean(rv), brand: pa ? { name: pa.name, color: pa.brand_color || null, logo: pa.logo_url || null, cover: pa.cover_url || null } : null, from: b.from_address, to: b.to_address, stops: (b.stops || []).map((x) => x.text), change: b.change_request ? { stops: (b.change_request.stops || []).map((x) => x.text), price: b.change_request.price } : null, at: b.pickup_at, pickup: b.from_lat && b.from_lon ? { lat: Number(b.from_lat), lon: Number(b.from_lon) } : null, plate: veh?.plate || null });
}
