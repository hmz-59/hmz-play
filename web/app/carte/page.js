'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { fetchDriver } from '@/lib/carkey';

export default function Card() {
  const [d, setD] = useState(null);
  const [qr, setQr] = useState('');
  useEffect(() => {
    fetchDriver().then(async (r) => {
      if (r.unauthorized) { location.href = '/connexion'; return; }
      if (!r.data) return;
      const p = r.data.profile;
      setD(p);
      setQr(await QRCode.toDataURL(`${location.origin}/r/${p.slug}?src=qr`, { margin: 1, width: 480 }));
    });
  }, []);
  if (!d) return null;
  const v = d.vehicles?.[0];
  const nfc = typeof window !== 'undefined' ? `${location.origin}/r/${d.slug}?src=nfc` : '';
  return (
    <div style={{ background: '#fff', color: '#07090b', minHeight: '100dvh', padding: 24 }}>
      <div className="noprint" style={{ maxWidth: 520, margin: '0 auto 24px', background: '#07090b', color: '#f4f6f8', borderRadius: 16, padding: 16 }}>
        <div style={{ fontWeight: 700 }}>Carte à imprimer ou à faire fabriquer</div>
        <div className="small muted" style={{ marginTop: 4 }}>Pour une carte NFC, écris ce lien dans la puce (appli gratuite « NFC Tools ») :</div>
        <div className="small" style={{ wordBreak: 'break-all', marginTop: 4 }}>{nfc}</div>
        <div className="row" style={{ marginTop: 10 }}>
          <a className="btn" href="/app">Retour</a>
          <button className="btn main grow" onClick={() => window.print()}>Imprimer</button>
        </div>
      </div>
      <div style={{ width: 340, margin: '0 auto', border: '1px solid #ddd', borderRadius: 20, padding: 24, textAlign: 'center' }}>
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.08em', color: '#3d4652' }}>VOTRE PROCHAIN TRAJET</div>
        <div className="num" style={{ fontSize: 26, marginTop: 8 }}>Réservez {d.firstName} directement</div>
        {qr && <img src={qr} alt="QR code de réservation" style={{ width: 220, height: 220, margin: '16px auto', display: 'block' }} />}
        <div style={{ fontSize: 14, color: '#3d4652' }}>Scannez ou approchez votre téléphone. Paiement à bord : carte ou espèces.</div>
        <div style={{ fontSize: 13, color: '#3d4652', marginTop: 8 }}>{[v && `${v.brand} ${v.model}`, d.city].filter(Boolean).join(' · ')}</div>
      </div>
    </div>
  );
}
