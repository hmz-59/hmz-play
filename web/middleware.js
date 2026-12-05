import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// rafraîchit la session Supabase à chaque visite de l'appli chauffeur
export async function middleware(req) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  let res = NextResponse.next({ request: req });
  if (!url || !anon) return res;
  const sb = createServerClient(url, anon, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  await sb.auth.getUser();
  return res;
}

export const config = { matcher: ['/app/:path*', '/hotel/:path*', '/api/driver', '/api/billing', '/api/documents', '/api/partner', '/admin', '/api/admin', '/api/admin/mfa', '/relier', '/api/pair', '/bon', '/doc', '/carte', '/voiture/:path*'] };
