import Waitlist from './Waitlist';

// Pack voiture : bientôt disponible, avec liste d'attente pour mesurer la demande.
export default function Pack() {
  return (
    <section id="pack" className="pm-sec pm-band">
      <div className="pm-in">
        <div className="pm-pack">
          <div className="pm-pack-vis" aria-hidden="true">
            <div className="pm-tab"><div><small>Bienvenue à bord</small><b>Bonjour Mme Dubois. Vous arrivez à 14:41.</b><span>Wi-Fi, musique, retour</span></div></div>
            <div className="pm-box"><b>HMZ Box</b><i /></div>
            <div className="pm-nfc"><b>Karim, chauffeur privé</b><span>Approchez votre téléphone</span></div>
          </div>
          <div>
            <span className="pm-soon">Bientôt disponible</span>
            <h2>Le pack voiture</h2>
            <ul className="pm-pack-list">
              <li><b>Le boîtier.</b> Il se branche sur le CarPlay de votre voiture et affiche l’appli sur l’écran d’origine. Sans rien démonter.</li>
              <li><b>La tablette client.</b> À l’arrière, pour vos passagers : accueil à leur nom, heure d’arrivée, et réservation du retour en un geste.</li>
              <li><b>La carte NFC.</b> Offerte à chaque chauffeur dès son premier mois payé : vos clients l’approchent de leur téléphone et vous réservent.</li>
            </ul>
            <p className="pm-muted">Inscrivez-vous sur la liste : vous serez prévenu en premier, avec un prix réservé.</p>
          </div>
        </div>
        <Waitlist />
      </div>
    </section>
  );
}
