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
  return user ? { sb, uid: user.id, user } : null;
}

export const unauthorized = () => NextResponse.json({ error: 'Connecte-toi à ton compte' }, { status: 401 });
export const notConfigured = () => NextResponse.json({ error: 'Base de données absente : relie Supabase au projet Vercel, puis redéploie.' }, { status: 503 });
