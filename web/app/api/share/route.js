import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Crée un lien de suivi en lecture seule pour un proche (le lien secret du client, lui, permet d'annuler et d'écrire).
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'share', 20, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(b.booking || '')) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  const svc = serviceClient();
  const { data: bk } = await svc.from('bookings').select('id, status').eq('id', b.booking).maybeSingle();
  if (!bk || !['pending', 'accepted', 'enroute', 'arrived'].includes(bk.status)) return NextResponse.json({ error: 'Course introuvable' }, { status: 404 });
  const { data: ev } = await svc.from('booking_events').select('data').eq('booking_id', bk.id).eq('type', 'share').limit(1).maybeSingle();
  let token = ev?.data?.token;
  if (!token) {
    token = crypto.randomBytes(16).toString('hex');
    await svc.from('booking_events').insert({ booking_id: bk.id, type: 'share', by_user: null, data: { token } });
  }
  return NextResponse.json({ url: `${new URL(req.url).origin}/v/${token}` });
}
