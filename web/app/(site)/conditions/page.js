import LegalPage, { contact } from '@/components/site/Legal';
import { BRAND, PRICE_MONTH, LAUNCH_PRICE, LAUNCH_SEATS, LEGAL, FREE_RIDES } from '@/lib/brand';

export const metadata = { title: 'Conditions générales', alternates: { canonical: '/conditions' } };

export default function Page() {
  return (
    <LegalPage title="Conditions générales d’utilisation et de vente" updated="6 décembre 2026">
      <p>Ces conditions s’appliquent à toute personne qui utilise {BRAND} : chauffeurs, établissements (hôtels, restaurants, entreprises…) et particuliers. En créant un compte ou en réservant une course, vous les acceptez.</p>

      <h2>1. Ce que fait {BRAND}</h2>
      <ul>
        <li><strong>Pour les chauffeurs</strong> (abonnement payant) : réservations en direct, agenda, clients, bons de commande, notes et factures, dépenses, suivi d’activité.</li>
        <li><strong>Pour les établissements</strong> (gratuit) : réserver une voiture pour leurs clients, QR code client, suivi des courses, factures.</li>
        <li><strong>Pour les particuliers</strong> (gratuit, sans compte) : réserver un chauffeur, suivre sa course, échanger avec lui, recevoir sa note.</li>
      </ul>
      <p>Quand {BRAND} met en relation un client ou un établissement avec un chauffeur (QR code d’un établissement, réseau de chauffeurs vérifiés, bourse entre collègues), il agit comme centrale de réservation au sens de l’article L. 3142-1 du code des transports.</p>

      <h2>2. Qui fait la course</h2>
      <p>Les courses sont réalisées par des chauffeurs professionnels indépendants (VTC ou taxi). Le contrat de transport est conclu entre le client et le chauffeur. Le chauffeur fixe son prix, l’annonce avant la course et émet en son nom le bon de commande, la note (obligatoire dès 25 € et sur simple demande en dessous) et la facture. {BRAND} n’encaisse pas le prix des courses.</p>

      <h2>3. Chauffeurs : conditions d’accès</h2>
      <ul>
        <li>Être titulaire d’une carte professionnelle VTC ou taxi valide, d’une inscription au registre VTC ou d’une autorisation de stationnement (taxi), d’une assurance couvrant le transport de personnes à titre onéreux et de tous les documents exigés par la loi.</li>
        <li>Envoyer ses pièces pour la vérification du compte. Seuls les comptes vérifiés reçoivent les courses du réseau.</li>
        <li>Respecter le code des transports : réservation préalable pour les VTC, prix annoncé à l’avance, documents remis au client.</li>
      </ul>
      <p>Un compte par chauffeur : il est personnel, ne se partage pas et ne s’utilise que sur un appareil à la fois. Le même téléphone, SIRET, numéro de registre VTC, carte professionnelle, moyen de paiement ou appareil ne peut servir qu’à un seul compte. Toute modification de son identité après vérification impose une nouvelle vérification.</p>
      <p>Un compte peut être suspendu en cas de document faux ou expiré, de fraude ou de tentative de fraude, de partage de compte, d’abus du parrainage ou de plaintes répétées de clients.</p>

      <h2>4. Abonnement chauffeur</h2>
      <ul>
        <li>Gratuit jusqu’à {FREE_RIDES} courses reçues via l’appli. Une course compte dès qu’elle a été acceptée et que son heure est passée. Ensuite, une carte ou un IBAN est demandé pour continuer à accepter des courses.</li>
        <li>Prix : {PRICE_MONTH} € par mois. Offre de lancement : {LAUNCH_PRICE} € par mois, garanti tant que l’abonnement reste actif, pour les {LAUNCH_SEATS} premiers chauffeurs. {LEGAL.vat}.</li>
        <li>Prélèvement mensuel par carte ou prélèvement SEPA, via notre prestataire de paiement Stripe. Nous ne voyons jamais vos numéros de carte.</li>
        <li>Résiliation à tout moment depuis l’appli : l’abonnement s’arrête à la fin du mois en cours, sans remboursement au prorata. En cas de défaut de paiement, l’accès aux nouvelles réservations est suspendu.</li>
        <li>Parrainage : un mois offert au parrain quand son filleul paie son premier mois, sans limite. Un compte ne peut pas se parrainer lui-même ; tout abus annule les mois offerts.</li>
      </ul>

      <h2>5. Établissements</h2>
      <ul>
        <li>L’espace établissement est gratuit et sans engagement.</li>
        <li>Par défaut, le client paie son chauffeur. Si l’établissement coche « C’est nous qui payons », la course lui est facturée par le chauffeur : une facture par mois, disponible dans son espace, payable sous 30 jours. Le chauffeur confirme dans l’appli quand il a reçu le paiement.</li>
        <li>L’établissement vérifie les informations qu’il saisit (nom et téléphone du client, adresse, heure) : elles figurent sur le bon de commande obligatoire du chauffeur.</li>
      </ul>

      <h2>6. Particuliers</h2>
      <ul>
        <li>Le prix affiché est une estimation calculée avec les tarifs du chauffeur ; le chauffeur confirme le prix quand il accepte la course.</li>
        <li>Annulation gratuite plus de 2 heures avant la prise en charge. En dessous, le chauffeur peut appliquer les frais d’annulation affichés lors de l’annulation.</li>
        <li>Paiement directement au chauffeur, à bord, sauf si l’établissement a choisi de payer la course.</li>
      </ul>

      <h2>7. Responsabilité</h2>
      <p>Chaque chauffeur est responsable de la course qu’il réalise et de ses obligations légales. En tant que centrale de réservation, {BRAND} répond envers le client de la bonne exécution des courses qu’il a attribuées, dans les conditions prévues par la loi. {BRAND} fait le maximum pour que le service soit disponible, sans pouvoir garantir l’absence totale d’interruption.</p>

      <h2>8. Données personnelles</h2>
      <p>Voir notre <a href="/confidentialite">politique de confidentialité</a>.</p>

      <h2>9. Réclamations et litiges</h2>
      <p>Écrivez à {contact()} : nous répondons sous 7 jours. Ces conditions sont soumises au droit français. En cas de litige avec un consommateur, celui-ci peut recourir gratuitement à un médiateur de la consommation ; à défaut d’accord amiable, les tribunaux français sont compétents.</p>
    </LegalPage>
  );
}
