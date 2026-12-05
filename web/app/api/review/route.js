import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { clean } from '@/lib/db';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Avis du client après la course, depuis son lien de suivi (une seule fois, course terminée).
export async function POST(req) {
  if (!configured) return notConfigured();
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'review', 10, 3600); if (r) return r; }
  const b = await req.json().catch(() => ({}));
  const rating = Math.round(Number(b.rating));
  if (!/^[0-9a-f-]{36}$/.test(b.booking || '') || !(rating >= 1 && rating <= 5)) return NextResponse.json({ error: 'Avis invalide' }, { status: 400 });
  const svc = serviceClient();
  const { data: bk } = await svc.from('bookings').select('id, status').eq('id', b.booking).maybeSingle();
  if (!bk || bk.status !== 'done') return NextResponse.json({ error: 'La course doit être terminée' }, { status: 400 });
  const { error } = await svc.from('booking_reviews').insert({ booking_id: bk.id, rating, comment: clean(b.comment, 500) || null });
  if (error) return NextResponse.json({ error: /duplicate|unique/i.test(error.message) ? 'Merci, votre avis est déjà enregistré' : 'Réessayez dans un instant' }, { status: 400 });
  return NextResponse.json({ ok: true });
}
