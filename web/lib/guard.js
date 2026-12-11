import { NextResponse } from 'next/server';
import { serviceClient, configured } from './supa';

// Adresse IP du visiteur (Vercel la met en tête de x-forwarded-for).
export const ipOf = (req) => req.headers.get('x-real-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'inconnue';

// Limite le nombre de tentatives : renvoie une réponse 429 si la limite est dépassée, sinon null.
// En cas de panne de la base, on laisse passer pour ne jamais bloquer un vrai client.
export async function limit(req, name, max, seconds, extra = '') {
  if (!configured) return null;
  const ip = ipOf(req);
  try {
    const { data, error } = await serviceClient().rpc('rate_hit', { k: `${name}:${ip}${extra ? ':' + extra : ''}`, max_hits: max, window_seconds: seconds });
    if (error || data !== false) return null;
    await logSecurity(name, ip, extra);
  } catch { return null; }
  return NextResponse.json({ error: 'Trop de tentatives. Réessaie dans quelques minutes.' }, { status: 429, headers: { 'Retry-After': String(seconds) } });
}

export async function logSecurity(kind, ip, detail = '') {
  try { await serviceClient().from('security_events').insert({ kind, ip, detail: String(detail).slice(0, 200) }); } catch {}
}

// Refuse les requêtes envoyées depuis un autre site (protection contre la falsification de requêtes).
export function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // appli voiture, outils serveur
  try { return new URL(origin).host === req.headers.get('host'); } catch { return false; }
}
export const forbidden = () => NextResponse.json({ error: 'Requête refusée' }, { status: 403 });
