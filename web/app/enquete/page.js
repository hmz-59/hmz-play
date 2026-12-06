'use client';
import { useEffect, useState } from 'react';

// Questionnaire (2 minutes) pour les établissements : à envoyer par e-mail ou à laisser à l'accueil.
const HOW = [['taxi', 'J’appelle une compagnie de taxi'], ['vtc', 'J’appelle un chauffeur VTC que je connais'], ['appli', 'Uber, Bolt, Heetch… sur une appli'], ['plateforme', 'Une plateforme de transferts (Welcome Pickups, etc.)'], ['client', 'Le client se débrouille seul'], ['autre', 'Autre']];
const VOL = [['0-2', '0 à 2'], ['3-10', '3 à 10'], ['11-30', '11 à 30'], ['30+', 'Plus de 30']];
const PAINS = [['dispo', 'Pas de voiture disponible au bon moment'], ['attente', 'Le client attend trop longtemps'], ['prix', 'Le prix, ou des prix qui changent'], ['langue', 'Les clients étrangers (langue)'], ['nuit', 'La réception débordée, surtout la nuit'], ['suivi', 'On ne sait pas si la voiture est bien arrivée'], ['aucun', 'Aucun problème particulier']];
const TOOL = [['non', 'Non'], ['whatsapp', 'WhatsApp ou SMS, à la main'], ['payant', 'Oui, un outil payant']];
const TEST = [['oui', 'Oui, avec plaisir'], ['peutetre', 'Peut-être, je veux en savoir plus'], ['non', 'Non merci']];

export default function Enquete() {
  const [f, setF] = useState({ name: '', kind: 'hotel', city: '', rooms: '', contact: '', how: [], howOther: '', volume: '', pains: [], tool: '', toolName: '', test: '', comment: '', website: '', source: '' });
  const [state, setState] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { const s = new URLSearchParams(location.search).get('s'); if (s) setF((v) => ({ ...v, source: s.slice(0, 40) })); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const send = async (e) => {
    e.preventDefault(); setErr(''); setState('busy');
    const r = await fetch('/api/enquete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) setState('done'); else { setState(''); setErr(j.error || 'Pas de connexion, réessayez'); }
  };
  const box = { background: '#fff', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 };
  const Opt = ({ type, name, on, onChange, label }) => <label className="check" style={{ color: '#07090b' }}><input type={type} name={name} checked={on} onChange={onChange} />{label}</label>;
  if (state === 'done') return (
    <div className="light-page" style={{ minHeight: '100vh' }}><div className="wrap col" style={{ padding: 24, gap: 12 }}>
      <h1 style={{ fontSize: 28, margin: 0 }}>Merci beaucoup !</h1>
      <div style={{ color: '#3d4652' }}>Vos réponses nous aident à construire un service vraiment utile pour les établissements. {f.test !== 'non' && f.contact ? 'Nous revenons vers vous très vite.' : ''}</div>
    </div></div>
  );
  return (
    <div className="light-page" style={{ minHeight: '100vh' }}>
      <form className="wrap col" style={{ padding: 20, gap: 14 }} onSubmit={send}>
        <div>
          <h1 style={{ fontSize: 28, lineHeight: 1.15, margin: 0 }}>Vos clients et leurs déplacements</h1>
          <div style={{ color: '#3d4652', marginTop: 6 }}>5 questions, 2 minutes. Nous préparons un service local pour les hôtels et établissements de la métropole lilloise.</div>
        </div>
        <div style={box}>
          <label className="field">Nom de l’établissement<input required value={f.name} onChange={set('name')} /></label>
          <div className="row">
            <label className="field grow">Type<select value={f.kind} onChange={set('kind')}><option value="hotel">Hôtel</option><option value="residence">Résidence, appart-hôtel</option><option value="location">Location courte durée, conciergerie</option><option value="restaurant">Restaurant, bar</option><option value="autre">Autre</option></select></label>
            <label className="field" style={{ width: 110 }}>Chambres<input inputMode="numeric" value={f.rooms} onChange={set('rooms')} /></label>
          </div>
          <label className="field">Ville<input value={f.city} onChange={set('city')} placeholder="Lille, Roubaix…" /></label>
        </div>
        <div style={box}>
          <b>1. Quand un client a besoin d’une voiture, comment faites-vous aujourd’hui ?</b>
          {HOW.map(([v, l]) => <Opt key={v} type="checkbox" on={f.how.includes(v)} onChange={() => toggle('how', v)} label={l} />)}
          {f.how.includes('autre') && <label className="field">Précisez<input value={f.howOther} onChange={set('howOther')} /></label>}
        </div>
        <div style={box}>
          <b>2. Combien de voitures environ par semaine ?</b>
          {VOL.map(([v, l]) => <Opt key={v} type="radio" name="vol" on={f.volume === v} onChange={() => setF({ ...f, volume: v })} label={l} />)}
        </div>
        <div style={box}>
          <b>3. Qu’est-ce qui pose le plus problème ?</b>
          {PAINS.map(([v, l]) => <Opt key={v} type="checkbox" on={f.pains.includes(v)} onChange={() => toggle('pains', v)} label={l} />)}
        </div>
        <div style={box}>
          <b>4. Utilisez-vous un outil pour répondre aux questions de vos clients (chat, appli, assistant) ?</b>
          {TOOL.map(([v, l]) => <Opt key={v} type="radio" name="tool" on={f.tool === v} onChange={() => setF({ ...f, tool: v })} label={l} />)}
          {f.tool === 'payant' && <label className="field">Lequel, et combien par mois ?<input value={f.toolName} onChange={set('toolName')} /></label>}
        </div>
        <div style={box}>
          <b>5. Aimeriez-vous qu’on vous installe, entièrement gratuitement et sans engagement, un service qui réserve vos chauffeurs en 3 clics et répond à vos clients 24h/24 dans leur langue ?</b>
          {TEST.map(([v, l]) => <Opt key={v} type="radio" name="test" on={f.test === v} onChange={() => setF({ ...f, test: v })} label={l} />)}
          {f.test && f.test !== 'non' && <label className="field">Votre e-mail ou téléphone, pour vous recontacter<input value={f.contact} onChange={set('contact')} /></label>}
        </div>
        <label className="field">Un commentaire ? (facultatif)<textarea rows={3} value={f.comment} onChange={set('comment')} /></label>
        <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: -9999, width: 1, height: 1 }} />
        {err && <div style={{ color: '#c0392b', fontWeight: 600 }}>{err}</div>}
        <button className="btn big full" style={{ background: '#07090b', color: '#f4f6f8' }} disabled={state === 'busy'}>{state === 'busy' ? '…' : 'Envoyer mes réponses'}</button>
        <div className="small" style={{ color: '#3d4652' }}>Vos réponses servent uniquement à cette étude. Vous pouvez demander leur suppression à tout moment (voir la <a href="/confidentialite">politique de confidentialité</a>).</div>
      </form>
    </div>
  );
}
