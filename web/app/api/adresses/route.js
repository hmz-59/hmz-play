import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');
const KIND = { hotel: 'Hôtel', restaurant: 'Restaurant', bar: 'Bar', sante: 'Santé', entreprise: 'Entreprise', evenement: 'Événements', conciergerie: 'Conciergerie', autre: 'Adresse' };

// Les bonnes adresses d'un chauffeur : les établissements avec qui il travaille, recommandés à ses passagers.
async function driverOf(q) {
  const svc = serviceClient();
  if (okId(q.get('booking'))) {
    const { data } = await svc.from('bookings').select('driver_id, partner_id').eq('id', q.get('booking')).maybeSingle();
    return data?.driver_id ? { driver: data.driver_id, skip: data.partner_id } : null;
  }
  const slug = String(q.get('slug') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  if (!slug) return null;
  const { data } = await svc.from('company_members').select('user_id').eq('slug', slug).maybeSingle();
  return data ? { driver: data.user_id, skip: null } : null;
}

export async function GET(req) {
  { const r = await limit(req, 'guide', 300, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const q = new URL(req.url).searchParams;
  if (q.get('all') === '1') return NextResponse.json({ places: await allPlaces() });
  const who = await driverOf(q);
  if (!who) return NextResponse.json({ places: [] });
  const svc = serviceClient();
  const { data: links } = await svc.from('partner_drivers').select('partner_id').eq('driver_id', who.driver).eq('status', 'accepted');
  const ids = (links || []).map((l) => l.partner_id).filter((id) => id !== who.skip);
  if (!ids.length) return NextResponse.json({ places: [] });
  const { data: ps } = await svc.from('partners').select('id, name, kind, address, guide_blurb, logo_url, brand_color').in('id', ids).eq('guide_on', true).not('address', 'is', null).limit(40);
  // les établissements qui envoient le plus de courses aux chauffeurs passent en premier
  const { data: sent } = await svc.rpc('partner_rides_sent', { ids: (ps || []).map((p) => p.id) });
  const score = Object.fromEntries((sent || []).map((x) => [x.partner_id, x.sent]));
  const places = (ps || []).sort((a, b) => (score[b.id] || 0) - (score[a.id] || 0)).slice(0, 8)
    .map((p) => ({ id: p.id, name: p.name, kind: KIND[p.kind] || 'Adresse', address: p.address, blurb: p.guide_blurb || '', logo: p.logo_url || null, color: p.brand_color || null }));
  if (places.length) await svc.rpc('guide_hit', { p: places.map((p) => p.id), is_click: false });
  return NextResponse.json({ places });
}

// Le carnet d'adresses des particuliers : tous les établissements partenaires,
// ceux qui envoient le plus de courses aux chauffeurs en premier.
async function allPlaces() {
  const svc = serviceClient();
  const { data: ps } = await svc.from('partners').select('id, name, kind, address, guide_blurb, logo_url, cover_url, brand_color, tagline').eq('guide_on', true).not('address', 'is', null).limit(60);
  if (!ps?.length) return [];
  const { data: sent } = await svc.rpc('partner_rides_sent', { ids: ps.map((p) => p.id) });
  const score = Object.fromEntries((sent || []).map((x) => [x.partner_id, x.sent]));
  const places = ps.sort((a, b) => (score[b.id] || 0) - (score[a.id] || 0) || Number(Boolean(b.cover_url)) - Number(Boolean(a.cover_url))).slice(0, 12)
    .map((p) => ({ id: p.id, name: p.name, kind: KIND[p.kind] || 'Adresse', address: p.address, blurb: p.guide_blurb || p.tagline || '', logo: p.logo_url || null, cover: p.cover_url || null, color: p.brand_color || null }));
  await svc.rpc('guide_hit', { p: places.map((p) => p.id), is_click: false });
  return places;
}

// un clic (itinéraire) : compté pour l'établissement, visible dans son bilan
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'guideclick', 60, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  if (!okId(b.id)) return NextResponse.json({ ok: false });
  await serviceClient().rpc('guide_hit', { p: [b.id], is_click: true });
  return NextResponse.json({ ok: true });
}
