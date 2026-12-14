'use client';
import { BRAND, FREE_RIDES } from '@/lib/brand';
import { useEffect, useState } from 'react';

export default function Connexion() {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ email: '', password: '', firstName: '', lastName: '', phone: '', partnerName: '', partnerKind: 'hotel', hotelCode: '', staffCode: '', refCode: '', website: '', terms: false, certify: false });
  const [type, setType] = useState('driver');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [resetMsg, setResetMsg] = useState('');
  useEffect(() => { const q = new URLSearchParams(location.search); if (q.get('lien') === 'expire') setErr(q.get('reset') ? 'Ce lien a expiré ou a déjà servi. Écris ton e-mail ci-dessous et touche « Mot de passe oublié » pour en recevoir un nouveau.' : 'Ce lien a expiré ou a déjà servi. Connecte-toi ou redemande un lien.'); }, []);
  const forgot = async () => {
    setErr(''); setResetMsg('');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return setErr('Écris d’abord ton e-mail ci-dessus, puis touche « Mot de passe oublié ».');
    const r = await fetch('/api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.email }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (!r?.ok) return setErr(j?.error || 'Pas de connexion');
    setResetMsg(`Si un compte existe pour ${f.email}, un lien pour choisir un nouveau mot de passe vient d’être envoyé. Pense à regarder dans les spams.`);
  };
  const [teamName, setTeamName] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get('mode') === 'signup') setMode('signup');
    if (q.get('type') === 'hotel') setType('hotel');
    const ref = q.get('ref') || (() => { try { return localStorage.getItem('hmz_ref'); } catch { return null; } })();
    if (ref) { setMode('signup'); setType('driver'); setF((x) => ({ ...x, refCode: ref.toUpperCase().slice(0, 12) })); }
    const eq = (q.get('equipe') || '').toUpperCase().slice(0, 16);
    if (eq) {
      setMode('signup'); setType('hotel'); setF((x) => ({ ...x, staffCode: eq }));
      fetch(`/api/etablissement?equipe=${encodeURIComponent(eq)}`).then((r) => r.json()).then((j) => setTeamName(j.name || '')).catch(() => {});
    }
    if (q.get('h')) { setMode('signup'); setType('driver'); setF((x) => ({ ...x, hotelCode: q.get('h').toUpperCase() })); }
  }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('');
    const r = await fetch(`/api/auth/${mode === 'login' ? 'login' : 'signup'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, type }) }).catch(() => null);
    setBusy(false);
    if (!r) return setErr('Pas de connexion');
    const j = await r.json();
    if (!r.ok) return setErr(j.error || 'Erreur');
    if (j.confirm) { setErr(''); setSent(true); return; }
    const next = new URLSearchParams(location.search).get('next');
    if (next && next.startsWith('/') && !next.startsWith('//') && (mode === 'login' || !j.confirm)) { location.href = next; return; }
    location.href = mode === 'login' ? (j.home || '/app') : type === 'hotel' ? '/hotel' : '/app?tab=profil';
  }

  return (
    <form className="wrap col" style={{ padding: 24, justifyContent: 'center', gap: 14 }} onSubmit={submit}>
      <div className="num" style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--accent)', color: 'var(--on-accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>HMZ</div>
      <div className="num" style={{ fontSize: 34 }}>{BRAND}</div>
      <div className="seg">
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Se connecter</button>
        <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>Créer mon compte</button>
      </div>
      {mode === 'signup' && (
        <>
          <div className="seg"><button type="button" className={type === 'driver' ? 'on' : ''} onClick={() => setType('driver')}>Je suis chauffeur</button><button type="button" className={type === 'hotel' ? 'on' : ''} onClick={() => setType('hotel')}>Établissement</button></div>
          {type === 'hotel' && f.staffCode && <div className="card small">Vous rejoignez l’équipe {teamName ? <b>{teamName}</b> : 'de votre établissement'}. Créez simplement votre accès.</div>}
          {type === 'hotel' && !f.staffCode && <label className="field">Type d'établissement<select value={f.partnerKind || 'hotel'} onChange={set('partnerKind')}>{[['hotel', 'Hôtel'], ['restaurant', 'Restaurant'], ['bar', 'Bar, club'], ['sante', 'Clinique, santé'], ['entreprise', 'Entreprise'], ['evenement', 'Événements, salle'], ['conciergerie', 'Conciergerie, location'], ['autre', 'Autre']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
          {type === 'hotel' && !f.staffCode && <label className="field">Nom de l'établissement<input required value={f.partnerName} onChange={set('partnerName')} /></label>}
          <div className="row">
            <label className="field grow">Prénom<input required value={f.firstName} onChange={set('firstName')} autoComplete="given-name" /></label>
            <label className="field grow">Nom<input required value={f.lastName} onChange={set('lastName')} autoComplete="family-name" /></label>
          </div>
          <label className="field">Téléphone<input required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
          {type === 'driver' && <label className="field">Code de parrainage (facultatif)<input value={f.refCode} onChange={(e) => setF({ ...f, refCode: e.target.value.toUpperCase() })} maxLength={12} autoCapitalize="characters" /></label>}
        </>
      )}
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
      <label className="field">E-mail<input required type="email" value={f.email} onChange={set('email')} autoComplete="email" /></label>
      <label className="field">Mot de passe{mode === 'signup' ? ' (8 caractères minimum)' : ''}<input required type="password" minLength={mode === 'signup' ? 8 : undefined} value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
      {mode === 'signup' && <label className="small" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}><input type="checkbox" required checked={f.terms} onChange={(e) => setF({ ...f, terms: e.target.checked })} style={{ marginTop: 3 }} /><span>J’ai lu et j’accepte les <a href="/conditions" target="_blank">conditions générales</a> et la <a href="/confidentialite" target="_blank">politique de confidentialité</a>.</span></label>}
      {mode === 'signup' && type === 'driver' && <label className="small" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}><input type="checkbox" required checked={f.certify} onChange={(e) => setF({ ...f, certify: e.target.checked })} style={{ marginTop: 3 }} /><span>Je certifie être chauffeur professionnel indépendant, titulaire d’une carte professionnelle, d’une inscription au registre VTC ou d’une autorisation de stationnement taxi, et d’une assurance transport de personnes valides, et que les informations et pièces que je fournis sont exactes et à mon nom.</span></label>}
      {err && <div style={{ color: 'var(--red)', fontWeight: 600 }}>{err}</div>}
      {sent && <div className="warn">Compte créé. Ouvre le lien reçu par e-mail pour l'activer, puis connecte-toi.</div>}
      <button className="btn main big full" disabled={busy}>{busy ? '…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
      {mode === 'login' && <button type="button" className="btn ghost full" onClick={forgot}>Mot de passe oublié</button>}
      {resetMsg && <div className="card small">{resetMsg}</div>}
      {mode === 'signup' && type === 'hotel' && !f.staffCode && <div className="muted small">Gratuit. Vous invitez vos chauffeurs et vous commandez pour vos clients.</div>}
      {mode === 'signup' && type === 'driver' && <div className="card small">Gratuit jusqu’à tes {FREE_RIDES} premières courses reçues : 0 € aujourd’hui. Sans engagement.</div>}
      {mode === 'signup' && type === 'driver' && f.hotelCode && <div className="card small">Invité par un hôtel partenaire (code {f.hotelCode}) : tu seras directement dans sa liste de chauffeurs.</div>}
      {mode === 'signup' && type === 'driver' && <div className="muted small">Ensuite, tu complètes ton profil : entreprise, carte VTC, véhicule et tarifs. Ils servent aux bons de commande et aux factures.</div>}
    </form>
  );
}
