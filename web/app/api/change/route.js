import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { driverBySlug } from '@/lib/db';
import { quote } from '@/lib/quote';
import { notifyUser } from '@/lib/push';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const paris = (iso) => {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }),
    time: d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }),
  };
};

// Le client ajoute (ou retire) un arrêt après avoir réservé, depuis le lien secret de sa course.
// check: true → nouveau prix seulement. Sinon : course pas encore acceptée → appliqué tout de suite ;
// course acceptée → demande envoyée au chauffeur, qui accepte ou refuse le nouveau prix.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'change', 30, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(b.booking || '')) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  const svc = serviceClient();
  const { data: bk } = await svc.from('bookings').select('*').eq('id', b.booking).maybeSingle();
  if (!bk || !['pending', 'accepted'].includes(bk.status)) return NextResponse.json({ error: 'Cette course ne peut plus être modifiée : appelez votre chauffeur.' }, { status: 400 });
  const { data: m } = await svc.from('company_members').select('slug').eq('user_id', bk.driver_id).maybeSingle();
  const d = m?.slug ? await driverBySlug(m.slug) : null;
  if (!d) return NextResponse.json({ error: 'Chauffeur introuvable' }, { status: 404 });
  const stops = (Array.isArray(b.stops) ? b.stops : []).slice(0, 3);
  const { date, time } = paris(bk.pickup_at);
  const q = await quote(d, { from: bk.from_address, to: bk.to_address, fromLat: bk.from_lat, fromLon: bk.from_lon, toLat: bk.to_lat, toLon: bk.to_lon, stops, date, time, app: bk.source === 'client_app' }).catch(() => null);
  if (!q) return NextResponse.json({ error: 'Itinéraire introuvable : vérifiez l’adresse de l’arrêt' }, { status: 422 });
  const was = Number(bk.price_final ?? bk.price_estimate ?? 0) || null;
  if (b.check) return NextResponse.json({ price: q.price, km: q.km, min: q.min, was, stops: q.stops });
  const names = q.stops.map((x) => x.text).join(' · ') || 'aucun arrêt';
  if (bk.status === 'pending') {
    await svc.from('bookings').update({ stops: q.stops, distance_km: q.km, duration_min: q.min, price_estimate: q.price, price_detail: q.detail, change_request: null }).eq('id', bk.id);
    await svc.from('booking_messages').insert({ booking_id: bk.id, sender: 'system', body: `Trajet modifié par le client : ${names}. Nouveau prix estimé : ${q.price} €.` });
    await notifyUser(bk.driver_id, { title: 'Demande modifiée', body: `${bk.guest_name || 'Le client'} : ${names} · ${q.price} €`, url: '/app?tab=resa', tag: `resa-${bk.id}`, kind: 'resa' }).catch(() => {});
    return NextResponse.json({ ok: true, applied: true, price: q.price });
  }
  const change = { stops: q.stops, price: q.price, km: q.km, min: q.min, detail: q.detail, was, at: new Date().toISOString() };
  await svc.from('bookings').update({ change_request: change }).eq('id', bk.id);
  await svc.from('booking_messages').insert({ booking_id: bk.id, sender: 'system', body: `Le client demande un changement : ${names}. Nouveau prix : ${q.price} €${was ? ` (au lieu de ${was} €)` : ''}. En attente de l’accord du chauffeur.` });
  await notifyUser(bk.driver_id, { title: 'Arrêt demandé par le client', body: `${bk.guest_name || 'Le client'} : ${names} · ${q.price} €${was ? ` au lieu de ${was} €` : ''}. Touchez pour accepter ou refuser.`, url: '/app?tab=resa', tag: `chg-${bk.id}`, kind: 'resa' }).catch(() => {});
  return NextResponse.json({ ok: true, applied: false, price: q.price });
}
