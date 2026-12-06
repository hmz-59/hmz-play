import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { clean } from '@/lib/db';
import { aiOn } from '@/lib/ai';
import { conciergeTurn, MONTH_CAP } from '@/lib/concierge';
import { limit, sameOrigin, forbidden } from '@/lib/guard';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;
const codeOf = (v) => clean(v, 12).toUpperCase().replace(/[^0-9A-F]/g, '');
const okId = (id) => /^[0-9a-f-]{36}$/.test(id || '');

// Le concierge de l'établissement, ouvert par le QR, la carte NFC ou le lien de l'e-mail de confirmation.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  const svc = serviceClient();

  // clic sur « Laisser un avis » au départ : compté pour l'établissement
  if (b.action === 'review') {
    { const r = await limit(req, 'cc-review', 10, 3600); if (r) return r; }
    if (!okId(b.booking)) return NextResponse.json({ ok: false });
    const { data: bk } = await svc.from('bookings').select('partner_id').eq('id', b.booking).maybeSingle();
    if (bk?.partner_id) await svc.rpc('concierge_add', { p: bk.partner_id, q: 0, r: 0, s: 0, eur: 0, t: 0, rv: 1 });
    return NextResponse.json({ ok: true });
  }

  { const r = await limit(req, 'cc-chat', 40, 900); if (r) return r; }
  const code = codeOf(b.code);
  const { data: p } = code.length === 8 ? await svc.from('partners').select('*').eq('public_code', code).maybeSingle() : { data: null };
  if (!p || p.qr_enabled === false) return NextResponse.json({ error: 'Ce QR code n’est plus actif' }, { status: 404 });
  if (!aiOn || p.concierge_on === false) return NextResponse.json({ error: 'Concierge indisponible' }, { status: 503 });
  { const r = await limit(req, 'cc-chat-p', 400, 3600, p.id); if (r) return r; }
  const month = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 7);
  const { data: st } = await svc.from('concierge_stats').select('questions').eq('partner_id', p.id).eq('month', month).maybeSingle();
  if ((st?.questions || 0) >= MONTH_CAP) return NextResponse.json({ reply: 'Merci de vous adresser directement à l’accueil. / Please ask the front desk.' });
  const history = (Array.isArray(b.history) ? b.history : []).slice(-14)
    .map((m) => ({ role: m?.role === 'concierge' ? 'concierge' : 'client', text: clean(m?.text, 800) })).filter((m) => m.text);
  if (!history.length || history[history.length - 1].role !== 'client') return NextResponse.json({ error: 'Message vide' }, { status: 400 });
  const res = await conciergeTurn(p, history, { room: clean(b.room, 20), token: clean(b.token, 64), rides: Array.isArray(b.rides) ? b.rides.map(String) : [] }).catch(() => null);
  if (!res) return NextResponse.json({ error: 'Réessayez dans un instant' }, { status: 502 });
  return NextResponse.json(res);
}

// Le client voit la réponse de la réception à ses demandes (par sa session, sans compte).
export async function GET(req) {
  { const r = await limit(req, 'cc-status', 120, 600); if (r) return r; }
  if (!configured) return notConfigured();
  const token = clean(new URL(req.url).searchParams.get('token'), 64);
  if (token.length < 20) return NextResponse.json({ requests: [] });
  const { data } = await serviceClient().from('guest_requests').select('id, status, reply, reply_translated').eq('guest_token', token).order('created_at').limit(30);
  return NextResponse.json({ requests: (data || []).map((r) => ({ id: r.id, done: r.status === 'done', reply: r.reply_translated || r.reply || '' })) });
}
