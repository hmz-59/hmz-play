import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter-tight/300.css';
import '@fontsource/inter-tight/500.css';
import '@fontsource/inter-tight/600.css';
import './globals.css';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://hmz-pro-beta.vercel.app';
const DESC = 'L’appli des chauffeurs VTC et taxis qui travaillent en direct : réservations des hôtels et de vos clients au prix que vous fixez au kilomètre, papiers automatiques, zéro commission.';

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'HMZ Pro : l’appli des chauffeurs VTC et taxis, zéro commission', template: '%s, HMZ Pro' },
  description: DESC,
  keywords: ['VTC', 'taxi', 'chauffeur privé', 'réservation directe', 'sans commission', 'logiciel VTC', 'hôtel', 'Lille'],
  openGraph: { type: 'website', locale: 'fr_FR', siteName: 'HMZ Pro', title: 'HMZ Pro : vos clients en direct, zéro commission', description: DESC, url: '/' },
  twitter: { card: 'summary_large_image', title: 'HMZ Pro : vos clients en direct, zéro commission', description: DESC },
  alternates: { canonical: '/' },
  manifest: '/manifest.json',
  appleWebApp: { capable: true, title: 'HMZ Pro', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
};
export const viewport = { themeColor: '#07090b', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
