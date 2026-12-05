import '@fontsource/inter-tight/300.css';
import '@fontsource/inter-tight/500.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './site.css';
import { Nav, Footer } from '@/components/site/Chrome';
import { SiteEffects } from '@/components/site/Live';

export default function SiteLayout({ children }) {
  return <div className="pm"><Nav /><main>{children}</main><Footer /><SiteEffects /></div>;
}
