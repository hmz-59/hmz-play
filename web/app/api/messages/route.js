import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { clean } from '@/lib/db';
import { notConfigured } from '@/lib/auth';
import { pushMessage } from '@/lib/notify';
import { translate, LANG } from '@/lib/ai';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');

// Côté client : le lien de la réservation (id secret) donne accès à sa discussion avec le chauffeur.
async function load(id) {
  const svc = serviceClient();
  const { data: b } = await svc.from('bookings').select('id, status, pickup_at, client_lang').eq('id', id).maybeSingle();
  if (!b) return null;
  const { data } = await svc.from('booking_messages').select('id, sender, body, translated, quick, created_at, read_at').eq('booking_id', id).order('created_at');
  // le client lit les messages du chauffeur dans sa langue ; il garde ses propres messages tels qu'il les a écrits
  const messages = (data || []).map(({ translated, ...m }) => (m.sender === 'driver' && translated ? { ...m, body: translated, orig: m.body } : m));
  return { booking: b, messages };
}

export async function GET(req) {
  { const r = await limit(req, 'msgget', 600, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const id = new URL(req.url).searchParams.get('booking');
  if (!okId(id)) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  const r = await load(id);
  if (!r) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  // les messages du chauffeur sont maintenant lus par le client
  await serviceClient().from('booking_messages').update({ read_at: new Date().toISOString() }).eq('booking_id', id).eq('sender', 'driver').is('read_at', null);
  return NextResponse.json({ messages: r.messages });
}

export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'msg', 60, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  if (!okId(b.booking)) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  const r = await load(b.booking);
  if (!r) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  if (Date.now() - Date.parse(r.booking.pickup_at) > 3 * 864e5) return NextResponse.json({ error: 'Discussion fermée' }, { status: 403 });
  const body = clean(b.body, 1000);
  if (!body) return NextResponse.json({ error: 'Message vide' }, { status: 400 });
  if (r.messages.filter((m) => m.sender === 'client' && Date.now() - Date.parse(m.created_at) < 60e3).length >= 6) {
    return NextResponse.json({ error: 'Trop de messages, patientez un peu' }, { status: 429 });
  }
  // langue du téléphone du client : s'il n'écrit pas en français, le chauffeur reçoit la traduction
  const lang = String(b.lang || '').slice(0, 2).toLowerCase();
  if (LANG.test(lang) && lang !== r.booking.client_lang) await serviceClient().from('bookings').update({ client_lang: lang }).eq('id', b.booking);
  const translated = LANG.test(lang) && lang !== 'fr' && !b.quick ? await translate(body, 'fr').catch(() => null) : null;
  await serviceClient().from('booking_messages').insert({ booking_id: b.booking, sender: 'client', body, translated, quick: Boolean(b.quick) });
  await pushMessage(b.booking, 'client', translated || body).catch(() => {});
  return NextResponse.json({ messages: (await load(b.booking)).messages });
}
