'use client';
// Mise à jour régulière, seulement quand la page est à l'écran (économise le serveur et la batterie).
// Au retour sur la page, mise à jour immédiate.
export function every(fn, ms) {
  const run = () => { if (document.visibilityState === 'visible') fn(); };
  const t = setInterval(run, ms);
  document.addEventListener('visibilitychange', run);
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', run); };
}
