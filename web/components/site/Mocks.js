// Visuels de l'appli utilisés sur le site (dessinés en HTML, pas des captures).

const DockIcon = ({ c, d }) => <span className="pm-app" style={{ background: c }}><svg viewBox="0 0 24 24"><path d={d} /></svg></span>;
const ICO = {
  nav: 'M12 2l7 19-7-4-7 4z',
  phone: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.6 3.6a1 1 0 0 1-.25 1z',
  music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  msg: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z',
};

export function CarScreen() {
  return (
    <div className="pm-dash" aria-hidden="true">
      <div className="pm-screen">
        <div className="pm-glass">
          <aside className="pm-dock">
            <span className="pm-time">14:32</span>
            <DockIcon c="#2ee6a8" d={ICO.nav} />
            <DockIcon c="#34c759" d={ICO.phone} />
            <DockIcon c="#ff375f" d={ICO.music} />
            <DockIcon c="#0a84ff" d={ICO.msg} />
            <span className="pm-sig"><i /><i /><i /><i /></span>
          </aside>
          <div className="pm-map">
            <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
              <rect width="600" height="400" fill="#0f1419" />
              <path d="M-20 330 C 120 300, 220 360, 360 320 S 560 300, 640 340 L640 420 L-20 420Z" fill="#0d2230" />
              <g fill="#131a21">{[[20,20,110,80],[200,20,70,90],[320,30,60,80],[450,10,130,100],[20,170,110,90],[210,170,60,90],[330,165,50,95],[440,170,140,80]].map(([x,y,w,h],i) => <rect key={i} x={x} y={y} width={w} height={h} rx="6" />)}</g>
              <rect x="210" y="170" width="60" height="90" rx="6" fill="#12241c" />
              <g stroke="#1c252e" strokeWidth="16" fill="none" strokeLinecap="round"><path d="M-10 140 L620 150" /><path d="M-10 290 L620 278" /><path d="M160 -10 L178 410" /><path d="M410 -10 L398 410" /></g>
              <g stroke="#182029" strokeWidth="7" fill="none"><path d="M0 215 L600 210" /><path d="M300 0 L306 400" /><path d="M60 0 L80 400" /><path d="M520 0 L515 400" /></g>
              <path id="pm-route" className="pm-route" d="M176 400 L170 284 L303 280 L300 146 L404 142 L408 40" stroke="#2ee6a8" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
              <circle cx="408" cy="40" r="9" fill="#07090b" stroke="#2ee6a8" strokeWidth="4" />
              <circle r="12" fill="#2ee6a8" stroke="#07090b" strokeWidth="4"><animateMotion dur="14s" repeatCount="indefinite" keyPoints="0;0.55;0.55" keyTimes="0;0.85;1" calcMode="linear"><mpath href="#pm-route" /></animateMotion></circle>
            </svg>
            <div className="pm-turn"><svg viewBox="0 0 24 24"><path d="M5 20V11a4 4 0 0 1 4-4h8M13 3l4 4-4 4" /></svg><div><b>300 m</b><span>Rue Faidherbe</span></div></div>
            <div className="pm-eta"><b>14:41</b><span>9 min · 3,2 km</span></div>
          </div>
          <div className="pm-side">
            <div className="pm-card"><small>Aujourd’hui</small><b className="pm-count">185 €</b><span>7 courses, 142 km</span></div>
            <div className="pm-card pm-new">
              <small>Nouvelle réservation</small>
              <b className="pm-sm">Hôtel, accueil</b>
              <span>07:30, Aéroport Lesquin</span>
              <div className="pm-btns"><i>Accepter</i><i className="no">Refuser</i></div>
            </div>
            <div className="pm-card"><small>Lille-Europe</small><span className="pm-w">3 TGV à 15:00</span></div>
          </div>
        </div>
      </div>
      <div className="pm-vents"><i /><i /></div>
    </div>
  );
}

export function Phone({ children }) {
  return (
    <div className="pm-phone">
      <i className="pm-btn-side a" /><i className="pm-btn-side b" /><i className="pm-btn-side c" />
      <div className="pm-phone-screen">
        <div className="pm-status"><b>9:41</b><span className="pm-island" /><span className="pm-st-ico"><i /><i /><i /><em /></span></div>
        {children}
        <div className="pm-tabbar"><span className="on"><i />Accueil</span><span><i />Courses</span><span><i />Clients</span><span><i />Argent</span><span><i />Moi</span></div>
        <div className="pm-home" />
      </div>
    </div>
  );
}

export function BookingMock() {
  return (
    <Phone>
      <div className="pm-ph-title">Réservations</div>
      <div className="pm-ph-stats"><div><small>Aujourd’hui</small><b>185 €</b></div><div><small>Courses</small><b>7</b></div><div><small>Objectif</small><b>74 %</b></div></div>
      <div className="pm-req hot">
        <div className="pm-req-top"><span>Hôtel, accueil</span><b>38 €</b></div>
        <div className="pm-req-route"><i /> Place de la Gare<br /><i className="b" /> Aéroport Lille-Lesquin</div>
        <div className="pm-req-meta">Demain, 07:30 · 2 passagers</div>
        <div className="pm-btns"><i>Accepter</i><i className="no">Refuser</i></div>
      </div>
      <div className="pm-req">
        <div className="pm-req-top"><span>M. Laurent, client habitué</span><b>24 €</b></div>
        <div className="pm-req-meta">Samedi, 22:15 · Vieux-Lille</div>
      </div>
      <div className="pm-req">
        <div className="pm-req-top"><span>Résidence Les Tilleuls</span><b>19 €</b></div>
        <div className="pm-req-meta">Lundi, 10:00 · Clinique</div>
      </div>
    </Phone>
  );
}

export function DocMock() {
  return (
    <div className="pm-doc">
      <div className="pm-doc-head"><b>Bon de commande</b><span>N° 2026-0412</span></div>
      {[['Réservé le', '04/12/2026 à 18:02'], ['Prise en charge', '05/12/2026 à 07:30'], ['Départ', 'Place de la Gare, Lille'], ['Arrivée', 'Aéroport Lille-Lesquin'], ['Prix convenu', '38,00 € TTC']].map(([k, v]) => (
        <div key={k} className="pm-doc-line"><span>{k}</span><b>{v}</b></div>
      ))}
      <div className="pm-doc-ok"><span className="pm-tick" />Note envoyée au client à 07:58</div>
    </div>
  );
}

export function AlertsMock() {
  const rows = [['14:52', 'TGV Paris → Lille-Europe', '412 places'], ['15:05', 'Vol Marseille → Lesquin', '180 places'], ['22:40', 'Fin du concert, Zénith', '7 000 places'], ['22:55', 'Fin du match, Pierre-Mauroy', '42 000 places']];
  return (
    <div className="pm-alerts">
      <div className="pm-alerts-head"><b>Aujourd’hui</b><span>Rappel 10 min avant</span></div>
      {rows.map(([h, t, n], i) => (
        <div key={t} className={'pm-al' + (i === 0 ? ' on' : '')}><time>{h}</time><span>{t}</span><small>{n}</small></div>
      ))}
    </div>
  );
}

export function CarMock() {
  const days = [['L', 182], ['M', 140], ['M', 205], ['J', 168], ['V', 236], ['S', 251], ['D', 96]];
  return (
    <div className="pm-car">
      <div className="pm-car-head"><div><small>Cette semaine</small><b>1 278 km</b></div><span>+12 % vs semaine dernière</span></div>
      <div className="pm-bars">{days.map(([d, v], i) => <div key={i}><span style={{ height: (v / 251) * 100 + '%' }} className={i === 5 ? 'top' : ''} /><small>{d}</small></div>)}</div>
      <div className="pm-car-foot"><span>Vidange dans 1 900 km</span><span>Contrôle technique : mars</span></div>
    </div>
  );
}

export function HotelMock() {
  return (
    <div className="pm-browser">
      <div className="pm-bar"><i /><i /><i /><span>Espace établissement</span></div>
      <div className="pm-hotel">
        <div className="pm-form">
          <b>Commander un chauffeur</b>
          <label>Client<span>Mme Dubois, chambre 214</span></label>
          <label>Destination<span>Gare Lille-Europe</span></label>
          <label>Heure<span>Aujourd’hui, 16:45</span></label>
          <i className="pm-send">Envoyer la demande</i>
        </div>
        <div className="pm-drivers">
          <small>Vos chauffeurs</small>
          {[['Karim', 'Disponible', true], ['Yanis', 'En course jusqu’à 16:20', false], ['Sofiane', 'Disponible', true]].map(([n, s, ok]) => (
            <div key={n} className="pm-drv"><span className="pm-av">{n[0]}</span><div><b>{n}</b><small className={ok ? 'ok' : ''}>{s}</small></div></div>
          ))}
        </div>
      </div>
    </div>
  );
}


// QR code décoratif (motif, pas un vrai lien)
export function QrArt({ size = 180 }) {
  return <svg viewBox="-2 -2 29 29" width={size} height={size} aria-hidden="true" shapeRendering="crispEdges"><rect x="-2" y="-2" width="29" height="29" rx="3" fill="#fff" /><path d="M0 0h1v1h-1zM0 1h1v1h-1zM0 2h1v1h-1zM0 3h1v1h-1zM0 4h1v1h-1zM0 5h1v1h-1zM0 6h1v1h-1zM0 8h1v1h-1zM0 9h1v1h-1zM0 11h1v1h-1zM0 13h1v1h-1zM0 14h1v1h-1zM0 16h1v1h-1zM0 18h1v1h-1zM0 19h1v1h-1zM0 20h1v1h-1zM0 21h1v1h-1zM0 22h1v1h-1zM0 23h1v1h-1zM0 24h1v1h-1zM1 0h1v1h-1zM1 6h1v1h-1zM1 8h1v1h-1zM1 9h1v1h-1zM1 10h1v1h-1zM1 11h1v1h-1zM1 13h1v1h-1zM1 14h1v1h-1zM1 18h1v1h-1zM1 24h1v1h-1zM2 0h1v1h-1zM2 2h1v1h-1zM2 3h1v1h-1zM2 4h1v1h-1zM2 6h1v1h-1zM2 9h1v1h-1zM2 11h1v1h-1zM2 13h1v1h-1zM2 14h1v1h-1zM2 15h1v1h-1zM2 16h1v1h-1zM2 18h1v1h-1zM2 20h1v1h-1zM2 21h1v1h-1zM2 22h1v1h-1zM2 24h1v1h-1zM3 0h1v1h-1zM3 2h1v1h-1zM3 3h1v1h-1zM3 4h1v1h-1zM3 6h1v1h-1zM3 9h1v1h-1zM3 12h1v1h-1zM3 14h1v1h-1zM3 15h1v1h-1zM3 16h1v1h-1zM3 18h1v1h-1zM3 20h1v1h-1zM3 21h1v1h-1zM3 22h1v1h-1zM3 24h1v1h-1zM4 0h1v1h-1zM4 2h1v1h-1zM4 3h1v1h-1zM4 4h1v1h-1zM4 6h1v1h-1zM4 9h1v1h-1zM4 10h1v1h-1zM4 12h1v1h-1zM4 13h1v1h-1zM4 16h1v1h-1zM4 18h1v1h-1zM4 20h1v1h-1zM4 21h1v1h-1zM4 22h1v1h-1zM4 24h1v1h-1zM5 0h1v1h-1zM5 6h1v1h-1zM5 12h1v1h-1zM5 14h1v1h-1zM5 15h1v1h-1zM5 18h1v1h-1zM5 24h1v1h-1zM6 0h1v1h-1zM6 1h1v1h-1zM6 2h1v1h-1zM6 3h1v1h-1zM6 4h1v1h-1zM6 5h1v1h-1zM6 6h1v1h-1zM6 8h1v1h-1zM6 10h1v1h-1zM6 15h1v1h-1zM6 18h1v1h-1zM6 19h1v1h-1zM6 20h1v1h-1zM6 21h1v1h-1zM6 22h1v1h-1zM6 23h1v1h-1zM6 24h1v1h-1zM7 10h1v1h-1zM7 13h1v1h-1zM7 15h1v1h-1zM8 3h1v1h-1zM8 4h1v1h-1zM8 6h1v1h-1zM8 7h1v1h-1zM8 8h1v1h-1zM8 9h1v1h-1zM8 10h1v1h-1zM8 12h1v1h-1zM8 13h1v1h-1zM8 14h1v1h-1zM8 16h1v1h-1zM8 17h1v1h-1zM8 22h1v1h-1zM8 23h1v1h-1zM8 24h1v1h-1zM9 2h1v1h-1zM9 3h1v1h-1zM9 4h1v1h-1zM9 5h1v1h-1zM9 8h1v1h-1zM9 9h1v1h-1zM9 10h1v1h-1zM9 11h1v1h-1zM9 18h1v1h-1zM9 23h1v1h-1zM9 24h1v1h-1zM10 0h1v1h-1zM10 2h1v1h-1zM10 3h1v1h-1zM10 4h1v1h-1zM10 5h1v1h-1zM10 6h1v1h-1zM10 7h1v1h-1zM10 8h1v1h-1zM10 9h1v1h-1zM10 10h1v1h-1zM10 11h1v1h-1zM10 12h1v1h-1zM10 15h1v1h-1zM10 16h1v1h-1zM10 17h1v1h-1zM10 18h1v1h-1zM10 19h1v1h-1zM10 22h1v1h-1zM10 24h1v1h-1zM11 0h1v1h-1zM11 1h1v1h-1zM11 2h1v1h-1zM11 4h1v1h-1zM11 5h1v1h-1zM11 8h1v1h-1zM11 10h1v1h-1zM11 15h1v1h-1zM11 16h1v1h-1zM11 17h1v1h-1zM11 21h1v1h-1zM11 22h1v1h-1zM12 4h1v1h-1zM12 6h1v1h-1zM12 7h1v1h-1zM12 8h1v1h-1zM12 9h1v1h-1zM12 10h1v1h-1zM12 13h1v1h-1zM12 17h1v1h-1zM12 18h1v1h-1zM12 19h1v1h-1zM12 20h1v1h-1zM12 21h1v1h-1zM13 0h1v1h-1zM13 3h1v1h-1zM13 8h1v1h-1zM13 9h1v1h-1zM13 11h1v1h-1zM13 14h1v1h-1zM13 15h1v1h-1zM13 18h1v1h-1zM13 19h1v1h-1zM13 20h1v1h-1zM13 23h1v1h-1zM14 2h1v1h-1zM14 4h1v1h-1zM14 5h1v1h-1zM14 10h1v1h-1zM14 13h1v1h-1zM14 14h1v1h-1zM14 15h1v1h-1zM14 16h1v1h-1zM14 18h1v1h-1zM14 19h1v1h-1zM14 20h1v1h-1zM14 22h1v1h-1zM14 23h1v1h-1zM15 1h1v1h-1zM15 6h1v1h-1zM15 7h1v1h-1zM15 8h1v1h-1zM15 9h1v1h-1zM15 11h1v1h-1zM15 12h1v1h-1zM15 15h1v1h-1zM15 19h1v1h-1zM15 21h1v1h-1zM15 22h1v1h-1zM16 3h1v1h-1zM16 8h1v1h-1zM16 10h1v1h-1zM16 15h1v1h-1zM16 19h1v1h-1zM16 20h1v1h-1zM16 21h1v1h-1zM16 22h1v1h-1zM16 23h1v1h-1zM16 24h1v1h-1zM17 11h1v1h-1zM17 14h1v1h-1zM17 17h1v1h-1zM17 19h1v1h-1zM17 23h1v1h-1zM17 24h1v1h-1zM18 0h1v1h-1zM18 1h1v1h-1zM18 2h1v1h-1zM18 3h1v1h-1zM18 4h1v1h-1zM18 5h1v1h-1zM18 6h1v1h-1zM18 9h1v1h-1zM18 10h1v1h-1zM18 11h1v1h-1zM18 13h1v1h-1zM18 15h1v1h-1zM18 16h1v1h-1zM18 17h1v1h-1zM18 20h1v1h-1zM18 24h1v1h-1zM19 0h1v1h-1zM19 6h1v1h-1zM19 8h1v1h-1zM19 9h1v1h-1zM19 11h1v1h-1zM19 12h1v1h-1zM19 13h1v1h-1zM19 16h1v1h-1zM19 17h1v1h-1zM19 21h1v1h-1zM19 22h1v1h-1zM19 24h1v1h-1zM20 0h1v1h-1zM20 2h1v1h-1zM20 3h1v1h-1zM20 4h1v1h-1zM20 6h1v1h-1zM20 8h1v1h-1zM20 12h1v1h-1zM20 14h1v1h-1zM20 16h1v1h-1zM20 17h1v1h-1zM20 20h1v1h-1zM20 21h1v1h-1zM20 23h1v1h-1zM20 24h1v1h-1zM21 0h1v1h-1zM21 2h1v1h-1zM21 3h1v1h-1zM21 4h1v1h-1zM21 6h1v1h-1zM21 8h1v1h-1zM21 9h1v1h-1zM21 10h1v1h-1zM21 11h1v1h-1zM21 12h1v1h-1zM21 14h1v1h-1zM21 16h1v1h-1zM21 17h1v1h-1zM21 18h1v1h-1zM21 19h1v1h-1zM21 20h1v1h-1zM21 23h1v1h-1zM21 24h1v1h-1zM22 0h1v1h-1zM22 2h1v1h-1zM22 3h1v1h-1zM22 4h1v1h-1zM22 6h1v1h-1zM22 9h1v1h-1zM22 11h1v1h-1zM22 14h1v1h-1zM22 18h1v1h-1zM22 22h1v1h-1zM22 23h1v1h-1zM22 24h1v1h-1zM23 0h1v1h-1zM23 6h1v1h-1zM23 8h1v1h-1zM23 9h1v1h-1zM23 11h1v1h-1zM23 12h1v1h-1zM23 13h1v1h-1zM23 17h1v1h-1zM23 18h1v1h-1zM23 19h1v1h-1zM23 20h1v1h-1zM23 21h1v1h-1zM23 22h1v1h-1zM23 23h1v1h-1zM24 0h1v1h-1zM24 1h1v1h-1zM24 2h1v1h-1zM24 3h1v1h-1zM24 4h1v1h-1zM24 5h1v1h-1zM24 6h1v1h-1zM24 10h1v1h-1zM24 12h1v1h-1zM24 13h1v1h-1zM24 14h1v1h-1zM24 15h1v1h-1zM24 16h1v1h-1zM24 18h1v1h-1zM24 20h1v1h-1zM24 21h1v1h-1zM24 22h1v1h-1zM24 23h1v1h-1zM24 24h1v1h-1z" fill="#07090b" /></svg>;
}

export function QrCard() {
  return (
    <div className="pm-qrcard" aria-hidden="true">
      <small>Réservez votre chauffeur</small>
      <b>Karim, chauffeur privé</b>
      <QrArt />
      <span>Scannez avec l’appareil photo. Sans appli, sans compte.</span>
    </div>
  );
}

export function ClientMock() {
  return (
    <Phone>
      <div className="pm-ph-title">Karim</div>
      <div className="pm-req hot">
        <div className="pm-req-top"><span>Votre trajet</span><b>32 €</b></div>
        <div className="pm-req-route"><i /> Gare Lille-Flandres<br /><i className="b" /> Villeneuve-d’Ascq</div>
        <div className="pm-req-meta">Prix affiché avant de réserver</div>
        <div className="pm-btns"><i>Réserver</i><i className="no">Plus tard</i></div>
      </div>
      <div className="pm-req">
        <div className="pm-req-top"><span>Karim arrive</span><b>4 min</b></div>
        <div className="pm-req-meta">Toyota Prius+ noire · suivi en direct</div>
      </div>
      <div className="pm-req">
        <div className="pm-req-top"><span>Mes chauffeurs</span><b>2</b></div>
        <div className="pm-req-meta">Karim · Yanis</div>
      </div>
    </Phone>
  );
}
