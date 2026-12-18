'use client';
import { useEffect, useState } from 'react';
import { BRAND } from '@/lib/brand';

export default function NewPassword() {
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [token, setToken] = useState('');
  useEffect(() => { setToken(new URLSearchParams(location.search).get('token_hash') || ''); }, []);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (a !== b) return setErr('Les deux mots de passe ne sont pas identiques.');
    setBusy(true);
    const r = await fetch('/api/auth/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: a, token_hash: token || undefined, type: new URLSearchParams(location.search).get('type') || undefined }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) return setErr(j?.error || 'Pas de connexion');
    try { history.replaceState(null, '', '/connexion/nouveau'); } catch {}
    location.href = j.home || '/app';
  };
  return (
    <form className="wrap col" style={{ padding: 24, justifyContent: 'center', gap: 14, minHeight: '100dvh' }} onSubmit={submit}>
      <div className="num" style={{ fontSize: 30 }}>{BRAND}</div>
      <h1 style={{ margin: 0, fontSize: 22 }}>Nouveau mot de passe</h1>
      <label className="field">Nouveau mot de passe (8 caractères minimum)<input required type="password" minLength={8} value={a} onChange={(e) => setA(e.target.value)} autoComplete="new-password" /></label>
      <label className="field">Encore une fois<input required type="password" minLength={8} value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" /></label>
      {err && <div className="warn">{err}</div>}
      <button className="btn main big full" disabled={busy}>{busy ? '…' : 'Enregistrer et me connecter'}</button>
    </form>
  );
}
