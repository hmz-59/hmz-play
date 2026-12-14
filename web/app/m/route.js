import { BRAND } from '@/lib/brand';
import { NextResponse } from 'next/server';

// Manifeste de l'appli « Mes chauffeurs » avec un point de départ propre au client :
// à l'installation (surtout sur iPhone, où l'appli installée ne voit pas les données de Safari),
// l'appli s'ouvre directement sur son chauffeur et sa réservation.
export function GET(req) {
  const q = new URL(req.url).searchParams;
  const d = (q.get('d') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  const b = (q.get('b') || '').replace(/[^a-f0-9-]/gi, '').slice(0, 40);
  const p = new URLSearchParams();
  if (d) p.set('d', d);
  if (b) p.set('b', b);
  p.set('installed', '1');
  return NextResponse.json({
    name: BRAND, short_name: BRAND, id: '/client', start_url: `/client?${p}`, scope: '/', display: 'standalone',
    background_color: '#0d1014', theme_color: '#0d1014', description: 'Vos chauffeurs, vos courses et leur suivi en direct.',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }, { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' } });
}
