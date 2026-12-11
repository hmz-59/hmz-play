import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import crypto from 'crypto';
import { userClient, serviceClient, configured } from './supa';
import { logSecurity } from './guard';
import { flag } from './fraud';

// Un appareil = un seul compte chauffeur : témoin d'appareil posé une fois pour toutes (5 ans).
// Renvoie l'id d'un autre compte chauffeur déjà utilisé sur cet appareil, sinon null.
export async function deviceConflict(uid) {
  try {
    const jar = await cookies();
    let dev = jar.get('hmz_dev')?.value;
    if (!dev || !/^[a-f0-9-]{36}$/.test(dev)) {
      dev = crypto.randomUUID();
      jar.set('hmz_dev', dev, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 5 * 365 * 86400 });
    }
    const { data: other } = await serviceClient().rpc('link_device', { dev, u: uid });
    return other || null;
  } catch { return null; }
}

// Le téléphone : session Supabase (cookies). La voiture : son code de liaison (en-tête x-hmz-key).
// Renvoie { sb, uid } : le client à utiliser et l'id du chauffeur.
export async function authDriver(req) {
  if (!configured) return null;
  const key = req.headers.get('x-hmz-key');
  if (key) {
    const svc = serviceClient();
    const k = key.trim().toUpperCase();
    if (!/^[0-9A-F]{8,64}$/.test(k)) return null;
    const { data } = await svc.from('devices').select('id, driver_id').eq('link_code', k).maybeSingle();
    if (!data) { await flag('car-key-wrong', { detail: req.headers.get('x-forwarded-for') || '' }).catch(() => {}); return null; }
    const { data: susC } = await svc.from('company_members').select('suspended_at').eq('user_id', data.driver_id).not('suspended_at', 'is', null).limit(1);
    if (susC?.length) return null;
    await svc.from('devices').update({ last_seen: new Date().toISOString() }).eq('id', data.id);
    return { sb: svc, uid: data.driver_id, car: true };
  }
  const sb = await userClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  // pas de partage de compte : un seul appareil connecté, la connexion la plus récente coupe l'ancienne
  try {
    const { data: { session } } = await sb.auth.getSession();
    const sid = session?.access_token ? JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url').toString()).session_id : null;
    if (sid) {
      const { data: ok } = await serviceClient().rpc('touch_session', { u: user.id, s: String(sid), agent: req.headers.get('user-agent') || '' });
      if (ok === false) { await flag('session-cut', { userId: user.id }); await sb.auth.signOut({ scope: 'local' }).catch(() => {}); return null; }
    }
    { const other = await deviceConflict(user.id); if (other) { await flag('device-shared', { userId: user.id, detail: `autre compte ${other}` }); await sb.auth.signOut({ scope: 'local' }).catch(() => {}); return null; } }
  } catch { /* en cas de souci technique, on ne bloque pas le chauffeur */ }
  // compte suspendu par l'admin : plus d'accès (vérifié hors du bloc tolérant : en cas de doute, on refuse)
  const { data: sus, error: susErr } = await serviceClient().from('company_members').select('suspended_at').eq('user_id', user.id).not('suspended_at', 'is', null).limit(1);
  if (susErr || sus?.length) return null;
  return { sb, uid: user.id, user };
}

export const unauthorized = () => NextResponse.json({ error: 'Connecte-toi à ton compte' }, { status: 401 });
export const notConfigured = () => NextResponse.json({ error: 'Base de données absente : relie Supabase au projet Vercel, puis redéploie.' }, { status: 503 });
