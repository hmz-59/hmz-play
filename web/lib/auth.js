import { NextResponse } from 'next/server';
import { readSession, signSession, getDriver, driverByCarKey } from './db';

export const COOKIE = 'hmz_s';

// The phone app uses a session cookie; the car screen uses its "code de liaison".
export async function authDriver(req) {
  const key = req.headers.get('x-hmz-key');
  if (key) return driverByCarKey(key);
  const id = readSession(req.cookies.get(COOKIE)?.value);
  return id ? getDriver(id) : null;
}

export function withSession(res, id) {
  res.cookies.set(COOKIE, signSession(id), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 864e2 });
  return res;
}

export const unauthorized = () => NextResponse.json({ error: 'Connecte-toi à ton compte' }, { status: 401 });
