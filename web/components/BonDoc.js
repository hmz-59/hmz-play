'use client';
// Bon de commande VTC / taxi : justificatif de réservation préalable (code des transports,
// arrêté du 6 août 2025), présentable lors d'un contrôle. Affiché dans l'appli et à l'impression.
const fr = (iso) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });
const frDate = (d) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { dateStyle: 'full' });

export default function BonDoc({ b, d }) {
  const v = d.vehicles?.[0];
  const Row = ({ k, children }) => <tr><td style={{ padding: '8px 10px', color: '#3d4652', width: '42%', verticalAlign: 'top' }}>{k}</td><td style={{ padding: '8px 10px', fontWeight: 600 }}>{children}</td></tr>;
  const taxi = d.company.kind === 'taxi';
  return (
    <div className="print-doc" style={{ color: '#111', maxWidth: 720, margin: '0 auto', background: '#fff', borderRadius: 16, padding: 28, border: '1px solid #dde3ea' }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <div className="num" style={{ fontSize: 26 }}>Bon de commande</div>
          <div style={{ color: '#3d4652' }}>Justificatif de réservation préalable · {taxi ? 'taxi' : 'voiture de transport avec chauffeur (VTC)'}</div>
        </div>
        <div style={{ textAlign: 'right', fontWeight: 700 }}>N° {b.bon.num}</div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 20, fontSize: 15 }}>
        <tbody>
          <tr><td colSpan={2} style={{ padding: '10px', background: '#eef2f6', fontWeight: 700 }}>Exploitant</td></tr>
          <Row k="Entreprise">{d.company.name || `${d.firstName} ${d.lastName}`}{d.company.status === 'micro' ? ' (EI)' : ''}</Row>
          <Row k="Chauffeur">{d.firstName} {d.lastName}</Row>
          <Row k="Coordonnées">{d.phone} · {d.email}{d.company.address ? ` · ${d.company.address}` : ''}</Row>
          <Row k="SIREN">{d.company.siret ? `${d.company.siret.replace(/\s/g, '').slice(0, 9)} (SIRET ${d.company.siret})` : '—'}</Row>
          {taxi ? <Row k="Autorisation de stationnement (ADS)">{d.company.ads ? `n° ${d.company.ads}${d.company.adsCommune ? ` · ${d.company.adsCommune}` : ''}` : '—'}</Row>
            : <Row k="Inscription au registre des VTC">{d.evtc || '—'}</Row>}
          <Row k="Carte professionnelle">{d.vtcCard || '—'}</Row>
          <Row k="Véhicule">{v ? `${v.brand} ${v.model} · ${v.plate}` : '—'}</Row>
          <tr><td colSpan={2} style={{ padding: '10px', background: '#eef2f6', fontWeight: 700 }}>Client</td></tr>
          <Row k="Nom">{b.name}</Row>
          <Row k="Téléphone">{b.phone}</Row>
          <Row k="Date et heure de la réservation">{fr(b.createdAt)}</Row>
          <tr><td colSpan={2} style={{ padding: '10px', background: '#eef2f6', fontWeight: 700 }}>Prestation</td></tr>
          <Row k="Date et heure de prise en charge">{frDate(b.date)} à {b.time}</Row>
          <Row k="Lieu de prise en charge">{b.from}</Row>
          {(b.stops || []).map((x, i) => <Row key={i} k={`Arrêt ${b.stops.length > 1 ? i + 1 : ''}`.trim()}>{x.text}</Row>)}
          <Row k="Destination">{b.to}</Row>
          <Row k="Passagers">{b.passengers}</Row>
          {b.flight && <Row k="Vol / train">{b.flight}</Row>}
          {b.payWish && <Row k="Paiement prévu">{b.payWish === 'card' ? 'Carte bancaire (terminal à bord)' : 'Espèces'}</Row>}
          <Row k="Prix convenu">{b.price ? `${b.price} € TTC` : 'Communiqué au client'}{b.payMode && b.payMode !== 'driver' ? `, facturé à ${b.partner?.name || 'l’établissement'}` : ', payable à bord'}</Row>
        </tbody>
      </table>
      <div style={{ fontSize: 12, color: '#3d4652', marginTop: 18 }}>
        Réservation enregistrée par {{ qr: 'QR code', nfc: 'carte NFC', client: 'l’application client' }[b.source] || 'lien de réservation'} {(b.answeredAt || b.bon?.at) && !Number.isNaN(Date.parse(b.answeredAt || b.bon.at)) ? ` et acceptée le ${fr(b.answeredAt || b.bon.at)}` : ''}.
        Document à présenter en cas de contrôle : justificatif de réservation préalable (article R. 3120-2 du code des transports, arrêté du 6 août 2025).
      </div>
    </div>
  );
}
