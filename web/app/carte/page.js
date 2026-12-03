'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function Card() {
  const [d, setD] = useState(null);
  const [qr, setQr] = useState('');
  useEffect(() => {
    fetch('/api/card', { cache: 'no-store' }).then((r) => r.json()).then(async (j) => {
      setD(j);
      setQr(await QRCode.toDataURL(`${location.origin}/r/${j.slug}?src=qr`, { margin: 1, width: 480 }));
    });
  }, []);
  if (!d) return null;
  const nfc = typeof window !== 'undefined' ? `${location.origin}/r/${d.slug}?src=nfc` : '';
  return (
    <div style={{ background: '#fff', color: '#07090b', minHeight: '100dvh', padding: 24 }}>
      <div className="noprint" style={{ maxWidth: 520, margin: '0 auto 24px', background: '#07090b', color: '#f4f6f8', borderRadius: 16, padding: 16 }}>
        <div style={{ fontWeight: 700 }}>Carte à imprimer ou à faire fabriquer</div>
        <div className="small muted" style={{ marginTop: 4 }}>Pour une carte NFC, écris ce lien dans la puce (appli gratuite « NFC Tools ») :</div>
        <div className="small" style={{ wordBreak: 'break-all', marginTop: 4 }}>{nfc}</div>
        <button className="btn main" style={{ marginTop: 10 }} onClick={() => window.print()}>Imprimer</button>
      </div>
      <div style={{ width: 340, margin: '0 auto', border: '1px solid #ddd', borderRadius: 20, padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.08em', color: '#3d4652' }}>VOTRE PROCHAIN TRAJET</div>
        <div className="num" style={{ fontSize: 26, marginTop: 8 }}>Réservez {d.name} directement</div>
        {qr && <img src={qr} alt="QR code de réservation" style={{ width: 220, height: 220, margin: '16px auto', display: 'block' }} />}
        <div style={{ fontSize: 14, color: '#3d4652' }}>Scannez ou approchez votre téléphone. Sans appli, paiement à bord.</div>
        <div style={{ fontSize: 13, color: '#3d4652', marginTop: 8 }}>{d.car} · {d.city}</div>
      </div>
    </div>
  );
}
