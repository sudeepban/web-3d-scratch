import test from 'node:test';
import assert from 'node:assert/strict';
import { CABIN, EELS, SEA, PEARLS, BUBBLERS, GLOWS, KINDS, LAYERS, map, setSea, goodSea, reachable, lightAt, JELLIES, jellyAt, shuffled, room, space, hull, HOLE, currentAt, floorAt } from '../deep/shared/sea.js';
import { Awake } from '../deep/shared/awake.js';
import { Dive, R } from '../deep/server/dive.js';
import { mamaAt, pickTimes, riseTime, seat } from '../deep/shared/pick.js';
import { Gear, G } from '../deep/server/gear.js';
import { BAG, FIRE, MATS, SHOP, bagSize, price } from '../deep/shared/shop.js';
import { Octopus, O } from '../deep/server/octopus.js';
import { Eels, E } from '../deep/server/eels.js';
import { A, Beasts, C } from '../deep/server/beasts.js';
import { FEEL, SWIM, diver, swim } from '../deep/shared/swim.js';

const go = (s, input, secs) => { for (let t = 0; t < secs; t += SWIM.STEP) swim(s, input, SWIM.STEP); return s; };

test('The Deep: a diver reaches top speed, glides on and then stops', () => {
  const s = go(diver(80, -14), { x: 0, y: -1, kick: null }, 1);
  assert.ok(Math.abs(s.vy + FEEL.speed) < 0.01);
  const y = s.y; go(s, { x: 0, y: 0, kick: null }, 0.3); assert.ok(s.y < y - 0.5, 'glides');
  go(s, { x: 0, y: 0, kick: null }, 8); assert.ok(Math.hypot(s.vx, s.vy) < 0.05, 'stops');
});

test('The Deep: a whoosh goes further when it was held longer, and needs a short rest', () => {
  const dist = (kick) => { const s = diver(80, -14); swim(s, { x: 1, y: 0, kick }, SWIM.STEP); go(s, { x: 1, y: 0, kick: null }, 0.5); return s.x - 80; };
  assert.ok(dist(1) > dist(0) + 1); assert.ok(dist(0) > dist(null) + 1);
  const s = diver(80, -14); swim(s, { x: 1, y: 0, kick: 1 }, SWIM.STEP); const v = s.vx; swim(s, { x: 1, y: 0, kick: 1 }, SWIM.STEP); assert.ok(s.vx <= v);
});

test('The Deep: nobody gets into the rock or out of the sea, however wildly they swim', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 24; k++) {
    const s = diver(...PEARLS[k % PEARLS.length]); let a = 0;
    for (let i = 0; i < 2400; i++) {
      if (i % 30 === 0) a = rnd() * 7;
      swim(s, { x: Math.cos(a), y: Math.sin(a), kick: i % 45 === 0 ? rnd() : null }, SWIM.STEP);
      assert.ok(space(s.x, s.y) > SWIM.R - 0.15 && s.y <= SWIM.TOP && s.x > 0 && s.x < SEA.w, `at ${s.x.toFixed(2)}, ${s.y.toFixed(2)}`);
    }
  }
});

test('The Deep: a diver can swim from the submarine to every pearl and every spring', () => {
  const st = 0.25, key = (i, j) => i * 1000 + j, seen = new Set(), todo = [[(SEA.sub.x + 8) / st, -SEA.sub.y / st]];
  while (todo.length) {
    const [i, j] = todo.pop(), x = i * st, y = -j * st;
    if (seen.has(key(i, j)) || y > SWIM.TOP || space(x, y) < SWIM.R + 0.1) continue;
    seen.add(key(i, j)); todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  const near = (x, y) => { for (const k of seen) { const i = Math.floor(k / 1000), j = k % 1000; if (Math.hypot(i * st - x, -j * st - y) < 1.2) return true; } return false; };
  for (const [x, y] of PEARLS) assert.ok(space(x, y) > 0.3 && near(x, y), `pearl ${x}, ${y} (room ${space(x, y).toFixed(2)})`);
  for (const b of BUBBLERS) assert.ok(near(b.x, b.y + 2), `spring ${b.x}`);
  for (const [x, y] of GLOWS) assert.ok(space(x, y) > -0.6, `crystal ${x}, ${y} is inside the stone (${space(x, y).toFixed(2)})`);
});

test('The Deep: every kind of layer is fair: pearls on both sides, nobody stuck, and the same on every device', () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const kind of Object.keys(KINDS)) for (let i = 0; i < 6; i++) {
    const g = goodSea(kind, rnd); assert.equal(map.kind, kind, `${kind} always works out`); assert.ok(g.pearls.length >= 8);
    const all = JSON.stringify([PEARLS, GLOWS, BUBBLERS]); setSea('reef'); setSea(kind, g.seed); assert.equal(JSON.stringify([PEARLS, GLOWS, BUBBLERS]), all);
    for (let k = 0; k < 8; k++) { const s = diver(SEA.sub.x + 8 + (k % 4) * 2.1, SEA.sub.y + 2 - (k >> 2) * 2.2); assert.ok(space(s.x, s.y) > 0.5, 'room to start'); }
    const s = diver(...g.pearls[i]); let a = 0; for (let n = 0; n < 900; n++) { if (n % 30 === 0) a = rnd() * 7; swim(s, { x: Math.cos(a), y: Math.sin(a), kick: n % 45 ? null : rnd() }, SWIM.STEP); assert.ok(space(s.x, s.y) > SWIM.R - 0.2, `${kind} ${g.seed} at ${s.x.toFixed(1)}, ${s.y.toFixed(1)}`); }
  }
  setSea('reef'); assert.ok(reachable().pearls.length >= 10); for (let l = 2; l <= LAYERS; l++) assert.ok(lightAt(l) < lightAt(l - 1), 'always darker');
});

test('The Deep: staying awake gets harder, and playing well lasts about a minute', () => {
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const last = (taps) => { const all = []; for (let k = 0; k < 40; k++) { const a = new Awake(rnd); let c = 0; while (a.cover < 1 && a.t < 300) { a.step(1 / 60); c += taps / 60; if (c >= 1 && a.list.length) { c = 0; if (rnd() < 0.93) a.tap(a.list.reduce((m, b) => (b.s > m.s ? b : m)).id); } } all.push(a.t); } return all.sort((x, y) => x - y)[20]; };
  const none = last(0), child = last(1.5), good = last(3.8);
  assert.ok(none > 8 && none < 16, `doing nothing: ${none}`); assert.ok(child > 25 && child < 45, `a child: ${child}`); assert.ok(good > 48 && good < 70, `playing well: ${good}`);
});

// --- the dive itself
const team = (n, start = true) => { let seed = 11; const d = new Dive(() => (seed = (seed * 16807) % 2147483647) / 2147483647, { same: true }), p = Array.from({ length: n }, (_, i) => d.add({ name: `D${i}`, color: 0 })); if (start) d.start(); return [d, ...p]; };
const run = (d, secs, each) => { for (let t = 0; t < secs; t += 1 / 30) { each?.(); d.step(1 / 30); } };
const at = (p, x, y) => { p.x = x; p.y = y; p.vx = p.vy = 0; };
const asleep = (d, p, x = 80, y = -30) => { at(p, x, y); p.air = 0.001; run(d, 0.1); assert.equal(p.st, 'out'); };

test('The Deep: air runs out, you drop your pearl, fall asleep and sink', () => {
  const [d, a, b] = team(2); assert.notEqual(a.color, b.color);
  at(a, 90, -20); at(b, ...[SEA.sub.x + 6, SEA.sub.y]); b.fill = true; const o = d.pearls[0]; a.pearl = o.id; o.st = 1;
  run(d, R.TANK - 1); assert.equal(a.st, 'swim'); run(d, 1.2); assert.equal(a.st, 'out');
  assert.equal(a.pearl, 0); assert.equal(o.st, 0); const y = a.y; run(d, 8); assert.ok(a.y < y - 8); assert.ok(Math.abs(o.x - a.x) > 1.5, 'the pearl drifted away');
  run(d, 20); assert.ok(space(a.x, a.y) > SWIM.R - 0.2, 'lies on the floor, not in it'); assert.equal(d.phase, 'dive', 'a friend is still awake');
});

test('The Deep: sharing air wakes a friend and costs your own; after that the submarine keeps them', () => {
  const [d, a, b] = team(2); asleep(d, b); at(a, b.x + 1, b.y); a.air = 0.9; const had = a.air + b.air;
  run(d, 2, () => { a.give = b.id; a.x = b.x + 1; a.y = b.y; });
  assert.equal(b.st, 'swim'); assert.ok(b.tired); assert.ok(a.air < 0.68); assert.ok(a.air + b.air <= had + 1e-9, 'no air comes from nowhere');
  b.give = 0; a.give = 0; at(b, SEA.sub.x + 6, SEA.sub.y); run(d, 0.1); d.hatch(b); assert.equal(b.st, 'in'); d.helm(b); assert.equal(b.st, 'sub', 'the Captain'); d.hatch(a); assert.notEqual(a.st, 'in', 'too far away');
  d.hear(b, { n: b.n, x: 20, y: -20, vx: 0, vy: 0, a: 0 }); assert.equal(b.x, 20, 'can look around'); d.ev.length = 0; d.mark(b, { x: 20, y: -20 }); assert.equal(d.ev[0].k, 'mark'); d.ev.length = 0; d.mark(b, { x: 20, y: -20 }); assert.equal(d.ev.length, 0, 'it needs a rest');
});

test('The Deep: carrying a friend home; being carried does not stop the bubbles', () => {
  const [d, a, b, c] = team(3); asleep(d, b); at(a, b.x + 1, b.y); at(c, 70, -8); d.grab(a); assert.equal(a.hold, b.id);
  run(d, 1, () => { a.x += 4 / 30; }); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 2.5);
  d.hear(b, { n: b.n, c: 0.6 }); assert.equal(b.cover, 0.6); assert.equal(d.phase, 'dive');
  at(a, SEA.sub.x + 6.2, SEA.sub.y); a.a = Math.PI; run(d, 1.2); assert.equal(b.st, 'in'); assert.equal(a.hold, 0); assert.equal(d.phase, 'dive');
  asleep(d, c); at(a, c.x, c.y); d.grab(a); d.hear(c, { n: c.n, c: 1 }); run(d, 0.1); assert.equal(d.phase, 'whale', 'a covered screen ends it, carried or not'); assert.equal(d.why, c.id);
  assert.deepEqual(d.full().picks.map((q) => q[0]), [c.id]); run(d, R.WHALE + 0.1); assert.equal(d.phase, 'whale', 'first she picks up who passed out'); run(d, pickTimes(d.picks).end); assert.equal(d.phase, 'over'); d.start(); assert.deepEqual(d.picks, []); assert.equal(d.phase, 'dive'); assert.ok([a, b, c].every((p) => p.st === 'swim' && p.air === 1));
});

test('The Deep: the mama whale passes under every diver who passed out', () => {
  for (const n of [1, 2, 8]) {
    const picks = Array.from({ length: n }, (_, i) => [i + 1, 20 + i * 16, -10 - (i % 3) * 14]), { at, end } = pickTimes(picks); assert.ok(end < 33, `${end}`);
    picks.forEach(([, x, y], i) => { const m = mamaAt(picks, at[i]), [sx, sy] = seat(i); assert.ok(Math.hypot(m[0] + sx - x, m[1] + sy - y) < 0.1); });
    for (let t = 0; t < end; t += 0.02) { const a = mamaAt(picks, t), b = mamaAt(picks, t + 0.02); assert.ok(a.every(Number.isFinite)); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.6, 'she never jumps'); }
  }
  assert.equal(pickTimes([]).end, 0);
});
test('The Deep: the whale comes at once when nobody is left awake, but somebody alone may fight on', () => {
  let [d, a, b] = team(2); asleep(d, a); assert.equal(d.phase, 'dive'); b.air = 0.001; at(b, 90, -20); run(d, 0.2); assert.equal(d.phase, 'whale');
  [d, a] = team(1); asleep(d, a); run(d, 5); assert.equal(d.phase, 'dive'); d.hear(a, { n: a.n, c: 1 }); run(d, 0.1); assert.equal(d.phase, 'whale');
});

test('The Deep: the submarine has one tank for everybody, and springs help a little', () => {
  const [d, a, b] = team(2); assert.equal(d.sub, 2 * R.PER_DIVER); at(b, 80, -14);
  a.air = 0.2; a.fill = true; at(a, SEA.sub.x + 6, SEA.sub.y); const s = d.sub; run(d, 2.5); assert.ok(a.air > 0.97); assert.ok(d.sub < s - 0.75);
  d.sub = 0.1; a.air = 0.2; run(d, 2); assert.equal(d.sub, 0); assert.ok(d.ev.some((e) => e.k === 'empty')); assert.ok(a.air < 0.35);
  const w = BUBBLERS[0]; d.gear.fire[0].t = -99; at(b, w.x, w.y + 2); b.air = 0.1; run(d, 4); assert.ok(b.air > 0.2); run(d, 30, () => { a.air = 1; }); assert.ok(b.air <= R.SPRING_MAX + 0.01);
  a.air = 1; asleep(d, b); at(b, w.x, w.y + 1.5); run(d, 4); assert.equal(b.st, 'swim', 'a spring wakes you for free');
});

test('The Deep: three pearls and everybody home takes you down, with the air you saved', () => {
  const [d, a, b] = team(2); assert.equal(d.pearls.length, 3);
  for (const o of d.pearls) { at(a, o.x, o.y); run(d, 0.1); assert.equal(a.pearl, o.id); at(a, SEA.sub.x + 6, SEA.sub.y); run(d, 0.1); assert.equal(o.st, 2); }
  assert.ok(d.vote, 'the pearls are home: vote'); d.say(a, true); run(d, 0.1); assert.ok(d.vote, 'waits for the other one'); d.say(b, false); run(d, 0.1); assert.equal(d.vote, null); assert.equal(d.going, false, 'a tie: we stay'); at(b, SEA.sub.x + 9, SEA.sub.y); run(d, 1, () => { a.air = 1; }); assert.equal(d.phase, 'dive');
  at(b, 100, -10); d.call(b); assert.equal(d.vote, null, 'only at the submarine'); d.call(a); assert.ok(d.vote); d.say(b, true); run(d, 0.1); assert.ok(d.going); run(d, 0.2); assert.equal(d.phase, 'dive', 'not without your friend');
  at(b, SEA.sub.x + 6, SEA.sub.y); run(d, 0.2); assert.equal(d.phase, 'dive', 'only from inside'); d.hatch(a); d.hatch(b); run(d, 0.2); assert.equal(d.phase, 'down'); const s = d.sub; run(d, R.DOWN + 0.1);
  assert.equal(d.layer, 2); assert.equal(d.phase, 'dive'); assert.ok(a.st === 'in' && b.st === 'in', 'we arrive inside'); d.hatch(a); assert.equal(a.st, 'swim'); assert.ok(Math.abs(d.sub - s - 2 * R.MORE) < 0.1, 'one refill each comes back'); assert.ok(d.tank < R.TANK);
});

test('The Deep: ten layers, the reef first, never the same twice in a row, and the baby whale wins it', () => {
  const [d, a, b] = team(2), kinds = [];
  for (let l = 1; l < LAYERS; l++) {
    assert.equal(d.layer, l); kinds.push(d.kind); assert.equal(d.pearls.length, 3); assert.deepEqual([map.kind, map.seed], d.full().map); assert.ok(l >= KINDS[d.kind].from && l <= KINDS[d.kind].to);
    for (const o of d.pearls) o.st = 2; a.air = b.air = 1; for (const p of [a, b]) if (p.st === 'swim') { at(p, 67, -12); d.hatch(p); } run(d, 0.1); d.say(a, true); d.say(b, true); run(d, R.DOWN + 0.2);
  }
  assert.equal(kinds[0], 'reef'); assert.ok(kinds.every((k, i) => k !== kinds[i - 1]), kinds.join()); assert.equal(d.kind, 'den'); assert.equal(d.pearls.length, 0); assert.ok(d.baby && hull(d.baby.x, d.baby.y) > 20);
  d.hatch(a); d.hatch(b); at(b, SEA.sub.x + 8, SEA.sub.y); at(a, d.baby.x, d.baby.y); run(d, 0.1); assert.equal(d.baby.by, a.id); assert.equal(d.snap().y[4], a.id);
  d.baby.x = 78; d.baby.y = -12; d.baby.trail = []; at(a, 77, -12); run(d, 3, () => { a.x = Math.max(70, a.x - 5 / 30); a.air = 1; }); assert.equal(d.baby.by, a.id); assert.ok(Math.hypot(d.baby.x - a.x, d.baby.y - a.y) < 4, 'it follows');
  at(a, 67.5, -12); run(d, 2); assert.equal(d.phase, 'whale'); assert.equal(d.won, true); run(d, R.WHALE); assert.equal(d.phase, 'whale', 'she carries us up through every layer'); run(d, riseTime(10)); assert.equal(d.phase, 'over'); d.start(); assert.equal(d.won, false); assert.equal(d.kind, 'reef'); assert.equal(d.baby, null);
});

test('The Deep: hats and patterns, and changing them later', () => {
  const [d, a, b] = team(2, false); assert.deepEqual([a.hat, a.suit], [0, 0]); d.dress(a, { name: 'Ada', color: 4, hat: 3, suit: 2 }); assert.deepEqual([a.name, a.color, a.hat, a.suit], ['Ada', 4, 3, 2]);
  d.dress(b, { name: 'B', color: 5, hat: 99, suit: 'x' }); assert.deepEqual([b.hat, b.suit], [0, 0]); d.dress(b, { name: 'B', color: 4, hat: 1 }); assert.notEqual(b.color, 4, 'that colour is taken'); assert.equal(d.full().divers[0].hat, 3); assert.equal(a.skin, 1); d.dress(a, { name: 'Ada', color: 4, skin: 6 }); assert.equal(d.full().divers[0].skin, 6); d.dress(a, { name: 'Ada', color: 4, skin: 99 }); assert.equal(a.skin, 1);
});

test('The Deep: the octopus hunts, grabs, and lets go when a friend whooshes into it', () => {
  const [d, a, b] = team(2); d.layer = 4; d.octo = new Octopus(d, [[90, -20], [100, -16]]); const o = d.octo, far = (p) => Math.hypot(p.x - o.x, p.y - o.y); o.rest = 0; o.x = 92; o.y = -16; at(b, 70, -10);
  a.pearl = d.pearls[0].id; d.pearls[0].st = 1; run(d, 8, () => { if (!a.grip) at(a, 82, -15); a.air = 0.8; b.air = 1; if (a.grip) o.t = 0; }); assert.equal(a.grip, 1, 'it got Ada'); assert.equal(a.pearl, 0); assert.ok(far(a) < 2.2);
  const n = a.n, x = a.x; d.hear(a, { n, x: 70, y: -10, vx: 0, vy: 0, a: 0 }); assert.equal(a.x, x, 'held tight'); const air = a.air; run(d, 1); assert.ok(a.air < air - 2.5 / d.tank, 'air goes fast');
  const y0 = o.y; o.x = 124; o.y = -46; run(d, 0.2); o.x = 88; o.y = y0; o.t = 0; a.air = 0.8; run(d, 0.3); // it bumped into rock
  at(b, o.x + 2, o.y); d.hear(b, { n: b.n, x: o.x + 2, y: o.y, vx: 0, vy: 0, a: 0, w: 1 }); assert.equal(a.grip, 0); assert.ok(a.n > n); assert.equal(o.mode, 'flee'); assert.ok(d.ev.some((e) => e.k === 'free' && e.by === b.id));
  run(d, 2, () => { a.air = b.air = 1; }); assert.ok(far(a) > 6, 'it swims away');
});

test('The Deep: on layer 3 the octopus only shoots past, down into the deep', () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let zooms = 0;
  for (const kind of ['kelp', 'vents', 'crystal', 'wreck', 'dark']) for (let i = 0; i < 4; i++) {
    const [d, a] = team(1); d.rnd = rnd; d.layer = 3; d.order[2] = kind; d.next(); d.hatch(a); assert.ok(!d.snap().o, 'nowhere to be seen'); const saw = new Set(); let long = 0, spot = null;
    for (let k = 0; k < 4000 && !spot; k++) { const x = 5 + rnd() * (SEA.w - 10), y = -10 - rnd() * 25; if (hull(x, y) > 12 && space(x, y) > 3) spot = [x, y]; }
    run(d, 60, () => { at(a, ...spot); a.air = 1; saw.add(d.octo.mode); if (d.octo.mode === 'zoom') { long++; if (d.octo.y < -3) assert.ok(space(d.octo.x, d.octo.y) > 0.3 || d.octo.y > a.y + 10, 'in open water'); } });
    assert.ok(!saw.has('hunt') && !saw.has('grip') && !saw.has('roam'), [...saw].join()); assert.ok(long < 30 * 4 * O.PASS); if (saw.has('zoom')) zooms++; assert.equal(a.grip, 0);
  }
  assert.ok(zooms >= 10, `${zooms} of 20`);
});
test('The Deep: you can outswim the octopus, wriggle free, and the submarine and narrow tunnels are safe', () => {
  let [d, a] = team(1); d.layer = 4; d.octo = new Octopus(d, [[90, -20]]); let o = d.octo; o.rest = 0; o.x = 96; o.y = -14; at(a, 88, -14); run(d, 0.3, () => { a.air = 1; }); assert.equal(o.mode, 'hunt');
  run(d, 3.4, () => { a.air = 1; a.x -= (FEEL.speed * (o.leap?.go ? 2.4 : 0.95)) / 30; }); assert.equal(a.grip, 0, 'swim away, and whoosh when it jumps'); assert.ok(hull(a.x, a.y) < O.SAFE); run(d, 0.1); assert.equal(o.mode, 'roam', 'it gives up at the submarine');
  at(a, 84, -15); o.x = 85; o.y = -15; o.rest = 0; run(d, 1, () => { a.air = 1; }); assert.equal(a.grip, 1); for (let i = 0; i < 18; i++) d.hear(a, { n: a.n, w: 1 }); run(d, 0.1); assert.equal(a.grip, 0, 'wriggled free');
  o.x = 102; o.y = -9; o.vx = o.vy = 0; o.set('hunt'); o.prey = a.id; run(d, 12, () => { at(a, 107, -36.5); a.air = 1; }); assert.equal(a.grip, 0, 'too big for the tunnel');
});

test('The Deep: jellyfish sting a little, and monsters never break the sea', () => {
  const [d, a] = team(1); goodSea('kelp', d.rnd); assert.ok(JELLIES.length >= 3); for (const j of JELLIES) for (let t = 0; t < 60; t += 3) assert.ok(space(...jellyAt(j, t)) > 0.2, 'in the water');
  at(a, ...jellyAt(JELLIES[0], d.phaseT)); const air = a.air; run(d, 0.2); assert.ok(a.air < air - R.STING + 0.001 && a.air > air - R.STING - 0.02); assert.ok(d.ev.some((e) => e.k === 'sting'));
  d.layer = 4; for (const kind of ['wreck', 'vents', 'crystal', 'dark', 'den']) { const g = goodSea(kind, d.rnd), o = (d.octo = new Octopus(d, g.pearls)); let went = 0, px = o.x, py = o.y; run(d, 40, () => { at(a, 62, -17); a.air = 1; d.phase = 'dive'; assert.ok(space(o.x, o.y) > 0.5, `${kind} ${o.x} ${o.y}`); went += Math.hypot(o.x - px, o.y - py); px = o.x; py = o.y; }); assert.ok(went > 20, `${kind}: it moves about (${went.toFixed(1)})`); }
});

test('The Deep: you carry materials home a few at a time, and lose them when you pass out', () => {
  const [d, a, b] = team(2), g = d.gear; at(b, 69, -9); assert.equal(g.bits.length, G.METAL); const home = () => { at(a, SEA.sub.x + 6, SEA.sub.y); run(d, 0.1); };
  const take = () => { const o = g.bits[0]; at(a, o.x, o.y + 0.4); a.air = b.air = 1; run(d, 0.1); };
  take(); take(); assert.deepEqual(a.bag, ['m', 'm']); assert.equal(g.store.m, undefined, 'not home yet'); take(); take(); assert.equal(a.bag.length, BAG); assert.equal(g.bits.length, G.METAL - BAG); assert.ok(d.ev.some((e) => e.k === 'full-bag'));
  g.up.pouch = 1; take(); assert.equal(a.bag.length, BAG + 1, 'the pouch holds one more'); a.bag.pop(); g.bits.push({ x: 69, y: -9, k: 'm', vx: 0, vy: 0, wait: 99 }); g.up.pouch = 0;
  home(); assert.equal(a.bag.length, 0); assert.equal(g.store.m, BAG); take(); asleep(d, a); assert.equal(a.bag.length, 0); assert.equal(g.bits.length, G.METAL - BAG); run(d, 6, () => { b.air = 1; }); for (const o of g.bits) assert.ok(space(o.x, o.y) > 0.2);
});

test('The Deep: every kind of layer has its own material, where you can get it', () => {
  const own = { kelp: 'k', vents: 'l', crystal: 'c', dark: 'j' };
  for (const kind of ['reef', 'kelp', 'wreck', 'vents', 'crystal', 'dark']) for (let i = 0; i < 4; i++) {
    const [d] = team(1); d.rnd = Math.random; d.layer = 6; d.order[5] = kind; d.next(); const n = {}; for (const o of d.gear.bits) { n[o.k] = (n[o.k] || 0) + 1; assert.ok(d.near(o.x, o.y) && space(o.x, o.y) > 0.3, `${kind} ${o.k}`); }
    for (const p of d.here) { d.hatch(p); assert.equal(p.st, 'swim'); assert.ok(space(p.x, p.y) > 0.6 && p.y < SWIM.TOP, `${kind}: room above the hatch`); }
    assert.ok(n.m >= (kind === 'wreck' ? G.METAL + 3 : G.METAL - 1), `${kind}: ${JSON.stringify(n)}`); if (own[kind]) assert.ok(n[own[kind]] >= 4, `${kind}: ${JSON.stringify(n)}`);
  }
});

test('The Deep: the workshop, and air from a volcano with the bell', () => {
  const [d, a, b] = team(2), g = d.gear, dock = () => at(a, SEA.sub.x + 7, SEA.sub.y); at(b, 69, -9); g.store = { m: 5 };
  at(a, 90, -10); g.buy(a, 'bell'); assert.equal(g.bell, null, 'only at the submarine'); dock(); for (const k of ['nothing', 'constructor', '__proto__']) g.buy(a, k); g.buy(a, 'bell'); assert.ok(g.bell); assert.equal(g.store.m, 0); g.buy(a, 'fins'); assert.ok(!g.up.fins, 'no metal left');
  run(d, 0.1); assert.ok(g.bell.in, 'it hangs in the submarine'); d.hatch(a); assert.equal(a.st, 'in'); g.take(a); assert.equal(a.st, 'swim', 'out with it'); assert.ok(!g.bell.in); assert.equal(g.bell.by, a.id); g.take(b); assert.equal(g.bell.by, a.id);
  const v = BUBBLERS[0]; g.fire[0].st = 2; g.fire[0].t = 0; a.air = 0.3; run(d, G.FILL + 0.3, () => { at(a, v.x, v.y + 5); b.air = 1; }); assert.ok(g.bell.full); assert.ok(a.air > 0.8, 'the bubbles fill your tank too');
  const sub = (d.sub = 1); dock(); a.air = 1; run(d, 0.1); assert.ok(!g.bell.full); assert.ok(d.sub > sub + G.AIR[0] - 0.1);
  assert.equal(g.bell.uses, 2); d.sub = g.room(2) + 2; g.bell.full = true; g.bell.fill = 1; run(d, 0.1, () => { d.sub = g.room(2) + 2; }); assert.ok(g.bell.full, 'no room: it keeps the air'); g.take(a); assert.ok(g.bell.in);
  g.layer('reef', () => true, []); assert.ok(g.bell.full && g.bell.in, 'it travels along, with its air'); d.sub = 1; run(d, 0.1); assert.ok(d.sub > 2); assert.equal(g.bell.uses, 1);
  g.store = { m: 4, l: 3 }; g.buy(a, 'bell'); assert.deepEqual([g.up.bell, g.bell.uses], [2, 3], 'a bigger one is a new one');
  for (let i = 0; i < 3; i++) { d.sub = 1; g.bell.full = true; run(d, 0.1); } assert.equal(g.bell, null, 'broken after three uses'); assert.deepEqual(price('bell', g.up), { m: 5 }); g.store = { m: 5 }; g.buy(a, 'bell'); assert.deepEqual([g.up.bell, g.bell.uses], [2, 3]); at(a, SEA.sub.x + 7, SEA.sub.y); g.take(a); assert.equal(g.bell.by, a.id);
  const t = d.tank; g.store = { m: 50 }; g.buy(a, 'tank'); g.buy(a, 'tank'); assert.equal(g.up.tank, 1, 'the second one needs lava stone'); g.store.l = 3; g.buy(a, 'tank'); g.buy(a, 'tank'); assert.equal(g.up.tank, 2); assert.equal(price('tank', g.up), null); assert.ok(d.tank > t * 1.3);
  g.store = { m: 24 }; d.sub = 1; for (let i = 0; i < 4; i++) g.buy(a, 'air'); assert.equal(g.up.air, 3); assert.equal(g.store.m, 0); assert.equal(d.sub, 7); assert.equal(g.room(2), 14, 'again and again');
  g.bell.by = a.id; asleep(d, a); assert.equal(g.bell.by, 0, 'you lose the bell when you pass out'); const y = g.bell.y; run(d, 2, () => { b.air = 1; }); assert.ok(g.bell.y < y); Object.assign(d.gear.fire[0], { off: true, st: 2, t: 0 }); run(d, FIRE.ERUPT + 0.2, () => { b.air = 1; }); assert.equal(g.fire[0].st, 3, 'asleep for the rest of this layer');
  d.go('over'); d.start(); assert.deepEqual([d.gear.store, d.gear.up, d.gear.bell], [{}, {}, null], 'a new dive starts with nothing');
  for (const w of Object.values(SHOP)) for (const s of w.steps) { assert.ok(s.name && s.text); for (const m in s.cost) assert.ok(MATS[m]); }
});

test('The Deep: rope, nozzle, horn and sting-proof suits do what they say', () => {
  const [d, a, b] = team(2), g = d.gear; at(a, 96, -14); at(b, 90, -14); asleep(d, b); at(b, 90, -14); d.grab(a); assert.equal(a.hold, 0, 'too far'); g.up.rope = 1; d.grab(a); assert.equal(a.hold, b.id); assert.ok(a.rope); d.ev.length = 0; d.grab(a); assert.ok(!a.rope && d.ev.some((e) => e.k === 'snap' && e.id === a.id), 'it breaks'); assert.equal(g.up.rope, 0); assert.deepEqual(price('rope', g.up), { k: 3 }, 'build another one');
  g.up.rope = 1; at(b, 94.5, -14); d.grab(a); assert.equal(a.hold, b.id); assert.ok(!a.rope && g.up.rope, 'close by you do not need it'); d.grab(a); g.up.rope = 0;
  const w = BUBBLERS[0]; g.fire[0].t = -99; g.up.nozzle = 1; a.air = 0.2; run(d, 5, () => { at(a, w.x, w.y + 2); }); assert.ok(a.air > 0.95, 'full to the top');
  const c = team(1), e = c[0], p = c[1]; e.layer = 5; const o = (e.octo = new Octopus(e, [[90, -20]])); e.gear.up.horn = 1; e.gear.horn = true; e.gear.toot(p); assert.ok(e.gear.horn, 'nothing to scare: you keep it');
  o.rest = 0; o.x = 92; o.y = -14; at(p, 89.5, -14); run(e, 1, () => { p.air = 1; }); assert.equal(p.grip, 1); e.gear.toot(p); assert.equal(p.grip, 0); assert.equal(o.mode, 'flee'); assert.ok(!e.gear.horn); o.set('hunt'); e.gear.toot(p); assert.equal(o.mode, 'hunt', 'once on every layer');
  goodSea('kelp', d.rnd); e.octo = null; e.gear.up.suit = 1; at(p, ...jellyAt(JELLIES[0], e.phaseT)); run(e, 0.2); assert.ok(!e.ev.some((x) => x.k === 'sting'));
});

test('The Deep: rubbish messages, leaving and bad Wi-Fi do no harm', () => {
  const [d, a, b, c] = team(3);
  for (const m of [{}, { n: a.n, x: 'a', y: 1 }, { n: a.n, x: NaN, y: 0, vx: 0, vy: 0, a: 0 }, { n: a.n, x: 1e9, y: -1e9, vx: 1e9, vy: 0, a: 1e9, g: {}, h: 'x', w: 5 }, { n: -4, x: 1, y: 1, vx: 0, vy: 0, a: 0 }]) d.hear(a, m);
  assert.ok(a.x <= SEA.w && a.y >= -SEA.h); d.mark(a, {}); d.grab(a); run(d, 0.1);
  asleep(d, b); at(c, b.x, b.y); d.grab(c); c.online = false; run(d, 4); assert.equal(b.by, 0, 'the carrier lost the Wi-Fi'); assert.equal(c.st, 'away'); c.online = true; run(d, 0.1); assert.equal(c.st, 'swim');
  b.online = false; run(d, 5); assert.equal(d.phase, 'dive', 'somebody who lost the Wi-Fi asleep does not end the dive');
  d.remove(a.id); d.remove(c.id); run(d, R.AWAY + 1); assert.equal(d.players.size, 0); run(d, 1); assert.equal(d.phase, 'free', 'the sea is ready for the next divers');
});

test('The Deep: the order of the layers is a surprise, and every kind comes by', () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, second = new Set(), seventh = new Set();
  for (let i = 0; i < 200; i++) {
    const o = shuffled(rnd); assert.equal(o.length, LAYERS); assert.equal(o[0], 'reef'); assert.equal(o.at(-1), 'den'); assert.deepEqual(new Set(o), new Set(Object.keys(KINDS)));
    assert.ok(o.every((k, j) => j + 1 >= KINDS[k].from && j + 1 <= KINDS[k].to && k !== o[j - 1]), o.join()); second.add(o[1]); seventh.add(o[6]);
  }
  assert.ok(second.size >= 2 && seventh.size >= 4, [...second, '/', ...seventh].join());
});

test('The Deep: after passing out you are dizzy in the water, until you take medicine', () => {
  const [d, a, b, c] = team(3), g = d.gear, safe = () => { a.air = b.air = c.air = 1; d.sub = 4; }; at(a, 84, -14); at(c, 80, -9); asleep(d, b); at(b, 85, -14); run(d, 3, () => { a.air = 1; a.give = b.id; c.air = 1; at(b, 85, -14); }); a.give = 0; assert.equal(b.st, 'swim'); assert.ok(b.tired);
  run(d, R.DIZZY - 4, () => { safe(); at(b, 85, -14); }); assert.equal(b.st, 'swim'); run(d, 4, () => { if (b.st === 'swim') safe(); a.air = c.air = 1; }); assert.equal(b.st, 'out', 'again');
  at(a, SEA.sub.x + 6, SEA.sub.y); at(b, SEA.sub.x + 5, SEA.sub.y); run(d, 0.1); assert.equal(b.st, 'in', 'carried home'); d.hear(b, { n: b.n, x: 0, vx: 1 }); assert.equal(b.x, SEA.sub.x + CABIN[0], 'only inside');
  b.air = 0.3; run(d, 2, () => { d.sub = 4; a.air = c.air = 1; }); assert.ok(b.air <= 0.3 && b.air > 0.25, 'nobody takes air by accident'); b.fill = true; run(d, 3, () => { d.sub = 4; a.air = c.air = 1; }); assert.ok(b.air > 0.95); d.hatch(b); assert.equal(b.st, 'swim'); assert.equal(Math.round(b.dizzy), R.DIZZY); assert.ok(space(b.x, b.y) > 0.6); run(d, 1, safe); d.hatch(b); assert.equal(b.st, 'in');
  d.hatch(a); a.bag = []; g.store = { m: 2, k: 2 }; g.buy(a, 'med'); assert.equal(g.med, 1); assert.ok(b.tired); g.cure(b); assert.equal(b.tired, false); assert.equal(g.med, 0); b.tired = true; g.buy(b, 'med'); assert.equal(b.tired, false, 'whoever needs it takes it at once'); d.hatch(b); run(d, R.DIZZY + 3, () => { safe(); at(b, 90, -14); }); assert.equal(b.st, 'swim');
});

test('The Deep: anybody inside can steer the buoy, but there is only one; and inside you need a little air too', () => {
  const [d, a, b] = team(2); at(a, SEA.sub.x + 6, SEA.sub.y); at(b, SEA.sub.x - 6, SEA.sub.y); d.gear.spill(a); a.bag = ['m']; d.hatch(a); d.hatch(b); assert.deepEqual([a.st, b.st, a.bag.length, d.gear.store.m], ['in', 'in', 0, 1]);
  d.helm(a); d.helm(b); assert.deepEqual([a.st, b.st], ['sub', 'in']); d.helm(a); assert.equal(a.st, 'in'); d.helm(b); assert.equal(b.st, 'sub');
  d.sub = 0.5; a.air = b.air = 1; run(d, 10); assert.ok(d.sub === 0.5 && a.air < 0.95 && a.air > 0.5, 'slowly, from your own tank'); assert.equal(d.phase, 'dive'); d.sub = 0; run(d, 2 * R.TANK + 12, () => { if (d.phase === 'dive') d.sub = 0; }); assert.ok(['whale', 'over'].includes(d.phase), 'no air left for anybody');
  const [e, p] = team(1); p.air = 0.5; at(p, SEA.sub.x + 6, SEA.sub.y); e.hatch(p); run(e, 3); assert.equal(e.phase, 'dive', 'somebody alone can go in too'); assert.equal(p.st, 'in'); e.hatch(p); assert.equal(p.st, 'swim');
});

test('The Deep: a moray eel warns you, snaps once, and has to rest', () => {
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; let holes = 0;
  for (const kind of ['crystal', 'wreck', 'dark', 'vents', 'den']) for (let i = 0; i < 5; i++) { goodSea(kind, rnd); holes += EELS.length; for (const e of EELS) { assert.ok(hull(e.x, e.y) > 14); assert.ok(space(e.x + e.nx * 0.9, e.y + e.ny * 0.9) > 0.3, `${kind}: it looks into the water`); } }
  assert.ok(holes > 45, `${holes}`);
  const [d, a] = team(1); d.rnd = rnd; d.layer = 5; d.order[4] = 'crystal'; d.next(); d.octo = null; d.hatch(a); const e = d.eels.list[0], x = e.x + e.nx * 2, y = e.y + e.ny * 2; assert.ok(e);
  at(a, x, y); a.air = 1; run(d, E.REST); a.air = 1; a.bag = ['m']; e.st = 0; e.rest = 0; run(d, 0.3, () => at(a, x, y)); assert.equal(e.st, 1); assert.ok(a.air > 0.95, 'only a warning');
  run(d, 0.8, () => at(a, x, y)); assert.ok(a.air < 0.93); assert.equal(a.bag.length, 0); assert.ok(d.ev.some((q) => q.k === 'bite')); d.ev.length = 0; run(d, 3, () => at(a, x, y)); assert.ok(!d.ev.some((q) => q.k === 'bite'), 'it rests');
  e.st = 0; e.rest = 0; run(d, 0.3, () => at(a, x, y)); at(a, 69, -12); run(d, 1); assert.ok(!d.ev.some((q) => q.k === 'bite'), 'quick enough'); d.layer = 2; assert.equal(new Eels(d).list.length, 0);
});

test('The Deep: the octopus gets faster deeper down, and pounces', () => {
  const chase = (layer, fins) => {
    const [d, a] = team(1); d.layer = layer; d.gear.up.fins = fins; const o = (d.octo = new Octopus(d, [[100, -16]])); o.rest = 0; o.x = 96; o.y = -14; let top = 0; at(a, 88, -14);
    run(d, 4, () => { a.air = 1; if (!a.grip) at(a, 88, -14); if (o.mode === 'hunt' && !o.leap) top = Math.max(top, Math.hypot(o.vx, o.vy)); }); return { top, got: d.ev.some((e) => e.k === 'grip') };
  };
  const slow = chase(4, 0), deep = chase(9, 0), fins = chase(9, 3); assert.ok(slow.top < FEEL.speed, `${slow.top}`); assert.ok(deep.top > slow.top + 0.5 && fins.top > deep.top + 0.5, `${slow.top} ${deep.top} ${fins.top}`); assert.ok(slow.got);
  const [d, a] = team(1); d.layer = 6; const o = (d.octo = new Octopus(d, [[100, -16]])); o.rest = 0; o.x = 96; o.y = -14; let went = false, hit = false;
  run(d, 6, () => { a.air = 1; const l = o.leap; if (l?.go) went = true; if (went && !l) return; at(a, l?.go ? o.x - 4 : o.x - 7, l?.go ? o.y + 3.4 : o.y); if (a.grip) hit = true; }); assert.ok(went, 'it pounced'); assert.ok(d.ev.some((e) => e.k === 'aim'), 'and warned first'); assert.ok(!hit);
});

test('The Deep: the anglerfish holds up a false pearl, bites once, and hides somewhere else', () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const kind of ['dark', 'crystal', 'wreck', 'vents', 'kelp']) {
    const [d, a] = team(1); d.rnd = rnd; d.layer = 7; d.order[6] = kind; d.next(); d.octo = null; d.eels.list = []; d.beasts.crab = null; d.hatch(a); assert.equal(d.beasts.fish.length, A.MANY[kind], kind); const f = d.beasts.fish[0]; assert.ok(room(f.x, f.y) > 0.8); assert.equal(d.snap().af[0][0], 0);
    for (const o of d.beasts.fish) assert.ok(d.pearls.every((p) => Math.hypot(p.x - o.lx, p.y - o.ly) > 7), 'never next to a real pearl');
    const [x, y] = [f.lx, f.ly]; a.bag = ['m']; a.air = 1; run(d, 0.2, () => at(a, x, y)); assert.equal(f.st, 1, 'it wakes up'); assert.ok(a.air > 0.97); run(d, 0.8, () => at(a, x, y)); assert.ok(a.air < 0.88); assert.equal(a.bag.length, 0); assert.equal(d.ev.filter((e) => e.k === 'chomp').length, 1);
    run(d, A.AWAY + A.HIDE + 2, () => { at(a, 69, -12); a.air = 1; }); assert.equal(f.st, 0); assert.ok(f.lx !== x || d.beasts.homes.length === 0); assert.ok(room(f.x, f.y) > 0.8);
  }
  const [d] = team(1); d.layer = 3; assert.equal(new Beasts(d, [[90, -20]], () => true).fish.length, 0);
});

test('The Deep: the thief crab takes materials, and a whoosh gets them back', () => {
  let seed = 9, stolen = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const kind of ['kelp', 'vents', 'crystal', 'wreck', 'dark']) for (let i = 0; i < 3; i++) {
    const [d, a] = team(1); d.rnd = rnd; d.layer = 4; d.order[3] = kind; d.next(); d.octo = null; const c = d.beasts.crab, n = d.gear.bits.length; assert.ok(c, kind); let went = 0, px = c.x;
    run(d, 60, () => { a.air = 1; d.sub = 5; went += Math.abs(c.x - px); px = c.x; assert.ok(space(c.x, c.y) > 0.2, `${kind} ${c.x} ${c.y}`); }); assert.ok(went > 25, `${kind}: it walks (${went.toFixed(1)})`); assert.equal(d.gear.bits.length + c.bag.length, n); stolen += c.bag.length;
  }
  assert.ok(stolen >= 10, `${stolen}`);
  const [d, a] = team(1); d.layer = 3; d.next(); d.octo = null; d.hatch(a); const c = d.beasts.crab; d.gear.bits = []; c.bag = ['m', 'k']; c.rest = 0; a.bag = ['m']; a.air = 1; run(d, 0.1, () => at(a, c.x, c.y + 1)); assert.equal(a.bag.length, 0, 'it pinches'); assert.ok(a.air > 0.9); d.gear.bits = [];
  at(a, c.x, c.y + 1.2); a.loud = 0.4; run(d, 0.05); assert.ok(c.stun > 0); assert.equal(c.bag.length, 0); assert.equal(d.gear.bits.length, 2); assert.ok(d.ev.some((e) => e.k === 'crab' && e.n === 2));
});

test('The Deep: you only get air from the submarine when you ask for it', () => {
  const [d, a] = team(1); at(a, SEA.sub.x + 6, SEA.sub.y); a.air = 0.4; const had = d.sub, say = (f) => d.hear(a, { n: a.n, x: a.x, y: a.y, vx: 0, vy: 0, a: 0, ...(f && { f: 1 }) });
  say(false); run(d, 1); assert.ok(a.air < 0.4); assert.equal(d.sub, had); say(true); run(d, 0.5); assert.ok(a.air > 0.5); assert.ok(d.sub < had); say(false); const air = a.air; run(d, 0.5); assert.ok(a.air < air, 'you can stop in time');
  say(true); at(a, SEA.sub.x + 14, SEA.sub.y); const left = d.sub; run(d, 0.5); assert.equal(d.sub, left, 'too far away'); at(a, SEA.sub.x + 6, SEA.sub.y); d.hatch(a); a.fill = false; const own = a.air, s = d.sub; run(d, 2); assert.ok(a.air < own, 'inside you need air too, only less'); assert.equal(d.sub, s); a.fill = true; run(d, 1); assert.ok(a.air > own);
});

test('The Deep: a volcano falls asleep by chance, never because you caught its air', () => {
  for (const [luck, st] of [[0.9, 0], [0.1, 3]]) for (const catching of [false, true]) {
    const [d, a] = team(1), g = d.gear, f = g.fire[0], v = BUBBLERS[0]; g.bell = { x: 70, y: -8, fill: 0, full: false, uses: 3, in: false, by: catching ? a.id : 0 }; d.rnd = () => luck; d.octo = null; f.st = 1; f.t = FIRE.RUMBLE;
    run(d, FIRE.ERUPT + 0.3, () => { a.air = 1; at(a, catching ? v.x : 70, catching ? v.y + 5 : -8); }); assert.equal(!!g.bell.full, catching); assert.equal(f.st, st, `luck ${luck}, catching ${catching}`);
  }
});

test('The Deep: jelly builds the second level: a big pouch, a horn for two, suits no eel can bite', () => {
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [d, a] = team(1), g = d.gear; d.rnd = rnd; d.layer = 5; d.order[4] = 'crystal'; d.next(); d.octo = null; g.store = { m: 50, k: 9, j: 99 };
  for (const k of ['pouch', 'pouch', 'horn', 'horn', 'suit', 'suit']) g.buy(a, k); assert.equal(bagSize(g.up), 4); assert.equal(g.horn, 2); assert.equal(g.up.suit, 2); assert.equal(price('suit', g.up), null);
  d.octo = { scare: () => true, step() {}, snap: () => null }; g.toot(a); assert.equal(g.horn, 1); g.toot(a); assert.equal(g.horn, 0); g.toot(a); assert.equal(g.horn, 0); d.octo = null;
  d.hatch(a); const e = d.eels.list[0]; e.rest = 0; a.bag = ['m']; a.air = 1; let bite = null; for (let i = 0; i < 60 && !bite; i++) { run(d, 0.05, () => { a.air = 1; at(a, e.x + e.nx * 2, e.y + e.ny * 2); }); bite = d.ev.find((x) => x.k === 'bite'); }
  assert.ok(bite?.safe); assert.deepEqual(a.bag, ['m'], 'you keep what you carry');
});

test('The Deep: your own air comes along to the next layer', () => {
  const [d, a, b] = team(2); a.air = 0.4; b.air = 0; d.layer = 2; d.next(); assert.ok(Math.abs(a.air - 0.4) < 1e-9); assert.equal(b.air, 0.15, 'a little, so nobody passes out at once');
});

test('The Deep: every layer has a hole to the next one, the submarine fits through, and the current keeps divers out', () => {
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, { x: sx, y: sy, half, r } = SEA.sub;
  for (const kind of Object.keys(KINDS).filter((k) => k !== 'den')) for (let i = 0; i < 3; i++) {
    const g = goodSea(kind, rnd); assert.ok(HOLE, `${kind} has a hole`);
    for (let u = Math.min(sx, HOLE.x); u <= Math.max(sx, HOLE.x); u += 0.5) assert.ok(room(u, sy) > r * 0.8, `${kind}: the way over at ${u}`);
    for (let y = sy; y > floorAt(HOLE.x) - 4; y -= 0.5) for (const d of [-half, 0, half]) assert.ok(room(HOLE.x + d, y) > r * 0.8, `${kind}: the way down at ${y}`);
    for (const [x, y] of g.pearls) assert.ok(currentAt(x, y)[1] < 4, `${kind}: no pearl in the strong current`);
    const p = { x: HOLE.x + 1, y: HOLE.y + 2, vx: 0, vy: -3 }; for (let t = 0; t < 2; t += 1 / 30) { const [ax, ay] = currentAt(p.x, p.y); p.vx += ax / 30; p.vy += ay / 30; p.vy += (-1 - p.vy) * 0.08; p.x += p.vx / 30; p.y += p.vy / 30; }
    assert.ok(p.y > HOLE.y + 6, `${kind}: blown out`);
  }
  goodSea('den', rnd); assert.equal(HOLE, null);
});

test('The Deep: out of air inside, you pop bubbles until somebody brings air; after a dive the lobby is one tap away', () => {
  const [d, a, b] = team(2); at(a, 84, -14); d.hatch(b); b.st = 'in'; d.sub = 0; b.air = 0.01; run(d, 1, () => { a.air = 1; d.sub = 0; });
  assert.equal(b.faint, true); assert.equal(d.full().phase, 'dive'); assert.equal(d.snap().d.find((o) => o.i === b.id).ft, 1);
  d.hear(b, { n: b.n, x: 1, vx: 3, c: 0.4 }); assert.equal(b.cover, 0.4, 'the bubble game counts');
  a.st = 'in'; d.gear.store = { m: 9, k: 9, l: 9, c: 9, j: 9 }; d.gear.buy(a, 'air'); run(d, 2, () => { a.air = 1; });
  assert.equal(b.faint, false); const woke = d.ev.find((e) => e.k === 'awake' && e.id === b.id); assert.equal(woke?.by, a.id); assert.ok(b.air > 0.2);
  d.sub = 0; b.air = 0.01; b.cover = 0; run(d, 1, () => { a.air = 1; d.sub = 0; }); assert.equal(b.faint, true); d.hear(b, { n: b.n, c: 1 }); run(d, 0.1, () => { a.air = 1; }); assert.equal(d.phase, 'whale', 'the bubbles won');
  d.lobby(); assert.equal(d.phase, 'whale', 'not before the end'); d.go('over'); d.lobby(); assert.equal(d.phase, 'free'); assert.ok([a, b].every((p) => p.st === 'swim' && p.air === 1 && !p.faint)); assert.equal(map.seed, 0);
});
