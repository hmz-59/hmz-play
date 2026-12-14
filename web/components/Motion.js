'use client';
import { useEffect, useRef, useState } from 'react';

// Nombre qui défile jusqu'à sa nouvelle valeur (montants, compteurs). Sans animation si l'utilisateur la refuse.
export function Count({ value, format = (n) => n, duration = 700 }) {
  const target = Number(value) || 0;
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const start = from.current;
    if (reduce || start === target) { setShown(target); from.current = target; return undefined; }
    let raf; const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / duration); const e = 1 - (1 - k) ** 3;
      setShown(Math.round((start + (target - start) * e) * 100) / 100);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target, duration]);
  return <>{format(shown)}</>;
}

// Petit message de confirmation en bas de l'écran (« Course acceptée »).
export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = (text, tone = 'ok') => {
    clearTimeout(timer.current);
    setToast({ text, tone, k: Date.now() });
    try { navigator.vibrate?.(tone === 'ok' ? 18 : [30, 40, 30]); } catch { /* rien */ }
    timer.current = setTimeout(() => setToast(null), 2400);
  };
  const node = toast ? <div key={toast.k} className={`mo-toast ${toast.tone}`} role="status">{toast.tone === 'ok' && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}<span>{toast.text}</span></div> : null;
  return [node, show];
}
