import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Reçu (note de frais) demandé par le client depuis son suivi : créé une seule fois, à partir de la vraie course.
export async function POST(req) {
  if (!configured) return notConfigured();
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'receipt', 20, 3600); if (r) return r; }
  const b = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(b.booking || '')) return NextResponse.json({ error: 'Course introuvable' }, { status: 404 });
  const { data, error } = await serviceClient().rpc('ride_receipt', { bid: b.booking });
  if (error) return NextResponse.json({ error: error.message.replace(/^.*?: /, '') || 'Réessayez dans un instant' }, { status: 400 });
  return NextResponse.json({ url: `/note/${data}` });
}
