import { NextResponse } from 'next/server';
import { userClient } from '@/lib/supa';

// Liens reçus par e-mail (confirmation de compte, mot de passe oublié) : valables sur n'importe quel appareil.
const SAFE = /^\/[a-zA-Z0-9/_?=&.-]*$/;
export async function GET(req) {
  const url = new URL(req.url);
  const token_hash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type');
  const next = SAFE.test(url.searchParams.get('next') || '') && !url.searchParams.get('next').startsWith('//') ? url.searchParams.get('next') : (type === 'recovery' ? '/connexion/nouveau' : '/app?tab=profil');
  if (token_hash && ['recovery', 'signup', 'email', 'invite', 'email_change', 'magiclink'].includes(type)) {
    const { error } = await (await userClient()).auth.verifyOtp({ token_hash, type });
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
  }
  return NextResponse.redirect(new URL(`/connexion?lien=expire${type === 'recovery' ? '&reset=1' : ''}`, url.origin));
}
