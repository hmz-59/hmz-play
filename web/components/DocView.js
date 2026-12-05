'use client';

const frDate = (d) => new Date(`${d}T12:00`).toLocaleDateString('fr-FR');
const eur = (n) => `${Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const addDays = (d, n) => { const x = new Date(`${d}T12:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

// Devis, note, facture ou avoir. sel = vendeur tel qu'enregistré au moment de l'émission (copie figée).
export default function DocView({ x, sel, back = true }) {
  const d = { company: { name: sel.name, status: sel.legal_status, address: sel.address, siret: sel.siret, vat: sel.vat_regime, vatNumber: sel.vat_number }, firstName: sel.driver || '', lastName: '', phone: sel.phone || '', email: sel.email || '', evtc: sel.evtc };
  const isF = x.type !== 'devis';
  const TITLE = { facture: 'Facture', note: 'Note', avoir: 'Avoir', devis: 'Devis' }[x.type];
  const ei = d.company.status === 'micro';
  const seller = d.company.name && d.company.name !== d.firstName ? `${d.company.name}${ei ? ` — ${d.firstName} EI` : ''}` : `${d.firstName}${ei ? ' EI' : ''}`;
  const share = async () => {
    const url = location.href;
    if (navigator.share) navigator.share({ title: `${TITLE} ${x.num}`, url }).catch(() => {});
  };
  const th = { textAlign: 'left', padding: '8px 6px', borderBottom: '2px solid #07090b', fontSize: 13 };
  const td = { padding: '8px 6px', borderBottom: '1px solid #dde3ea', verticalAlign: 'top' };
  return (
    <div className="light-page" style={{ padding: 20 }}>
      <div className="noprint row" style={{ maxWidth: 760, margin: '0 auto 16px' }}>
        {back && <button className="btn" style={{ background: '#07090b', color: '#f4f6f8' }} onClick={() => history.back()}>Retour</button>}
        <button className="btn main grow" onClick={() => window.print()}>Imprimer / PDF</button>
        <button className="btn" style={{ background: '#e3e8ee', color: '#07090b' }} onClick={share}>Partager</button>
      </div>
      <div style={{ maxWidth: 760, margin: '0 auto', background: '#fff', borderRadius: 16, padding: 32, border: '1px solid #dde3ea', fontSize: 14 }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="grow">
            <div style={{ fontWeight: 700, fontSize: 17 }}>{seller}</div>
            <div>{d.company.address}</div>
            <div>{[d.phone, d.email].filter(Boolean).join(' · ')}</div>
            <div>SIRET {d.company.siret || '—'}</div>
            {d.company.vat === 'assujetti' && d.company.vatNumber && <div>TVA intracom. {d.company.vatNumber}</div>}
            {sel.kind === 'taxi' ? <>
              <div>Taxi{sel.ads ? ` · ADS n° ${sel.ads}` : ''}{sel.ads_commune ? ` · ${sel.ads_commune}` : ''}</div>
              {sel.pro_card && <div>Carte professionnelle {sel.pro_card}</div>}
            </> : d.evtc && <div>Registre VTC {d.evtc}</div>}
            {sel.plate && <div>Véhicule immatriculé {sel.plate}</div>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="num" style={{ fontSize: 28 }}>{TITLE}</div>
            <div style={{ fontWeight: 700 }}>N° {x.num}</div>
            <div>Date : {frDate(x.date)}</div>
            {isF && <div>Échéance : {x.dueDays ? frDate(addDays(x.date, x.dueDays)) : 'à réception'}</div>}
            {!isF && <div>Valable {x.validDays || 30} jours</div>}
          </div>
        </div>
        <div style={{ marginTop: 24, marginLeft: 'auto', width: '50%', minWidth: 240, background: '#f4f6f8', borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 12, color: '#3d4652', fontWeight: 700 }}>CLIENT</div>
          <div style={{ fontWeight: 700 }}>{x.client.name}</div>
          {x.client.address && <div>{x.client.address}</div>}
          {x.client.siret && <div>SIRET {x.client.siret}</div>}
          {x.client.email && <div>{x.client.email}</div>}
        </div>
        <div style={{ marginTop: 18, color: '#3d4652' }}>Nature de l'opération : prestation de services (transport de personnes) · Date de la prestation : {frDate(x.serviceDate)}</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
          <thead><tr><th style={th}>Désignation</th><th style={{ ...th, textAlign: 'right' }}>Qté</th><th style={{ ...th, textAlign: 'right' }}>PU {x.vatRate ? 'HT' : ''}</th><th style={{ ...th, textAlign: 'right' }}>Total {x.vatRate ? 'HT' : ''}</th></tr></thead>
          <tbody>{x.lines.map((l, i) => <tr key={i}><td style={td}>{l.label}</td><td style={{ ...td, textAlign: 'right' }}>{l.qty}</td><td style={{ ...td, textAlign: 'right' }}>{eur(l.unit)}</td><td style={{ ...td, textAlign: 'right' }}>{eur(l.qty * l.unit)}</td></tr>)}</tbody>
        </table>
        <div style={{ marginLeft: 'auto', width: 260, marginTop: 14 }}>
          {x.vatRate ? <>
            <div className="row"><span className="grow">Total HT</span><b>{eur(x.totalHT)}</b></div>
            <div className="row"><span className="grow">TVA {x.vatRate} %</span><b>{eur(x.tva)}</b></div>
          </> : null}
          <div className="row" style={{ borderTop: '2px solid #07090b', marginTop: 6, paddingTop: 6, fontSize: 18 }}><span className="grow">{x.vatRate ? 'Total TTC' : 'Total'}</span><b>{eur(x.totalTTC)}</b></div>
        </div>
        {!x.vatRate && <div style={{ marginTop: 10, fontWeight: 600 }}>TVA non applicable, art. 293 B du CGI</div>}
        {x.note && <div style={{ marginTop: 10 }}>{x.note}</div>}
        {sel.kind === 'taxi' && sel.claim_address && <div style={{ marginTop: 10 }}>Réclamations : {sel.claim_address}</div>}
        <div style={{ marginTop: 22, fontSize: 12, color: '#3d4652', lineHeight: 1.5 }}>
          {isF ? <>
            {x.status === 'payée' && <div style={{ color: '#07090b', fontWeight: 700 }}>Acquittée le {frDate(x.paidAt || x.date)}.</div>}
            <div>Paiement {x.dueDays ? `à ${x.dueDays} jours` : 'à réception'}. Pas d'escompte en cas de paiement anticipé.</div>
            {x.pro
              ? <div>En cas de retard de paiement : pénalités au taux de trois fois le taux d'intérêt légal, et indemnité forfaitaire pour frais de recouvrement de 40 € (art. L441-10 du code de commerce).</div>
              : <div>En cas de retard de paiement, des pénalités au taux de trois fois le taux d'intérêt légal pourront être appliquées.</div>}
            {x.fromDevis && <div>Selon devis {x.fromDevis}.</div>}
          </> : <div>Devis gratuit. Bon pour accord : date et signature du client, précédées de la mention « Bon pour accord ».</div>}
        </div>
        {x.verifyUrl && (
          <div style={{ marginTop: 18, padding: 12, border: '1px solid #c9d1db', borderRadius: 10, fontSize: 12, color: '#3d4652', lineHeight: 1.5 }}>
            <b style={{ color: '#07090b' }}>Document authentique.</b> Émis automatiquement à la fin d’une course réellement effectuée, numéroté et non modifiable.
            Pour vérifier qu’il n’a pas été retouché, ouvrez : <span style={{ wordBreak: 'break-all', color: '#07090b' }}>{x.verifyUrl}</span>
          </div>
        )}
      </div>
    </div>
  );
}
