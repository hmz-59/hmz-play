import { NextResponse } from 'next/server';
import { authDriver, unauthorized, notConfigured } from '@/lib/auth';
import { configured } from '@/lib/supa';
import { ensureDriver } from '@/lib/db';
import { saveDocument } from '@/lib/docs';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';

// Le chauffeur envoie une pièce (photo ou PDF). Stockée en privé, jamais publique.
export async function POST(req) {
  if (!configured) return notConfigured();
  if (!sameOrigin(req)) return forbidden();
  const ctx = await authDriver(req);
  if (!ctx || ctx.car) return unauthorized();
  { const r = await limit(req, 'docs', 30, 3600, ctx.uid); if (r) return r; }
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 9 * 1024 * 1024) return NextResponse.json({ error: 'Fichier trop lourd (8 Mo maximum)' }, { status: 413 });
  try {
    await ensureDriver(ctx.uid, ctx.user);
    const form = await req.formData();
    await saveDocument(ctx.uid, String(form.get('kind') || ''), form.get('file'), form.get('expires'));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e.message || 'Erreur' }, { status: 400 });
  }
}
