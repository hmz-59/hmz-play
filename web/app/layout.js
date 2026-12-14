import { BRAND } from '@/lib/brand';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter-tight/300.css';
import '@fontsource/inter-tight/500.css';
import '@fontsource/inter-tight/600.css';
import './globals.css';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.hmzdrive.com';
const DESC = 'L’appli des chauffeurs VTC et taxis qui travaillent en direct : réservations des hôtels et de vos clients au prix que vous fixez au kilomètre, papiers automatiques, zéro commission.';

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${BRAND} : l’appli des chauffeurs VTC et taxis, zéro commission`, template: `%s, ${BRAND}` },
  description: DESC,
  keywords: ['VTC', 'taxi', 'chauffeur privé', 'réservation directe', 'sans commission', 'logiciel VTC', 'hôtel', 'Lille'],
  openGraph: { type: 'website', locale: 'fr_FR', siteName: `${BRAND}`, title: `${BRAND} : vos clients en direct, zéro commission`, description: DESC, url: '/' },
  twitter: { card: 'summary_large_image', title: `${BRAND} : vos clients en direct, zéro commission`, description: DESC },
  alternates: { canonical: '/' },
  manifest: '/manifest.json',
  appleWebApp: { capable: true, title: `${BRAND}`, statusBarStyle: 'black' },
  // iPhone : ouvrir l'icône de l'écran d'accueil en plein écran, comme une appli (et non comme un lien)
  other: { 'apple-mobile-web-app-capable': 'yes' },
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
};
export const viewport = { themeColor: '#07090b', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body><div className="sb-cover" aria-hidden="true" />{children}</body>
    </html>
  );
}
