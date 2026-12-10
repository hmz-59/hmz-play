import { Final, Faq } from '@/components/site/Chrome';
import { Seats } from '@/components/site/Live';
import { PRICE_MONTH, LAUNCH_PRICE, LAUNCH_SEATS, FREE_RIDES } from '@/lib/brand';

export const metadata = { title: 'Tarifs et parrainage', description: '19 € par mois à vie pour les 100 premiers chauffeurs, puis 39 €. Zéro commission, gratuit pour les établissements, parrainage sans limite.', alternates: { canonical: '/tarifs' } };

const REF = [
  ['Vous partagez votre code', 'Dans l’appli, votre code de parrainage est prêt à envoyer par WhatsApp ou SMS à un collègue chauffeur.'],
  ['Il s’inscrit avec votre code', `Comme tout le monde, il ne paie rien avant ses ${FREE_RIDES} premières courses reçues.`],
  ['Il paie son premier mois', 'Le jour où il paie, votre prochain prélèvement saute.'],
];

const FAQ = [
  ['Quand suis-je prélevé ?', `Rien tant que l’appli ne vous a pas envoyé vos ${FREE_RIDES} premières courses. Ensuite, ${LAUNCH_PRICE} € chaque mois à la même date, par carte ou prélèvement bancaire.`],
  ['Comment j’arrête ?', 'Depuis l’appli, en un clic, à tout moment. Si vous arrêtez pendant l’essai, vous ne payez rien.'],
  ['Pourquoi demander ma carte pour un essai gratuit ?', 'Pour que votre abonnement continue sans coupure à la fin de l’essai. Rien n’est prélevé avant, et vous pouvez arrêter avant sans rien payer.'],
  ['J’ai un code promo.', 'Vous le saisissez sur la page de paiement, au moment d’enregistrer votre carte ou votre IBAN.'],
  ['Le prix de lancement est garanti ?', `Oui, ${LAUNCH_PRICE} € par mois tant que vous restez abonné, même quand le prix normal s’applique aux nouveaux.`],
  ['Les mois offerts par le parrainage sont limités ?', 'Non. Chaque chauffeur parrainé qui paie son premier mois vous offre un mois de plus. Le parrainage doit concerner une autre personne : un compte payé avec la même carte ou le même IBAN que le vôtre ne compte pas.'],
];

export default function Tarifs() {
  return (
    <>
      <section className="pm-hero">
        <div className="pm-in pm-hero-txt">
          <Seats />
          <h1>{LAUNCH_PRICE} € par mois. Pour les {LAUNCH_SEATS} premiers.</h1>
          <p>Ce prix est garanti tant que vous restez abonné. Après les {LAUNCH_SEATS} premières inscriptions, l’abonnement passe à {PRICE_MONTH} € par mois. Les 14 premiers jours sont offerts, et 30 si un hôtel ou un collègue vous invite.</p>
        </div>
      </section>

      <section className="pm-sec pm-tight">
        <div className="pm-in pm-plans">
          <div className="pm-plan main">
            <span className="pm-tag">Prix de lancement</span>
            <small>Chauffeurs</small>
            <div className="pm-price"><b>{LAUNCH_PRICE} €</b><span>par mois <s>{PRICE_MONTH} €</s></span></div>
            <p>Réservé aux {LAUNCH_SEATS} premiers inscrits. Une fois les places parties, c’est {PRICE_MONTH} €.</p>
            <ul>
              <li>Gratuit jusqu’à {FREE_RIDES} courses reçues</li>
              <li>Carte NFC de réservation offerte dès le premier mois payé</li>
              <li>Réservations directes illimitées</li>
              <li>Papiers automatiques taxi et VTC</li>
              <li>Alertes trains, vols et événements</li>
              <li>Suivi du véhicule et récaps</li>
              <li>Aucune commission sur vos courses</li>
            </ul>
            <p className="pm-fine" style={{ textAlign: 'left', marginTop: 0 }}>Pack voiture (boîtier CarPlay et tablette client) : bientôt, <a className="pm-link" href="/#pack">liste d’attente</a>.</p>
            <a className="pm-btn mint full" href="/connexion?mode=signup">Prendre ma place</a>
            <p className="pm-fine">Carte ou IBAN demandé à l’inscription, 0 € aujourd’hui. Sans engagement.</p>
          </div>
          <div className="pm-plan">
            <small>Établissements</small>
            <div className="pm-price"><b>Gratuit</b></div>
            <p>Hôtels, résidences, cliniques, restaurants, entreprises.</p>
            <ul>
              <li>Commande de chauffeurs en un clic</li>
              <li>Vos chauffeurs de confiance</li>
              <li>Suivi de chaque course</li>
              <li>Historique complet</li>
            </ul>
            <a className="pm-btn line full" href="/connexion?mode=signup&type=hotel">Créer mon accès gratuit</a>
          </div>
        </div>
      </section>

      <section className="pm-sec pm-band" id="parrainage">
        <div className="pm-in">
          <div className="pm-split">
            <h2>Un collègue s’abonne, votre mois est offert.</h2>
            <div className="pm-copy"><p>Chaque chauffeur que vous faites venir et qui paie son premier mois vous offre un mois. Il n’y a pas de limite : dix collègues, dix mois offerts. Et s’il s’inscrit parmi les {LAUNCH_SEATS} premiers, il garde lui aussi le prix de lancement.</p></div>
          </div>
          <ol className="pm-steps">{REF.map(([t, d], i) => <li key={t} data-reveal><span className="pm-step-n">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}</ol>
          <div className="pm-example">
            <b>Exemple</b>
            <p>Vous invitez Karim et Yanis en janvier. Ils reçoivent leurs premières courses gratuitement, puis paient leur premier mois en février. Vos prélèvements de mars et d’avril sont offerts.</p>
          </div>
        </div>
      </section>

      <Faq items={FAQ} />
      <Final title={`${LAUNCH_SEATS} places à ${LAUNCH_PRICE} €. Pas une de plus.`} cta="Prendre ma place" />
    </>
  );
}
