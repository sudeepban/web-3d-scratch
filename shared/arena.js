// Single source of truth for the arena. The server, the client prediction and the 3D view all
// build the same layout from the Leader's settings. (The Blender script reads sizes from arena.json.)
// Units are metres, ground is y = 0, +x is screen right and +z is towards the camera.
const polar = (r, deg) => ({ x: +(r * Math.cos((deg * Math.PI) / 180)).toFixed(3), z: +(r * Math.sin((deg * Math.PI) / 180)).toFixed(3) });
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r; // free space between two round things
const room = (spot, others) => Math.min(99, ...others.map((o) => gap(spot, o)));
const around = (n, start = 0) => Array.from({ length: n }, (_, i) => start + (i * 360) / n);

/** `n` evenly spaced spots on a ring, turned to whatever angle stays clearest of `others`. */
function ring(n, radius, r, others) {
  let best = null;
  for (let k = 0; n && k < 36; k++) {
    const spots = around(n, (k * 10) / n).map((a) => ({ ...polar(radius, a), r }));
    const score = Math.min(...spots.map((s) => room(s, others)));
    if (!best || score > best.score + 1e-6) best = { score, spots };
  }
  return best || { score: 99, spots: [] };
}
/** When even spacing would block something: one at a time, each in the emptiest place left. */
function fill(n, radii, r, others) {
  const spots = [];
  while (spots.length < n) {
    let best = null;
    for (const radius of radii) for (let a = 0; a < 360; a += 5) {
      const s = { ...polar(radius, a), r }, score = room(s, [...others, ...spots]);
      if (!best || score > best.score + 1e-6) best = { score, s };
    }
    spots.push(best.s);
  }
  return { score: Math.min(99, ...spots.map((s, i) => room(s, [...others, ...spots.slice(0, i)]))), spots };
}

export function buildArena({ islands = 4, mushrooms = 4, rocks = 4 } = {}) {
  const dirs = around(islands, 45);
  const out = dirs.map((a) => ({ ...polar(9.2, a), r: 0.95, to: polar(18.3, a) }));
  const caps = ring(mushrooms, 6.2, 0.85, out).spots;
  const even = ring(rocks, 8.6, 0.75, [...out, ...caps]);
  const stones = even.score > 1.5 ? even : [even, fill(rocks, [8.6, 7.4], 0.75, [...out, ...caps])].sort((a, b) => b.score - a.score)[0];
  const solid = [...caps, ...stones.spots];
  const home = dirs.map((a) => { // land somewhere open, never on a mushroom
    const spots = [5.5, 4.6, 3.8].flatMap((r) => [0, 8, -8, 16, -16, 24, -24].map((d) => ({ ...polar(r, a + d), r: 0.62 })));
    const s = spots.find((k) => room(k, solid) > 0.35) || spots.sort((p, q) => room(q, solid) - room(p, solid))[0];
    return { ...polar(21.9, a), r: 0.95, to: { x: s.x, z: s.z }, home: true };
  });
  return {
    platforms: [{ id: 'main', x: 0, z: 0, r: 11 }, ...dirs.map((a, i) => ({ id: `islet${i}`, ...polar(19.5, a), r: 4 }))],
    pads: [...out, ...home],
    obstacles: [...caps.map((s) => ({ kind: 'mushroom', ...s, bouncy: true })), ...stones.spots.map((s) => ({ kind: 'rock', ...s, bouncy: false }))],
    geyser: { x: 0, z: 0, r: 1.3 },
  };
}
export const ARENA = buildArena();
