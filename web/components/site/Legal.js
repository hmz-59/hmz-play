import { LEGAL } from '@/lib/brand';

// Gabarit des pages légales : lisibles, en mots simples.
export default function LegalPage({ title, updated, children }) {
  return (
    <section className="pm-sec pm-top">
      <div className="pm-in pm-legal">
        <h1>{title}</h1>
        <p className="pm-fine">Dernière mise à jour : {updated}</p>
        {children}
      </div>
    </section>
  );
}

export const val = (v, label) => v || `[${label} à compléter]`;
export const contact = () => val(LEGAL.email, 'e-mail de contact');
