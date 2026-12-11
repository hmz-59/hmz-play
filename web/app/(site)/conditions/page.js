import LegalPage, { contact, val } from '@/components/site/Legal';
import { BRAND, PRICE_MONTH, LAUNCH_PRICE, LAUNCH_SEATS, LEGAL, FREE_RIDES, TERMS_VERSION } from '@/lib/brand';

export const metadata = { title: 'Conditions générales', alternates: { canonical: '/conditions' } };

export default function Page() {
  return (
    <LegalPage title="Conditions générales d’utilisation et de vente" updated="11 décembre 2026">
      <p>Ces conditions encadrent l’utilisation de {BRAND} (site, application et services associés), édité par {LEGAL.editor} (« l’éditeur »). Elles s’appliquent à toute personne qui l’utilise : chauffeurs, établissements (hôtels, restaurants, entreprises…) et clients particuliers. Version {TERMS_VERSION}.</p>

      <h2>1. Définitions</h2>
      <ul>
        <li><strong>Chauffeur</strong> : professionnel indépendant du transport de personnes (VTC ou taxi) qui utilise {BRAND} pour gérer son activité.</li>
        <li><strong>Établissement</strong> : professionnel qui réserve des courses pour ses clients, ses salariés ou ses invités.</li>
        <li><strong>Client</strong> : personne qui réserve une course ou y voyage.</li>
        <li><strong>Page de réservation</strong> : page propre à chaque chauffeur (lien, QR code, carte NFC), par laquelle ses clients le réservent directement.</li>
        <li><strong>Utilisateur</strong> : toute personne qui utilise {BRAND}, avec ou sans compte.</li>
      </ul>

      <h2>2. Ce que fait {BRAND}, et ce qu’il ne fait pas</h2>
      <p>{BRAND} est un logiciel. Il permet au chauffeur de recevoir des réservations, de gérer son agenda, ses clients, ses documents et son activité ; à l’établissement, de réserver un chauffeur ; au client, de réserver et de suivre sa course.</p>
      <p>L’éditeur n’est pas transporteur : il ne réalise aucune course, ne possède aucun véhicule, n’emploie aucun chauffeur et n’encaisse pas le prix des courses. Le contrat de transport est conclu directement entre le client (ou l’établissement) et le chauffeur. Quand un client réserve un chauffeur par sa page de réservation, il choisit lui-même ce chauffeur.</p>
      <p>Quand l’éditeur met en relation un client ou un établissement avec un chauffeur qu’il n’a pas choisi lui-même (réseau de chauffeurs, transfert de course entre chauffeurs), il agit comme centrale de réservation au sens de l’article L. 3142-1 du code des transports, avec les obligations que la loi prévoit.</p>

      <h2>3. Acceptation, preuve et modification</h2>
      <ul>
        <li>Les chauffeurs et établissements acceptent ces conditions en cochant la case prévue lors de l’inscription ; les clients, en validant leur réservation. Sans acceptation, le service ne peut pas être utilisé.</li>
        <li>La version acceptée, la date, l’heure, l’adresse IP et le navigateur sont enregistrés. Ces enregistrements, ainsi que les journaux de l’application (réservations, statuts, positions, messages, horaires), font foi entre les parties, sauf preuve contraire.</li>
        <li>L’éditeur peut modifier ces conditions, notamment pour suivre la loi ou faire évoluer le service. Les utilisateurs avec compte sont prévenus au moins 30 jours avant l’entrée en vigueur d’un changement important ; ils peuvent fermer leur compte avant cette date. Continuer à utiliser le service ensuite vaut acceptation. Pour une réservation, la version applicable est celle acceptée au moment de réserver.</li>
      </ul>

      <h2>4. Comptes et sécurité</h2>
      <ul>
        <li>Les informations données à l’inscription et ensuite doivent être exactes, complètes et à jour. Un compte est strictement personnel.</li>
        <li>Un compte par chauffeur. Il ne se prête, ne se loue, ne se vend et ne se partage pas, et ne s’utilise que sur un appareil à la fois. Le même téléphone, SIRET, numéro de registre VTC, carte professionnelle, moyen de paiement ou appareil ne peut servir qu’à un seul compte.</li>
        <li>L’utilisateur garde ses identifiants secrets. Toute action faite depuis son compte est réputée faite par lui, sauf s’il a signalé sans délai une utilisation frauduleuse à {contact()}.</li>
        <li>Pour protéger les clients et les chauffeurs, l’éditeur peut à tout moment demander des justificatifs, refaire une vérification, et bloquer automatiquement une action jugée suspecte (voir la politique de confidentialité, partie lutte contre la fraude).</li>
      </ul>

      <h2>5. Chauffeurs</h2>
      <h3>5.1 Conditions d’accès</h3>
      <ul>
        <li>Être un professionnel en règle : carte professionnelle VTC ou taxi valide, inscription au registre des exploitants VTC ou autorisation de stationnement (taxi), véhicule conforme, assurance couvrant le transport de personnes à titre onéreux, immatriculation de l’entreprise, et tout document exigé par la loi.</li>
        <li>Fournir des pièces authentiques, lisibles, valides et à son nom, ainsi qu’un selfie avec sa carte professionnelle. Le chauffeur déclare sur l’honneur leur exactitude. Il signale sans délai tout retrait, suspension ou expiration et transmet les pièces renouvelées.</li>
        <li>Seuls les comptes vérifiés peuvent recevoir des réservations. La vérification par l’éditeur porte sur l’apparence des pièces fournies ; elle ne remplace pas les contrôles des autorités et ne garantit pas leur authenticité. Le chauffeur reste seul responsable de leur validité.</li>
      </ul>
      <h3>5.2 Indépendance</h3>
      <p>Le chauffeur exerce en totale indépendance. Il n’existe aucun lien de subordination, de mandat ou d’exclusivité entre lui et l’éditeur. Il choisit librement ses horaires, ses zones, ses tarifs et ses clients ; il accepte ou refuse chaque course sans avoir à se justifier ; il peut travailler avec toute autre plateforme ou en direct. {BRAND} ne donne aucune instruction sur la façon de réaliser les courses.</p>
      <h3>5.3 Obligations</h3>
      <ul>
        <li>Respecter le code des transports (réservation préalable pour les VTC, retour à la base ou stationnement autorisé, interdiction de la maraude…), le code de la route, et remettre au client les documents obligatoires (bon de commande, note dès 25 € et sur demande, facture).</li>
        <li>Fixer, annoncer et appliquer des prix exacts et loyaux. Les tarifs saisis dans l’appli et les estimations calculées à partir d’eux sont sous sa responsabilité ; il les vérifie avant d’accepter une course.</li>
        <li>Remplir seul ses obligations fiscales, sociales et comptables (déclarations, URSSAF, TVA le cas échéant) : l’éditeur n’intervient pas dans ses revenus.</li>
        <li>Se comporter de façon courtoise, sûre et non discriminatoire, et assurer l’entretien, la propreté et la conformité de son véhicule.</li>
        <li>Pour les données de ses propres clients (carnet de clients, historique), le chauffeur agit comme responsable de traitement et respecte le RGPD ; l’éditeur agit pour lui comme sous-traitant technique.</li>
      </ul>
      <h3>5.4 Responsabilité du chauffeur et garantie</h3>
      <p>Le chauffeur est seul responsable des courses qu’il réalise, de son véhicule, de sa conduite, de ses prix, de ses documents et du respect de la loi. Il garantit l’éditeur contre toute réclamation, action, amende ou condamnation (frais de justice et d’avocat raisonnables compris) résultant de son activité, d’une faute, d’un manquement à ces conditions ou à la loi, ou d’informations ou pièces inexactes qu’il a fournies.</p>
      <h3>5.5 Abonnement</h3>
      <ul>
        <li>Gratuit jusqu’à {FREE_RIDES} courses reçues via l’appli. Une course compte dès qu’elle a été acceptée et que son heure est passée. Ensuite, un moyen de paiement est demandé pour continuer à accepter des courses.</li>
        <li>Prix : {PRICE_MONTH} € par mois. Offre de lancement : {LAUNCH_PRICE} € par mois, garanti tant que l’abonnement reste actif sans interruption, pour les {LAUNCH_SEATS} premiers chauffeurs. {LEGAL.vat}. L’éditeur peut faire évoluer le prix standard en prévenant 30 jours à l’avance ; le chauffeur peut résilier avant l’entrée en vigueur.</li>
        <li>Prélèvement mensuel par carte ou SEPA via Stripe. L’éditeur ne voit jamais les numéros de carte ou d’IBAN.</li>
        <li>Résiliation à tout moment depuis l’appli : l’abonnement s’arrête à la fin du mois en cours. Tout mois commencé est dû et non remboursé. En cas de défaut de paiement, l’accès aux nouvelles réservations est suspendu jusqu’à régularisation.</li>
        <li>Parrainage : un mois offert au parrain quand son filleul paie son premier mois. Un compte ne peut pas se parrainer lui-même. Toute fraude ou abus (faux comptes, comptes liés, courses fictives) annule les mois et avantages obtenus et rend exigibles les sommes correspondantes.</li>
      </ul>

      <h2>6. Établissements</h2>
      <ul>
        <li>L’espace établissement est gratuit et sans engagement.</li>
        <li>L’établissement vérifie les informations qu’il saisit (nom et téléphone du client, adresses, heure, nombre de passagers, bagages) : elles figurent sur le bon de commande du chauffeur et sous sa responsabilité.</li>
        <li>Par défaut, le client paie son chauffeur. Si l’établissement choisit « C’est nous qui payons », il doit le prix au chauffeur, qui le lui facture directement (une facture par mois, payable sous 30 jours). L’éditeur n’est pas partie à ce paiement et ne garantit ni le paiement ni l’exécution des courses entre eux.</li>
        <li>L’établissement est responsable des membres de son équipe à qui il donne accès.</li>
      </ul>

      <h2>7. Clients</h2>
      <ul>
        <li>Le prix affiché avant la réservation est une estimation calculée à partir des tarifs du chauffeur ; il est confirmé par le chauffeur quand il accepte. Il peut varier si le trajet change à la demande du client (arrêt, détour, destination différente) ou en cas d’attente au-delà de ce qui est prévu.</li>
        <li>Le client donne des informations exactes (nom, téléphone joignable, adresses, heure, numéro de vol ou de train, nombre de passagers et de bagages, siège enfant ou animal à prévoir). Une course impossible à cause d’informations inexactes peut être facturée par le chauffeur.</li>
        <li>Annulation gratuite plus de 2 heures avant la prise en charge. Après, ou si le client ne se présente pas, le chauffeur peut appliquer les frais d’annulation ou d’attente affichés.</li>
        <li>À bord, le client respecte le chauffeur, le véhicule et la loi (ceinture, interdiction de fumer…). Le chauffeur peut refuser ou interrompre une course en cas de comportement dangereux, violent, discriminatoire ou illégal. Toute dégradation ou salissure du véhicule peut être facturée au client par le chauffeur.</li>
        <li>Le paiement se fait directement au chauffeur, à bord, sauf si l’établissement a choisi de payer. Toute réclamation sur la course (prix, retard, trajet, objet oublié) s’adresse d’abord au chauffeur ; l’éditeur aide à le joindre sur demande à {contact()}.</li>
        <li>Les informations en direct (position du chauffeur, heure d’arrivée, alertes trains et vols, cartes) sont données à titre indicatif ; elles dépendent du réseau, du GPS et de services tiers.</li>
      </ul>

      <h2>8. Usages interdits</h2>
      <p>Sont interdits, et peuvent entraîner la fermeture immédiate du compte et des poursuites : les fausses réservations ou fausses courses ; l’usurpation d’identité ; les faux documents ; le partage ou la revente de compte ; la création de plusieurs comptes ; le contournement de l’abonnement, des vérifications ou des protections de sécurité ; l’accès ou la tentative d’accès à des données ou espaces non autorisés ; l’extraction automatisée de données ; la copie, la décompilation ou l’analyse du logiciel ; l’envoi de contenus illicites, injurieux, haineux ou trompeurs ; le harcèlement ; toute utilisation contraire à la loi ou à l’objet du service.</p>

      <h2>9. Suspension et fermeture de compte</h2>
      <ul>
        <li>L’éditeur peut suspendre immédiatement un compte, à titre conservatoire, en cas de soupçon sérieux de fraude, de document faux, expiré ou retiré, de danger pour les clients, d’usage interdit ou de plaintes répétées. Les alertes automatiques sont revues par une personne avant toute fermeture définitive ; l’utilisateur peut présenter ses explications à {contact()}.</li>
        <li>En cas de manquement grave, le compte peut être fermé sans préavis ni indemnité, sans préjudice des sommes dues et des actions de l’éditeur. Dans les autres cas, la fermeture est précédée d’un préavis de 30 jours.</li>
        <li>L’utilisateur peut fermer son compte à tout moment. Les données sont alors traitées comme indiqué dans la politique de confidentialité ; les documents que la loi impose de conserver le sont pendant la durée prévue.</li>
        <li>L’éditeur peut signaler aux autorités compétentes (préfecture, registre VTC, police, justice) tout fait susceptible de constituer une infraction et leur communiquer les éléments en sa possession, dans le respect de la loi.</li>
      </ul>

      <h2>10. Disponibilité du service</h2>
      <p>L’éditeur met en œuvre les moyens raisonnables pour que {BRAND} fonctionne de façon continue et sécurisée. Il s’agit d’une obligation de moyens : le service peut être interrompu pour maintenance, mise à jour, sécurité, ou en raison de pannes de réseau, d’appareils ou de prestataires (hébergement, paiement, cartes, géolocalisation, notifications, e-mails, SMS). L’utilisateur conserve ses propres moyens de contact avec ses clients ou son chauffeur et ne doit pas dépendre de la seule application pour une course importante. Les fonctions peuvent évoluer, être ajoutées ou retirées.</p>

      <h2>11. Responsabilité de l’éditeur</h2>
      <h3>11.1 Envers les chauffeurs et les établissements (professionnels)</h3>
      <ul>
        <li>L’éditeur n’est responsable que des dommages directs causés par sa faute prouvée. Il n’est pas responsable des dommages indirects : perte de chiffre d’affaires, de clientèle, de courses, de données ou d’image, ni du nombre de réservations reçues.</li>
        <li>Il n’est pas responsable des courses, des prix, des paiements, des litiges, du comportement ou des documents des chauffeurs, des établissements et des clients, ni des avis et messages qu’ils publient.</li>
        <li>Les calculs (prix estimés, distances, durées, itinéraires, statistiques, revenus, alertes) sont des aides : l’utilisateur les vérifie et reste maître de ses décisions.</li>
        <li>Tous préjudices confondus, sa responsabilité est limitée aux sommes payées par le professionnel au titre de son abonnement pendant les 12 mois précédant le fait qui l’engage ; pour un compte gratuit, à 100 €.</li>
      </ul>
      <h3>11.2 Envers les clients (consommateurs)</h3>
      <p>Lorsqu’il agit comme centrale de réservation, l’éditeur répond envers le client de la bonne exécution de la course dans les conditions de l’article L. 3142-3 du code des transports. Il peut s’en exonérer, en tout ou partie, en prouvant que l’inexécution ou la mauvaise exécution est imputable au client, au fait imprévisible et insurmontable d’un tiers étranger à la course, ou à un cas de force majeure. Il conserve son droit de recours contre le chauffeur.</p>
      <p>Hors de ce cas, notamment quand le client réserve directement le chauffeur de son choix par sa page de réservation, le chauffeur est seul responsable de la course, et l’éditeur ne répond que du bon fonctionnement de son logiciel, dans les limites prévues par la loi.</p>
      <h3>11.3 Ce qui n’est jamais limité</h3>
      <p>Rien dans ces conditions ne limite ni n’exclut la responsabilité de quiconque en cas de dommage corporel, de faute lourde ou intentionnelle, ni les droits que la loi garantit aux consommateurs et qui ne peuvent pas être écartés par contrat.</p>

      <h2>12. Force majeure</h2>
      <p>Aucune partie n’est responsable d’un manquement dû à un événement de force majeure au sens de l’article 1218 du code civil, y compris une panne générale d’internet, d’un hébergeur, d’un opérateur ou d’un prestataire de paiement, une cyberattaque malgré des mesures de sécurité raisonnables, une décision administrative, une catastrophe naturelle, une épidémie ou un mouvement social extérieur.</p>

      <h2>13. Propriété intellectuelle et contenus</h2>
      <ul>
        <li>{BRAND} (logiciel, code, interfaces, textes, logos, marques, bases de données) appartient à l’éditeur. L’utilisateur reçoit un droit d’usage personnel, non exclusif et non cessible, pour la durée de son utilisation et selon ces conditions. Toute autre utilisation est interdite.</li>
        <li>L’utilisateur reste propriétaire de ses contenus (photos, textes, avis, messages). Il autorise l’éditeur à les héberger et à les afficher dans le service, dans la mesure nécessaire à son fonctionnement. Il garantit en détenir les droits.</li>
        <li>L’éditeur peut retirer tout contenu manifestement illicite ou contraire à ces conditions. Les avis doivent porter sur une course réellement effectuée ; ils ne sont pas rémunérés et l’éditeur ne les modifie pas.</li>
        <li>Le chauffeur autorise l’éditeur à citer son nom commercial comme utilisateur de {BRAND}, sauf refus écrit.</li>
      </ul>

      <h2>14. Données personnelles</h2>
      <p>Voir notre <a href="/confidentialite">politique de confidentialité</a>, qui fait partie de ces conditions.</p>

      <h2>15. Dispositions générales</h2>
      <ul>
        <li>Si une clause est jugée nulle ou inapplicable, elle est remplacée par la règle légale la plus proche et les autres clauses restent en vigueur.</li>
        <li>Le fait de ne pas se prévaloir d’un manquement ne vaut pas renonciation à s’en prévaloir plus tard.</li>
        <li>L’éditeur peut transférer ces conditions et les comptes à une société qu’il crée ou contrôle, ou à un repreneur de l’activité ; les utilisateurs en sont informés.</li>
        <li>Seule la version française fait foi.</li>
      </ul>

      <h2>16. Réclamations, médiation et litiges</h2>
      <ul>
        <li>Toute réclamation s’adresse par écrit à {contact()} : nous répondons sous 7 jours ouvrés.</li>
        <li>Clients consommateurs : après une réclamation écrite restée sans solution, vous pouvez recourir gratuitement au médiateur de la consommation : {val(LEGAL.mediator, 'médiateur')}. À défaut d’accord, le tribunal compétent est celui prévu par la loi.</li>
        <li>Ces conditions sont soumises au droit français. Entre professionnels, et après une tentative de règlement amiable d’au moins 30 jours, tout litige relève des tribunaux du ressort de {LEGAL.city}, dans la mesure où la loi le permet.</li>
      </ul>
    </LegalPage>
  );
}
