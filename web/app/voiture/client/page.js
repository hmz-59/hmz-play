'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { fetchDriver } from '@/lib/carkey';

// Passenger screen (front screen or rear tablet): welcome, live trip, wifi, booking QR, review QR at the end.
const T = {
  fr: { hello: ['Bonjour', 'Bonsoir'], welcome: 'bienvenue à bord', sub: "Installez-vous, on s'occupe du reste.", driver: 'Votre chauffeur', trip: 'Votre trajet', to: 'Destination', during: 'Pendant le trajet', ask: 'Musique, température, arrêt : demandez simplement.', wifi: 'Wi-Fi offert', next: 'Votre prochain trajet', book: 'Réservez-moi directement', scan: 'Scannez : sans appli, paiement à bord.', thanks: 'Merci et à bientôt !', review: 'Un avis Google nous aide beaucoup', reviewSub: 'Scannez, 20 secondes suffisent.', back: 'Retour chauffeur' },
  en: { hello: ['Good morning', 'Good evening'], welcome: 'welcome on board', sub: 'Sit back and relax, we take care of the rest.', driver: 'Your driver', trip: 'Your trip', to: 'Destination', during: 'During the ride', ask: 'Music, temperature, a stop: just ask.', wifi: 'Free Wi-Fi', next: 'Your next ride', book: 'Book me directly', scan: 'Scan: no app needed, pay on board.', thanks: 'Thank you, see you soon!', review: 'A Google review helps a lot', reviewSub: 'Scan it, it takes 20 seconds.', back: 'Driver mode' },
};

export default function CarClient() {
  const [data, setData] = useState(null);
  const [lang, setLang] = useState('fr');
  const [qr, setQr] = useState({ book: '', review: '' });
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const load = async () => {
      const r = await fetchDriver();
      if (r.unauthorized) { setMsg('Relie d’abord la voiture depuis l’écran chauffeur.'); return; }
      if (r.data) setData(r.data);
    };
    load(); const t = setInterval(load, 10000); return () => clearInterval(t);
  }, []);
  const p = data?.profile;
  useEffect(() => {
    if (!p) return;
    (async () => setQr({
      book: await QRCode.toDataURL(`${location.origin}/r/${p.slug}?src=qr`, { margin: 1, width: 480 }),
      review: p.googleReview ? await QRCode.toDataURL(p.googleReview, { margin: 1, width: 480 }) : '',
    }))().catch(() => {});
  }, [p?.slug, p?.googleReview]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div style={{ padding: 24 }} className="muted">{msg || '…'}</div>;
  const t = T[lang];
  const h = new Date().getHours();
  const v = p.vehicles?.[0];
  const trip = data.bookings.find((b) => ['enroute', 'arrived'].includes(b.status));
  const justDone = data.bookings.find((b) => b.status === 'done' && b.doneAt && Date.now() - Date.parse(b.doneAt) < 15 * 60e3);
  const showReview = justDone && qr.review;
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', gap: 28, padding: 36, background: 'var(--bg)' }}>
      <div className="col grow" style={{ gap: 10, minWidth: 0 }}>
        <div className="row">
          <div className="muted grow">● {t.driver} : {p.firstName}{v ? ` · ${v.brand} ${v.model}` : ''}</div>
          <div className="seg" style={{ width: 150 }}><button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>FR</button><button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button></div>
        </div>
        <div className="num" style={{ fontSize: 'clamp(32px, 5vw, 56px)', lineHeight: 1.05, marginTop: 12 }}>{showReview ? t.thanks : `${t.hello[h >= 5 && h < 18 ? 0 : 1]}, ${t.welcome}`}</div>
        {!showReview && <div className="muted" style={{ fontSize: 20 }}>{t.sub}</div>}
        {trip && (
          <div className="card hi" style={{ marginTop: 12, maxWidth: 560 }}>
            <div className="label">{t.trip}</div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{t.to} : {trip.to}</div>
          </div>
        )}
        <div className="row" style={{ marginTop: 12, maxWidth: 560, alignItems: 'stretch' }}>
          <div className="card grow"><div className="label">{t.during}</div><div style={{ fontSize: 17, marginTop: 6 }}>{t.ask}</div></div>
          {p.wifiName && <div className="card grow"><div className="label">{t.wifi}</div><div style={{ fontSize: 17, marginTop: 6, fontWeight: 700 }}>{p.wifiName}</div><div className="muted">{p.wifiCode}</div></div>}
        </div>
        <a href="/voiture" className="muted" style={{ marginTop: 'auto' }}>{t.back}</a>
      </div>
      <div style={{ width: 340, background: 'var(--text)', color: '#07090b', borderRadius: 28, padding: 28, textAlign: 'center', flexShrink: 0 }}>
        <div className="label" style={{ color: '#3d4652' }}>{showReview ? 'Google' : t.next}</div>
        <div className="num" style={{ fontSize: 28, marginTop: 8 }}>{showReview ? t.review : t.book}</div>
        {(showReview ? qr.review : qr.book) && <img src={showReview ? qr.review : qr.book} alt="QR code" style={{ width: 240, height: 240, margin: '18px auto', display: 'block' }} />}
        <div style={{ color: '#3d4652' }}>{showReview ? t.reviewSub : t.scan}</div>
      </div>
    </div>
  );
}
