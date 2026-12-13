// Builds the land of one island stop. Only the server calls buildWorld; the finished world is sent to everyone.

const r2 = (n) => Math.round(n * 100) / 100;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const CHAIN = { small: [4, 5], medium: [6, 7], big: [8, 10], huge: [11, 13] };
const ROOM = { // how wide the main island is
  guard: { small: 8, medium: 10.5, big: 13, huge: 16 }, boss: { small: 12, medium: 13, big: 15, huge: 17 }, hunt: { small: 7.5, medium: 9, big: 10.5, huge: 12 }, toss: { small: 8.5, medium: 10, big: 11, huge: 13.5 },
  sunbeam: { small: 10, medium: 12, big: 14, huge: 16 }, stones: { small: 9, medium: 11, big: 13, huge: 15 },
  stampede: { small: 10, medium: 12, big: 14.5, huge: 17 }, harvest: { small: 8, medium: 10.5, big: 13, huge: 16 }, spring: { small: 6.5, medium: 8, big: 9.5, huge: 11 }, market: { small: 6.5, medium: 8, big: 9.5, huge: 11 },
};
const AROUND = { small: 1, medium: 2, big: 3, huge: 5 };

/** `size` is one of SIZES. `throws` is false for a bird all alone, who has nobody to throw to. */
export function buildWorld(type, stage, rnd, size = 'medium', throws = true) {
  const w = { type, size, platforms: [], bridges: [], pads: [], obstacles: [], links: [], start: null, goal: null, end: 0, side: [], goalOpen: type !== 'danger' };
  const add = (x, z, r) => { w.platforms.push({ x: r2(x), z: r2(z), r: r2(r) }); return w.platforms.at(-1); };
  const between = ([a, b]) => a + Math.floor(rnd() * (b - a + 1));
  const free = (x, z, r, but) => w.platforms.every((p) => p === but || Math.hypot(p.x - x, p.z - z) > p.r + r + 2.4);
  /** One more island next to `a`, reached over a bridge or, as a `gap`, by hop pad and throw. */
  const grow = (a, ang, r, gap) => {
    const space = gap ? 5.2 + Math.min(1, stage * 0.15) : 4 + rnd() * 2.5, ux = Math.sin(ang), uz = Math.cos(ang), d = a.r + space + r;
    if (!free(a.x + ux * d, a.z + uz * d, r, a)) return null;
    const b = add(a.x + ux * d, a.z + uz * d, r);
    link(w, a, b, ux, uz, gap);
    return b;
  };
  /** Islands come in every width: stepping stones, ordinary ones, and whole fields. */
  const width = () => { const k = rnd(); return k < 0.28 ? 3.5 + rnd() * 0.8 : k < 0.75 ? 4.8 + rnd() * 1.6 : k < 0.93 || stage < 3 ? 7 + rnd() * 1.5 : 9.5 + rnd() * 2; };
  const chain = (n, last) => {
    let side = rnd() < 0.5 ? 1 : -1, gaps = 0, a = w.platforms[0];
    const land = type !== 'hatch' && stage > 1 && rnd() < 0.7 ? 1 + Math.floor(rnd() * (n - 2)) : 0; // somewhere on the way: one enormous piece of land
    for (let i = 1; i < n; i++) {
      const gap = i === 2 || (i > 2 && gaps < 1 + n / 5 && rnd() < 0.4), r = i === n - 1 ? last : i === land ? 13 + rnd() * 4 : width(); // the second crossing is always a throw
      if (gap) gaps++;
      a = grow(a, Math.PI + side * (0.25 + rnd() * 0.65), r, gap) || grow(a, Math.PI + side * 0.1, r, gap) || grow(a, Math.PI, Math.min(r, 6), gap);
      side = rnd() < 0.75 ? -side : side;
    }
    w.end = w.platforms.indexOf(a); w.goal = { x: a.x, z: a.z };
    return a;
  };
  if (['trail', 'danger', 'crumble', 'heist', 'hatch'].includes(type)) {
    add(0, 0, 5);
    const n = type === 'hatch' ? between(CHAIN.small) : between(CHAIN[size]), last = chain(n, type === 'hatch' ? { small: 10, medium: 11, big: 12.5, huge: 14 }[size] : 5.6 + rnd() * 1.6);
    if (type === 'hatch') for (let i = 0; i < 3; i++) grow(last, Math.PI + (i - 1) * 1.25 + (rnd() - 0.5) * 0.3, 3.4 + rnd(), false); // where the enemies come from
    if (type === 'trail' || type === 'danger' || type === 'heist') for (let i = 1; i < n - 1; i++) if (rnd() < 0.3 && w.side.length < 2) { // a little detour with something nice on it
      const b = grow(w.platforms[i], (rnd() < 0.5 ? 1 : -1) * (1.3 + rnd() * 0.5), 3.3 + rnd() * 1.4, false); if (b) w.side.push(w.platforms.indexOf(b));
    }
    w.start = { x: 0, z: 0 };
    if (type === 'heist') { w.far = w.end; w.end = 0; w.goal = { x: 0, z: 0 }; w.start = { x: 0, z: 3 }; } // there and back again
  } else if (type === 'hop') { // a hub with islands around it, and some behind those
    const hub = add(0, 0, 5.5 + rnd() * 3), n = { small: 3, medium: 4, big: 5, huge: 6 }[size], turn = rnd() * 6.28;
    const ring = Array.from({ length: Math.min(n, 5) }, (_, i) => grow(hub, turn + (i / Math.min(n, 5)) * 6.283, Math.min(5.5, width()), throws && i === 1)).filter(Boolean);
    for (const a of ring) if (w.platforms.length < n + 2) grow(a, Math.atan2(a.x, a.z) + (rnd() - 0.5) * 0.5, Math.min(6, width()), false);
    w.start = { x: 0, z: 0 }; w.goal = { x: ring[0].x, z: ring[0].z }; w.end = w.platforms.indexOf(ring[0]);
  } else {
    const c = add(0, 0, ROOM[type][size]), n = type === 'guard' ? between([2, size === 'small' ? 3 : 4]) : ['hunt', 'sunbeam', 'stones'].includes(type) ? AROUND[size] : 0, turn = 0.5 + rnd() * 0.6;
    for (let i = 0; i < n; i++) grow(c, turn + (i / n) * 6.283, type === 'guard' ? 3.6 : Math.min(6.5, width()), false);
    w.start = { x: 0, z: type === 'guard' ? 5 : 4 };
    w.goal = type === 'guard' ? { x: 0, z: 0 } : null;
  }
  // Things to bump into, well away from paths, pads and nests.
  const keep = [w.start, w.goal, ...w.pads, ...w.pads.map((p) => p.to), ...w.links.flatMap((l) => [l.a, l.b]), ...(type === 'hop' ? w.platforms : [])].filter(Boolean);
  w.platforms.forEach((p, i) => {
    const want = type === 'boss' ? 5 : type === 'stampede' ? 2 : type === 'spring' || type === 'market' ? 3 : Math.round(p.r / 3 + rnd() * 1.2 + (p.r > 9 ? 2 : 0));
    for (let k = 0, tries = 0; k < want && tries < 60; tries++) {
      const a = rnd() * 6.283, d = (type === 'boss' ? 0.6 + rnd() * 0.25 : 0.35 + rnd() * 0.45) * p.r, kind = rnd() < 0.4 ? 'mushroom' : rnd() < 0.5 ? 'rock' : 'tree';
      const o = { kind, x: r2(p.x + Math.cos(a) * d), z: r2(p.z + Math.sin(a) * d), r: { mushroom: 0.85, rock: 0.75, tree: 0.45 }[kind], bouncy: kind === 'mushroom' };
      if (keep.some((q) => far(q, o) < o.r + 2.3) || w.obstacles.some((q) => far(q, o) < q.r + o.r + 1.8) || w.links.some((l) => onLine(l, o, i, p) < o.r + 1.5)) continue;
      w.obstacles.push(o); k++;
    }
  });
  return w;
}
/** Distance from an obstacle to the straight way across its island. */
function onLine(l, o, i, p) {
  const t = [l.a, l.b].find((e) => Math.hypot(e.x - p.x, e.z - p.z) <= p.r + 0.5);
  if (!t) return 99;
  const dx = t.x - p.x, dz = t.z - p.z, k = Math.max(0, Math.min(1, ((o.x - p.x) * dx + (o.z - p.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(o.x - p.x - dx * k, o.z - p.z - dz * k);
}
function link(w, a, b, ux, uz, gap) {
  const at = (p, d, s) => ({ x: r2(p.x + ux * d - uz * s), z: r2(p.z + uz * d + ux * s) });
  const l = { gap: !!gap, a: at(a, a.r - 0.8, 0), b: at(b, -b.r + 0.8, 0), from: w.platforms.indexOf(a), to: w.platforms.indexOf(b) };
  w.links.push(l);
  if (!gap) { const p = at(a, a.r - 0.6, 0), q = at(b, -b.r + 0.6, 0); w.bridges.push({ x1: p.x, z1: p.z, x2: q.x, z2: q.z, w: 2.6 }); return; }
  // Hop pads either side of the throwing spot; they only lift a bird without the egg.
  const s = Math.min(2.6, a.r * 0.5, b.r * 0.5), edge = (r) => Math.sqrt(Math.max(1, (r - 1.15) ** 2 - s * s));
  w.pads.push({ ...at(a, edge(a.r), s), r: 0.95, to: at(b, -b.r + 2.6, s * 0.5), link: w.links.length - 1 });
  w.pads.push({ ...at(b, -edge(b.r), -s), r: 0.95, to: at(a, a.r - 2.6, -s * 0.5), link: w.links.length - 1, home: true });
}

/** A point on the given island, away from obstacles. */
export function spotOn(w, i, rnd, from = 0.5, to = 0.9) {
  const p = w.platforms[i];
  for (let k = 0; k < 20; k++) {
    const a = rnd() * 6.283, d = p.r * (from + rnd() * (to - from)), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (w.obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.8)) return { x, z };
  }
  return { x: p.x, z: p.z };
}
const maps = new WeakMap();
/** For every pair of islands, the link to take first and how many are left. */
function mapOf(w) {
  let m = maps.get(w.links);
  if (m) return m;
  const n = w.platforms.length;
  m = Array.from({ length: n }, (_, j) => { // from everywhere to j
    const go = Array(n).fill(null); go[j] = { hops: 0 };
    for (const list = [j]; list.length;) { const i = list.shift(); for (const l of w.links) { const k = l.from === i ? l.to : l.to === i ? l.from : -1; if (k >= 0 && !go[k]) { go[k] = { link: l, ahead: l.from === k, hops: go[i].hops + 1 }; list.push(k); } } }
    return go;
  });
  maps.set(w.links, m);
  return m;
}
/** The first link on the way from island i to island j: { link, ahead, hops }. */
export const route = (w, i, j) => mapOf(w)[j]?.[i] || { hops: 0 };
/** The next point to walk to on the way from one place to another; `hop` is set where only a jump will do. */
export function wayTo(w, node, x, z, tx, tz) {
  const { link: l, ahead } = route(w, node(x, z), node(tx, tz));
  if (!l) return { x: tx, z: tz };
  const enter = ahead ? l.a : l.b, exit = ahead ? l.b : l.a;
  const len = Math.hypot(exit.x - enter.x, exit.z - enter.z), along = ((x - enter.x) * (exit.x - enter.x) + (z - enter.z) * (exit.z - enter.z)) / len;
  if (along > -0.7 && Math.hypot(x - enter.x, z - enter.z) < len + 1 && !l.gap) return { x: exit.x, z: exit.z, link: l, ahead };
  if (Math.hypot(x - enter.x, z - enter.z) < 1 && l.gap) return { x: exit.x, z: exit.z, hop: true, link: l, ahead };
  return { x: enter.x, z: enter.z, link: l, ahead };
}
