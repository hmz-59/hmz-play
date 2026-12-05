import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { clean } from '@/lib/db';
import { limit, sameOrigin, forbidden, ipOf, logSecurity } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Inscription à la liste d'attente du Pack voiture.
export async function POST(req) {
  if (!configured) return notConfigured();
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'waitlist', 5, 3600); if (r) return r; }
  const b = await req.json().catch(() => ({}));
  if (b.website) { await logSecurity('waitlist-bot', ipOf(req)); return NextResponse.json({ ok: true }); }
  const email = clean(b.email, 120).toLowerCase();
  const name = clean(b.name, 80);
  if (!name) return NextResponse.json({ error: 'Indiquez votre nom' }, { status: 400 });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'Adresse e-mail invalide' }, { status: 400 });
  const product = ['boitier', 'tablette', 'pack'].includes(b.product) ? b.product : 'pack';
  const { error } = await serviceClient().from('waitlist').insert({
    product, name, email, phone: clean(b.phone, 30) || null, city: clean(b.city, 60) || null, car: clean(b.car, 80) || null,
    has_carplay: ['oui', 'non', 'sais_pas'].includes(b.carplay) ? b.carplay : null, kind: ['vtc', 'taxi', 'autre'].includes(b.kind) ? b.kind : null, ip: ipOf(req),
  });
  if (error && !/duplicate|unique/i.test(error.message)) return NextResponse.json({ error: 'Réessayez dans un instant' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
