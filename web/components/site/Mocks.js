// Visuels de l'appli utilisés sur le site (dessinés en HTML, pas des captures).

export function CarScreen() {
  return (
    <div className="pm-screen" aria-hidden="true">
      <div className="pm-glass">
        <aside className="pm-dock">
          <span className="pm-time">14:32</span>
          <span className="pm-app a1" /><span className="pm-app a2" /><span className="pm-app a3" /><span className="pm-app a4" />
        </aside>
        <div className="pm-map">
          <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
            <rect width="600" height="400" fill="#11161c" />
            <g stroke="#1b232c" strokeWidth="14" fill="none"><path d="M-10 120 L620 150" /><path d="M-10 300 L620 270" /><path d="M150 -10 L190 410" /><path d="M420 -10 L380 410" /></g>
            <g stroke="#171e26" strokeWidth="6" fill="none"><path d="M0 210 L600 205" /><path d="M290 0 L300 400" /></g>
            <path id="pm-route" className="pm-route" d="M176 400 L168 290 L300 284 L296 140 L408 136 L414 40" stroke="#2ee6a8" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
            <circle r="11" fill="#2ee6a8" stroke="#07090b" strokeWidth="4"><animateMotion dur="14s" repeatCount="indefinite" keyPoints="0;0.55;0.55" keyTimes="0;0.85;1" calcMode="linear"><mpath href="#pm-route" /></animateMotion></circle>
          </svg>
          <div className="pm-turn"><b>300 m</b><span>Rue Faidherbe</span></div>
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
  );
}

export function Phone({ children }) {
  return <div className="pm-phone"><div className="pm-notch" />{children}</div>;
}

export function BookingMock() {
  return (
    <Phone>
      <div className="pm-ph-title">Réservations</div>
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

