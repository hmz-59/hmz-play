import DemoShell from './DemoShell';

export const metadata = { title: 'Aperçu de l’appli client', robots: { index: false, follow: false } };

export default function Layout({ children }) {
  return <DemoShell>{children}</DemoShell>;
}
