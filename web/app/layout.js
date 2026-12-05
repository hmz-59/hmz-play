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
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
