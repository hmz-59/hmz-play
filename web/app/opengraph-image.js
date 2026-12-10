import { BRAND } from '@/lib/brand';
import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = `${BRAND} : vos clients en direct, zéro commission`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Image d'aperçu quand le lien du site est partagé (WhatsApp, Facebook, SMS…).
export default function OG() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: 'radial-gradient(circle at 85% 20%, #10382b 0%, #07090b 55%)', color: '#f4f6f8', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 34, fontWeight: 600 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#c8a35f' }} />{BRAND}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ fontSize: 76, fontWeight: 300, letterSpacing: -3, lineHeight: 1.02 }}>Arrêtez de laisser 25 % de vos courses.</div>
          <div style={{ fontSize: 30, color: '#9aa4ae' }}>Réservations directes · prix au km · zéro commission</div>
        </div>
        <div style={{ display: 'flex', gap: 14 }}>
          <div style={{ background: '#c8a35f', color: '#07090b', borderRadius: 999, padding: '14px 26px', fontSize: 26, fontWeight: 700 }}>19 € / mois pour les 100 premiers</div>
          <div style={{ border: '2px solid #2ee6a8', color: '#2ee6a8', borderRadius: 999, padding: '12px 24px', fontSize: 26, fontWeight: 600 }}>Carte NFC offerte</div>
        </div>
      </div>
    ),
    size,
  );
}
