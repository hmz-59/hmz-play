import Simulator from '@/components/site/Simulator';
import Icon from '@/components/site/Icons';
const ICONS = ['link', 'tag', 'chart', 'doc', 'eye', 'car'];
import { Seats } from '@/components/site/Live';
import { BookingMock, DocMock, AlertsMock, CarMock } from '@/components/site/Mocks';
import { Final, Faq } from '@/components/site/Chrome';
import { LAUNCH_PRICE, PRICE_MONTH, LAUNCH_SEATS, FREE_RIDES } from '@/lib/brand';

export const metadata = { title: 'Chauffeurs VTC et taxis', description: 'Fixez votre prix au kilomètre, recevez les réservations des hôtels et de vos clients en direct, gardez 100 % de vos courses. 14 jours offerts.', alternates: { canonical: '/chauffeurs' } };

const FEATS = [
  ['Votre lien de réservation', 'Un lien et un QR code à donner à vos clients. Ils réservent sans créer de compte et vous retrouvent la fois suivante.'],
  ['Le prix avant la course', 'Le client le voit avant de valider. Pas de surprise à l’arrivée, pas de discussion.'],
  ['Rentable ou pas', 'Chaque demande affiche la durée, les kilomètres à vide et ce que vous gagnez à l’heure. Vous décidez en deux secondes.'],
  ['Les papiers', 'Bon de commande, note, devis, factures. Avec les bonnes mentions, que vous soyez taxi ou VTC.'],
  ['Client à bord', 'Un bouton cache votre journée et vos gains sur l’écran. Le client ne voit que le trajet.'],
  ['Sur l’écran de la voiture', 'Les demandes s’affichent par-dessus votre GPS, avec le son que vous avez choisi. En option.'],
];

const FAQ = [
  ['Qui fixe le prix ?', 'Vous. Vous réglez votre prise en charge, votre prix au kilomètre et votre minimum. Les taxis restent dans les tarifs réglementés : l’appli applique les plafonds.'],
  ['Je garde Uber, Bolt et Heetch ?', 'Oui. L’appli vous aide à construire votre clientèle directe à côté des plateformes.'],
  ['Comment le client paie ?', 'À bord : espèces, carte ou virement. Rien ne passe par nous, aucune commission.'],
  ['Il faut internet dans la voiture ?', 'Votre téléphone suffit. L’écran de la voiture se connecte à votre téléphone.'],
];

export default function Chauffeurs() {
  return (
    <>
      <section className="pm-hero pm-hero-l">
        <div className="pm-in pm-hero-split">
          <div className="pm-hero-txt left">
            <h1>Fixez votre prix. Gardez tout.</h1>
            <p>Vos clients réservent en direct, au tarif que vous avez choisi au kilomètre. Pas de commission : la course est payée à bord, à vous.</p>
            <div className="pm-ctas"><a className="pm-btn mint" href="/connexion?mode=signup">Prendre ma place à {LAUNCH_PRICE} €</a><a className="pm-btn line" href="#prix">Faire le calcul</a></div>
            <p className="pm-fine">Gratuit jusqu’à {FREE_RIDES} courses reçues, carte NFC offerte. Prix réservé aux {LAUNCH_SEATS} premiers, ensuite {PRICE_MONTH} €.</p>
            <div className="pm-perks">
              <a href="/tarifs" className="pm-perk"><span className="pm-perk-nfc"><b>NFC</b></span><span><b>Carte NFC offerte</b><small>Envoyée dès votre premier mois.</small></span></a>
              <a href="/#pack" className="pm-perk"><span className="pm-perk-box"><i /></span><span><b>Pack voiture <em>Bientôt</em></b><small>Liste d’attente ouverte.</small></span></a>
            </div>
            <Seats />
          </div>
          <div className="pm-hero-phone"><BookingMock /></div>
        </div>
      </section>

      <section id="prix" className="pm-sec pm-band">
        <div className="pm-in">
          <div className="pm-split">
            <h2>Le prix se calcule avec vos tarifs.</h2>
            <div className="pm-copy">
              <p>Vous entrez votre prise en charge, votre prix au kilomètre et votre minimum. Quand un client réserve, l’appli mesure le trajet et lui donne le prix exact. Pas de devis à faire, pas de négociation au téléphone.</p>
              <p>Mettez vos chiffres, vous voyez tout de suite ce que la course vous rapporte.</p>
            </div>
          </div>
          <div data-reveal><Simulator /></div>
          <p className="pm-note">Comparaison indicative avec une plateforme qui prendrait 25 % de commission. Les taxis restent dans les tarifs réglementés.</p>
        </div>
      </section>

      <section className="pm-sec">
        <div className="pm-in">
          <h2>Ce qu’il y a dans l’appli</h2>
          <div className="pm-feats">{FEATS.map(([t, d], i) => <div key={t} data-reveal><Icon name={ICONS[i]} /><h3>{t}</h3><p>{d}</p></div>)}</div>
        </div>
      </section>

      <section className="pm-sec pm-band">
        <div className="pm-in pm-gallery">
          <div className="pm-show-vis"><DocMock /></div>
          <div className="pm-show-vis"><AlertsMock /></div>
          <div className="pm-show-vis"><CarMock /></div>
        </div>
      </section>

      <section className="pm-sec">
        <div className="pm-in pm-split">
          <h2>Taxi ou VTC, ce n’est pas la même loi. L’appli le sait.</h2>
          <div className="pm-twocol">
            <div><h3>VTC</h3><p>Réservation préalable obligatoire : le bon de commande est créé à l’acceptation, avec l’heure de réservation. Prix libre.</p></div>
            <div><h3>Taxi</h3><p>Tarifs réglementés appliqués automatiquement, note avec les mentions obligatoires : numéro d’autorisation, plaque, adresse de réclamation.</p></div>
          </div>
        </div>
      </section>

      <Faq items={FAQ} />
      <Final title={`Seulement ${LAUNCH_SEATS} places à ${LAUNCH_PRICE} €.`} cta="Prendre ma place" />
    </>
  );
}
