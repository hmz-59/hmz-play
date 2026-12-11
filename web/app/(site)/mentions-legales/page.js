import LegalPage, { val, contact } from '@/components/site/Legal';
import { BRAND, LEGAL } from '@/lib/brand';

export const metadata = { title: 'Mentions légales', alternates: { canonical: '/mentions-legales' } };

export default function Page() {
  return (
    <LegalPage title="Mentions légales" updated="11 décembre 2026">
      <h2>Éditeur du site et de l’application</h2>
      <p>{BRAND} est édité par {LEGAL.editor}.<br />SIREN : {val(LEGAL.siret, 'SIREN')}<br />Adresse : {val(LEGAL.address, 'adresse')}<br />Contact : {contact()}<br />{LEGAL.vat}.</p>
      <p>Directeur de la publication : Hamza El Ayadi.</p>
      <h2>Hébergement</h2>
      <p>Site et application : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis.<br />Base de données et fichiers : Supabase Inc. (supabase.com).</p>
      <h2>Activité</h2>
      <p>{BRAND} est un logiciel pour chauffeurs VTC et taxis. Lorsqu’il met en relation des clients ou des établissements avec des chauffeurs professionnels, {BRAND} agit comme centrale de réservation au sens de l’article L. 3142-1 du code des transports. Les courses sont réalisées par des chauffeurs indépendants, qui fixent leurs prix et émettent leurs propres documents (bon de commande, note, facture).</p>
      <h2>Assurance et médiation</h2>
      <p>Assurance responsabilité civile professionnelle : {val(LEGAL.insurance, 'assureur et numéro de contrat')}.<br />Médiateur de la consommation : {val(LEGAL.mediator, 'médiateur')}.</p>
      <h2>Responsabilité</h2>
      <p>Les informations du site sont fournies à titre indicatif et peuvent évoluer. Les liens vers d’autres sites n’engagent pas l’éditeur. Les conditions d’utilisation du service et les limites de responsabilité figurent dans les <a href="/conditions">conditions générales</a>.</p>
      <h2>Propriété intellectuelle</h2>
      <p>Les textes, interfaces, logos et le code de {BRAND} sont protégés. Toute reproduction, représentation, extraction ou adaptation, totale ou partielle, sans accord écrit de l’éditeur est interdite et constitue une contrefaçon (articles L. 335-2 et suivants du code de la propriété intellectuelle).</p>
      <h2>Signaler un problème</h2>
      <p>Écrivez à {contact()}. Pour un litige de consommation, vous pouvez aussi utiliser signal.conso.gouv.fr.</p>
    </LegalPage>
  );
}
