export default function Home() {
  return (
    <main className="wrap col" style={{ padding: 24, gap: 14, justifyContent: 'center' }}>
      <div className="num" style={{ fontSize: 42 }}>HMZ Pro</div>
      <div className="muted" style={{ fontSize: 18 }}>Le copilote des chauffeurs VTC et taxis : réservations directes, clients fidèles, bons de commande et factures, alertes de demande.</div>
      <a className="btn main big" href="/connexion?mode=signup">Créer mon compte chauffeur</a>
      <a className="btn big" href="/connexion">Se connecter</a>
      <a className="btn ghost" href="/connexion?mode=signup&type=hotel">Hôtel ou entreprise : espace partenaire gratuit</a>
      <a className="btn ghost" href="/client">Je suis client : mes chauffeurs</a>
    </main>
  );
}
