import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter-tight/300.css';
import '@fontsource/inter-tight/500.css';
import '@fontsource/inter-tight/600.css';
import './globals.css';

export const metadata = {
  title: { default: 'HMZ Pro', template: '%s, HMZ Pro' },
  description: 'Le copilote des chauffeurs VTC et taxis',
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
