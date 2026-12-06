import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notifyUser } from '@/lib/push';
import { today } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Le 1er du mois : la facture des courses payées par chaque établissement est créée toute seule,
// et apparaît directement dans l'espace de l'établissement et dans celui du chauffeur.
export async function GET(req) {
  const okSecret = process.env.CRON_SECRET && req.headers.get('authorization') === `Bearer ${process.env.CRON_SECRET}`;
  const okVercel = !process.env.CRON_SECRET && /vercel-cron/i.test(req.headers.get('user-agent') || '');
  if (!okSecret && !okVercel) return NextResponse.json({}, { status: 401 });
  if (!configured) return NextResponse.json({ made: 0 });
  const svc = serviceClient();
  if (!okSecret) {
    const { data: ok } = await svc.rpc('rate_hit', { k: 'cron:monthly', max_hits: 1, window_seconds: 20 * 86400 });
    if (ok === false) return NextResponse.json({ made: 0, skipped: true }, { status: 429 });
  }
  const d = new Date(`${today().slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1);
  const month = d.toISOString().slice(0, 10);   // 1er jour du mois précédent
  const end = `${today().slice(0, 7)}-01`;
  const { data: rows } = await svc.from('bookings').select('driver_id, partner_id').eq('status', 'done').neq('pay_mode', 'driver')
    .is('invoiced_in', null).not('partner_id', 'is', null).gte('pickup_at', month).lt('pickup_at', end);
  const pairs = [...new Set((rows || []).map((r) => `${r.driver_id}|${r.partner_id}`))];
  let made = 0;
  for (const pair of pairs) {
    const [drv, p] = pair.split('|');
    const { data: doc, error } = await svc.rpc('bill_partner_month_for', { drv, p, month });
    if (error || !doc) continue;
    made += 1;
    const { data: x } = await svc.from('documents').select('number, total_ttc').eq('id', doc).single();
    const { data: pa } = await svc.from('partners').select('name').eq('id', p).single();
    const { data: staff } = await svc.from('partner_members').select('user_id').eq('partner_id', p);
    await notifyUser(drv, { title: `Facture ${x.number} envoyée à ${pa.name}`, body: `${x.total_ttc} € · marque-la « réglée » dès que tu reçois le paiement`, url: '/app?tab=docs' }).catch(() => {});
    for (const s of staff || []) await notifyUser(s.user_id, { title: `Nouvelle facture ${x.number}`, body: `${x.total_ttc} € · courses du mois dernier`, url: '/hotel?tab=report' }).catch(() => {});
  }
  // ménage : comptes sans connexion depuis 3 ans, et coordonnées des clients sans compte de plus de 3 ans
  let purged = 0;
  const { data: old } = await svc.rpc('inactive_accounts');
  for (const u of old || []) {
    if (u.paths?.length) await svc.storage.from('driver-docs').remove(u.paths).catch(() => {});
    const { error } = await svc.rpc('anonymize_account', { u: u.id });
    if (!error) purged += 1;
  }
  await svc.rpc('purge_old_guests');
  await svc.rpc('purge_old_requests');
  return NextResponse.json({ made, purged });
}
