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
  const { data: { user } } = await sb.auth.getUser();
  // l'espace admin n'existe pas pour qui n'est pas admin : page introuvable, aucune trace
  const p = req.nextUrl.pathname;
  if (p === '/admin' || p.startsWith('/admin/') || p.startsWith('/api/admin')) {
    let ok = false;
    if (user) { const { data } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle(); ok = data?.role === 'admin'; }
    if (!ok) {
      if (p.startsWith('/api/')) return new NextResponse('Not Found', { status: 404 });
      return NextResponse.rewrite(new URL('/introuvable-' + Date.now(), req.url));
    }
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cache-Control', 'no-store');
  }
  return res;
}

export const config = { matcher: ['/app/:path*', '/hotel/:path*', '/api/driver', '/api/billing', '/api/documents', '/api/partner', '/admin', '/admin/:path*', '/api/admin', '/api/admin/:path*', '/relier', '/api/pair', '/bon', '/doc', '/carte', '/voiture/:path*'] };
