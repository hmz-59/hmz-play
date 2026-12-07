import '../client-ui.css';
export const metadata = {
  title: { absolute: 'Mes chauffeurs' },
  manifest: '/manifest-client.json',
  appleWebApp: { capable: true, title: 'Mes chauffeurs', statusBarStyle: 'default' },
};
export default function Layout({ children }) { return children; }
