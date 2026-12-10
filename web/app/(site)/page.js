import { CarScreen, BookingMock, DocMock, AlertsMock, CarMock, QrCard } from '@/components/site/Mocks';
import { Final } from '@/components/site/Chrome';
import { Seats } from '@/components/site/Live';
import Pack from '@/components/site/Pack';
import { LAUNCH_PRICE, PRICE_MONTH, LAUNCH_SEATS, FREE_RIDES, BRAND } from '@/lib/brand';

const STEPS = [
  ['Vous réglez vos tarifs', 'Prise en charge, prix au kilomètre, course minimum. Vous le faites une fois.'],
  ['Le client réserve chez vous', 'Avec votre lien, votre QR code, ou depuis l’accueil d’un hôtel qui travaille avec vous. Il voit le prix avant de valider.'],
  ['Vous acceptez et vous roulez', 'La demande sonne dans la voiture. Le bon de commande et la note partent tout seuls. Le client vous paie à bord.'],
];

const SHOW = [
  ['Une demande arrive ? Ça sonne dans la voiture.', 'Sur votre téléphone et sur l’écran de bord, avec le trajet, l’heure et le prix. Vous appuyez sur Accepter, le client reçoit la confirmation.', BookingMock],
  ['Plus de paperasse le soir.', 'Le bon de commande se remplit quand vous acceptez. La note part au client à la fin de la course. En fin de mois, votre chiffre est déjà calculé pour l’URSSAF.', DocMock],
  ['Vous savez quand le TGV arrive.', 'Arrivées à Lille-Europe et à Lesquin, sorties de concerts et de matchs. Vous choisissez ce que vous suivez, et combien de temps avant être prévenu.', AlertsMock],
  ['Vos kilomètres, comptés pour vous.', 'Par jour, par semaine, par mois. Et un rappel avant la vidange ou le contrôle technique.', CarMock],
];

const LD = {
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: BRAND, applicationCategory: 'BusinessApplication', operatingSystem: 'Web, iOS, Android',
  description: 'Application pour chauffeurs VTC et taxis : réservations directes au prix fixé au kilomètre, papiers automatiques, zéro commission.',
  offers: { '@type': 'Offer', price: String(LAUNCH_PRICE), priceCurrency: 'EUR', description: `Prix de lancement pour les ${LAUNCH_SEATS} premiers chauffeurs` },
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />
      <section className="pm-hero">
        <div className="pm-in pm-hero-txt">
          <h1>Arrêtez de laisser 25 % de vos courses.</h1>
          <p>Avec {BRAND}, vos clients réservent chez vous, au prix que vous avez fixé au kilomètre. Vous encaissez tout, à bord.</p>
          <div className="pm-ctas">
            <a className="pm-btn mint" href="/connexion?mode=signup">Prendre ma place à {LAUNCH_PRICE} €</a>
            <a className="pm-btn line" href="/chauffeurs">Voir comment ça marche</a>
          </div>
          <div className="pm-perks">
            <a href="/tarifs" className="pm-perk"><span className="pm-perk-nfc"><b>NFC</b></span><span><b>Carte NFC offerte</b><small>Envoyée dès votre premier mois. Vos clients l’approchent de leur téléphone et vous réservent.</small></span></a>
            <a href="#pack" className="pm-perk"><span className="pm-perk-box"><i /></span><span><b>Pack voiture <em>Bientôt</em></b><small>Boîtier CarPlay et tablette client. Inscrivez-vous sur la liste.</small></span></a>
          </div>
          <p className="pm-fine">Gratuit jusqu’à vos {FREE_RIDES} premières courses reçues. Prix réservé aux {LAUNCH_SEATS} premiers chauffeurs, ensuite {PRICE_MONTH} € par mois.</p>
          <Seats className="pm-seats" />
        </div>
        <div className="pm-in pm-stage"><CarScreen /></div>
      </section>

      <section className="pm-sec">
        <div className="pm-in">
          <h2 className="pm-center">Comment ça marche</h2>
          <ol className="pm-steps">
            {STEPS.map(([t, d], i) => <li key={t} data-reveal><span className="pm-step-n">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </div>
      </section>

      <section className="pm-sec pm-band">
        <div className="pm-in pm-show">
          {SHOW.map(([t, d, M], i) => (
            <div key={t} className={'pm-show-row' + (i % 2 ? ' rev' : '')} data-reveal>
              <div className="pm-show-txt"><h3>{t}</h3><p>{d}</p></div>
              <div className="pm-show-vis"><M /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="pm-sec">
        <div className="pm-in pm-split pm-qr-sec">
          <div className="pm-qr-vis" data-reveal><QrCard /></div>
          <div className="pm-copy">
            <h2>Un QR code dans la voiture. Des clients qui reviennent.</h2>
            <p>Chaque client qui monte peut scanner votre QR code ou toucher votre carte NFC. La prochaine fois, il vous réserve directement, au lieu de repasser par une plateforme.</p>
            <p>Pour lui, pas d’appli à installer : il voit le prix, réserve, suit votre arrivée et paie à bord.</p>
            <a className="pm-link" href="/particuliers">Voir côté client</a>
          </div>
        </div>
      </section>

      <section className="pm-sec">
        <div className="pm-in pm-duo">
          <a href="/chauffeurs" className="pm-door" data-reveal>
            <small>Pour les chauffeurs</small>
            <h3>Calculez ce qu’une course vous rapporte avec vos tarifs.</h3>
            <span>Faire le calcul</span>
          </a>
          <a href="/etablissements" className="pm-door alt" data-reveal>
            <small>Pour les hôtels et résidences</small>
            <h3>Commandez un chauffeur sans décrocher le téléphone. C’est gratuit.</h3>
            <span>Découvrir l’espace établissement</span>
          </a>
        </div>
      </section>

      <section className="pm-sec pm-offer-band">
        <div className="pm-in pm-offer2">
          <div>
            <Seats />
            <h2>{LAUNCH_PRICE} € par mois, à vie. Pour les {LAUNCH_SEATS} premiers.</h2>
          </div>
          <div className="pm-copy">
            <p>Les {LAUNCH_SEATS} premiers chauffeurs inscrits gardent ce prix tant qu’ils restent abonnés. Ensuite, l’abonnement passe à {PRICE_MONTH} € par mois pour tout le monde.</p>
            <p>Vous ne payez rien tant que l’appli ne vous a pas envoyé vos {FREE_RIDES} premières courses. Et votre carte NFC de réservation vous est offerte dès votre premier mois payé.</p>
            <a className="pm-btn mint" href="/connexion?mode=signup">Prendre ma place</a>
          </div>
        </div>
      </section>

      <Pack />

      <Final title="Votre prochaine course peut être la vôtre à 100 %." cta={`Prendre ma place à ${LAUNCH_PRICE} €`} />
    </>
  );
}
