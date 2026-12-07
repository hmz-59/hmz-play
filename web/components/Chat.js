'use client';
import { useEffect, useRef, useState } from 'react';

const hm = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

// Discussion d'une course. me = 'driver' | 'client'. light = page client (fond clair).
export default function Chat({ messages, me, onSend, quick = [], light = false, placeholder = 'Votre message…', sendLabel = 'Envoyer' }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [messages.length]);
  const send = async (body, q = false) => {
    if (!body.trim() || busy) return;
    setBusy(true); const ok = await onSend(body.trim(), q); setBusy(false);
    if (ok !== false && !q) setText('');
  };
  const bg = light ? '#fff' : 'var(--card)';
  const mine = light ? 'var(--brand, #07090b)' : 'var(--accent)';
  const mineInk = light ? 'var(--on-brand, #f4f6f8)' : 'var(--on-accent)';
  const theirs = light ? '#eef2f6' : 'var(--chip)';
  const ink = light ? '#07090b' : 'var(--text)';
  return (
    <div style={{ background: bg, borderRadius: 18, padding: 12, border: light ? '1px solid #dadfe2' : 'none' }}>
      <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 4 }}>
        {messages.length === 0 && <div className="small" style={{ color: light ? '#3d4652' : 'var(--muted)', textAlign: 'center', padding: 8 }}>Aucun message pour l'instant.</div>}
        {messages.map((m) => (m.sender === 'system'
          ? <div key={m.id} className="small" style={{ textAlign: 'center', color: light ? '#3d4652' : 'var(--muted)', padding: '2px 0' }}>{m.body} · {hm(m.at || m.created_at)}</div>
          : (
            <div key={m.id} style={{ alignSelf: m.sender === me ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
              <div style={{ background: m.sender === me ? mine : theirs, color: m.sender === me ? mineInk : ink, borderRadius: 16, padding: '8px 12px', fontSize: 15, overflowWrap: 'anywhere' }}>{m.body}{m.orig && <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>⇄ {m.orig}</div>}</div>
              <div className="small" style={{ color: light ? '#6b7480' : 'var(--muted)', textAlign: m.sender === me ? 'right' : 'left', fontSize: 11 }}>{hm(m.at || m.created_at)}{m.sender === me && (m.read || m.read_at) ? ' · lu' : ''}</div>
            </div>
          )))}
        <div ref={end} />
      </div>
      {quick.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          {quick.map((q) => <button key={q} type="button" className="btn small" style={light ? { background: '#eef2f6', color: '#07090b', boxShadow: 'none' } : {}} onClick={() => send(q, true)}>{q}</button>)}
        </div>
      )}
      <form className="row" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} maxLength={1000}
          style={{ flex: 1, minWidth: 0, height: 46, borderRadius: 14, border: light ? '1px solid #c9d1db' : '1px solid #2d343c', background: light ? '#fff' : '#0d1115', color: ink, padding: '0 12px', fontSize: 16 }} />
        <button className="btn small" disabled={busy || !text.trim()} style={light ? { background: 'var(--brand, #07090b)', color: 'var(--on-brand, #f4f6f8)' } : { background: 'var(--accent)', color: 'var(--on-accent)' }}>{sendLabel}</button>
      </form>
    </div>
  );
}
