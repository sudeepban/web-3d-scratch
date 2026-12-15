// The music of The Deep, made up while you play: slow chords with bells that find their own notes. Every kind of layer
// has its own mood, the octopus turns it into a chase, and for somebody who is asleep it sounds far away.
import { audio, hiss } from '../../src/audio.js';

// root: the lowest note; chords: steps above it, one for every bar; notes: what the bells may play; bell: how often, and how high;
// groove: how much of a band plays along (a lazy bass, an electric piano and a shaker)
const MOODS = {
  reef: { root: 48, bpm: 94, groove: 1, chords: [[0, 16, 19, 23, 26], [9, 16, 19, 24, 35], [2, 17, 21, 24, 28], [7, 17, 21, 23, 28], [4, 14, 19, 23, 26], [9, 13, 19, 23, 28], [2, 17, 21, 24, 28], [7, 17, 20, 23, 28]], notes: [0, 2, 4, 7, 9, 11], bell: 0.42, up: 24 },
  kelp: { root: 50, bpm: 86, groove: 0.85, chords: [[0, 15, 19, 22, 26], [5, 15, 19, 21, 26], [0, 15, 19, 22, 26], [5, 15, 19, 21, 24], [10, 14, 21, 24, 29], [3, 14, 19, 22, 26], [7, 17, 22, 24, 29], [7, 17, 20, 23, 27]], notes: [0, 2, 3, 7, 9, 10], bell: 0.5, up: 24 },
  wreck: { root: 45, bpm: 76, groove: 0.55, chords: [[0, 7, 12, 15], [8, 15, 20, 24], [5, 12, 17, 20], [7, 14, 19, 22]], notes: [0, 2, 3, 7, 8], bell: 0.4, up: 24 },
  vents: { root: 43, bpm: 84, chords: [[0, 7, 12, 15], [1, 8, 13, 17], [0, 7, 12, 15], [10, 13, 17, 22]], notes: [0, 1, 3, 7, 8], bell: 0.35, up: 24, drum: 0.5 },
  crystal: { root: 53, bpm: 70, groove: 0.35, chords: [[0, 7, 11, 16], [2, 9, 14, 18], [4, 11, 16, 19], [2, 9, 13, 18]], notes: [0, 2, 4, 6, 7, 11], bell: 0.85, up: 36 },
  open: { root: 47, bpm: 62, groove: 0.25, chords: [[0, 7, 14, 16], [5, 12, 16, 21], [3, 10, 15, 19], [7, 14, 17, 23]], notes: [0, 2, 4, 7, 9], bell: 0.55, up: 36 },
  dark: { root: 40, bpm: 50, chords: [[0, 7, 12], [1, 8, 13], [0, 6, 12], [0, 7, 10]], notes: [0, 1, 5, 7], bell: 0.16, up: 24 },
  den: { root: 45, bpm: 56, chords: [[0, 7, 12, 15], [8, 15, 19, 24], [3, 10, 15, 19], [10, 14, 17, 22]], notes: [0, 3, 5, 7, 10], bell: 0.4, up: 24 },
};
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
let now = { mood: 'reef', chase: false, asleep: false, on: true }, bus = null, muffle = null, echo = null, at = 0, n = 0, last = 4;

/** What the music should be like from now on. */
export const setMusic = (o) => Object.assign(now, o);

function build({ ctx, out }) {
  bus = ctx.createGain(); muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 6000; bus.connect(muffle).connect(out);
  echo = ctx.createDelay(1); echo.delayTime.value = 0.42; const back = ctx.createGain(), wet = ctx.createGain(); back.gain.value = 0.42; wet.gain.value = 0.5; echo.connect(back).connect(echo); echo.connect(wet).connect(bus);
}
function note(ctx, f, t, dur, vol, type = 'sine', soft = 0.01, far = false) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + soft); g.gain.setTargetAtTime(0.0001, t + Math.max(soft, dur * 0.5), dur * 0.22);
  o.connect(g).connect(bus); if (far) g.connect(echo); o.start(t); o.stop(t + dur * 1.9); return o;
}
/** One eighth note of the band. `s`: 0 to 15 in two bars, `c`: the chord, `g`: how loud. */
function band(ctx, m, s, c, after, t, beat, g) {
  const lazy = s % 2 ? t + beat * 0.28 : t, low = (x) => m.root - 12 + x, k = s % 8; // every second note comes a little late: that is swing
  const bass = { 0: c[0], 3: c[0] + 7, 4: c[0] + 12, 6: c[0] + 7, 7: after[0] + (after[0] > c[0] ? -1 : 1) }[k]; if (bass !== undefined && !(k === 3 && s > 8)) { const b = bass > 14 ? bass - 12 : bass; note(ctx, hz(low(b)), lazy, beat * 1.5, 0.5 * g, 'triangle', 0.012); note(ctx, hz(low(b)), lazy, beat * 1.2, 0.3 * g, 'sine', 0.008); }
  if ([0, 3, 6, 10, 13].includes(s)) c.slice(1).forEach((x, i) => { const f = hz(m.root + x), v = (s ? 0.085 : 0.12) * g; note(ctx, f, lazy + i * 0.012, s ? beat * 1.7 : beat * 3.2, v, 'sine', 0.008, i === 3); note(ctx, f * 2, lazy + i * 0.012, beat * 0.9, v * 0.3, 'triangle', 0.004); });
  hiss(0.05, 7200, 5200, (k % 2 ? 0.22 : 0.1) * g, lazy - ctx.currentTime, bus); if (k === 2 || k === 6) hiss(0.11, 2600, 1500, 0.2 * g, lazy - ctx.currentTime, bus); if (k === 0 || s === 11) thump(ctx, lazy, 0.4 * g);
}
function thump(ctx, t, vol) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.3); }

setInterval(() => {
  const a = audio(); if (!a || a.ctx.state !== 'running') return; const { ctx } = a; if (!bus) build(a);
  const m = MOODS[now.mood] || MOODS.reef, t0 = ctx.currentTime, beat = 60 / (now.chase ? 138 : m.bpm) / 2; // twice in every beat
  muffle.frequency.setTargetAtTime(now.asleep ? 320 : 6000, t0, 0.5); bus.gain.setTargetAtTime(now.on ? 1 : 0.0001, t0, 0.6);
  if (at < t0) at = t0 + 0.05;
  while (at < t0 + 0.35) {
    const k = n % 8, chord = m.chords[Math.floor(n / 8) % m.chords.length];
    if (now.chase) { // a low, hurrying riff with a heartbeat under it
      note(ctx, hz(m.root - 12 + [0, 0, 1, 0, 0, 6, 1, 0][k]), at, beat * 0.9, 0.42, 'sawtooth', 0.01); if (k % 2 === 0) thump(ctx, at, k % 4 ? 0.7 : 1.1); if (k === 6) note(ctx, hz(m.root + 25), at, 0.5, 0.16, 'triangle', 0.01, true);
    } else {
      if (m.groove) band(ctx, m, n % 16, chord, m.chords[(Math.floor(n / 8) + 1) % m.chords.length], at, beat, m.groove);
      if (k === 0 && (m.groove || 0) < 0.7) { chord.forEach((c, i) => { note(ctx, hz(m.root + c), at, beat * 8, i ? 0.17 : 0.3, i ? 'triangle' : 'sine', beat * 1.6); if (i) note(ctx, hz(m.root + c) * 1.004, at, beat * 8, 0.1, 'triangle', beat * 2); }); }
      if (k === 4 && !m.groove) note(ctx, hz(m.root + chord[0]), at, beat * 3, 0.22, 'sine', 0.05);
      if (m.drum && k % 4 === 0) thump(ctx, at, m.drum);
      if (Math.random() < m.bell * (k % 2 ? 0.55 : 1)) { // a bell, never far from the one before
        last = Math.max(0, Math.min(m.notes.length * 2 - 1, last + Math.round((Math.random() - 0.5) * 4))); const s = m.notes[last % m.notes.length] + 12 * Math.floor(last / m.notes.length), f = hz(m.root + m.up + s - 12), v = 0.13 + Math.random() * 0.12;
        const when = m.groove && k % 2 ? at + beat * 0.28 : at; note(ctx, f, when, 1.1, v, 'sine', 0.006, true); note(ctx, f * 3, when, 0.35, v * 0.22, 'sine', 0.004, true);
      }
    }
    n++; at += beat;
  }
}, 90);
