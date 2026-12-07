import '../client-ui.css';
// Pages des particuliers : elles s'installent comme l'appli « Mes chauffeurs », pas comme l'appli chauffeur.
export const metadata = {
  title: { absolute: 'Mes chauffeurs' },
  manifest: '/manifest-client.json',
  appleWebApp: { capable: true, title: 'Mes chauffeurs', statusBarStyle: 'default' },
  robots: { index: false },
};
export default function Layout({ children }) { return children; }
