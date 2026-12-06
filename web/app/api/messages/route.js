import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { clean } from '@/lib/db';
import { notConfigured } from '@/lib/auth';
import { pushMessage } from '@/lib/notify';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');

// Côté client : le lien de la réservation (id secret) donne accès à sa discussion avec le chauffeur.
async function load(id) {
  const svc = serviceClient();
  const { data: b } = await svc.from('bookings').select('id, status, pickup_at').eq('id', id).maybeSingle();
  if (!b) return null;
  const { data } = await svc.from('booking_messages').select('id, sender, body, quick, created_at, read_at').eq('booking_id', id).order('created_at');
  return { booking: b, messages: data || [] };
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
  await serviceClient().from('booking_messages').insert({ booking_id: b.booking, sender: 'client', body, quick: Boolean(b.quick) });
  await pushMessage(b.booking, 'client', body).catch(() => {});
  return NextResponse.json({ messages: (await load(b.booking)).messages });
}
