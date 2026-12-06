import { NextResponse } from 'next/server';
import { userClient } from '@/lib/supa';

// lien de confirmation d'e-mail : on ouvre la session puis on envoie vers l'appli
export async function GET(req) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  if (code) await (await userClient()).auth.exchangeCodeForSession(code);
  return NextResponse.redirect(new URL(url.searchParams.get('next') || '/app?tab=profil', url.origin));
}
