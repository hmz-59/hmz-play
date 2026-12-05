import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { serviceClient, configured } from '@/lib/supa';
import { authDriver, notConfigured, unauthorized } from '@/lib/auth';
import { ensureDriver } from '@/lib/db';
import { limit } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const TTL = 15 * 60_000;
const fresh = (row) => row && Date.now() - new Date(row.created_at).getTime() < TTL;

// La voiture attend que le téléphone valide le code.
export async function GET(req) {
  { const r = await limit(req, 'pairget', 400, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const secret = new URL(req.url).searchParams.get('secret') || '';
  const svc = serviceClient();
  const { data: p } = await svc.from('car_pairings').select('*').eq('secret', secret).maybeSingle();
  if (!fresh(p)) return NextResponse.json({ expired: true }, { status: 410 });
  if (!p.link_code) return NextResponse.json({ waiting: true });
  await svc.from('car_pairings').delete().eq('code', p.code);
  return NextResponse.json({ key: p.link_code });
}

export async function POST(req) {
  { const r = await limit(req, 'pair', 20, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const a = await req.json().catch(() => ({}));
  const svc = serviceClient();
  if (a.action === 'start') { // la voiture demande un code
    await svc.from('car_pairings').delete().lt('created_at', new Date(Date.now() - TTL).toISOString());
    for (let i = 0; i < 5; i++) {
      const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
      const secret = crypto.randomBytes(16).toString('hex');
      const { error } = await svc.from('car_pairings').insert({ code, secret });
      if (!error) return NextResponse.json({ code, secret, url: `${new URL(req.url).origin}/relier?c=${code}` });
    }
    return NextResponse.json({ error: 'Réessaie' }, { status: 500 });
  }
  if (a.action === 'confirm') { // le chauffeur valide sur son téléphone (connecté)
    const ctx = await authDriver(req);
    if (!ctx || ctx.car) return unauthorized();
    await ensureDriver(ctx.uid, ctx.user);
    const code = String(a.code || '').replace(/\D/g, '');
    const { data: p } = await svc.from('car_pairings').select('*').eq('code', code).maybeSingle();
    if (!fresh(p) || p.link_code) return NextResponse.json({ error: 'Code invalide ou expiré : affiche un nouveau code sur la voiture' }, { status: 400 });
    let { data: dev } = await svc.from('devices').select('link_code').eq('driver_id', ctx.uid).limit(1).maybeSingle();
    if (!dev) ({ data: dev } = await svc.from('devices').insert({ driver_id: ctx.uid }).select('link_code').single());
    await svc.from('car_pairings').update({ driver_id: ctx.uid, link_code: dev.link_code }).eq('code', code);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
}
