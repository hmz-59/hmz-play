'use client';
// Sonnerie « nouvelle course » de HMZ Drive, jouée dans l'appli ouverte.
// En voiture : on ne doit JAMAIS couper la musique, Waze ou l'appel en cours. On ne prend donc la main sur le son
// que pendant la sonnerie (mode « transitoire » : la musique baisse puis reprend, comme une notification),
// et le son sort là où sort le reste (haut-parleurs de la voiture en Bluetooth / CarPlay).
let el = null, ctx = null;

function audio() {
  if (typeof window === 'undefined') return null;
  if (!el) {
    el = new Audio('/ring.wav'); el.preload = 'auto'; el.setAttribute('playsinline', '');
    el.addEventListener('ended', release);
  }
  return el;
}
function session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} }
function release() { session('auto'); }

// Premier toucher : on prépare seulement le moteur audio, sans rien jouer (sinon iOS coupe la musique de la voiture)
export function unlockAudio() {
  audio();
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch {}
}

function beep() {
  if (!ctx) return;
  const t = ctx.currentTime + 0.05;
  const note = (f, at, len) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + len + 0.05); };
  for (const k of [0, 1.1]) { note(784, t + k, 0.18); note(988, t + k + 0.16, 0.18); note(1319, t + k + 0.32, 0.55); }
}

export function ring() {
  try { navigator.vibrate?.([500, 150, 500, 150, 900]); } catch {}
  session('transient'); // la musique baisse le temps de la sonnerie, puis reprend
  const a = audio();
  if (!a) return;
  a.muted = false; a.volume = 1; a.currentTime = 0;
  a.play().catch(() => { release(); beep(); });
}
