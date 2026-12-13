// Everything the egg gives the flock for good: the birds that hatched, and the super powers that every later
// egg and every later bird inherits.
import { groundAt, clampTo } from '../shared/sim.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), r2 = (n) => Math.round(n * 100) / 100;

/** `level` is how strong its element was. It inherits all super powers there are. `small` ones come with the Chick parade. */
export const makeChick = (run, kind, level, small = false) => ({ kind, level, small, powers: { ...run.supers }, x: 0, y: 0, z: 0, h: 0, t: 1 + run.random(), heal: 4, kiss: 8, size: small ? 0.55 : 1 });
const HITS = { thunder: 4, ember: 3, bouncy: 3, frost: 2 }, DAMAGE = { none: 8, ember: 5, frost: 4, thunder: 4, bouncy: 5, golden: 5, mossy: 5 };
const awake = (x) => !x.gone && !x.under && !x.doze && !x.lane;

export function stepChicks(run, dt) {
  const e = run.egg, dino = run.sup('dino');
  run.chicks.forEach((c, i) => {
    const has = (k) => c.powers[k] || 0;
    c.size = (c.small ? 0.55 : 1) * (1 + 0.3 * dino);
    const foe = run.near(run.enemies.filter((x) => awake(x) && dist(x, e) < 13), c, 13)[0], a = i * 2.4 + run.time * 0.25, seat = { x: e.x + Math.sin(a) * (2.6 + (i % 3) * 0.7), z: e.z + Math.cos(a) * (2.6 + (i % 3) * 0.7) };
    const to = foe && dist(foe, c) > 2.2 + foe.r ? foe : foe ? c : seat, d = dist(c, to);
    if (d > 0.3) { const s = Math.min(d, (foe ? 7.5 : d > 6 ? 13 : 6) * dt); c.x += ((to.x - c.x) / d) * s; c.z += ((to.z - c.z) / d) * s; c.h = Math.atan2(to.x - c.x, to.z - c.z); }
    const over = !groundAt(run.world, c.x, c.z, 0.2); c.y += ((over ? 1.6 : 0) - c.y) * Math.min(1, dt * 6); // they, at least, can fly
    if (!c.small && (c.heal -= dt) <= 0) {
      c.heal = c.kind === 'mossy' ? 6 : c.kind === 'golden' ? 9 : 1e9;
      if (c.kind === 'mossy') { for (const p of run.live) p.hearts = Math.min(run.maxHearts(p), p.hearts + 1); run.emit('bloom', {}); } else if (c.kind === 'golden') { const s = clampTo(run.world, c.x, c.z, 0.5); run.dropLoot(s.x, s.z, 0); }
    }
    if (has('gold') && (c.kiss -= dt * has('gold')) <= 0) { const p = run.live.filter((q) => q.hearts < run.maxHearts(q)).sort((p, q) => p.hearts - q.hearts)[0]; c.kiss = p ? 12 : 2; if (p) { p.hearts = Math.min(run.maxHearts(p), p.hearts + 1); run.emit('kiss', { id: p.id, x: r2(c.x), z: r2(c.z) }); } }
    if ((c.t -= dt) > 0 || !foe || dist(foe, c) > 5) return;
    c.t = (c.small ? 1.5 : 1.8) / (1 + 0.5 * has('winged')); c.h = Math.atan2(foe.x - c.x, foe.z - c.z);
    run.emit('peck', { kind: c.kind, x: r2(foe.x), z: r2(foe.z) });
    const dmg = (c.small ? 3 : DAMAGE[c.kind] + 2 * c.level) * 2 ** dino * (1 + 0.5 * has('royal')), hit = run.near(run.enemies.filter(awake), foe, 6), first = (c.small ? 1 : HITS[c.kind] || 1) + 2 * has('parade');
    for (const x of hit.slice(0, first)) {
      run.hit(x, dmg, null, { sky: true, from: has('diamond') ? e : c, push: 5 + 7 * has('diamond') });
      if (c.kind === 'frost' && !x.boss) x.frozen = Math.max(x.frozen, 1.2);
      if (has('time') && !x.boss) x.stun = Math.max(x.stun, 0.5 * has('time'));
      if (has('sun')) { x.burn = 3; x.burnD = Math.max(x.burnD || 0, 2 * has('sun')); }
    }
    if (has('storm')) for (const x of hit.slice(first, first + 2 * has('storm'))) { run.emit('chain', { x: r2(foe.x), z: r2(foe.z), x2: r2(x.x), z2: r2(x.z) }); run.hit(x, dmg * 0.6, null, { sky: true }); }
    if (has('rebirth')) { run.emit('boom', { x: r2(foe.x), z: r2(foe.z), r: 2.4 }); for (const x of run.near(run.enemies.filter(awake), foe, 2.4)) run.hit(x, 3 * has('rebirth'), null, { sky: true }); }
    if (c.kind === 'frost') run.slowBoss = 2;
  });
}

export function stepSupers(run, dt) {
  const e = run.egg, every = (k, t) => { const s = run.supT; if ((s[k] = (s[k] ?? t) - dt) > 0) return false; s[k] = t; return true; };
  const sun = run.sup('sun'), storm = run.sup('storm'), gold = run.sup('gold'), up = (r) => run.enemies.filter((x) => !x.gone && !x.under && !x.doze && !x.lane && dist(x, e) < r);
  if (sun && up(7 + sun).length && every('sun', 5)) { run.emit('sun', { x: r2(e.x), z: r2(e.z), r: 7 + sun }); for (const x of up(7 + sun)) run.hit(x, 6 * sun, null, { sky: true }); }
  if (storm && up(15).length && every('storm', 3)) for (const x of run.near(up(15), e, 15).slice(0, 4 + 2 * (storm - 1))) { run.emit('bolt', { x: r2(x.x), z: r2(x.z) }); run.hit(x, 5 * storm, null, { sky: true }); }
  if (gold && every('gold', 10 / gold)) for (const p of run.live) if (dist(p.body, e) < 7) p.hearts = Math.min(run.maxHearts(p), p.hearts + 1);
}
