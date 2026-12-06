import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

// Variables posées par l'intégration Supabase de Vercel (les deux noms sont acceptés).
export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
export const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const configured = Boolean(URL && ANON && SERVICE);

// Jamais de cache Next.js sur la base : chaque lecture doit être fraîche (statut d'une course, offres…).
const fresh = (input, init = {}) => fetch(input, { ...init, cache: 'no-store' });

// Client de l'utilisateur connecté (cookies) : les règles RLS s'appliquent.
export async function userClient() {
  const store = await cookies();
  return createServerClient(URL, ANON, {
    global: { fetch: fresh },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch {} },
    },
  });
}

// Client serveur (clé secrète) : uniquement côté serveur, toujours avec des filtres explicites.
let svc;
export function serviceClient() {
  if (!svc) svc = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: fresh } });
  return svc;
}
