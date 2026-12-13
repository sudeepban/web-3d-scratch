// Builds the islands of one stage. Only the server calls this; the finished world is sent to everyone.

const r2 = (n) => Math.round(n * 100) / 100;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** `size` is 1 for the first stage and grows slowly. */
export function buildWorld(type, stage, rnd) {
  const w = { type, platforms: [], bridges: [], pads: [], obstacles: [], links: [], start: null, goal: null, goalOpen: type !== 'danger' };
  const add = (x, z, r) => { w.platforms.push({ x: r2(x), z: r2(z), r: r2(r) }); return w.platforms.at(-1); };
  if (type === 'trail' || type === 'danger') {
    const n = 6 + Math.floor(stage / 2); // islands in the chain
    add(0, 0, 5);
    let side = rnd() < 0.5 ? 1 : -1, gaps = 0;
    for (let i = 1; i < n; i++) {
      const a = w.platforms.at(-1), r = i === n - 1 ? 6.5 : i === Math.floor(n / 2) ? 7.5 : 4.6 + rnd() * 1.8;
      const isGap = i === 2 || (i > 2 && gaps < 1 + stage / 3 && rnd() < 0.5); // the second crossing is always a throw
      if (isGap) gaps++;
      const space = isGap ? 5.2 + Math.min(1, stage * 0.15) : 4 + rnd() * 2.5, ang = Math.PI + side * (0.25 + rnd() * 0.65);
      side = rnd() < 0.75 ? -side : side;
      const ux = Math.sin(ang), uz = Math.cos(ang), b = add(a.x + ux * (a.r + space + r), a.z + uz * (a.r + space + r), r);
      link(w, a, b, ux, uz, isGap);
    }
    w.start = { x: w.platforms[0].x, z: w.platforms[0].z };
    w.goal = { x: w.platforms.at(-1).x, z: w.platforms.at(-1).z };
  } else {
    const big = { guard: 10.5, boss: 13, spring: 8, market: 8 }[type];
    const c = add(0, 0, big);
    if (type === 'guard') for (let i = 0; i < 3; i++) { // side islands that enemies come from
      const ang = (i / 3) * Math.PI * 2 + 0.5 + rnd() * 0.6, ux = Math.sin(ang), uz = Math.cos(ang), r = 3.6;
      link(w, c, add(ux * (big + 4 + r), uz * (big + 4 + r), r), ux, uz, false);
    }
    w.start = { x: 0, z: type === 'guard' ? 5 : 4 };
    w.goal = type === 'guard' ? { x: 0, z: 0 } : null;
  }
  // Things to bump into, well away from paths, pads and nests.
  const keep = [w.start, w.goal, ...w.pads, ...w.pads.map((p) => p.to), ...w.links.flatMap((l) => [l.a, l.b])].filter(Boolean);
  w.platforms.forEach((p, i) => {
    const want = type === 'boss' ? 5 : type === 'spring' || type === 'market' ? 3 : Math.round(p.r / 3 + rnd() * 1.2);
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
  const l = { gap, a: at(a, a.r - 0.8, 0), b: at(b, -b.r + 0.8, 0), from: w.platforms.indexOf(a), to: w.platforms.indexOf(b) };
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
/** The next point to walk to on the way from one place to another; `hop` is set where only a jump will do. */
export function wayTo(w, node, x, z, tx, tz) {
  const i = node(x, z), j = node(tx, tz);
  if (i === j || !w.links.length) return { x: tx, z: tz };
  const chain = w.type === 'trail' || w.type === 'danger';
  const l = chain ? w.links[j > i ? i : i - 1] : w.links.find((k) => k.to === (i || j));
  if (!l) return { x: tx, z: tz };
  const ahead = chain ? j > i : i === 0, enter = ahead ? l.a : l.b, exit = ahead ? l.b : l.a;
  const len = Math.hypot(exit.x - enter.x, exit.z - enter.z), along = ((x - enter.x) * (exit.x - enter.x) + (z - enter.z) * (exit.z - enter.z)) / len;
  if (along > -0.7 && Math.hypot(x - enter.x, z - enter.z) < len + 1 && !l.gap) return { x: exit.x, z: exit.z, link: l };
  if (Math.hypot(x - enter.x, z - enter.z) < 1 && l.gap) return { x: exit.x, z: exit.z, hop: true, link: l, ahead };
  return { x: enter.x, z: enter.z, link: l, ahead };
}
