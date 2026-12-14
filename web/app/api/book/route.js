import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { flag } from '@/lib/fraud';
import { driverBySlug, clean, parisToISO } from '@/lib/db';
import { serviceClient, userClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { quote } from '@/lib/quote';
import { pushNewBooking } from '@/lib/notify';
import { limit, sameOrigin, forbidden, ipOf } from '@/lib/guard';
import { TERMS_VERSION } from '@/lib/brand';

export const dynamic = 'force-dynamic';
const SRC = { qr: 'qr', nfc: 'nfc', client: 'client_app', lien: 'link' };

// Un client réserve (QR, carte NFC, lien, « Mes chauffeurs »). Pas de paiement : il règle à bord.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'book', 15, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  const en = b.lang === 'en';
  const d = await driverBySlug(b.slug || '');
  if (!d) return NextResponse.json({ error: en ? 'Driver not found' : 'Chauffeur introuvable' }, { status: 404 });
  // protection des clients : on ne réserve qu'un chauffeur dont les papiers ont été vérifiés
  if (!d.public.verified) return NextResponse.json({ error: en ? 'This driver is completing account verification. Bookings open once it is approved.' : 'Ce chauffeur finalise la vérification de son compte : les réservations ouvriront dès qu’elle sera validée.' }, { status: 403 });
  const date = clean(b.date, 10), time = clean(b.time, 5);
  const row = {
    company_id: d.member.company_id, driver_id: d.member.user_id, source: SRC[b.source] || 'link', status: 'pending',
    from_address: clean(b.from, 200), to_address: clean(b.to, 200),
    guest_name: clean(b.name, 80), guest_phone: clean(b.phone, 30), guest_email: clean(b.email, 120) || null,
    passengers: Math.min(8, Math.max(1, Number(b.passengers) || 1)), flight_number: clean(b.flight, 20) || null,
    note: clean(b.note, 300) || null, weekly: Boolean(b.weekly), pay_wish: ['card', 'cash'].includes(b.pay) ? b.pay : null, lang: en ? 'en' : 'fr', booked_by: null,
  };
  if (!row.from_address || !row.to_address || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || !row.guest_name || !row.guest_phone) {
    return NextResponse.json({ error: en ? 'Please fill in all fields' : 'Merci de remplir tous les champs' }, { status: 400 });
  }
  row.pickup_at = parisToISO(date, time);
  if (new Date(row.pickup_at) < new Date(Date.now() - 10 * 60e3)) return NextResponse.json({ error: en ? 'This time has passed' : 'Cet horaire est déjà passé' }, { status: 400 });
  // prix estimé et itinéraire calculés côté serveur (le client ne peut pas les modifier)
  const q = await quote(d, { ...b, app: b.app === true, date, time }).catch(() => null);
  if (b.app === true && row.source === 'link') row.source = 'client_app';
  if (q) Object.assign(row, { distance_km: q.km, duration_min: q.min, price_estimate: q.price, price_detail: q.detail, from_lat: q.from.lat, from_lon: q.from.lon, to_lat: q.to.lat, to_lon: q.to.lon, stops: q.stops || [] });
  else if (Array.isArray(b.stops) && b.stops.length) row.stops = b.stops.slice(0, 3).map((x) => ({ text: clean(x?.text, 200) })).filter((x) => x.text);
  // client connecté (appli client) : la résa est rattachée à son compte
  try { const { data: { user } } = await (await userClient()).auth.getUser(); if (user && user.id !== row.driver_id) row.client_id = user.id; } catch {}
  const { data, error } = await serviceClient().from('bookings').insert(row).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  // preuve d'acceptation des conditions par le client (version, heure, IP, navigateur)
  await serviceClient().from('booking_events').insert({ booking_id: data.id, type: 'terms_accepted', by_user: null, data: { version: TERMS_VERSION, ip: ipOf(req), ua: (req.headers.get('user-agent') || '').slice(0, 200) } }).then(() => {}, () => {});
  // trajets planifiés : mêmes infos, autres jours (14 max), prix recalculé si l'heure change (nuit, week-end)
  let extra = 0;
  const more = (Array.isArray(b.more) ? b.more : []).slice(0, 14)
    .map((x) => ({ date: clean(x?.date, 10), time: clean(x?.time, 5) }))
    .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && /^\d{2}:\d{2}$/.test(x.time) && !(x.date === date && x.time === time));
  if (more.length) {
    const rows = [];
    for (const x of more) {
      const at = parisToISO(x.date, x.time);
      if (new Date(at) < new Date()) continue;
      const q2 = q ? await quote(d, { ...b, app: b.app === true, date: x.date, time: x.time }).catch(() => q) : null;
      const { id: _id, created_at: _c, updated_at: _u, ...base } = data;
      rows.push({ ...base, pickup_at: at, status: 'pending', ...(q2 ? { price_estimate: q2.price, price_detail: q2.detail } : {}) });
    }
    if (rows.length) {
      const { data: ins } = await serviceClient().from('bookings').insert(rows).select('id');
      extra = ins?.length || 0;
      if (ins?.length) await serviceClient().from('booking_events').insert(ins.map((x) => ({ booking_id: x.id, type: 'terms_accepted', by_user: null, data: { version: TERMS_VERSION, ip: ipOf(req), planned_with: data.id } }))).then(() => {}, () => {});
    }
  }
  await pushNewBooking(extra ? { ...data, note: `${extra + 1} trajets planifiés (même trajet, autres jours)${data.note ? ` · ${data.note}` : ''}` } : data).catch(() => {});
  // détection : le chauffeur qui se réserve lui-même (même téléphone, ou même appareil que son compte)
  try {
    const svc = serviceClient();
    const { data: dp } = await svc.from('profiles').select('phone').eq('id', d.member.user_id).maybeSingle();
    const n = (x) => String(x || '').replace(/\D/g, '').slice(-9);
    const dev = (await cookies()).get('hmz_dev')?.value;
    const { data: same } = dev ? await svc.from('device_links').select('user_id').eq('device_id', dev).eq('user_id', d.member.user_id).limit(1) : { data: [] };
    if ((n(dp?.phone) && n(dp?.phone) === n(row.guest_phone)) || same?.length) await flag('self-booking', { userId: d.member.user_id, bookingId: data.id });
  } catch { /* rien */ }
  return NextResponse.json({ id: data.id, price: data.price_estimate, app: Boolean(q?.app), extra });
}
