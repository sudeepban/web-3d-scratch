// What you can build in the workshop, and out of what. Everything is for the whole team and lasts until the end of the
// dive. Metal lies on every layer; the other materials each belong to one kind of layer.
/** One letter for each material. `where`: the kind of layer. Sunken ships have no material of their own, but extra metal. */
export const MATS = {
  m: { icon: '🔩', name: 'metal' },
  k: { icon: '🌿', name: 'kelp', where: 'kelp' },
  l: { icon: '🪨', name: 'lava stone', where: 'vents' },
  c: { icon: '💎', name: 'crystal', where: 'crystal' },
  j: { icon: '🧪', name: 'glowing jelly', where: 'dark' },
};
/** How many pieces one diver can carry: 2, and one more with each pouch. */
export const BAG = 2, bagSize = (up) => BAG + (up?.pouch || 0);
/** `steps`: the first time, the second time… Each needs the one before. `endless`: the last step again and again. */
export const SHOP = {
  bell: { icon: '🔔', steps: [{ name: 'Air bell', text: 'Catch the air of a volcano for the submarine. It travels with you, and breaks after 3 uses', cost: { m: 5 } }, { name: 'Bigger bell', text: 'Catches a lot more air, 3 times', cost: { m: 4, l: 3 } }] },
  tank: { icon: '🫧', steps: [{ name: 'Bigger tanks', text: 'Everybody can stay out longer', cost: { m: 4 } }, { name: 'Even bigger tanks', text: 'Everybody can stay out even longer', cost: { m: 4, l: 3 } }] },
  fins: { icon: '🦶', steps: [{ name: 'Better fins', text: 'Everybody swims faster', cost: { m: 4 } }, { name: 'Super fins', text: 'Everybody swims even faster', cost: { m: 4, k: 3 } }, { name: 'Ultra fins', text: 'Everybody swims 40 percent faster!', cost: { m: 5, k: 3, c: 3 } }] },
  lamp: { icon: '🔦', steps: [{ name: 'Strong lamps', text: 'See much further in the dark', cost: { m: 3 } }, { name: 'Brightest lamps', text: 'See even further', cost: { m: 2, c: 2, j: 2 } }] },
  air: { icon: '🛢️', endless: true, steps: [{ name: 'Oxygen tank', text: 'The submarine gets 2 refills, and can hold 2 more', cost: { m: 8 } }] },
  rope: { icon: '🪢', steps: [{ name: 'Rescue rope', text: 'Catch a sleeping friend from far away and swim home fast. It breaks after 1 rescue', cost: { k: 3 } }] },
  pouch: { icon: '👝', steps: [{ name: 'Pouch', text: 'Everybody can carry 3 things at a time', cost: { m: 3, k: 2 } }, { name: 'Big pouch', text: 'Everybody can carry 4 things at a time', cost: { m: 3, j: 2 } }] },
  med: { icon: '💊', endless: true, steps: [{ name: 'Medicine', text: 'Not dizzy any more after passing out, so you can stay in the water', cost: { m: 1, k: 1 } }] },
  nozzle: { icon: '🚿', steps: [{ name: 'Nozzle', text: 'Fill your own tank to the top in the bubbles of a volcano', cost: { m: 3, l: 2 } }] },
  horn: { icon: '📣', steps: [{ name: 'Octopus horn', text: 'Scare the octopus away, once on every layer', cost: { m: 3, k: 2 } }, { name: 'Double horn', text: 'Scare the octopus away twice on every layer', cost: { m: 3, j: 3 } }] },
  compass: { icon: '🧭', steps: [{ name: 'Pearl compass', text: 'Always shows the way to the nearest pearl', cost: { m: 3, c: 4 } }] },
  suit: { icon: '🛡️', steps: [{ name: 'Sting-proof suits', text: 'Jellyfish can\'t hurt anybody', cost: { m: 3, j: 3 } }, { name: 'Eel-proof suits', text: 'Eels can\'t hurt anybody either', cost: { m: 3, j: 4 } }] },
};
/** A bell breaks after so many uses. */
export const USES = 3;
/** Whoever knows how to build a bigger bell only needs metal for another one. */
const AGAIN = { ...SHOP.bell.steps[1], cost: SHOP.bell.steps[0].cost };
/** The step that comes next, or null when there is nothing left to build. */
export const next = (k, up) => { if (!Object.hasOwn(SHOP, k)) return null; if (k === 'bell' && !up.bell && up.big) return AGAIN; const s = SHOP[k].steps, n = up[k] || 0; return s[SHOP[k].endless ? Math.min(n, s.length - 1) : n] ?? null; };
export const price = (k, up) => next(k, up)?.cost ?? null;
export const enough = (cost, store) => !!cost && Object.entries(cost).every(([m, n]) => (store[m] || 0) >= n);
/** How much faster you swim with each pair of fins. */
export const FINS = [1, 1.09, 1.18, 1.4];
/** How far away you can take hold of a sleeping friend, without and with the rope. */
export const GRAB = [3, 7];
// A volcano: quiet, then it rumbles, then it erupts. Seconds.
export const FIRE = { QUIET: 32, RUMBLE: 3, ERUPT: 11, H: 17, W: 2 };
