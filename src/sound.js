// Tiny synthesized crunch / tick sounds (no audio files). Off by default.
let ctx = null;
let noise = null;
export const sound = { on: false };

function ensure() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  const len = ctx.sampleRate * 0.6;
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.3 ? 1 : 0.25);
}

export function setSound(on) {
  sound.on = on;
  if (on) { ensure(); ctx.resume(); crunch(0.6); }
}

export function crunch(strength = 1) {
  if (!sound.on || !ctx) return;
  const now = ctx.currentTime;
  const bursts = 3 + Math.floor(Math.random() * 3);
  for (let b = 0; b < bursts; b++) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 3000;
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    const t = now + b * (0.025 + Math.random() * 0.03);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35 * strength, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + Math.random() * 0.05);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * 0.4, 0.12);
  }
}

export function tick() {
  if (!sound.on || !ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.value = 2400;
  g.gain.setValueAtTime(0.05, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.03);
  o.connect(g).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + 0.04);
}
