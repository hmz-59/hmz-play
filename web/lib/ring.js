'use client';
// Sonnerie « nouvelle course » de HMZ Drive : trois notes montantes + une note tenue, jouée dans l'appli ouverte.
let ctx = null;
export function unlockAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {}
}
function note(f, at, len, vol = 0.32) {
  const o = ctx.createOscillator(); const g = ctx.createGain(); const o2 = ctx.createOscillator();
  o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2;
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g); o2.connect(g); g.connect(ctx.destination);
  o.start(at); o2.start(at); o.stop(at + len + 0.05); o2.stop(at + len + 0.05);
}
export function ring() {
  unlockAudio();
  try { navigator.vibrate?.([500, 150, 500, 150, 900]); } catch {}
  if (!ctx) return;
  const t = ctx.currentTime + 0.05;
  for (const k of [0, 1.1]) { note(784, t + k, 0.18); note(988, t + k + 0.16, 0.18); note(1319, t + k + 0.32, 0.55); }
}
