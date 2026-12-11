'use client';
import { useEffect, useState } from 'react';

// Écran bloquant : tant que la version en cours des conditions n'est pas acceptée, l'espace reste fermé.
export default function TermsGate() {
  const [s, setS] = useState(null);
  const [f, setF] = useState({ terms: false, certify: false });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch('/api/terms').then((r) => r.json()).then(setS).catch(() => {}); }, []);
  if (!s || s.ok) return null;
  async function accept(e) {
    e.preventDefault(); setBusy(true); setErr('');
    const r = await fetch('/api/terms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
    setBusy(false);
    if (!r) return setErr('Pas de connexion');
    const j = await r.json();
    if (!r.ok) return setErr(j.error || 'Erreur');
    setS({ ok: true });
  }
  const row = { display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.45 };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="tg-t" style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(10,12,16,.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <form onSubmit={accept} style={{ background: '#fff', color: '#12161c', borderRadius: 18, padding: 24, maxWidth: 440, width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 id="tg-t" style={{ margin: 0, fontSize: 20 }}>Nouvelles conditions</h2>
        <p style={{ margin: 0, fontSize: 14, color: '#555' }}>Nos conditions ont été mises à jour (version {s.version}). Merci de les lire et de les accepter pour continuer.</p>
        <label style={row}><input type="checkbox" required checked={f.terms} onChange={(e) => setF({ ...f, terms: e.target.checked })} style={{ marginTop: 3 }} /><span>J’ai lu et j’accepte les <a href="/conditions" target="_blank">conditions générales</a> et la <a href="/confidentialite" target="_blank">politique de confidentialité</a>.</span></label>
        {s.driver && <label style={row}><input type="checkbox" required checked={f.certify} onChange={(e) => setF({ ...f, certify: e.target.checked })} style={{ marginTop: 3 }} /><span>Je certifie être chauffeur professionnel indépendant, titulaire d’une carte professionnelle, d’une inscription au registre VTC ou d’une autorisation de stationnement taxi, et d’une assurance transport de personnes valides, et que mes informations et pièces sont exactes et à mon nom.</span></label>}
        {err && <div style={{ color: '#b42318', fontWeight: 600, fontSize: 14 }}>{err}</div>}
        <button disabled={busy} style={{ background: '#12161c', color: '#fff', border: 0, borderRadius: 12, padding: '14px 16px', fontWeight: 600, fontSize: 15, cursor: 'pointer' }}>{busy ? '…' : 'Accepter et continuer'}</button>
      </form>
    </div>
  );
}
