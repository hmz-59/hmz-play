import { NextResponse } from 'next/server';
import { userClient, serviceClient, configured } from './supa';

// Le téléphone : session Supabase (cookies). La voiture : son code de liaison (en-tête x-hmz-key).
// Renvoie { sb, uid } : le client à utiliser et l'id du chauffeur.
export async function authDriver(req) {
  if (!configured) return null;
  const key = req.headers.get('x-hmz-key');
  if (key) {
    const svc = serviceClient();
    const { data } = await svc.from('devices').select('id, driver_id').eq('link_code', key.trim().toUpperCase()).maybeSingle();
    if (!data) return null;
    await svc.from('devices').update({ last_seen: new Date().toISOString() }).eq('id', data.id);
    return { sb: svc, uid: data.driver_id, car: true };
  }
  const sb = await userClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  // pas de partage de compte : 2 appareils connectés au maximum, la connexion la plus récente coupe la plus ancienne
  try {
    const { data: { session } } = await sb.auth.getSession();
    const sid = session?.access_token ? JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url').toString()).session_id : null;
    if (sid) {
      const { data: ok } = await serviceClient().rpc('touch_session', { u: user.id, s: String(sid), agent: req.headers.get('user-agent') || '' });
      if (ok === false) { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); return null; }
    }
  } catch { /* en cas de souci technique, on ne bloque pas le chauffeur */ }
  return { sb, uid: user.id, user };
}

export const unauthorized = () => NextResponse.json({ error: 'Connecte-toi à ton compte' }, { status: 401 });
export const notConfigured = () => NextResponse.json({ error: 'Base de données absente : relie Supabase au projet Vercel, puis redéploie.' }, { status: 503 });
