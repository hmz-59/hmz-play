export const dynamic = 'force-dynamic';

import { driver } from '@/lib/driver';

export default function Home() {
  const d = driver();
  return (
    <main className="wrap" style={{ padding: 24, gap: 16, justifyContent: 'center' }}>
      <div className="num" style={{ fontSize: 40 }}>HMZ Pro</div>
      <div className="muted">Le copilote des chauffeurs VTC et taxis.</div>
      <a className="btn main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href="/app">Appli du chauffeur</a>
      <a className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href={`/r/${d.slug}`}>Page de réservation de {d.name}</a>
      <a className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} href={`/carte`}>Carte QR / NFC à imprimer</a>
    </main>
  );
}
