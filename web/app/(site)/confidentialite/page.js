import LegalPage, { contact } from '@/components/site/Legal';
import { BRAND, LEGAL } from '@/lib/brand';

export const metadata = { title: 'Confidentialité et cookies', alternates: { canonical: '/confidentialite' } };

export default function Page() {
  return (
    <LegalPage title="Confidentialité et cookies" updated="11 décembre 2026">
      <p>Nous collectons le minimum nécessaire pour faire fonctionner {BRAND}, nous ne vendons aucune donnée et nous n’affichons aucune publicité.</p>

      <h2>Responsable du traitement</h2>
      <p>{LEGAL.editor}. Contact : {contact()}.</p>

      <h2>Ce que nous collectons et pourquoi</h2>
      <ul>
        <li><strong>Compte</strong> (chauffeurs et établissements) : nom, e-mail, téléphone, entreprise, SIRET, véhicule, tarifs. Pour fournir le service (exécution du contrat).</li>
        <li><strong>Pièces justificatives des chauffeurs</strong> (carte professionnelle, permis, carte grise, assurance…) : pour vérifier que seuls des professionnels en règle transportent des clients. Stockées dans un espace privé, consultables uniquement par le chauffeur et l’équipe de vérification.</li>
        <li><strong>Courses</strong> : nom et téléphone du client, adresses, horaires, prix, messages. Pour réaliser la course et établir le bon de commande, la note et la facture exigés par la loi.</li>
        <li><strong>Position du chauffeur</strong> : seulement pendant qu’il se rend chez le client, pour que le client voie son arrivée. Elle est effacée à la fin de la course.</li>
        <li><strong>Paiement de l’abonnement</strong> : géré par Stripe. Nous ne voyons ni ne stockons vos numéros de carte ou d’IBAN.</li>
        <li><strong>Sécurité et lutte contre la fraude</strong> (chauffeurs) : adresses IP, tentatives de connexion, identifiant de l’appareil utilisé, sessions ouvertes et alertes de fraude (compte en double, pièce réutilisée, position GPS incohérente, prix anormal). Pour protéger les clients et réserver le service aux vrais professionnels (intérêt légitime). Ces alertes sont revues par une personne avant toute suspension de compte.</li>
        <li><strong>Selfie avec la carte professionnelle</strong> : pour vérifier que la personne qui crée le compte est bien titulaire de la carte. Comparé à l’œil par notre équipe, sans reconnaissance faciale automatique.</li>
      </ul>

      <h2>Combien de temps</h2>
      <ul>
        <li>Compte et pièces : tant que le compte est actif, puis supprimés à sa fermeture (au plus tard 3 ans après la dernière activité).</li>
        <li>Bons de commande, notes et factures : 10 ans, comme l’impose le code de commerce.</li>
        <li>Journaux de sécurité : 90 jours. Alertes de fraude : 2 ans, ou la durée d’une procédure en cours.</li>
      </ul>

      <h2>Qui peut y accéder</h2>
      <p>Le chauffeur voit les données de ses courses ; l’établissement, celles des courses qu’il a réservées ; le client, sa propre course via son lien secret. Nos prestataires techniques traitent les données pour notre compte : Vercel (hébergement), Supabase (base de données), Stripe (paiement), Géoplateforme de l’IGN (recherche d’adresses).</p>

      <h2>Vos droits</h2>
      <p>Vous pouvez demander l’accès, la correction, la suppression ou une copie de vos données, et vous opposer à un traitement, en écrivant à {contact()}. Nous répondons sous un mois. Vous pouvez aussi saisir la CNIL (cnil.fr).</p>

      <h2>Cookies</h2>
      <p>{BRAND} n’utilise que des cookies indispensables : celui qui garde votre session ouverte quand vous êtes connecté, et, pour les comptes chauffeurs, un identifiant d’appareil qui empêche le partage de compte. Aucun cookie publicitaire ni de mesure d’audience, donc pas de bandeau à accepter. L’appli « Mes chauffeurs » garde vos chauffeurs et vos courses sur votre téléphone (stockage local), sans compte.</p>
    </LegalPage>
  );
}
