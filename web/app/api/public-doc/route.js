import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { limit } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const TZ = 'Europe/Paris';
const parisDate = (ts) => new Date(ts).toLocaleDateString('fr-CA', { timeZone: TZ });

// Lien envoyé au client : l'identifiant du document (secret, impossible à deviner) suffit pour le voir.
export async function GET(req) {
  { const r = await limit(req, 'doc', 120, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  const { data: d } = await serviceClient().from('documents').select('*, document_lines(*)').eq('id', id).neq('type', 'bon').maybeSingle();
  if (!d) return NextResponse.json({ error: 'Introuvable' }, { status: 404 });
  return NextResponse.json({
    seller: d.seller,
    doc: {
      num: d.number, type: d.type, date: parisDate(d.issued_at),
      client: { name: d.buyer?.name || '', address: d.buyer?.address || '', email: d.buyer?.email || '', siret: d.buyer?.siret || '' },
      lines: (d.document_lines || []).sort((a, b) => a.position - b.position).map((l) => ({ label: l.label, qty: Number(l.qty), unit: Number(l.unit_price) })),
      vatRate: Number(d.vat_rate), totalHT: Number(d.total_ht), tva: Number(d.total_tva), totalTTC: Number(d.total_ttc),
      serviceDate: d.service_date, dueDays: d.due_days, pro: Boolean(d.buyer?.siret || d.partner_id), note: d.note || '',
      status: d.status === 'paid' ? 'payée' : 'à encaisser', paidAt: d.paid_at ? parisDate(d.paid_at) : null, validDays: 30,
      verifyUrl: ['note', 'facture', 'avoir'].includes(d.type) ? `${new URL(req.url).origin}/note/${d.id}` : null,
    },
  });
}
