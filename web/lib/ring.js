'use client';
// Sonnerie « nouvelle course » de HMZ Drive : trois notes montantes + une note tenue, jouée dans l'appli ouverte.
// Sur iPhone, le son « Web Audio » est coupé quand le téléphone est en silencieux : on joue donc un vrai fichier son
// (<audio>), en mode « lecture », qui sonne même téléphone en silencieux, comme un appel.
let el = null, unlocked = false, ctx = null;

function audio() {
  if (typeof window === 'undefined') return null;
  if (!el) { el = new Audio('/ring.wav'); el.preload = 'auto'; el.setAttribute('playsinline', ''); }
  return el;
}

export function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  const a = audio(); if (!a || unlocked) return;
  // iOS n'autorise le son qu'après un premier toucher : on « amorce » le lecteur en silence
  a.muted = true;
  a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; unlocked = true; }).catch(() => { a.muted = false; });
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch {}
}

function beep() {
  // secours si le fichier ne peut pas être lu
  if (!ctx) return;
  const t = ctx.currentTime + 0.05;
  const note = (f, at, len) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + len + 0.05); };
  for (const k of [0, 1.1]) { note(784, t + k, 0.18); note(988, t + k + 0.16, 0.18); note(1319, t + k + 0.32, 0.55); }
}

export function ring() {
  try { navigator.vibrate?.([500, 150, 500, 150, 900]); } catch {}
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  const a = audio();
  if (!a) return;
  a.muted = false; a.volume = 1; a.currentTime = 0;
  a.play().catch(() => beep());
}
