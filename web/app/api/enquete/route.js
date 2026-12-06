import { NextResponse } from 'next/server';
import { serviceClient, configured } from '@/lib/supa';
import { notConfigured } from '@/lib/auth';
import { clean } from '@/lib/db';
import { limit, sameOrigin, forbidden, ipOf, logSecurity } from '@/lib/guard';

export const dynamic = 'force-dynamic';
const pick = (v, list) => (list.includes(v) ? v : '');
const many = (v, list) => (Array.isArray(v) ? v.filter((x) => list.includes(x)) : []);
export const Q = {
  how: ['taxi', 'vtc', 'appli', 'plateforme', 'client', 'autre'],
  volume: ['0-2', '3-10', '11-30', '30+'],
  pains: ['dispo', 'attente', 'prix', 'langue', 'nuit', 'suivi', 'aucun'],
  tool: ['non', 'whatsapp', 'payant'],
  test: ['oui', 'peutetre', 'non'],
};

// Questionnaire envoyé aux établissements : comment ils commandent leurs voitures aujourd'hui.
export async function POST(req) {
  if (!sameOrigin(req)) return forbidden();
  { const r = await limit(req, 'survey', 5, 3600); if (r) return r; }
  if (!configured) return notConfigured();
  const b = await req.json().catch(() => ({}));
  if (b.website) { await logSecurity('survey-bot', ipOf(req)); return NextResponse.json({ ok: true }); }
  const name = clean(b.name, 120);
  if (!name) return NextResponse.json({ error: 'Le nom de l’établissement est nécessaire' }, { status: 400 });
  const answers = {
    how: many(b.how, Q.how), howOther: clean(b.howOther, 200), volume: pick(b.volume, Q.volume), pains: many(b.pains, Q.pains),
    tool: pick(b.tool, Q.tool), toolName: clean(b.toolName, 100), test: pick(b.test, Q.test), comment: clean(b.comment, 1000),
  };
  const { error } = await serviceClient().from('survey_answers').insert({
    source: clean(b.source, 40) || null, name, kind: clean(b.kind, 40) || null, city: clean(b.city, 80) || null, rooms: clean(b.rooms, 20) || null, contact: clean(b.contact, 160) || null, answers,
  });
  if (error) return NextResponse.json({ error: 'Réessayez dans un instant' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
