import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { clean } from '@/lib/db';
import { createPartnerBooking } from '@/lib/partner';
import { aiOn } from '@/lib/ai';
import { limit, sameOrigin, forbidden, ipOf, logSecurity } from '@/lib/guard';

export const dynamic = 'force-dynamic';

const codeOf = (v) => clean(v, 12).toUpperCase().replace(/[^0-9A-F]/g, '');
async function partnerByCode(code) {
  if (code.length !== 8) return null;
  const { data } = await serviceClient().from('partners').select('id, name, kind, address, qr_enabled, concierge_on, brand_color, logo_url, cover_url, tagline').eq('public_code', code).maybeSingle();
  return data && data.qr_enabled ? data : null;
}

// Page du QR / NFC posé dans l'établissement : nom et adresse (départ), rien d'autre.
export async function GET(req) {
  { const r = await limit(req, 'etab-view', 120, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const q = new URL(req.url).searchParams;
  if (q.get('equipe')) { // lien d'équipe : seulement le nom, pour la page d'inscription
    const c = clean(q.get('equipe'), 16).toUpperCase().replace(/[^0-9A-F]/g, '');
    const { data } = c.length === 16 ? await serviceClient().from('partners').select('name').eq('staff_code', c).maybeSingle() : { data: null };
    return data ? NextResponse.json({ name: data.name }) : NextResponse.json({ error: 'Lien d’équipe inconnu' }, { status: 404 });
  }
  const p = await partnerByCode(codeOf(q.get('code')));
  if (!p) return NextResponse.json({ error: 'Ce QR code n’est plus actif' }, { status: 404 });
  return NextResponse.json({ name: p.name, kind: p.kind, address: p.address || '', concierge: aiOn && p.concierge_on !== false, brand: { color: p.brand_color || null, logo: p.logo_url || null, cover: p.cover_url || null, tagline: p.tagline || '' } });
}

// Le client réserve lui-même : la course part aux chauffeurs de l'établissement, la réception est prévenue.
export async function POST(req) {
  if (!configured) return notConfigured();
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'etab-book', 4, 3600); if (r) return r; }
  const b = await req.json().catch(() => ({}));
  if (b.website) { await logSecurity('etab-bot', ipOf(req)); return NextResponse.json({ error: 'Réessayez dans un instant' }, { status: 400 }); }
  const p = await partnerByCode(codeOf(b.code));
  if (!p) return NextResponse.json({ error: 'Ce QR code n’est plus actif' }, { status: 404 });
  { const r = await limit(req, 'etab-book-p', 40, 3600, p.id); if (r) return r; }
  const phone = clean(b.phone, 30);
  if (phone.replace(/\D/g, '').length < 9) return NextResponse.json({ error: 'Numéro de téléphone invalide' }, { status: 400 });
  try {
    const bk = await createPartnerBooking(p.id, null, {
      from: b.from, to: b.to, date: b.date, time: b.time, guest: b.name, phone, room: b.room, passengers: b.passengers,
      note: b.note, lang: b.lang, fromLat: b.fromLat, fromLon: b.fromLon, toLat: b.toLat, toLon: b.toLon,
    }, 'guest');
    return NextResponse.json({ id: bk.id });
  } catch (e) {
    return NextResponse.json({ error: e.message || 'Réessayez dans un instant' }, { status: 400 });
  }
}
