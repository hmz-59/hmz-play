'use client';
import { useEffect, useRef, useState } from 'react';

// Le concierge IA de l'établissement, côté client : il répond dans la langue du client,
// transmet les demandes à l'accueil, propose les services et réserve un chauffeur.
const TXT = {
  fr: { hi: (n) => `Bonjour, je suis le concierge de ${n}. Posez-moi votre question, dans la langue de votre choix : informations, demande pour votre chambre, réservation d’un chauffeur…`, ph: 'Votre message…', send: 'Envoyer', chips: ['Le code wifi ?', 'Un chauffeur pour la gare', 'Où manger ce soir ?', 'Heure du petit-déjeuner ?'], car: 'Réserver une voiture moi-même', track: 'Suivre ma voiture', sent: 'Transmis à l’accueil ✓', done: 'C’est fait ✓', front: 'Réception', err: 'Pas de réponse, réessayez dans un instant.', room: 'Chambre (facultatif)', talk: 'Parler', stop: 'Arrêter', listen: 'Écouter la réponse', ai: 'Assistant automatique. Pour une urgence, appelez le 112 et l’accueil.' },
  en: { hi: (n) => `Hello, I'm the concierge of ${n}. Ask me anything, in your own language: information, a request for your room, booking a driver…`, ph: 'Your message…', send: 'Send', chips: ['Wifi password?', 'A driver to the station', 'Where to eat tonight?', 'Breakfast hours?'], car: 'Book a car myself', track: 'Track my car', sent: 'Sent to the front desk ✓', done: 'Done ✓', front: 'Front desk', err: 'No answer, please try again.', room: 'Room (optional)', talk: 'Speak', stop: 'Stop', listen: 'Listen', ai: 'Automated assistant. In an emergency, call 112 and the front desk.' },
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
  const bubble = (mine) => ({ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%', background: mine ? '#07090b' : '#fff', color: mine ? '#f4f6f8' : '#07090b', border: mine ? 'none' : '1px solid #dde3ea', borderRadius: 18, padding: '10px 14px', fontSize: 16, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' });
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="col" style={{ gap: 8 }} aria-live="polite">
        <div style={bubble(false)}>{t.hi(name)}</div>
        {msgs.map((m, i) => (
          <div key={i} className="col" style={{ gap: 6, alignItems: m.role === 'client' ? 'flex-end' : 'flex-start' }}>
            <div style={bubble(m.role === 'client')}>{m.text}</div>
            {m.role === 'concierge' && !m.failed && typeof window !== 'undefined' && 'speechSynthesis' in window && <button type="button" onClick={() => speak(m.text)} aria-label={t.listen} style={{ background: 'none', border: 0, color: '#3d4652', fontSize: 13, cursor: 'pointer', padding: 0 }}>🔊 {t.listen}</button>}
            {m.request && !answers[m.request]?.done && <div className="small" style={{ color: '#1f7a4d', fontWeight: 600 }}>{t.sent}</div>}
            {m.request && answers[m.request]?.done && (answers[m.request].reply
              ? <div style={{ ...bubble(false), borderColor: '#1f7a4d' }}><b>{t.front} :</b> {answers[m.request].reply}</div>
              : <div className="small" style={{ color: '#1f7a4d', fontWeight: 600 }}>{t.done}</div>)}
            {m.booking && <a className="btn" style={{ background: '#07090b', color: '#f4f6f8' }} href={`/suivi/${m.booking}`}>{t.track}</a>}
          </div>
        ))}
        {busy && <div style={{ ...bubble(false), color: '#6b7480' }}>…</div>}
        <div ref={end} />
      </div>
      {!msgs.length && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {t.chips.map((c) => <button key={c} type="button" className="btn small" style={{ background: '#eef2f6', color: '#07090b', boxShadow: 'none' }} onClick={() => send(c)}>{c}</button>)}
        </div>
      )}
      <form className="row" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.ph} maxLength={800} aria-label={t.ph}
          style={{ flex: 1, minWidth: 0, height: 50, borderRadius: 14, border: '1px solid #c9d1db', background: '#fff', color: '#07090b', padding: '0 14px', fontSize: 16 }} />
        {canTalk && <button type="button" className="btn" onClick={talk} aria-label={rec ? t.stop : t.talk} style={{ background: rec ? '#c0392b' : '#e3e8ee', color: rec ? '#fff' : '#07090b' }}>{rec ? '■' : '🎤'}</button>}
        <button className="btn" disabled={busy || !text.trim()} style={{ background: '#07090b', color: '#f4f6f8' }}>{t.send}</button>
      </form>
      <label className="field" style={{ maxWidth: 200 }}>{t.room}<input value={room} maxLength={20} onChange={(e) => setRoom(e.target.value)} /></label>
      <button type="button" className="btn full" style={{ background: '#e3e8ee', color: '#07090b' }} onClick={onCar}>{t.car}</button>
      <div className="small" style={{ color: '#6b7480' }}>{t.ai}</div>
    </div>
  );
}
