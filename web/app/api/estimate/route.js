import { NextResponse } from 'next/server';
import { driverBySlug } from '@/lib/db';
import { configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { quote } from '@/lib/quote';
import { limit } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Prix estimé affiché au client avant d'envoyer sa demande.
export async function POST(req) {
  { const r = await limit(req, 'estimate', 60, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  const d = await driverBySlug(b.slug || '');
  if (!d) return NextResponse.json({ error: 'Chauffeur introuvable' }, { status: 404 });
  if (!d.public.verified) return NextResponse.json({ error: 'Ce chauffeur finalise la vérification de son compte : les réservations ouvriront dès qu’elle sera validée.' }, { status: 403 });
  const res = await quote(d, b);
  return res ? NextResponse.json(res) : NextResponse.json({ error: 'Itinéraire introuvable' }, { status: 422 });
}

