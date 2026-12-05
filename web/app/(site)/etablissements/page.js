import { HotelMock } from '@/components/site/Mocks';
import Icon from '@/components/site/Icons';
const ICONS = ['gift', 'users', 'bell', 'list'];
import { Final, Faq } from '@/components/site/Chrome';

export const metadata = { title: 'Hôtels, résidences et entreprises', description: 'Commandez vos chauffeurs VTC et taxis de confiance en un clic, sans appels ni SMS. Gratuit pour les établissements.', alternates: { canonical: '/etablissements' } };

const STEPS = [
  ['Vous créez votre accès', 'Gratuit, en deux minutes. Vous recevez un code à donner à vos chauffeurs habituels.'],
  ['Vos chauffeurs vous rejoignent', 'Ils s’inscrivent avec votre code et apparaissent dans votre liste, avec leur disponibilité.'],
  ['Vous envoyez la demande', 'Nom du client, destination, heure. Le chauffeur accepte, vous le voyez à l’écran, le client reçoit la confirmation.'],
];

const WHY = [
  ['Gratuit, sans engagement', 'Aucun abonnement, aucune commission pour l’établissement.'],
  ['Vos chauffeurs, pas des inconnus', 'Vous travaillez avec ceux que vous connaissez et en qui vous avez confiance.'],
  ['Plus d’appels dans le vide', 'Vous n’attendez plus qu’un chauffeur décroche. La demande part, la réponse s’affiche.'],
  ['Une trace de chaque course', 'Horaires, trajets, montants : l’historique est à jour pour vous et vos clients.'],
];

const PLACES = ['Hôtels', 'Maisons de retraite', 'Cliniques', 'Restaurants', 'Entreprises', 'Résidences de services'];

const FAQ = [
  ['Combien ça coûte ?', 'Rien. L’espace établissement est gratuit. Seuls les chauffeurs ont un abonnement.'],
  ['Qui paie la course ?', 'Le client règle le chauffeur à bord, comme aujourd’hui. Rien ne passe par l’établissement.'],
  ['Le client doit installer une appli ?', 'Non. Il reçoit un lien de suivi par SMS ou e-mail.'],
  ['Et si mon chauffeur n’est pas disponible ?', 'Vous envoyez la demande à un autre chauffeur de votre liste.'],
];

export default function Etablissements() {
  return (
    <>
      <section className="pm-hero">
        <div className="pm-in pm-hero-txt">
          <h1>Commandez un chauffeur sans décrocher le téléphone.</h1>
          <p>Pour les hôtels, résidences, cliniques et entreprises de Lille. Vous gardez vos chauffeurs habituels, et ça ne vous coûte rien.</p>
          <div className="pm-ctas"><a className="pm-btn mint" href="/connexion?mode=signup&type=hotel">Créer mon accès gratuit</a></div>
          <div className="pm-proof">{PLACES.map((p) => <span key={p}>{p}</span>)}</div>
        </div>
        <div className="pm-in"><HotelMock /></div>
      </section>

      <section className="pm-sec pm-band">
        <div className="pm-in">
          <h2 className="pm-center">Comment ça marche</h2>
          <ol className="pm-steps">{STEPS.map(([t, d], i) => <li key={t} data-reveal><span className="pm-step-n">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}</ol>
        </div>
      </section>

      <section className="pm-sec">
        <div className="pm-in pm-split">
          <h2>Ce que ça change à l’accueil</h2>
          <div className="pm-feats two">{WHY.map(([t, d], i) => <div key={t} data-reveal><Icon name={ICONS[i]} /><h3>{t}</h3><p>{d}</p></div>)}</div>
        </div>
      </section>

      <Faq items={FAQ} />
      <Final title="Votre accès est gratuit." cta="Créer mon accès" href="/connexion?mode=signup&type=hotel" />
    </>
  );
}
