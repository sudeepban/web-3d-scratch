/** Every sound is synthesised in the browser, so there is nothing to download. */
let ctx, master, music, timer = null, noise, step = 0, nextT = 0, fast = false;
let level = 0.16; // music volume
let muted = localStorage.getItem('muted') === '1';
export const isMuted = () => muted;

/** Browsers only allow sound after a tap, so this runs on every pointerdown. */
export function unlock() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
  if (!window.AudioContext) return;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(comp);
  music = ctx.createGain(); music.gain.value = level; music.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
/** For music that a game makes itself: the clock, and where its sound goes in. */
export const audio = () => (ctx ? { ctx, out: music } : null);
export function toggleMute() {
  muted = !muted;
  localStorage.setItem('muted', muted ? '1' : '0');
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function tone(f, f2, dur, type = 'sine', vol = 0.3, delay = 0, out = master) {
  if (!ctx) return;
  const t = ctx.currentTime + Math.max(0, delay), o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
export function hiss(dur, f, f2, vol, delay = 0, out = master) {
  if (!ctx) return;
  const t = ctx.currentTime + Math.max(0, delay), s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; b.type = 'bandpass';
  b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 0.5, dur);
}
const semi = (base, n) => base * 2 ** (n / 12);
export const arp = (base, notes, gap, dur) => notes.forEach((n, i) => tone(semi(base, n), semi(base, n), dur, 'triangle', 0.28, i * gap));

/** Softer music while The Bird is talking. */
export function quiet(on) {
  level = on ? 0.055 : 0.16;
  if (ctx) { music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(level, ctx.currentTime, 0.12); }
}
/** Dip the music for a moment so big hits land. */
export function duck() {
  if (!ctx) return;
  const g = music.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(0.05, t); g.linearRampToValueAtTime(level, t + 0.45);
}
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
let combo = 0, comboAt = 0;
export const sfx = {
  pick(v) { // quick pickups climb the scale
    const now = performance.now();
    combo = now - comboAt < 900 ? Math.min(combo + 1, 10) : 0; comboAt = now;
    const f = semi(520, SCALE[combo]);
    tone(f, f, 0.12, 'triangle', 0.3);
    if (v >= 3) tone(f * 1.5, f * 2, 0.25, 'triangle', 0.25, 0.06);
  },
  /** Thump, whoosh and a rising chirp. `vol` is lower for other birds further away. */
  dash(vol = 1) {
    const up = 0.94 + Math.random() * 0.12; // never exactly the same twice
    tone(150 * up, 48, 0.16, 'sine', 0.7 * vol);
    hiss(0.3, 380 * up, 4200 * up, 2.2 * vol); hiss(0.16, 2600, 900, 0.8 * vol, 0.12);
    tone(300 * up, 1250 * up, 0.15, 'sawtooth', 0.13 * vol); tone(620 * up, 1900 * up, 0.13, 'triangle', 0.22 * vol, 0.02);
  },
  ready() { tone(1180, 1180, 0.07, 'triangle', 0.13); tone(1770, 1770, 0.11, 'triangle', 0.13, 0.055); },
  squawk() { tone(900, 1500, 0.07, 'sawtooth', 0.12); tone(1500, 800, 0.11, 'sawtooth', 0.12, 0.07); },
  clink() { tone(1900, 1700, 0.18, 'triangle', 0.3); tone(2850, 2600, 0.12, 'sine', 0.2); },
  revenge() { arp(392, [0, 3, 7, 12], 0.06, 0.18); },
  lucky() { arp(784, [0, 4, 7, 11, 14], 0.05, 0.16); },
  bonk(big) { if (big) duck(); tone(big ? 240 : 190, 55, 0.22, 'square', big ? 0.4 : 0.15); hiss(0.08, 1800, 500, big ? 0.5 : 0.18); },
  bounce() { tone(180, 620, 0.2, 'sine', 0.35); },
  pad() { tone(220, 1100, 0.45, 'sine', 0.3); },
  fall() { tone(900, 110, 0.8, 'sine', 0.25); },
  beep(go) { const f = go ? 1046 : 523; tone(f, f, go ? 0.5 : 0.16, 'square', 0.14); },
  crown() { arp(660, [0, 4, 7, 12], 0.07, 0.16); },
  rumble() { hiss(2.2, 90, 260, 2.2); },
  geyser() { duck(); hiss(0.9, 300, 3200, 0.7); tone(90, 420, 0.5, 'sawtooth', 0.18); },
  win() { arp(523, [0, 4, 7, 12, 7, 12, 16], 0.12, 0.3); },
};

const CHORDS = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]];
const CHORDS_B = [[5, 9, 12], [7, 11, 14], [4, 7, 11], [9, 12, 16]];
const MELODY = [12, null, 16, 19, null, 16, 21, 19, null, 16, 12, null, 14, 16, null, 7];
const MELODY_B = [[21, null, null, 19, 17, null, 12, null, 17, 19, 21, null, 24, null, null, null], [23, null, null, 21, 19, null, 14, null, 19, 21, 23, null, 26, null, null, null], [19, null, 16, null, 23, null, 19, null, 16, null, 11, null, 16, 19, null, null], [21, null, 24, null, 21, 16, null, 21, null, 16, 12, null, 16, 12, 9, null]];
export function playMusic(on, quick = false) {
  fast = quick;
  if (!on) { clearInterval(timer); timer = null; return; }
  if (timer || !ctx) return;
  step = 0; nextT = ctx.currentTime + 0.1;
  timer = setInterval(() => {
    if (nextT < ctx.currentTime - 0.5) nextT = ctx.currentTime; // came back from the background
    while (nextT < ctx.currentTime + 0.15) {
      const len = 30 / (fast ? 168 : 132), bar = step >> 4, second = bar % 12 >= 8, chord = (second ? CHORDS_B : CHORDS)[bar % 4], at = nextT - ctx.currentTime, f = (n) => semi(261.6, n);
      if (step % 4 === 0) tone(f(chord[0] - 24), f(chord[0] - 24), len * 2.5, 'triangle', 0.8, at, music);
      if (step % 2) { const n = chord[(step >> 1) % 3]; tone(f(n), f(n), len * 0.7, 'square', 0.14, at, music); }
      const m = second ? MELODY_B[bar % 4][step % 16] : MELODY[(step + (step >> 5) * 5) % 16];
      if (m !== null) tone(f(m), f(m), len * 1.2, 'triangle', 0.4, at, music);
      if (step % 4 === 2) hiss(0.06, 5000, 7000, 0.45, at, music);
      nextT += len; step++;
    }
  }, 40);
}
export const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* unsupported */ } };
