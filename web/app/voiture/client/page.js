'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// Passenger screen (front screen or rear tablet).
export default function CarClient() {
  const [d, setD] = useState(null);
  const [qr, setQr] = useState('');
  useEffect(() => {
    fetch('/api/card', { cache: 'no-store' }).then((r) => r.json()).then(async (j) => {
      setD(j); setQr(await QRCode.toDataURL(`${location.origin}/r/${j.slug}?src=qr`, { margin: 1, width: 480 }));
    });
  }, []);
  if (!d) return null;
  const h = new Date().getHours();
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', gap: 28, padding: 36, background: 'var(--bg)' }}>
      <div className="col grow" style={{ gap: 10 }}>
        <div className="muted">● Votre chauffeur : {d.name} · {d.car}</div>
        <div className="num" style={{ fontSize: 'clamp(32px, 5vw, 56px)', lineHeight: 1.05, marginTop: 12 }}>{h >= 5 && h < 18 ? 'Bonjour' : 'Bonsoir'}, bienvenue à bord</div>
        <div className="muted" style={{ fontSize: 20 }}>Installez-vous, on s'occupe du reste.</div>
        <div className="card" style={{ marginTop: 20, maxWidth: 520 }}>
          <div className="label">Pendant le trajet</div>
          <div style={{ fontSize: 18, marginTop: 6 }}>Musique, température, arrêt : demandez simplement.</div>
        </div>
        <a href="/voiture" className="muted" style={{ marginTop: 'auto' }}>Retour chauffeur</a>
      </div>
      <div style={{ width: 340, background: 'var(--text)', color: '#07090b', borderRadius: 28, padding: 28, textAlign: 'center' }}>
        <div className="label" style={{ color: '#3d4652' }}>Votre prochain trajet</div>
        <div className="num" style={{ fontSize: 28, marginTop: 8 }}>Réservez-moi directement</div>
        {qr && <img src={qr} alt="QR code de réservation" style={{ width: 210, height: 210, margin: '18px auto', display: 'block' }} />}
        <div style={{ color: '#3d4652' }}>Scannez avec votre téléphone : réservation en ligne, sans appli, paiement à bord.</div>
      </div>
    </div>
  );
}
