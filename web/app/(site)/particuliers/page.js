import { ClientMock, QrCard } from '@/components/site/Mocks';
import { Final, Faq } from '@/components/site/Chrome';
import Icon from '@/components/site/Icons';

export const metadata = { title: 'Particuliers : réservez votre chauffeur', description: 'Scannez le QR code de votre chauffeur et réservez-le en direct. Prix connu à l’avance, paiement à bord, sans appli à installer.', alternates: { canonical: '/particuliers' } };

const STEPS = [
  ['Scannez le QR code', 'Dans la voiture, sur la carte de votre chauffeur ou par son lien. L’appareil photo du téléphone suffit.'],
  ['Choisissez votre trajet', 'Départ, arrivée, heure. Le prix exact s’affiche avant de réserver.'],
  ['Votre chauffeur confirme', 'Vous suivez son arrivée en direct et vous pouvez lui écrire. Vous payez à bord.'],
];

const WHY = [
  ['Pas d’appli à installer', 'Tout se passe dans le navigateur du téléphone. Pas de compte obligatoire.', 'link'],
  ['Le prix avant de partir', 'Calculé avec les tarifs de votre chauffeur. Pas de prix qui monte aux heures de pointe.', 'tag'],
  ['Toujours le même chauffeur', 'Gardez vos chauffeurs préférés et réservez-les à nouveau en deux gestes.', 'users'],
  ['Une note pour chaque course', 'Reçue par e-mail à l’arrivée, utile pour les notes de frais.', 'doc'],
];

const FAQ = [
  ['Je dois créer un compte ?', 'Ce n’est pas obligatoire pour réserver. Votre espace client gratuit garde vos chauffeurs, vos trajets et vos notes, sur tous vos appareils.'],
  ['Comment je paie ?', 'Directement au chauffeur, à bord : espèces, carte ou virement selon ce qu’il accepte.'],
  ['Je peux annuler ?', 'Oui, depuis le lien de suivi. Votre chauffeur peut prévoir des frais en cas d’annulation tardive : ils sont indiqués avant de réserver.'],
  ['Mes données sont protégées ?', 'Elles servent uniquement à votre course et ne sont transmises qu’à votre chauffeur.'],
];

export default function Particuliers() {
  return (
    <>
      <section className="pm-hero pm-hero-l">
        <div className="pm-in pm-hero-split">
          <div className="pm-hero-txt left">
            <h1>Votre chauffeur, en un scan.</h1>
            <p>Un QR code dans la voiture, et vous réservez votre chauffeur habituel quand vous voulez. Prix connu à l’avance, paiement à bord.</p>
            <div className="pm-ctas"><a className="pm-btn mint" href="/client">Installer l’appli gratuite</a><a className="pm-btn line" href="#comment">Comment ça marche</a></div>
            <p className="pm-fine">Gratuit, sans compte ni mot de passe. Elle s’installe en un geste sur iPhone et Android, et vous prévient quand votre voiture arrive.</p>
          </div>
          <div className="pm-hero-phone pm-duo-vis"><QrCard /><ClientMock /></div>
        </div>
      </section>

      <section id="comment" className="pm-sec pm-band">
        <div className="pm-in">
          <h2 className="pm-center">Comment ça marche</h2>
          <ol className="pm-steps">{STEPS.map(([t, d], i) => <li key={t} data-reveal><span className="pm-step-n">{i + 1}</span><h3>{t}</h3><p>{d}</p></li>)}</ol>
        </div>
      </section>

      <section className="pm-sec">
        <div className="pm-in">
          <h2>Ce qui change pour vous</h2>
          <div className="pm-feats two" style={{ marginTop: 48 }}>{WHY.map(([t, d, ic]) => <div key={t} data-reveal><Icon name={ic} /><h3>{t}</h3><p>{d}</p></div>)}</div>
        </div>
      </section>

      <Faq items={FAQ} />
      <Final title="Vos chauffeurs, toujours à portée." cta="Retrouver mes chauffeurs" href="/client" />
    </>
  );
}
