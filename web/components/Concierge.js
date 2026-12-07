'use client';
import { useEffect, useRef, useState } from 'react';
import { IconCar, IconMic, IconStop, IconSend } from './cuIcons';

// Le concierge IA de l'établissement, côté client : il répond dans la langue du client,
// transmet les demandes à l'accueil, propose les services et réserve un chauffeur.
const TXT = {
  fr: { hi: (n) => `Bonjour, je suis le concierge de ${n}. Posez-moi votre question, dans la langue de votre choix : informations, demande pour votre chambre, réservation d’un chauffeur…`, ph: 'Votre message…', send: 'Envoyer', chips: ['Le code wifi ?', 'Un chauffeur pour la gare', 'Réserver une chambre', 'Où manger ce soir ?'], car: 'Commander une voiture moi-même', track: 'Suivre ma voiture', sent: 'Transmis à l’accueil', done: 'C’est fait', front: 'Réception', err: 'Pas de réponse, réessayez dans un instant.', room: 'Chambre (facultatif)', talk: 'Parler', stop: 'Arrêter', listen: 'Écouter la réponse', ai: 'Assistant automatique. Pour une urgence, appelez le 112 et l’accueil.' },
  en: { hi: (n) => `Hello, I'm the concierge of ${n}. Ask me anything, in your own language: information, a request for your room, booking a driver…`, ph: 'Your message…', send: 'Send', chips: ['Wifi password?', 'A driver to the station', 'Book a room', 'Where to eat tonight?'], car: 'Book a car myself', track: 'Track my car', sent: 'Sent to the front desk', done: 'Done', front: 'Front desk', err: 'No answer, please try again.', room: 'Room (optional)', talk: 'Speak', stop: 'Stop', listen: 'Listen', ai: 'Automated assistant. In an emergency, call 112 and the front desk.' },
};

export default function Concierge({ code, name, lang, onCar }) {
  const t = TXT[lang] || TXT.en;
  const key = `hmz-cc-${code}`;
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [room, setRoom] = useState('');
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  const [answers, setAnswers] = useState({});
  const end = useRef(null);
  useEffect(() => { // session anonyme du client : elle sert à lui renvoyer les réponses de la réception
    try { let tk = sessionStorage.getItem('hmz-cc-token'); if (!tk) { tk = crypto.randomUUID(); sessionStorage.setItem('hmz-cc-token', tk); } setToken(tk); } catch { /* rien */ }
  }, []);
  const open = msgs.some((m) => m.request && !answers[m.request]?.done);
  useEffect(() => {
    if (!token || !open) return undefined;
    const pull = () => fetch(`/api/concierge?token=${token}`).then((r) => r.json()).then((j) => setAnswers(Object.fromEntries((j.requests || []).map((x) => [x.id, x])))).catch(() => {});
    pull(); const iv = setInterval(pull, 15000); return () => clearInterval(iv);
  }, [token, open]);
  useEffect(() => {
    try { const s = JSON.parse(sessionStorage.getItem(key) || 'null'); if (s?.msgs) { setMsgs(s.msgs); setRoom(s.room || ''); } } catch { /* rien */ }
  }, [key]);
  useEffect(() => {
    try { sessionStorage.setItem(key, JSON.stringify({ msgs: msgs.slice(-30), room })); } catch { /* rien */ }
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [msgs, room, key]);
  const send = async (body) => {
    const q = body.trim(); if (!q || busy) return;
    const next = [...msgs, { role: 'client', text: q }];
    setMsgs(next); setText(''); setBusy(true);
    const r = await fetch('/api/concierge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, room, token, rides: next.filter((m) => m.booking).map((m) => m.booking), history: next.map(({ role, text: x }) => ({ role, text: x })) }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (j.reply) setMsgs([...next, { role: 'concierge', text: j.reply, booking: j.booking || null, request: j.request || null }]);
    else setMsgs([...next, { role: 'concierge', text: j.error || t.err, failed: true }]);
  };
  // la voix : le client parle dans sa langue (reconnaissance du téléphone), et peut écouter la réponse
  const [rec, setRec] = useState(null);
  const voiceLang = typeof navigator !== 'undefined' ? navigator.language || 'fr-FR' : 'fr-FR';
  const canTalk = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const talk = () => {
    if (rec) { rec.stop(); return; }
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new R(); r.lang = voiceLang; r.interimResults = true; r.maxAlternatives = 1;
    let said = '';
    r.onresult = (e) => { said = Array.from(e.results).map((x) => x[0].transcript).join(' '); setText(said); };
    r.onend = () => { setRec(null); if (said.trim()) send(said); };
    r.onerror = () => setRec(null);
    setRec(r); r.start();
  };
  const speak = (txt) => {
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = voiceLang; speechSynthesis.speak(u); } catch { /* rien */ }
  };
  const canListen = typeof window !== 'undefined' && 'speechSynthesis' in window;
  return (
    <div className="cu-chat">
      <div className="cu-chat" aria-live="polite">
        <div className="cu-msg them">{t.hi(name)}</div>
        {msgs.map((m, i) => (
          <div key={i} className="cu-chat" style={{ gap: 6, alignItems: m.role === 'client' ? 'flex-end' : 'flex-start' }}>
            <div className={`cu-msg ${m.role === 'client' ? 'me' : 'them'}`}>{m.text}</div>
            {m.role === 'concierge' && !m.failed && (canListen || m.request) && (
              <div className="cu-msg-meta">
                {canListen && <button type="button" className="cu-listen" onClick={() => speak(m.text)}>{t.listen}</button>}
                {m.request && !answers[m.request]?.done && <span className="cu-ok">{t.sent}</span>}
                {m.request && answers[m.request]?.done && !answers[m.request].reply && <span className="cu-ok">{t.done}</span>}
              </div>
            )}
            {m.request && answers[m.request]?.done && answers[m.request].reply && <div className="cu-msg them front"><b>{t.front} :</b> {answers[m.request].reply}</div>}
            {m.booking && <a className="cu-btn brand sm" href={`/suivi/${m.booking}`}>{t.track}</a>}
          </div>
        ))}
        {busy && <div className="cu-msg them typing">…</div>}
        <div ref={end} />
      </div>
      {!msgs.length && (
        <div className="cu-chips">
          {t.chips.map((c) => <button key={c} type="button" className="cu-chip" onClick={() => send(c)}>{c}</button>)}
        </div>
      )}
      <label className="field" style={{ maxWidth: 220 }}>{t.room}<input value={room} maxLength={20} onChange={(e) => setRoom(e.target.value)} /></label>
      <button type="button" className="cu-btn quiet full" onClick={onCar}><IconCar />{t.car}</button>
      <p className="cu-faint" style={{ margin: 0 }}>{t.ai}</p>
      <form className="cu-composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.ph} maxLength={800} aria-label={t.ph} />
        {canTalk && <button type="button" className={`cu-round ${rec ? 'rec' : 'soft'}`} onClick={talk} aria-label={rec ? t.stop : t.talk}>{rec ? <IconStop /> : <IconMic />}</button>}
        <button className="cu-round" disabled={busy || !text.trim()} aria-label={t.send}><IconSend /></button>
      </form>
    </div>
  );
}
