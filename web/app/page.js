import { BRAND, PRICE_MONTH } from '@/lib/brand';

const ARGS = [
  ['Zéro commission', 'Tes clients réservent en direct par QR code ou carte NFC, sans appli. Tu gardes 100 % de la course, payée à bord.'],
  ['Tes clients deviennent les tiens', 'Chaque client d’une plateforme peut reréserver chez toi. Il retrouve ses trajets et son chauffeur favori en un clic.'],
  ['Papiers en règle, sans y penser', 'Bon de commande créé à l’acceptation, note envoyée au client en fin de course, devis et factures en 10 secondes, chiffre du mois pour l’URSSAF.'],
  ['Tu sais où est la demande', 'Alertes trains, avions et sorties d’événements, au moment que tu choisis. Et chaque demande affiche sa durée et si elle est rentable.'],
  ['Les hôtels t’envoient des courses', 'Les hôtels et entreprises réservent gratuitement leurs chauffeurs habituels. Une facture par mois, tout est suivi.'],
  ['Ton Waze, ton Bluetooth, intacts', 'Notre panneau s’affiche par-dessus ton GPS sur l’écran de la voiture. Le client a son écran d’accueil en français ou en anglais.'],
];

const FAQ = [
  ['Il faut internet dans la voiture ?', 'Oui : l’écran installé a sa propre carte SIM, incluse. Pas de partage de connexion à faire.'],
  ['Les clients paient comment ?', 'À bord, comme d’habitude : espèces, carte ou virement. Rien ne passe par nous.'],
  ['Je peux garder Uber et les autres ?', 'Oui. L’idée, c’est de transformer tes courses de plateforme en clients directs.'],
  ['Et si je suis une flotte ?', 'Le patron invite ses chauffeurs, voit leur journée et leur confie les courses. 30 € par chauffeur.'],
];

export default function Home() {
  return (
    <main>
      <section style={{ padding: '28px 20px 8px', maxWidth: 1080, margin: '0 auto' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="num" style={{ fontSize: 22 }}>{BRAND}</div>
          <a className="btn small" href="/connexion">Se connecter</a>
        </div>
      </section>
      <section style={{ padding: '24px 20px', maxWidth: 1080, margin: '0 auto', display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', alignItems: 'center' }}>
        <div className="col" style={{ gap: 16 }}>
          <h1 className="num" style={{ fontSize: 'clamp(34px, 6vw, 56px)', lineHeight: 1.05, margin: 0 }}>Tes clients, en direct. Zéro commission.</h1>
          <p className="muted" style={{ fontSize: 19, margin: 0 }}>Le copilote des chauffeurs VTC et taxis : réservations directes, papiers automatiques, alertes de demande, et un écran pro dans la voiture.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <a className="btn main big" href="/connexion?mode=signup">Créer mon compte chauffeur</a>
            <a className="btn big" href="/connexion?mode=signup&type=hotel">Je suis un hôtel</a>
          </div>
          <div className="muted small">Une seule course directe par semaine rembourse l’abonnement.</div>
        </div>
        <div style={{ background: '#000', borderRadius: 24, padding: 10, boxShadow: '0 30px 80px rgba(0,0,0,.5)' }}>
          <div style={{ position: 'relative', aspectRatio: '16 / 9', borderRadius: 14, overflow: 'hidden', background: '#18212b' }}>
            <svg viewBox="0 0 640 360" width="100%" height="100%" style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
              <path d="M0 150 L400 155" stroke="#2f3d4c" strokeWidth="18" /><path d="M140 0 L150 360" stroke="#2f3d4c" strokeWidth="14" /><path d="M280 0 L285 360" stroke="#2a3644" strokeWidth="10" />
              <path d="M146 360 L144 150 L282 148 L280 30" stroke="#33ccff" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="145" cy="300" r="10" fill="#33ccff" stroke="#fff" strokeWidth="3" />
            </svg>
            <div style={{ position: 'absolute', right: 8, top: 8, bottom: 8, width: '38%', background: 'rgba(7,9,11,.94)', borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ background: 'var(--card)', borderRadius: 10, padding: 8 }}><div className="small muted">Ma journée</div><div className="num" style={{ fontSize: 22 }}>185 €</div></div>
              <div style={{ background: 'var(--card)', borderRadius: 10, padding: 8, border: '1.5px solid var(--accent)' }}>
                <div className="small" style={{ color: 'var(--accent)', fontWeight: 700 }}>Nouvelle demande</div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>08:30 · Lesquin · 38 €</div>
                <div className="small" style={{ color: 'var(--accent)' }}>Rentable · 71 €/h</div>
              </div>
              <div style={{ background: 'var(--card)', borderRadius: 10, padding: 8 }}><div className="small" style={{ color: 'var(--orange)', fontWeight: 700 }}>3 TGV · 15:00</div><div className="small muted">Lille-Europe</div></div>
            </div>
          </div>
        </div>
      </section>
      <section style={{ padding: '24px 20px', maxWidth: 1080, margin: '0 auto' }}>
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}>
          {ARGS.map(([t, d]) => (
            <div key={t} className="card"><div style={{ fontWeight: 700, fontSize: 18 }}>{t}</div><div className="muted" style={{ marginTop: 6 }}>{d}</div></div>
          ))}
        </div>
      </section>
      <section style={{ padding: '24px 20px', maxWidth: 1080, margin: '0 auto', display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}>
        <div className="card hi">
          <div className="label" style={{ color: 'var(--accent)' }}>Chauffeur</div>
          <div className="num" style={{ fontSize: 40 }}>{PRICE_MONTH} € <span className="muted" style={{ fontSize: 16 }}>/ mois</span></div>
          <div className="muted">Sans commission, sans engagement de volume. Installation de l’écran sur devis, carte SIM incluse.</div>
        </div>
        <div className="card">
          <div className="label">Hôtels et entreprises</div>
          <div className="num" style={{ fontSize: 40 }}>Gratuit</div>
          <div className="muted">Réservez vos chauffeurs de confiance pour vos clients, suivez chaque course, une facture par mois.</div>
        </div>
      </section>
      <section style={{ padding: '24px 20px 48px', maxWidth: 760, margin: '0 auto' }} className="col">
        <div className="section-title">Questions fréquentes</div>
        {FAQ.map(([q, r]) => <details key={q} className="card"><summary style={{ fontWeight: 700, cursor: 'pointer' }}>{q}</summary><div className="muted" style={{ marginTop: 8 }}>{r}</div></details>)}
        <a className="btn main big full" href="/connexion?mode=signup">Commencer</a>
        <a className="btn ghost full" href="/client">Je suis client : mes chauffeurs</a>
      </section>
    </main>
  );
}
