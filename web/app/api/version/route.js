import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
// version actuellement en ligne : l'appli la compare à la sienne pour proposer la mise à jour
export function GET() {
  return NextResponse.json({ v: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7) }, { headers: { 'Cache-Control': 'no-store' } });
}
