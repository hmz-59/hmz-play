'use client';
import { useEffect, useState } from 'react';

export default function Connexion() {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ email: '', password: '', firstName: '', lastName: '', phone: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => { if (new URLSearchParams(location.search).get('mode') === 'signup') setMode('signup'); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('');
    const r = await fetch(`/api/auth/${mode === 'login' ? 'login' : 'signup'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
    setBusy(false);
    if (!r) return setErr('Pas de connexion');
    const j = await r.json();
    if (!r.ok) return setErr(j.error || 'Erreur');
    if (j.confirm) { setErr(''); setSent(true); return; }
    location.href = mode === 'login' ? '/app' : '/app?tab=profil';
  }

  return (
    <form className="wrap col" style={{ padding: 24, justifyContent: 'center', gap: 14 }} onSubmit={submit}>
      <div className="num" style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>HMZ</div>
      <div className="num" style={{ fontSize: 34 }}>HMZ Pro</div>
      <div className="seg">
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Se connecter</button>
        <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Créer mon compte</button>
      </div>
      {mode === 'signup' && (
        <>
          <div className="row">
            <label className="field grow">Prénom<input required value={f.firstName} onChange={set('firstName')} autoComplete="given-name" /></label>
            <label className="field grow">Nom<input required value={f.lastName} onChange={set('lastName')} autoComplete="family-name" /></label>
          </div>
          <label className="field">Téléphone<input required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
        </>
      )}
      <label className="field">E-mail<input required type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
      <label className="field">Mot de passe{mode === 'signup' ? ' (8 caractères minimum)' : ''}<input required type="password" minLength={mode === 'signup' ? 8 : undefined} value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
      {err && <div style={{ color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
      {sent && <div className="warn">Compte créé. Ouvre le lien reçu par e-mail pour l'activer, puis connecte-toi.</div>}
      <button className="btn main big full" disabled={busy}>{busy ? '…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
      {mode === 'signup' && <div className="muted small">Ensuite, tu complètes ton profil : entreprise, carte VTC, véhicule et tarifs. Ils servent aux bons de commande et aux factures.</div>}
    </form>
  );
}
