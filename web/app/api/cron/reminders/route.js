import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { mailReminder } from '@/lib/mail';
import { parisToISO, today } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Tous les soirs : rappel aux clients des courses confirmées du lendemain.
export async function GET(req) {
  if (process.env.CRON_SECRET && req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({}, { status: 401 });
  if (!configured) return NextResponse.json({ sent: 0 });
  const d = new Date(`${today()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1);
  const tomorrow = d.toISOString().slice(0, 10); d.setUTCDate(d.getUTCDate() + 1);
  const after = d.toISOString().slice(0, 10);
  const { data } = await serviceClient().from('bookings').select('id').eq('status', 'accepted').gte('pickup_at', parisToISO(tomorrow, '00:00')).lt('pickup_at', parisToISO(after, '00:00'));
  let sent = 0;
  for (const b of data || []) if (await mailReminder(b.id).catch(() => false)) sent += 1;
  return NextResponse.json({ sent });
}
