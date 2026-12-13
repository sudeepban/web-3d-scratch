// What the Leader can change between rounds. Server and client share the limits, so a slider can
// never ask for something the server refuses.
import { C } from './sim.js';
import { TWISTS } from './twists.js';

const x = (v) => `${v}×`, sec = (v) => `${v} s`;
export const SETTINGS = {
  crystals: { group: 'Crystals', label: 'How many crystals', normal: 1, min: 0.1, max: 10, step: 0.05, log: true, show: x },
  ventEvery: { group: 'Vent', label: 'Erupts every', normal: 20, min: 5, max: 60, step: 1, show: sec },
  ventSize: { group: 'Vent', label: 'Crystals per eruption', normal: 14, min: 10, max: 100, step: 1, show: String },
  blast: { group: 'Vent', label: 'Blast strength', normal: 1, min: 0, max: 5, step: 0.1, show: x },
  islands: { group: 'Outer islands', label: 'How many islands', normal: 4, min: 0, max: 8, step: 1, show: String },
  islandValue: { group: 'Outer islands', label: 'Crystal value on each', normal: 5, min: 5, max: 100, step: 5, show: String },
  mushrooms: { group: 'Mushrooms and rocks', label: 'Mushrooms', normal: 4, min: 0, max: 8, step: 1, show: String },
  push: { group: 'Mushrooms and rocks', label: 'Mushroom push', normal: 1, min: 0.5, max: 5, step: 0.1, show: x },
  rocks: { group: 'Mushrooms and rocks', label: 'Rocks', normal: 4, min: 0, max: 8, step: 1, show: String },
  knock: { group: 'Knocks and falls', label: 'Dropped when hit', normal: 30, min: 10, max: 100, step: 5, show: (v) => `${v}%` },
  fallWait: { group: 'Knocks and falls', label: 'Wait after falling', normal: 1.5, min: 1, max: 10, step: 0.5, show: sec },
};
export const ICONS = { Crystals: '💎', Vent: '🌋', 'Outer islands': '🏝️', 'Mushrooms and rocks': '🍄', 'Knocks and falls': '💥' };
export const SURPRISES = ['random', ...Object.keys(TWISTS), 'none'];
export const NORMAL = { ...Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.normal])), surprise: 'random' };

/** `now` with the valid parts of `wish` applied; anything odd is clamped or ignored. */
export function applySettings(now, wish) {
  const out = { ...now };
  for (const [k, s] of Object.entries(SETTINGS)) {
    const v = wish?.[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = +Math.min(s.max, Math.max(s.min, Math.round(v / s.step) * s.step)).toFixed(2);
  }
  if (SURPRISES.includes(wish?.surprise)) out.surprise = wish.surprise;
  if (typeof wish?.bird === 'boolean') out.bird = wish.bird;
  if (out.surprise === 'isles' && !out.islands) out.surprise = 'random'; // nothing to put the treasure on
  return out;
}
/** Short texts for whatever is not normal. */
export const changes = (s) => [
  ...Object.entries(SETTINGS).filter(([k, d]) => s[k] !== d.normal).map(([k, d]) => `${d.label}: ${d.show(s[k])}`),
  ...(s.surprise === 'random' ? [] : [s.surprise === 'none' ? 'No surprise' : TWISTS[s.surprise].name]),
];
/** Movement constants for this round. The server and the client's prediction must both use them. */
export const tuneFor = (twist, s) => ({ ...C, BUMPER: C.BUMPER * s.push, ...TWISTS[twist]?.tune });
