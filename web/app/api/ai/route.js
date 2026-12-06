import { NextResponse } from 'next/server';
import { userClient, serviceClient, configured } from '@/lib/supa';
import { notConfigured, unauthorized } from '@/lib/auth';
import { limit, sameOrigin, forbidden } from '@/lib/guard';
import { aiOn, parseBooking, monthSummary } from '@/lib/ai';
import { partnerSnapshot } from '@/lib/partner';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// IA de l'espace établissement : remplir une réservation à partir d'un message, écrire le bilan du mois.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'ai', 40, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  if (!aiOn) return NextResponse.json({ error: 'L’assistant n’est pas encore activé.' }, { status: 503 });
  const { data: { user } } = await (await userClient()).auth.getUser();
  if (!user) return unauthorized();
  const { data: pm } = await serviceClient().from('partner_members').select('partner_id').eq('user_id', user.id).maybeSingle();
  if (!pm) return forbidden();
  const a = await req.json().catch(() => ({}));

  if (a.action === 'booking') {
    const text = String(a.text || '').trim();
    if (text.length < 8) return NextResponse.json({ error: 'Collez le message du client' }, { status: 400 });
    const today = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
      + ` (${new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })})`;
    const f = await parseBooking(text, today);
    if (!f) return NextResponse.json({ error: 'Je n’ai pas compris ce message. Remplissez à la main.' }, { status: 422 });
    const s = (v, n) => String(v ?? '').trim().slice(0, n);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(f.date) ? f.date : '';
    const time = /^\d{2}:\d{2}$/.test(f.time) ? f.time : '';
    return NextResponse.json({ fields: { to: s(f.to, 200), from: s(f.from, 200), date, time, guest: s(f.guest, 80), phone: s(f.phone, 30), room: s(f.room, 20), flight: s(f.flight, 20).toUpperCase(), passengers: Math.min(8, Math.max(1, parseInt(f.passengers, 10) || 1)), note: s(f.note, 300) } });
  }

  if (a.action === 'report') {
    const snap = await partnerSnapshot(user.id, user);
    const r = a.which === 'prev' ? snap.lastReport : snap.report;
    const label = new Date(`${r.month}-15`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    const text = await monthSummary(snap.partner.name, label, { courses: r.rides, demandes: r.asked, clientsServisPct: r.servedPct, montantTotalEuros: r.total, payeesParEtablissement: r.onAccount, commandeesParLesClientsQR: r.byGuests, assureesParLeReseau: r.network, delaiConfirmationMinutes: r.avgConfirmMin, noteMoyenne: r.rating, nombreAvis: r.reviews, commentaires: r.comments, visiteursEnvoyesParLesChauffeurs: r.guide, conciergeIA: r.concierge });
    if (!text) return NextResponse.json({ error: 'Réessayez dans un instant' }, { status: 502 });
    return NextResponse.json({ text });
  }
  return NextResponse.json({ error: 'Action inconnue' }, { status: 400 });
}
