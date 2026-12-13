import { BRAND } from '@/lib/brand';

export const metadata = { title: 'Page introuvable', robots: { index: false } };

// Page introuvable (lien erroné, chauffeur qui n'existe plus…) : sobre, avec une sortie claire.
export default function NotFound() {
  return (
    <main className="sys-page">
      <div className="sys-card">
        <span className="sys-mark" aria-hidden="true" />
        <h1>Page introuvable</h1>
        <p>Ce lien n’existe pas ou plus. Si un chauffeur vous l’a donné, demandez-lui son lien à jour.</p>
        <div className="sys-actions">
          <a className="sys-btn main" href="/">Accueil {BRAND}</a>
          <a className="sys-btn" href="/client">Mes chauffeurs</a>
        </div>
      </div>
    </main>
  );
}
