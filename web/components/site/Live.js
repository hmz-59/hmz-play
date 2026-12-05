'use client';
import { useEffect, useState } from 'react';
import { LAUNCH_SEATS } from '@/lib/brand';

// Places restantes au prix de lancement, lues dans la base.
export function Seats({ before = 'Il reste ', after = ` places sur ${LAUNCH_SEATS}`, fallback = `${LAUNCH_SEATS} places seulement`, className = 'pm-seats' }) {
  const [left, setLeft] = useState(null);
  useEffect(() => { fetch('/api/seats').then((r) => r.json()).then((j) => setLeft(typeof j.left === 'number' ? j.left : null)).catch(() => {}); }, []);
  if (left === 0) return <span className={className}>Places de lancement épuisées</span>;
  return <span className={className}>{left === null ? fallback : <>{before}<b>{left}</b>{after}</>}</span>;
}

// Garde le code de parrainage (?ref=) et l'ajoute aux liens d'inscription.
// Fait apparaître les blocs [data-reveal] quand on les fait défiler.
export function SiteEffects() {
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('ref');
    try { if (q) localStorage.setItem('hmz_ref', q.toUpperCase().slice(0, 12)); } catch {}
    let ref = null; try { ref = localStorage.getItem('hmz_ref'); } catch {}
    if (ref) document.querySelectorAll('a[href^="/connexion?mode=signup"]').forEach((a) => { if (!a.href.includes('type=hotel') && !a.href.includes('ref=')) a.href += `&ref=${encodeURIComponent(ref)}`; });
    const glow = (e) => { const c = e.target.closest?.('.pm-show-vis, .pm-door, .pm-plan, .pm-sim, .pm-example, .pm-feats > div, .pm-steps li, .pm-browser'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`); };
    document.addEventListener('pointermove', glow, { passive: true });
    const els = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((list) => list.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -12% 0px' });
    els.forEach((e) => io.observe(e));
    return () => { io.disconnect(); document.removeEventListener('pointermove', glow); };
  }, []);
  return null;
}
