import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Run, RULES } from '../egg/server/run.js';
import { Caller } from '../egg/server/caller.js';
import { loadSave, writeSave } from '../egg/server/save.js';
import { plan, twistsOf } from '../egg/server/islands.js';
import { buildWorld, route } from '../egg/shared/world.js';
import { B, BAR, TUNE, makeBody, stepBody, groundAt, aimThrow, dashPath, barAt, throwFar, sink, nodeAt } from '../egg/shared/sim.js';
import { ROLES, PERKS, EGG_POWERS, SUPERS, HATCHLINGS, ENEMIES, AFFIXES, ISLANDS, SIZES, BIOMES, GIFTS, GOODS, LEVELS, UNLOCKS, TEN, HEARTS, EGG_HP, thing, flockPower, foeHealth, foeDamage, foeBudget } from '../egg/shared/data.js';
import { TABLES, toMarkdown } from '../egg/shared/tables.js';

const DT = 1 / 30;
const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const steps = (run, sec, each) => { for (let i = 0; i < sec / DT; i++) { run.step(DT); each?.(i); } };
/** A run with people on an island of our choosing, with no enemies unless asked for. */
function at(type, stage = 1, people = 2, feathers = 99) {
  const run = new Run({ random: rng(7), feathers }); run.helpers = 0;
  const ps = Array.from({ length: people }, (_, i) => run.add({ name: `P${i + 1}`, color: i, role: 'guardian' }));
  run.start(); run.stage = stage - 1; run.enter(type);
  run.enemies = [...run.bosses]; run.packs = []; run.loot.clear();
  run.chaseT = run.waveT = run.biomeT = run.rainT = 1e9;
  steps(run, RULES.INTRO + 0.1);
  run.events.length = 0;
  return { run, ps, e: run.egg };
}
const put = (p, x, z) => Object.assign(p.body, { x, z, y: 0, vx: 0, vy: 0, vz: 0, grounded: true, stunT: 0, launchT: 0, dashT: 0, dead: false });
const give = (run, p) => { Object.assign(run.egg, { holder: p.id, air: false, thief: 0 }); p.noCatch = p.heldT = 0; };

test('egg: worlds are sound: crossings line up, and starts, nests and pads are on solid ground', () => {
  const widths = new Set();
  for (let n = 1; n <= 40; n++) for (const type of Object.keys(ISLANDS)) for (const size of Object.keys(SIZES)) for (const stage of [1, 9, 35]) {
    const w = buildWorld(type, stage, rng(n * 131 + stage), size); for (const p of w.platforms) widths.add(Math.round(p.r));
    assert.equal(w.links.length, w.platforms.length - 1, 'all in one piece'); if (w.goal) assert.ok(w.end === 0 || route(w, 0, w.end).hops > 0); assert.ok(w.platforms.length <= 20 && w.obstacles.length <= 60 && w.pads.length <= 60, `${type} ${size}: more than the screen can draw`);
    for (const p of [w.start, w.goal, ...w.links.flatMap((l) => [l.a, l.b]), ...w.pads, ...w.pads.map((p) => p.to)].filter(Boolean)) {
      assert.ok(groundAt(w, p.x, p.z), `${type} ${n}: spot over thin air`);
      assert.ok(w.obstacles.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.r + 0.6), `${type} ${n}: something stands in the way`);
    }
    for (let i = 0; i < w.platforms.length; i++) for (let j = i + 1; j < w.platforms.length; j++) { const a = w.platforms[i], b = w.platforms[j]; assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r + 1, `${type} ${n}: islands ${i} and ${j} touch`); }
    if (type === 'trail') assert.ok(w.links.some((l) => l.gap) && w.links.some((l) => !l.gap));
    // every gap can be crossed with a throw, and every pad lands on the other side
    for (const l of w.links.filter((k) => k.gap)) { const d = Math.hypot(l.a.x - l.b.x, l.a.z - l.b.z), t = aimThrow(w, l.a.x, l.a.z, Math.atan2(l.b.x - l.a.x, l.b.z - l.a.z), 9, []); assert.ok(d < 9.2, `gap of ${d}`); assert.ok(groundAt(w, t.x, t.z)); }
    for (const p of w.pads) { const b = makeBody(p.x, p.z); for (let i = 0; i < 45; i++) stepBody(b, { x: 0, z: 0 }, DT, w, TUNE); assert.ok(b.grounded && Math.hypot(b.x - p.to.x, b.z - p.to.z) < 1.5, 'pad misses'); }
  }
  assert.ok(widths.size >= 12, 'islands come in many sizes');
});

test('egg: walking never drops a bird, and on Chick neither dashes nor mushrooms do', () => {
  const r = rng(9);
  for (const guard of [false, true]) {
    for (let n = 1; n <= 20; n++) {
    const w = buildWorld('trail', 3, rng(n)), b = makeBody(0, 0), tune = { ...TUNE, guard };
    if (!guard) w.obstacles = w.obstacles.filter((o) => !o.bouncy); // mushrooms are allowed to, on the other levels
    for (let i = 0; i < 5000; i++) { const a = r() * 6.28; if (i % 20 === 0) b.want = { x: Math.sin(a), z: Math.cos(a) }; stepBody(b, { ...b.want, dash: guard }, DT, w, tune); assert.ok(b.y > -0.5, `fell off world ${n}`); }
    }
  }
});

test('egg: pick up, carry slowly, throw to a friend, catch', () => {
  const { run, ps: [a, b], e } = at('trail');
  run.world.obstacles = [];
  put(a, e.x, e.z + 1); put(b, e.x + 3.5, e.z - 1);
  steps(run, 0.1); assert.equal(e.holder, a.id);
  const slow = run.tuneOf(a), fast = run.tuneOf(b);
  assert.ok(slow.SPEED < fast.SPEED * 0.8 && slow.carry && !fast.carry);
  a.actBuf = 0.25; a.actDir = { x: 1, z: -0.5 };
  steps(run, 1.2);
  assert.equal(e.holder, b.id); assert.equal(b.stats.catches, 1); assert.equal(a.stats.throws, 1); assert.equal(a.body.dashT, 0);
  assert.equal(e.hp, EGG_HP, 'a good pass costs nothing');
});

// --- found by the family's first evening and the playtest after it ---
test('egg: one charge hurts a loose egg once, and stops inside its red line', () => {
  for (const [type, stage] of [['ram', 6], ['crow', 6], ['baron', 7], ['stormclaw', 7]]) {
    const { run, ps: [a], e } = at('guard', stage, 1);
    run.world.obstacles = []; put(a, 0, 9); a.noCatch = 1e9; a.hearts = 1e9; Object.assign(e, { x: 0, z: 2, hp: 1000, max: 1000 });
    const foe = run.spawn(type, { x: 0, z: -3 }); Object.assign(foe, { x: 0, z: -3, y: 0 });
    let blows = 0, line = null, from = null, most = 0; const hurt = run.hurtEgg.bind(run); run.hurtEgg = (n, raw, src) => { if (n > 0) blows++; hurt(n, raw, src); };
    let worst = 0, rushing = false;
    steps(run, 20, () => {
      a.hearts = 1e9; const now = ['charge', 'swoop', 'rush'].includes(foe.st) && !foe.wind;
      if (now && !rushing) { blows = 0; from = { x: foe.x, z: foe.z }; }
      if (now) { worst = Math.max(worst, blows); most = Math.max(most, Math.hypot(foe.x - from.x, foe.z - from.z)); }
      rushing = now; for (const v of run.events) if (v.k === 'zone' && v.line) line = v.line[1];
      run.events.length = 0; if (e.y < -1) Object.assign(e, { x: 0, y: 0, z: 2, air: false });
    });
    assert.ok(worst <= 1, `${type}: ${worst} blows in one charge`); assert.ok(line && most <= line + 0.5 && most > line * 0.45, `${type}: went ${most} along a line of ${line}`);
  }
});

test('egg: an enemy that is interrupted strikes nobody without a new warning', () => {
  for (const type of ['ram', 'crow', 'cloud']) {
    const { run, ps: [a] } = at('guard', 6, 1); put(a, 0, 3); run.world.obstacles = [];
    const foe = run.spawn(type, { x: 0, z: 1 });
    for (let i = 0; i < 600 && !foe.zone; i++) { a.hearts = 9; run.step(DT); }
    assert.ok(foe.zone, type); foe.sleep = 2; run.events.length = 0; run.step(DT);
    assert.ok(run.events.some((v) => v.k === 'unzone'), `${type}: the mark stays`); assert.equal(foe.st, 'go'); assert.equal(run.zones.length, 0);
  }
});

test('egg: bosses stomp on birds that stay close, after a warning, and walking away is enough', () => {
  for (const [type, level] of [['baron', 'bird'], ['baron', 'hawk'], ['stormclaw', 'bird'], ['stormclaw', 'hawk']]) for (const flee of [false, true]) {
    const { run, ps: [a] } = at('guard', 7, 1); run.setLevel(level); run.world.obstacles = []; run.egg.noCatch = 1e9; a.noCatch = 1e9; Object.assign(run.egg, { x: 0, z: -8 });
    const foe = run.spawn(type, { x: 0, z: 0 }); Object.assign(foe, { x: 0, z: 0, y: 0, stun: 0, st: type === 'baron' ? 'go' : 'rest', t: 0.01 }); put(a, 0, foe.r + 0.7); a.hearts = 9; a.safeT = 0; run.events.length = 0;
    run.step(DT); const mark = run.zones.find((k) => !k.line); assert.ok(mark && foe.st === 'stomp', `${type} does not stomp`); assert.ok(mark.t > 0.6, 'time to leave'); assert.equal(a.hearts, 9);
    if (flee) a.input = { x: 0, z: 1 };
    steps(run, mark.t + 0.1, () => { if (!run.zones.includes(mark)) a.input = { x: 0, z: 0 }; });
    assert.equal(a.hearts, flee ? 9 : 8, `${type} ${level} ${flee}`); assert.ok(run.events.some((v) => v.k === 'boom'));
    steps(run, 0.1); assert.notEqual(foe.st, 'stomp'); assert.equal(foe.wind, false);
  }
});

test('egg: bosses only pretend on Eagle and Supreme Hawk, do not tremble then, and always warn again before the real blow', () => {
  for (const level of Object.keys(LEVELS)) for (const type of ['baron', 'stormclaw']) {
    const { run, ps: [a] } = at('guard', 7, 1); run.setLevel(level); run.world.obstacles = []; a.noCatch = 1e9; const foe = run.spawn(type, { x: 0, z: 0 }); Object.assign(run.egg, { x: 0, z: -8 });
    let fakes = 0, before = null, warned = 0, was = '';
    steps(run, 240, () => {
      a.hearts = 9; a.ghost = false; run.egg.hp = run.egg.max; foe.hp = foe.max; if (foe.carry) run.letGo(foe); if (a.body.dead || a.body.y < -0.5) put(a, 0, 5); if (foe.st === 'go') put(a, foe.x * 0.8, foe.z * 0.8);
      for (const v of run.events.splice(0)) {
        if (v.k === 'feint') { fakes++; assert.equal(before, false, 'it trembled'); warned = 0; }
        if (v.k === 'zone') warned = v.t;
      }
      if (['rush'].includes(foe.st) && was === 'aim') assert.ok(warned >= 0.6, `${type}: only ${warned} s`);
      before = foe.wind; was = foe.st;
    });
    assert.equal(fakes > 0, ['eagle', 'hawk'].includes(level), `${level} ${type}: ${fakes}`);
  }
});

test('egg: bosses never stomp on Chick', () => {
  for (const type of ['baron', 'stormclaw']) {
    const { run, ps: [a] } = at('guard', 7, 1); run.setLevel('chick'); run.world.obstacles = []; a.noCatch = 1e9; const foe = run.spawn(type, { x: 0, z: 0 });
    steps(run, 40, () => { a.hearts = 9; a.ghost = false; run.egg.hp = run.egg.max; if (foe.st === 'go' || foe.st === 'rest') put(a, foe.x, foe.z); assert.notEqual(foe.st, 'stomp'); });
  }
});

test('egg: a perfect dodge makes the next bonk three times as strong, on every level, but only at the last moment', () => {
  const go = (level, left, away = true, kind = 'ring') => {
    const { run, ps: [a] } = at('guard', 1, 1); run.setLevel(level); run.world.obstacles = []; a.noCatch = 1e9; Object.assign(run.egg, { x: 0, z: -8 }); put(a, 0, 3); a.safeT = 0; a.hearts = 9;
    const line = kind === 'line' ? [0, 10] : undefined; run.zone(0, line ? 0 : 2.5, 1.6, left, () => run.strike(0, 2.5, 1.6, {}), { line });
    if (away !== null) Object.assign(a, { actBuf: 0.2, actDir: line ? { x: away ? 1 : 0, z: away ? 0 : 1 } : { x: 0, z: away ? 1 : -0.16 } });
    steps(run, left + 0.2); return { run, a, n: run.events.filter((v) => v.k === 'dodge').length };
  };
  for (const level of Object.keys(LEVELS)) assert.equal(go(level, 0.3).n, 1, level); assert.equal(go('hawk', 0.3, true, 'line').n, 1); assert.equal(go('hawk', 0.3, false, 'line').n, 0, 'still on the line');
  assert.equal(go('hawk', 1.2).n, 0, 'far too early'); assert.equal(go('hawk', 0.3, null).n, 0, 'no dash');
  const bonk = (n) => { const { run, a } = go('bird', n ? 0.3 : 1.2), foe = run.spawn('baron', { x: 0, z: 0 }); Object.assign(foe, { x: 5, z: 0, y: 0, hp: 500, max: 500, stun: 9 }); put(a, 2.2, 0); a.body.ch = 1; Object.assign(a, { actBuf: 0.2, actDir: { x: 1, z: 0 } }); steps(run, 0.4); return [500 - foe.hp, a.sharpT]; };
  const [plain] = bonk(false), [triple, left] = bonk(true); assert.ok(plain > 0); assert.ok(Math.abs(triple - plain * 3) < 1e-6, `${plain} and ${triple}`); assert.equal(left, 0, 'used up');
  const { run, ps: [b] } = at('guard', 1, 1); run.setLevel('hawk'); run.world.obstacles = []; const rim = run.world.platforms[0].r - 0.8; b.noCatch = 1e9; put(b, 0, rim); Object.assign(b, { safeT: 0, hearts: 9, actBuf: 0.2, actDir: { x: 0, z: 1 } });
  run.zone(0, rim, 1.2, 0.2, null); steps(run, 0.4); assert.ok(!run.events.some((v) => v.k === 'dodge'), 'not over the edge');
  const tuned = (perks, left = 0.3) => { const { run, ps: [a] } = at('guard', 1, 1); run.setLevel('hawk'); run.world.obstacles = []; a.perks = perks; a.noCatch = 1e9; put(a, 0, 3); Object.assign(a, { safeT: 0, hearts: 1, actBuf: 0.2, actDir: { x: 0, z: 1 } }); const foe = run.spawn('ram', { x: 0, z: 0 }); foe.t = 9; foe.speed = 0; run.zone(0, 2.5, 1.6, left, () => {}, {}); steps(run, left + 0.12); return { run, a, foe }; };
  for (let n = 0; n <= PERKS.counter.max; n++) assert.equal(tuned({ counter: n }).run.mulOf(tuned({ counter: n }).a), 3 + n);
  assert.equal(tuned({}, 0.75).a.sharpT, 0); const easy = tuned({ nimble: 3 }, 0.75).a; assert.ok(easy.sharpT > 0 && easy.body.ch >= 1, 'earlier, and the dash is back');
  assert.equal(tuned({}).a.hearts, 1); assert.equal(tuned({ footwork: 2 }).a.hearts, 2); assert.ok(tuned({}).foe.stun < 0.5); assert.ok(tuned({ dizzy: 2 }).foe.stun > 1.5);
  const late = go('hawk', 0.3); steps(late.run, RULES.SHARP + 0.1); assert.equal(late.a.sharpT, 0, 'it does not last');
});

test('egg: nibblers and spikers only hurt after a warning', () => {
  const { run, ps: [a], e } = at('guard', 1, 1); put(a, 0, 8); a.noCatch = 1e9; Object.assign(e, { x: 0, z: 0 });
  const mouse = run.spawn('nibbler', { x: 1.2, z: 0 }); let warned = 0;
  for (let i = 0; i < 300 && e.hp === EGG_HP; i++) { run.step(DT); if (mouse.wind) warned += DT; }
  assert.ok(e.hp < EGG_HP && warned > 0.6, `warned for ${warned}`);
  mouse.gone = true; const hog = run.spawn('hedgehog', { x: 0, z: 7.6 }); a.safeT = 0; let last = a.hearts = 9;
  steps(run, 8, () => { if (a.hearts < last) assert.ok(hog.spiky, 'hurt by a spiker with its spikes down'); last = a.hearts = 9; a.safeT = 0; put(a, 0, 6); });
});

test('egg: somebody who falls asleep with the egg cannot stop the run', () => {
  const { run, ps: [a, b], e } = at('trail'); run.world.obstacles = [];
  put(a, 0, 0); give(run, a); put(b, 1.2, 0); steps(run, 2, () => { b.input = { x: 0.2, z: 0 }; put(b, 1.2, 0); }); assert.equal(e.holder, a.id, 'not straight away');
  steps(run, 2, () => { b.input = { x: 0.2, z: 0 }; put(b, 1.2, 0); }); assert.equal(e.holder, b.id);
});

test('egg: a thief that was hit leaves the egg alone for a while, and a ghost can scare it', () => {
  for (const ghost of [false, true]) {
    const { run, ps: [a], e } = at('trail', 3, 1); run.world.obstacles = [];
    const thief = run.spawn('bandit', { x: 0, z: 0 }); Object.assign(e, { thief: thief.id, holder: 0, x: 0, z: 0 }); Object.assign(thief, { carry: true, bite: 9, stun: 0 });
    put(a, -1.8, 0); a.ghost = ghost; a.noCatch = 99; a.actBuf = 0.2; a.actDir = { x: 1, z: 0 }; steps(run, 0.4); assert.equal(e.thief, 0, ghost ? 'boo' : 'bonk');
    steps(run, 2.5); assert.equal(e.thief, 0, 'stole it straight back');
  }
});

test('egg: the egg and the birds never end up inside a tree, a rock, a mushroom or on a pad', () => {
  for (let n = 1; n <= 60; n++) {
    const { run, ps: [a], e } = at('trail', 3, 1), w = run.world, r = rng(n);
    for (const o of w.obstacles) {
      a.noCatch = 99; Object.assign(e, { holder: 0, air: true, airT: 0, to: 0, from: 0, x: o.x + r() * 0.3, z: o.z, y: 0.2, vx: 0, vy: -1, vz: 0, bounces: 9 }); steps(run, 0.4);
      if (!e.air) assert.ok(w.obstacles.every((q) => Math.hypot(q.x - e.x, q.z - e.z) > q.r + 0.5), 'egg inside something');
      e.safe = { x: e.x, z: e.z }; run.place(a); assert.ok(w.obstacles.every((q) => Math.hypot(q.x - a.body.x, q.z - a.body.z) > q.r + 0.6) && w.pads.every((q) => Math.hypot(q.x - a.body.x, q.z - a.body.z) > q.r) && groundAt(w, a.body.x, a.body.z), 'bird put somewhere silly');
    }
  }
});

test('egg: the server never pushes a bird that is walking, so its own screen stays calm', () => {
  const { run, ps: [a, b] } = at('trail'); run.world.obstacles = []; a.noCatch = b.noCatch = 99; Object.assign(run.egg, { x: 0, z: 4 });
  put(a, -2, 0); put(b, 0, 0); const mine = makeBody(-2, 0); a.input = { x: 1, z: 0 };
  steps(run, 0.5, () => { stepBody(mine, { x: 1, z: 0 }, DT, run.world, run.tuneOf(a)); assert.ok(Math.abs(mine.x - a.body.x) < 1e-6 && Math.abs(mine.z - a.body.z) < 1e-6); });
  assert.ok(Math.hypot(b.body.x, b.body.z) > 0, 'the one standing still makes room');
});

test('egg: enemies on a trail nap in plain sight until somebody comes close or hits one', () => {
  const { run, ps: [a] } = at('trail', 2, 1); run.packs = [{ i: 1, list: ['nibbler', 'hedgehog'] }]; const p = run.world.platforms[1];
  put(a, 0, 0); run.step(DT); const [x] = run.enemies; assert.ok(run.enemies.length === 2 && run.enemies.every((q) => q.doze)); const was = { x: x.x, z: x.z };
  steps(run, 3, () => put(a, 0, 0)); assert.deepEqual({ x: x.x, z: x.z }, was); put(a, p.x, p.z); run.step(DT); run.step(DT); assert.ok(run.enemies.every((q) => !q.doze));
});

test('egg: somebody who joins while powers are being chosen gets cards too', () => {
  const { run } = at('trail', 2, 2); run.clear(); steps(run, RULES.CLEAR + 0.1); assert.equal(run.vote.kind, 'perk');
  const late = run.add({ name: 'Late', color: 6 }); assert.equal(run.voteInfo().offers[late.id].length, 3); run.pick(late, late.offer[2]); assert.ok(run.vote.picks.has(late.id));
});

test('egg: the holder cannot use a pad; thrown into the void, a cloud returns the egg for 10 health', () => {
  const { run, ps: [a], e } = at('trail', 1, 1), w = run.world, pad = w.pads[0];
  put(a, pad.x, pad.z); give(run, a); steps(run, 0.5);
  assert.ok(Math.hypot(a.body.x - pad.x, a.body.z - pad.z) < 0.5, 'too heavy to hop');
  const home = { ...e.safe };
  Object.assign(e, { holder: 0, air: true, airT: 0, to: 0, x: 60, z: 60, y: 1, vx: 0, vy: 0, vz: 0, bounces: 9 });
  steps(run, 2.5);
  assert.ok(Math.hypot(e.x - home.x, e.z - home.z) < 3 && e.hp < EGG_HP && e.hp >= EGG_HP - 12);
});

test('egg: a bird with no hearts becomes a ghost, and comes back near the egg', () => {
  const { run, ps: [a, b], e } = at('trail');
  put(b, 0, 0); give(run, b); put(a, 1.5, 0); a.safeT = 0; a.hearts = 1;
  run.hurtBird(a, { ux: 0, uz: 0, push: 0 });
  assert.ok(a.ghost && e.holder === b.id);
  put(a, 1.5, 0); steps(run, RULES.REVIVE + 0.2, () => { a.noCatch = 1; });
  assert.ok(!a.ghost && a.hearts >= 2); assert.equal(b.stats.revives, 1);
});

test('egg: every enemy can hurt, and can be beaten by dashing or by its own weakness', () => {
  for (const type of Object.keys(ENEMIES)) {
    const { run, ps: [a], e } = at('guard', 6, 1); run.helpers = 0;
    put(a, 0, 9); give(run, a); a.hearts = 99; run.egg.hp = run.egg.max = 1000;
    const foe = run.spawn(type, { x: 0, z: 3 });
    steps(run, 14, () => { a.hearts = 99; a.ghost = false; });
    assert.ok(e.hp < 1000 || a.safeT > 0 || type === 'bandit', `${type} never did anything`);
    if (foe.gone) continue;
    run.letGo(foe); Object.assign(foe, { spiky: false, under: false, y: 0, hopT: 0 });
    for (let i = 0; i < 40 && !foe.gone; i++) run.hit(foe, 2, a, {});
    assert.ok(foe.gone, `${type} cannot be beaten`);
  }
});

test('egg: a bandit steals the egg, and one hit makes it drop it', () => {
  const { run, ps: [a], e } = at('trail', 3, 1);
  put(a, 3, 0); Object.assign(e, { x: -2, z: 0, air: false, holder: 0 });
  const thief = run.spawn('bandit', { x: -2.5, z: 0 });
  a.noCatch = 99; steps(run, 1.5);
  assert.equal(e.thief, thief.id); assert.ok(run.events.some((v) => v.k === 'steal'));
  run.hit(thief, 1, a, {}); steps(run, 0.1);
  assert.equal(e.thief, 0); assert.ok(!thief.carry);
});

test('egg: hits knock enemies off the edge, and a spiky hedgehog hurts whoever dashes into it', () => {
  const { run, ps: [a] } = at('trail', 2, 1), r = run.world.platforms[0].r;
  const mouse = run.spawn('nibbler', { x: r - 0.6, z: 0 }); mouse.hp = 99;
  run.hit(mouse, 1, a, { ux: 1, uz: 0, push: 14 }); steps(run, 0.5);
  assert.ok(mouse.gone && run.events.some((v) => v.k === 'ko' && v.edge));
  const hog = run.spawn('hedgehog', { x: 1.6, z: 0 }); Object.assign(hog, { spiky: true, st: 'spike', t: 5, stun: 0 });
  put(a, 0, 0); a.noCatch = 9; a.safeT = 0; a.hearts = 5; a.actBuf = 0.2; a.actDir = { x: 1, z: 0 }; steps(run, 0.3);
  assert.equal(a.hearts, 4); assert.ok(hog.hp > hog.max - 0.1);
});

test('egg: all six skills do what they say', () => {
  const use = (role, setup) => { const t = at('trail', 2, 2), [a] = t.ps; a.role = role; put(a, 0, 0); put(t.ps[1], 1.5, 1); a.noCatch = t.ps[1].noCatch = 99; t.foe = t.run.spawn('ram', { x: 2, z: 0 }); t.foe.hp = t.foe.max = 50; setup?.(t); a.skillBuf = 0.2; t.run.step(DT); assert.ok(a.skillCd > 5, role); return t; };
  let t = use('guardian'); const b = t.ps[1]; b.safeT = 0; assert.equal(t.run.hurtBird(b, {}), false); const hp = t.e.hp; Object.assign(t.e, { x: 0, z: 1 }); t.run.hurtEgg(5); assert.equal(t.e.hp, hp);
  t = use('mender', (k) => { k.e.hp = 50; k.ps[1].hearts = 2; }); assert.equal(t.e.hp, 58); assert.equal(t.ps[1].hearts, 3);
  t = use('stomper'); assert.ok(t.foe.hp <= 46);
  t = use('scout'); assert.ok(t.run.tuneOf(t.ps[1]).SPEED > 9);
  t = use('singer'); assert.ok(t.foe.sleep > 3);
  t = use('catcher', (k) => { Object.assign(k.e, { x: -3, z: 2, holder: 0, air: false }); }); t.ps[0].noCatch = 0; t.foe.gone = true; steps(t.run, 1.5); assert.equal(t.e.holder, t.ps[0].id);
});

test('egg: egg powers work', () => {
  const foeNear = (t, d = 2) => { const f = t.run.spawn('ram', { x: t.e.x + d, z: t.e.z }); f.hp = f.max = 60; f.stun = 99; return f; };
  let t = at('trail', 2, 1), f;
  put(t.ps[0], -3, 0); t.ps[0].noCatch = 99;
  t.run.takeEgg('ember'); f = foeNear(t); steps(t.run, 2); assert.ok(f.hp < 60, 'ember burns');
  t.ps[0].noCatch = 0; give(t.run, t.ps[0]); f.gone = true; const hearts = t.ps[0].hearts; t.ps[0].safeT = 0; steps(t.run, 7.5); assert.equal(t.ps[0].hearts, hearts - 1, 'too hot to hold');
  t = at('trail', 2, 1); t.run.takeEgg('frost'); f = foeNear(t); t.run.eggAura(DT); assert.ok(f.slow > 0.3);
  t = at('trail', 2, 2); t.run.takeEgg('thunder'); f = foeNear(t); t.run.caught(t.ps[0]); assert.ok(f.hp < 60);
  t = at('trail', 2, 1); t.run.takeEgg('shell'); assert.equal(t.e.max, EGG_HP + 40); t.run.takeEgg('mirror'); t.run.hurtEgg(9); assert.equal(t.e.hp, EGG_HP + 40); t.run.hurtEgg(9); assert.ok(t.e.hp < EGG_HP + 40);
  t = at('trail', 2, 1); t.run.takeEgg('spiky'); f = foeNear(t); t.run.hurtEgg(1, false, f); assert.ok(f.hp < 60);
  t = at('trail', 2, 1); t.run.takeEgg('loud'); f = foeNear(t); steps(t.run, 8.5); assert.ok(f.hp < 60);
  t = at('trail', 2, 1); t.run.takeEgg('cuddle'); t.ps[0].hearts = 2; put(t.ps[0], t.e.x, t.e.z); steps(t.run, 7); assert.ok(t.ps[0].hearts > 2);
  t = at('trail', 2, 1); t.run.takeEgg('mossy'); t.e.hp = 50; steps(t.run, 4); assert.ok(t.e.hp > 51);
  t = at('trail', 2, 1); t.run.takeEgg('bouncy'); t.run.lostEgg(); assert.equal(t.e.hp, EGG_HP, 'falling does not hurt a bouncy egg');
  const seeds = (type) => { let n = 0; f = t.run.spawn(type, { x: 0, z: 0 }); for (let i = 0; i < 3000; i++) n += t.run.worth(f); return n / 3000; }, plain = seeds('ram'); assert.ok(plain > 1 && plain < ENEMIES.ram.cost / 2 && seeds('nibbler') < 0.6, 'seeds are precious');
  t.run.takeEgg('golden'); assert.ok(Math.abs(seeds('ram') / plain - 2) < 0.15);
});

test('egg: the strongest element decides what hatches, and the newest wins a tie', () => {
  const { run } = at('trail');
  assert.equal(run.element(), 'none'); run.takeEgg('shell'); assert.equal(run.element(), 'none');
  run.takeEgg('frost'); run.takeEgg('ember'); assert.equal(run.element(), 'ember'); run.takeEgg('frost'); assert.equal(run.element(), 'frost');
  for (const [k, p] of Object.entries(EGG_POWERS)) assert.equal(!!p.element, k in HATCHLINGS, k);
});

test('egg: on every tenth island the egg hatches in the great nest, lays a new one, and the flock votes for a super power', () => {
  for (const kind of Object.keys(HATCHLINGS)) {
    const { run, ps: [a, b], e } = at('hatch', TEN, 2); run.takeEgg('shell'); run.takeEgg('cuddle');
    if (kind !== 'none') run.takeEgg(kind);
    const goal = run.world.goal, max = e.max; steps(run, 1); assert.equal(run.have, 0, 'not before it is in the nest');
    put(a, goal.x, goal.z); give(run, a); steps(run, run.need / 2, () => { run.waveT = 1e9; run.enemies = []; a.hearts = 99; }); assert.ok(run.nested && run.have > 1); const half = run.have;
    put(a, goal.x + 6, goal.z); give(run, a); run.enemies = []; run.waveT = 1e9; steps(run, 1); assert.ok(run.have < half + 0.2, 'out of the nest it stops'); put(a, goal.x, goal.z);
    for (let i = 0; i < 3000 && run.phase === 'play'; i++) { run.waveT = 1e9; run.enemies = []; run.step(DT); }
    assert.equal(run.phase, 'clear'); assert.equal(run.chicks.length, 1); assert.equal(run.chicks[0].kind, kind); assert.ok(e.max > max && e.hp === e.max, 'a fresh, stronger egg');
    assert.equal(run.element(), 'none', 'the chick took the element along'); assert.equal(run.ep('shell') + run.ep('cuddle'), 2, 'the rest stays');
    steps(run, RULES.LAID + 0.1); assert.equal(run.vote.kind, 'super'); const pick = run.vote.options[0]; run.pick(a, pick); run.pick(b, pick); steps(run, 2);
    assert.equal(run.sup(pick), 1); assert.equal(run.vote.kind, 'perk'); run.pick(a, a.offer[0]); run.pick(b, b.offer[0]); steps(run, 1.2);
    assert.equal(run.stage, TEN + 1); assert.notEqual(run.twists[0], '', 'a new world'); assert.equal(run.chicks.length >= 1, true); assert.equal(run.sup(pick), 1);
  }
});

test('egg: every bird hatched later inherits all super powers voted before it, and they all do something', () => {
  const t = at('guard', 12, 1), { run } = t; run.family(); assert.deepEqual(run.chicks[0].powers, {}); run.takeSuper('sun'); run.family(); run.takeSuper('storm'); run.family();
  assert.deepEqual(run.chicks.map((c) => c.powers), [{}, { sun: 1 }, { sun: 1, storm: 1 }]);
  const damage = (k, chick, n = 1) => { // what a flock that does nothing itself gets done in six seconds
    const { run: r, ps: [a], e } = at('guard', 12, 1); a.hearts = 99; put(a, 0, 9); a.noCatch = 99; if (chick) r.family(); if (k) r.takeSuper(k); if (chick) r.chicks = r.chicks.slice(0, 1).concat(); if (k && chick) r.chicks[0].powers = { [k]: 1 };
    const foes = Array.from({ length: 5 }, (_, i) => Object.assign(r.spawn('ram', { x: 2 + i * 0.6, z: 1 }), { hp: 1e6, max: 1e6, stun: 99 })); e.hp = e.max = 1e6;
    if (r.chicks[0]) Object.assign(r.chicks[0], { x: 1, z: 1, t: 0 }); steps(r, 6 * n, () => foes.forEach((f) => { f.stun = 99; }));
    return foes.reduce((x, f) => x + 1e6 - f.hp, 0);
  };
  const plain = damage(null, true); assert.ok(plain > 0, 'a hatched bird fights'); assert.equal(damage(null, false), 0);
  for (const k of ['sun', 'storm', 'rebirth', 'dino', 'winged', 'parade', 'royal']) assert.ok(damage(k, true) > plain * 1.15, `a bird with ${k} is not stronger`);
  for (const k of ['sun', 'storm', 'parade']) assert.ok(damage(k, false) > 0, `${k} egg does nothing`);
});

test('egg: the other super powers work', () => {
  let t = at('guard', 12, 1); t.run.takeSuper('rebirth'); put(t.ps[0], 0, 9); t.run.hurtEgg(1e5, true); t.run.step(DT); assert.equal(t.run.phase, 'play'); assert.ok(t.e.hp >= t.e.max / 2 - 1); t.run.hurtEgg(1e5, true); t.run.step(DT); assert.equal(t.run.phase, 'over', 'only once per island');
  t = at('guard', 12, 1); const hurt = () => { t.e.hp = t.e.max = 1000; t.run.hurtEgg(10); return 1000 - t.e.hp; }, before = hurt(); t.run.takeSuper('diamond'); assert.ok(Math.abs(hurt() / before - 0.7) < 0.01);
  t = at('guard', 12, 1); const [a] = t.ps, max = t.run.maxHearts(a); t.run.takeSuper('gold'); assert.equal(t.run.maxHearts(a), max + 3);
  give(t.run, a); const slow = t.run.tuneOf(a).SPEED; t.run.takeSuper('winged'); assert.ok(t.run.tuneOf(a).SPEED > slow * 1.3); const hp = t.e.hp; t.run.lostEgg(); assert.equal(t.e.hp, hp);
  const pace = t.run.spawn('ram', { x: 0, z: 3 }).pace; t.run.takeSuper('time'); assert.ok(t.run.spawn('ram', { x: 0, z: 3 }).pace < pace);
});

test('egg: nobody chooses the way, but every ten islands are mostly travelling and defending, with a boss, one quiet island and a hatching at the end', () => {
  const seen = new Set();
  for (let n = 1; n <= 300; n++) for (const age of [0, 1, 2, 7]) {
    const p = plan(age, rng(n * 977 + age)).map((k) => k.type); assert.equal(p.length, TEN); assert.equal(p[9], 'hatch');
    const count = (...ks) => p.filter((k) => ks.includes(k)).length;
    for (const k of ['trail', 'crumble', 'danger']) assert.equal(count(k), 1, k); assert.equal(count('hop', 'heist'), 1); assert.ok(count('guard') >= 1 && count('guard') <= 2); assert.ok(age || count('sunbeam', 'stones') === 1, 'something new early on'); assert.equal(count('spring', 'market'), 1); assert.ok(count('boss') === 1 || (age > 1 && count('boss') === 2));
    p.forEach((k, i) => { seen.add(k); assert.ok(ISLANDS[k].from <= age * TEN + i + 1, `${k} too early`); assert.ok(k !== p[i - 1], `${k} twice in a row`); assert.ok(!(ISLANDS[k].rest && (i === 0 || ISLANDS[p[i - 1]]?.rest))); });
    if (age === 0) assert.equal(p[0], 'trail');
  }
  assert.equal(seen.size, Object.keys(ISLANDS).length);
});

test('egg: it gets harder all the time, and a lot harder after every ten; the worlds go round for ever', () => {
  for (let n = 2; n <= 150; n++) for (const f of [foeHealth, foeDamage, foeBudget]) assert.ok(f(n) > f(n - 1), `${n} is easier than ${n - 1}`);
  for (let a = 1; a < 15; a++) { const n = a * TEN + 1; assert.ok(foeHealth(n) / foeHealth(n - 1) > 1.8 * (foeHealth(n - 1) / foeHealth(n - 2)), `no jump at ${n}`); assert.ok(foeHealth(n) / flockPower(n) > foeHealth(n - 1) / flockPower(n - 1)); }
  assert.deepEqual(twistsOf(5), ['']); for (let n = 11; n < 400; n += 10) { const t = twistsOf(n); assert.ok(t.every((k) => BIOMES.some((b) => b.twist === k && k))); assert.equal(new Set(t).size, n > 60 ? 2 : 1, `${n}: ${t}`); }
});

test('egg: every kind of island can be finished, the way it says', () => {
  const play = (type, stage, each, people = 2, sec = 60) => { const t = at(type, stage, people); for (const p of t.ps) p.hearts = 99; for (let i = 0; i < sec / DT && t.run.phase === 'play'; i++) { t.e.hp = t.e.max; for (const p of t.ps) { p.hearts = 99; p.safeT = 1; } each(t, i); t.run.step(DT); } assert.equal(t.run.phase, 'clear', `${type} never ended: ${t.run.have} of ${t.run.need}`); return t; };
  play('hunt', 5, ({ run }) => { run.waveT = Math.min(run.waveT, 1); for (const x of run.enemies) if (!x.gone) run.beat(x, run.all[0]); });
  play('toss', 5, ({ run, ps: [a, b], e }, i) => { run.world.obstacles = []; put(a, -3, 0); put(b, 3, 0); if (i === 0) give(run, a); const p = run.players.get(e.holder); if (p && i % 20 === 0) { p.actBuf = 0.2; p.actDir = { x: p === a ? 1 : -1, z: 0 }; } });
  play('sunbeam', 5, ({ run, ps: [a] }) => { const s = run.spots[0]; put(a, s.x, s.z); give(run, a); });
  play('stones', 5, ({ run, ps: [a, b] }) => { const s = run.spots.filter((q) => !q.on); if (s[0]) put(a, s[0].x, s[0].z); if (s[1]) put(b, s[1].x, s[1].z); });
  play('heist', 5, ({ run, ps: [a] }, i) => { if (i > 5) { put(a, 0, 0); give(run, a); } });
  const gang = new Run({ random: rng(5), first: '5:heist' }); gang.helpers = 0; const bird = gang.add({ name: 'A' }); gang.start(); gang.packs = gang.packs.slice(-1); gang.chaseT = 1e9; steps(gang, RULES.INTRO + 3);
  const big = gang.enemies.find((x) => x.id === gang.egg.thief); assert.ok(big?.doze && dist(gang.egg, gang.world.goal) > 10 && !gang.got, 'they sleep on it'); assert.ok(dist(bird.body, gang.world.start) < 5, 'birds start at the other end');
  gang.hit(big, 1, bird, {}); steps(gang, 0.1); assert.ok(!gang.egg.thief && gang.enemies.every((x) => !x.doze), 'one hit wakes them all, and the egg is free');
  play('hop', 5, ({ run, ps: [a] }) => { put(a, run.world.goal.x, run.world.goal.z); give(run, a); });
  for (const [k, n] of [['harvest', 5], ['stampede', 6]]) play(k, n, ({ run }) => { if (run.waveT > 99) run.waveT = run.rainT = 1; run.egg.hp = run.egg.max; });
  const { run } = play('crumble', 5, ({ run: r, ps: [a] }) => { if (r.falls.some((f) => f.done)) { put(a, r.world.goal.x, r.world.goal.z); give(r, a); } else { const p = r.world.platforms[1]; put(a, p.x, p.z); give(r, a); } });
  assert.ok(run.world.platforms[0].gone && !run.world.platforms.at(-1).gone);
  const t = at('boss', 7, 1); t.run.boss.y = 0; t.run.hit(t.run.boss, 1e6, t.ps[0], {}); t.run.step(DT); assert.equal(t.run.phase, 'clear');
});

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
test('egg: the longer the bar, the further a dash and a throw go, and the harder the dash; it is ready again just as soon', () => {
  assert.equal(barAt(0), 0); assert.equal(barAt(1), 1); assert.ok(barAt(0.5) < 0.4, 'slow at first'); assert.ok(barAt(0, 0.45) === 0.45 && barAt(1, 0.45) === 1);
  const flat = { platforms: [{ x: 0, z: 0, r: 60 }], bridges: [], pads: [], obstacles: [], links: [] }, dash = (pow) => { const b = makeBody(0, 0); let t = 0; stepBody(b, { x: 0, z: 1, dash: true, pow }, DT, flat); assert.equal(b.ch, 0); while (b.ch < 0.999) { stepBody(b, { x: 0, z: 0 }, DT, flat); t++; } return [b.z, t]; };
  let last = [0, 0]; for (const pow of [0, 0.25, 0.5, 0.75, 1]) { const d = dash(pow); assert.ok(d[0] > last[0] * 1.15 + 0.2, `${pow}: ${d[0]} m`); if (last[1]) assert.equal(d[1], last[1], 'same recharge'); last = d; }
  const hit = (pow, perks = {}) => { const { run, ps: [a] } = at('guard', 1, 1); run.world.obstacles = []; a.perks = perks; a.noCatch = 9; put(a, 0, 6); const f = Object.assign(run.spawn('ram', { x: 1.8, z: 6 }), { hp: 1e6, max: 1e6, stun: 9 }); Object.assign(a, { actBuf: 0.2, actPow: pow, actDir: { x: 1, z: 0 } }); steps(run, 0.5); return 1e6 - f.hp; };
  assert.ok(hit(0) < hit(0.5) && hit(0.5) < hit(1)); assert.ok(Math.abs(hit(0) * 3 - hit(1)) < 1e-6); assert.ok(Math.abs(hit(0.9, { golden: 2 }) / hit(0.9) - 2) < 1e-6); assert.equal(hit(0.5, { golden: 2 }), hit(0.5)); assert.ok(hit(0.9, { rocket: 1 }) > hit(0.9) + 5);
  const thrown = (pow) => { const { run, ps: [a], e } = at('boss', 1, 1); run.enemies = []; run.world.obstacles = []; put(a, 0, 10); give(run, a); Object.assign(a, { actBuf: 0.2, actPow: pow, actDir: { x: 0, z: -1 } }); a.input = { x: 0, z: 0 }; steps(run, 0.1); a.noCatch = 9; steps(run, 1.4); return 10 - e.z; };
  assert.ok(thrown(0.1) < thrown(0.5) - 2 && thrown(0.5) < thrown(1) - 2); assert.ok(Math.abs(thrown(0.7) - throwFar(9, 0.7)) < 1.2);
  const { run, ps: [a, b], e } = at('boss', 1, 2); run.enemies = []; run.world.obstacles = []; put(a, 0, 9); put(b, 0.8, 3); give(run, a); Object.assign(a, { actBuf: 0.2, actPow: 0.5, actDir: { x: 0, z: -1 } }); steps(run, 1.2); assert.equal(e.holder, b.id, 'about right is good enough to reach a friend');
});

test('egg: the arrows end where the dash really ends, also at trees and over the edge', () => {
  const land = (o = []) => ({ platforms: [{ x: 0, z: 0, r: 12 }, { x: 0, z: 22.6, r: 8 }], bridges: [], pads: [], obstacles: o, links: [] });
  const check = (w, from, go, fall) => { const b = makeBody(...from), see = dashPath(b, go, w); assert.equal(b.dashT, 0, 'only looking'); assert.equal(see.fall, fall); stepBody(b, { ...go, dash: true }, DT, w); for (let i = 0; i < 60 && b.y > -0.8; i++) stepBody(b, { x: 0, z: 0 }, DT, w); assert.ok(Math.hypot(see.x - b.x, see.z - b.z) < 0.9, `${see.x},${see.z} and ${b.x},${b.z}`); return see; };
  const short = check(land(), [0, 0], { x: 0, z: 1, pow: 0 }, false), long = check(land(), [0, 0], { x: 0, z: 1, pow: 1 }, false); assert.ok(long.z > short.z + 3 && long.pts.length > short.pts.length);
  assert.ok(check(land([{ x: 0, z: 3, r: 0.8 }]), [0, 0], { x: 0, z: 1, pow: 1 }, false).z < 2); check(land(), [10.5, 0], { x: 1, z: 0, pow: 0.8 }, true); check(land(), [0, 11], { x: 0, z: 1, pow: 1 }, false);
});

test('egg: waiting at the end of the bar makes you dizzy, and costs neither the dash nor the egg', () => {
  const { run, ps: [a, b], e } = at('guard', 1, 2); put(a, 0, 6); a.noCatch = 9; run.events.length = 0; a.oops = true; run.step(DT);
  assert.ok(a.body.stunT > B.OOPS * 0.9); assert.equal(a.body.ch, 1); assert.ok(run.events.some((v) => v.k === 'oops')); steps(run, B.OOPS + 0.1); assert.equal(a.body.stunT, 0);
  put(b, 3, 6); give(run, b); b.oops = true; steps(run, 0.1); assert.ok(b.body.stunT > 0 && e.holder === b.id);
  const t = run.tuneOf(Object.assign(a, { perks: { steady: 3, starter: 2 } })); assert.ok(t.sure && t.grace > 0.5 && t.start === 0.3);
});

test('egg: a Boinger bounces birds into the air after a warning, without hurting, and never off the island on Chick', () => {
  for (const level of ['bird', 'chick']) {
    const { run, ps: [a] } = at('crumble', 5, 1); run.falls = []; run.packs = []; run.setLevel(level); run.world.obstacles = []; run.egg.x = 99; run.egg.z = 99; run.egg.holder = run.egg.thief = 0; run.egg.safe = { x: 0, z: 0 };
    const foe = run.spawn('boinger', { x: 0, z: 0 }); put(a, 0, 3.6); Object.assign(foe, { stun: 0, t: 0 }); a.hearts = 5; a.safeT = 0; let top = 0, warned = 0, low = 0;
    run.stepEgg = () => {};
    steps(run, 2.6, () => { if (run.events.some((v) => v.k === 'zone')) warned ||= 1; if (a.body.y > 0.1 && !top) assert.ok(warned); top = Math.max(top, a.body.y); low = Math.min(low, a.body.y); if (run.events.some((v) => v.k === 'fling')) foe.stun = 9; });
    assert.ok(top > 2, `only ${top} m up`); assert.ok(run.events.some((v) => v.k === 'fling')); if (level === 'chick') { assert.equal(a.hearts, 5); assert.ok(low > -0.5); } else assert.ok(low < -1, 'off the edge');
  }
});

test('egg: trails often have one enormous piece of land, full of enemies', () => {
  let lands = 0, crowds = 0, rest = 0, others = 0;
  for (let n = 1; n <= 60; n++) { const run = new Run({ random: rng(n * 331), feathers: 0, first: '8:trail' }); run.setHelpers(3); run.start(); run.world.platforms.forEach((p, i) => { const c = run.packs.filter((k) => k.i === i).reduce((s, k) => s + k.list.length, 0); if (p.r >= 12.9) { lands++; crowds += c; } else if (i && i <= run.world.end) { others++; rest += c; } }); }
  assert.ok(lands > 25 && lands <= 60, `${lands} of 60`); assert.ok(crowds / lands > 2.5 * (rest / others) && crowds / lands > 6, `${crowds / lands} against ${rest / others}`);
});

test('egg: in Egg toss dawdling costs throws, but never more than half of the best, and a drop costs nothing', () => {
  const { run, ps: [a] } = at('toss', 5, 2); run.need = 99; run.have = run.best = 8; give(run, a); a.heldT = 9.9; a.input = { x: 0.2, z: 0 }; steps(run, 0.3); assert.equal(run.have, 7);
  for (let i = 0; i < 9; i++) { run.egg.holder = 0; run.lostEgg(); } assert.equal(run.have, 7);
  for (let i = 0; i < 9; i++) { give(run, a); a.heldT = 9.9; steps(run, 0.3); } assert.equal(run.have, 4);
});

test('egg: a falling island takes its bridges along, and the egg comes back on solid ground', () => {
  const { run, ps: [a], e } = at('crumble', 8, 1); a.noCatch = 99; Object.assign(e, { x: 0, z: 0, safe: { x: 0, z: 0 } }); run.falls = [{ i: 0, t: 0.1 }, { i: 1, t: 1e9 }];
  const theirs = structuredClone(run.world); steps(run, 0.2); sink(theirs, 0); assert.deepEqual(theirs, run.world, 'every screen comes to the same land'); assert.ok(!groundAt(run.world, 0, 0)); steps(run, 0.4); assert.ok(a.body.y < -0.3, 'the bird falls too');
  steps(run, 4); assert.ok(groundAt(run.world, e.x, e.z) && nodeAt(run.world, e.x, e.z) > 0 && run.phase === 'play', 'the egg was lost');
});

test('egg: every role has powers of its own that make its skill better, and nobody else is offered them', () => {
  for (const role of Object.keys(ROLES)) {
    const list = Object.entries(PERKS).filter(([, d]) => d.role === role).map(([k]) => k); assert.equal(list.length, 2, role);
    const { run, ps: [a] } = at('trail', 3, 1); a.role = role; const seen = new Set(); let hands = 0;
    for (let i = 0; i < 400; i++) { const o = run.offer(a, 0); o.forEach((k) => seen.add(k)); if (o.some((k) => PERKS[k].role)) hands++; assert.ok(o.every((k) => !PERKS[k].role || PERKS[k].role === role)); }
    assert.ok(list.every((k) => seen.has(k))); assert.ok(hands > 100 && hands < 300, `${role}: ${hands} of 400`);
  }
  const use = (role, perks, set, sec = 0.1) => { const { run, ps: [a, b], e } = at('toss', 5, 2); run.need = 99; run.enemies = []; run.world.obstacles = []; run.random = () => 0.99; run.egg.hp = 10; Object.assign(a, { role, perks, skillBuf: 0.2, skillCd: 0, noCatch: 9 }); b.noCatch = 99; put(a, 0, 6); put(b, 3, 6); Object.assign(e, { x: 0, z: -6, holder: 0, safe: { x: 0, z: -6 } }); const foe = (x, z) => Object.assign(run.spawn('ram', { x, z }), { hp: 1e4, max: 1e4, stun: 9, doze: false }); const out = set?.({ run, a, b, e, foe }) || {}; steps(run, sec); return { run, a, b, e, ...out, lost: out.f && 1e4 - out.f.hp }; };
  const far = (x) => ({ foe }) => ({ f: foe(x, 6) });
  assert.equal(use('stomper', {}, far(5.6)).lost, 0); assert.ok(use('stomper', { quake: 3 }, far(5.6)).lost > 12); const inner = ({ foe }) => ({ f: foe(0, 3.4) }); assert.ok(use('stomper', { quake: 3 }, inner, 1).lost > use('stomper', { quake: 3 }, inner).lost * 1.4, 'a second wave');
  const dazed = (perks) => use('stomper', perks, ({ foe }) => { const f = foe(3, 6); f.stun = 0; return { f }; }).f.stun; assert.ok(dazed({ daze: 2 }) > 1.7 && dazed({}) < 0.5);
  const big = use('guardian', { bubble: 3 }, ({ b }) => { b.hearts = 1; }, 4.4); assert.ok(big.run.bubbles[0].t > 2.9 && big.run.bubbles[0].r > 5.5); assert.ok(Math.abs(big.b.hearts - 3.2) < 0.3);
  assert.equal(use('guardian', {}, far(3), 4.8).lost, 0); assert.ok(use('guardian', { pop: 1 }, far(3), 4.8).lost >= 8);
  assert.equal(use('mender', {}).e.hp, 18); const sung = use('mender', { song: 3 }, ({ b }) => { b.hearts = 1; }); assert.equal(sung.e.hp, 30); assert.equal(sung.b.hearts, 3);
  const ghost = ({ b }) => { b.ghost = true; b.reviveT = 0; b.hearts = 0; }; assert.ok(use('mender', {}, ghost).b.ghost); assert.ok(!use('mender', { rally: 1 }, ghost).b.ghost);
  const wind = (perks) => { const { run, b } = use('scout', perks); return [run.tuneOf(b).SPEED, run.windT, run.tuneOf(b).DASH_CD]; }; const [v, t, cd] = wind({}), [v2, t2] = wind({ gale: 2 }); assert.ok(v2 > v * 1.1 && t2 > t + 1.9); assert.ok(Math.abs(wind({ kite: 1 })[2] - cd / 2) < 0.02); assert.ok(use('scout', {}, far(3)).lost > 0 && use('scout', {}, far(7)).lost === 0 && use('scout', { gale: 3 }, far(7)).lost > 0);
  const away = ({ a, e }) => { put(a, 0, 8.8); Object.assign(e, { x: 0, z: -8.8 }); }; assert.ok(!use('catcher', {}, away).e.air); assert.ok(use('catcher', { line: 1 }, away).e.air);
  const home = use('catcher', { line: 1, grand: 1 }, far(2), 2); assert.equal(home.e.holder, home.a.id); assert.ok(home.lost >= 8); assert.equal(home.e.hp, 12);
  const nap = use('singer', { lull: 3, mare: 1 }, far(4), 2); assert.ok(nap.f.sleep > 4 && nap.lost >= 4); assert.equal(use('singer', {}, far(4), 2).lost, 0); const was = nap.f.hp; nap.run.hit(nap.f, 5, nap.a, {}); const deep = was - nap.f.hp; nap.f.sleep = 0; const then = nap.f.hp; nap.run.hit(nap.f, 5, nap.a, {}); assert.ok(Math.abs(deep / (then - nap.f.hp) - 2) < 1e-6);
});

test('egg: calling an egg that a friend carries leaves it there, and shoves the enemies around it', () => {
  const { run, ps: [a, b], e } = at('toss', 5, 2); run.need = 99; run.enemies = []; run.world.obstacles = []; put(a, 0, 6); put(b, 0, -4); give(run, b); const f = Object.assign(run.spawn('ram', { x: 2, z: -4 }), { hp: 1e4, max: 1e4, stun: 9 }); Object.assign(a, { role: 'catcher', perks: {}, skillBuf: 0.2, skillCd: 0 }); steps(run, 0.2);
  assert.equal(e.holder, b.id); assert.ok(f.hp < 1e4 - 5 && f.x > 2.2); assert.ok(a.skillCd > 8);
});

test('egg: levelling a power up keeps making it stronger, with something extra at the end', () => {
  const hit = (perks) => { const { run, ps: [a] } = at('guard', 5, 1); a.perks = perks; run.random = () => 0.99; put(a, 0, 6); a.noCatch = 9; const f = Object.assign(run.spawn('ram', { x: 1.6, z: 6 }), { hp: 1e6, max: 1e6, stun: 9 }), g = Object.assign(run.spawn('ram', { x: 2.6, z: 7.4 }), { hp: 1e6, max: 1e6, stun: 9 }); a.actBuf = 0.2; a.actDir = { x: 1, z: 0 }; steps(run, 0.5); return [1e6 - f.hp, 1e6 - g.hp]; };
  let last = 0; for (let n = 0; n <= PERKS.beak.max; n++) { const [d, other] = hit({ beak: n }); assert.ok(d > last * 1.1, `level ${n}`); last = d; if (n === PERKS.beak.max) assert.ok(other > 0, 'no burst at the last level'); }
  assert.ok(hit({ big: 1 })[0] > hit({})[0] * 1.4);
  const { run, ps: [a] } = at('trail', 3, 1); for (let i = 0; i < 400; i++) { const o = run.offer(a, i % 3); assert.ok(o.length >= 1 && new Set(o).size === o.length); run.grant(a, o[0]); } for (const [k, n] of Object.entries(a.perks)) assert.ok(n <= PERKS[k].max, k); // and there is always something left to pick
});

test('egg: votes: the majority wins, powers are personal, and a timer moves things along', () => {
  const { run, ps: [a, b, c] } = at('guard', 2, 3);
  run.clear(); steps(run, RULES.CLEAR + 0.1);
  assert.equal(run.vote.kind, 'egg'); const [x, y] = run.vote.options;
  run.pick(a, y); run.pick(b, x); run.pick(c, y); run.pick(a, 'nonsense'); run.step(DT); assert.equal(run.vote.winner, y);
  steps(run, 2); assert.equal(run.egg.powers[y], 1); assert.equal(run.vote.kind, 'perk');
  run.pick(a, a.offer[1]); run.pick(a, a.offer[0]); run.pick(b, 'storm-of-cheating'); assert.deepEqual(a.perks, { [a.offer[1]]: a.twice === a.offer[1] ? 2 : 1 }, 'one pick each'); assert.deepEqual(b.perks, {});
  steps(run, RULES.PICK + 1.5); assert.equal(Object.keys(b.perks).length, 1, 'too slow: the first card'); assert.equal(run.stage, 3); assert.equal(run.type, run.plan[2].type, 'and on they go, without a vote');
});

test('egg: the market needs more than half, and cannot spend seeds twice', () => {
  const { run, ps: [a, b] } = at('trail', 2, 2);
  run.seeds = GOODS.soup.price; run.egg.hp = 40; run.enter('market'); steps(run, RULES.INTRO + 0.1);
  run.vote.options = ['soup', 'cake', 'book', 'charm'];
  run.pick(a, 'soup'); assert.equal(run.seeds, GOODS.soup.price); run.pick(b, 'soup'); assert.equal(run.seeds, 0); assert.ok(run.egg.hp >= 69);
  run.pick(a, 'cake'); run.pick(b, 'cake'); assert.deepEqual(run.vote.bought, ['soup']);
});

test('egg: the market has grand things to save up for, and they do what they say', () => {
  const buy = (k) => { const { run, ps: [a], e } = at('trail', 2, 1); run.seeds = GOODS[k].price; run.enter('market'); steps(run, RULES.INTRO + 0.1); assert.equal(run.vote.options.filter((o) => GOODS[o].grand).length, 3); assert.equal(run.vote.options.length, 6); run.vote.options = [k]; e.hp = 20; run.pick(a, k); assert.equal(run.seeds, 0); return { run, a, e }; };
  const dragon = buy('dragon').e; assert.ok(dragon.max >= 250 && dragon.hp === dragon.max);
  const gift = buy('mystery').run; assert.equal(gift.chicks.length, 1); assert.notEqual(gift.chicks[0].kind, 'none');
  const star = buy('star'); star.run.pick(star.a, 'done'); steps(star.run, 0.7); assert.equal(star.run.vote.kind, 'super'); star.run.pick(star.a, star.run.vote.options[0]); steps(star.run, 2); assert.equal(Object.keys(star.run.supers).length, 1);
  const chest = buy('chest'); chest.run.pick(chest.a, 'done'); steps(chest.run, 0.7); assert.equal(chest.run.vote.kind, 'perk'); assert.ok(chest.a.offer.some((k) => PERKS[k].rare === 2));
  const { run, e } = buy('spare'); e.hp = 0; run.checkLost(); assert.equal(e.hp, e.max); assert.notEqual(run.phase, 'over'); e.hp = 0; run.checkLost(); assert.equal(run.phase, 'over');
});

test('egg: whole runs always end somewhere, further on easier levels, with sane numbers', () => {
  const far = {};
  for (const [level, n, seed] of [['chick', 2, 3], ['chick', 5, 4], ['bird', 3, 5], ['bird', 8, 6], ['eagle', 4, 7], ['eagle', 1, 8], ['hawk', 4, 9], ['hawk', 8, 10]]) {
    const run = new Run({ random: rng(seed * 7919), feathers: seed * 10 }); run.setLevel(level); run.setHelpers(n); run.start();
    for (let i = 0; i < 30 * 60 * 120 && run.phase !== 'over'; i++) {
      if (run.phase === 'vote' && !run.vote.done) run.vote.t = 0;
      run.step(DT); run.events.length = 0;
      for (const v of [run.egg.x, run.egg.hp, run.seeds, ...run.all.flatMap((p) => [p.body.x, p.body.y, p.hearts]), ...run.enemies.flatMap((e) => [e.x, e.y, e.hp]), ...run.chicks.flatMap((c) => [c.x, c.y])]) assert.ok(Number.isFinite(v));
      assert.ok(run.enemies.length < 60 && run.egg.hp <= run.egg.max);
    }
    assert.equal(run.phase, 'over', `${level} ${n} never ended`); (far[level] ||= []).push(run.over.stage);
  }
  assert.ok(Math.min(...far.chick) > TEN, `Chick should get past the first hatching: ${far.chick}`); assert.ok(Math.max(...far.eagle) < Math.max(...far.chick)); assert.ok(Math.max(...far.hawk) < Math.min(...far.chick), `Supreme Hawk is too easy: ${far.hawk}`);
});

test('egg: the record is the furthest island per level, and beating it is noticed on the way', () => {
  const run = new Run({ random: rng(4), records: { bird: 3 } }); run.helpers = 0; run.add({ name: 'A' }); const news = [];
  const go = (n) => { run.start(); while (run.stage < n) run.advance(); news.push(...run.events.splice(0).filter((e) => e.k === 'record').map((e) => e.n)); run.finish('egg'); const o = run.over; run.phaseT = 9; run.toLobby(); return o; };
  let o = go(3); assert.ok(!o.record && o.was === 3); assert.deepEqual(news, []);
  o = go(6); assert.ok(o.record && o.was === 3 && o.stage === 6); assert.deepEqual(news, [4], 'said once, on the first new island'); assert.equal(run.records.bird, 6);
  run.setLevel('eagle'); o = go(2); assert.ok(o.record && !o.was); assert.deepEqual(run.records, { bird: 6, eagle: 2 });
  run.start(); while (run.stage < 5) run.advance(); run.events.length = 0; run.abandon(); // everybody closed the game in the middle of a run
  assert.equal(run.phase, 'lobby'); assert.equal(run.records.eagle, 5); assert.ok(run.events.some((e) => e.k === 'phase' && e.phase === 'over'), 'so that it is saved');
});

test('egg: people can come, go and sleep; late birds get powers; the run waits when every phone sleeps', () => {
  const { run, ps: [a, b], e } = at('trail', 5, 2); run.rounds = 250;
  give(run, a); const late = run.add({ name: 'Late', color: 5, role: 'mender' });
  assert.equal(Object.values(late.perks).reduce((x, y) => x + y, 0), run.rounds);
  a.online = false; steps(run, 2); assert.notEqual(e.holder, a.id, 'a sleeping bird lets go');
  b.online = late.online = false; steps(run, 3); const t = run.phaseT; steps(run, 1); assert.ok(run.phaseT - t < 1.1 && run.paused);
  b.online = true; b.offT = 0; assert.ok(!run.paused);
  steps(run, RULES.AWAY); assert.ok(!run.players.has(a.id)); b.online = false;
});

test('egg: giving up needs everyone; feathers unlock things and are kept on disk', () => {
  const opened = []; const run = new Run({ random: rng(3), feathers: UNLOCKS[0].at - 1, onFeathers: (n) => opened.push(n) }); run.helpers = 0;
  const a = run.add({ name: 'A', role: UNLOCKS[0].id }), b = run.add({ name: 'B', role: 'mender' });
  assert.equal(a.role, 'guardian', 'still locked');
  run.start(); run.giveUp(a); assert.notEqual(run.phase, 'over'); run.egg.hp = 0.1; steps(run, RULES.INTRO + 0.1); run.hurtEgg(5, true); run.step(DT);
  assert.equal(run.phase, 'over'); assert.equal(run.over.why, 'egg'); assert.equal(run.over.earned, 1); assert.equal(run.over.opened[0].id, UNLOCKS[0].id); assert.ok(run.roleOk(UNLOCKS[0].id)); assert.deepEqual(opened, [UNLOCKS[0].at]);
  steps(run, 3); run.toLobby(); assert.equal(run.phase, 'lobby'); assert.equal(b.hearts, HEARTS); assert.equal(run.stage, 0);
  run.start(); run.giveUp(a); run.giveUp(b); assert.equal(run.over.why, 'quit'); assert.equal(run.over.earned, 0);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'egg-')), file = path.join(dir, 'p.json');
  assert.equal(loadSave(file).feathers, 0); writeSave(file, { feathers: 12, best: 4, runs: 2, wins: 0, found: ['ember'] }); assert.deepEqual(loadSave(file), { feathers: 12, runs: 2, eggs: 0, records: { chick: 4, bird: 4 }, found: ['ember'] }, 'an old record is kept'); writeSave(file, { ...loadSave(file), records: { bird: 14 } }); assert.deepEqual(loadSave(file).records, { bird: 14 });
  fs.writeFileSync(file, '{oops'); const quiet = console.error; console.error = () => {}; assert.equal(loadSave(file).feathers, 0); console.error = quiet; assert.ok(fs.existsSync(`${file}.broken`));
  fs.rmSync(dir, { recursive: true });
});

test('egg: The Bird talks in complete sentences through a whole run, and is quiet when switched off', () => {
  const run = new Run({ random: rng(21), feathers: 60, records: { chick: 4 } }); run.setLevel('chick'); run.setHelpers(4); const bird = new Caller(run, rng(5)), said = [];
  run.start();
  for (let i = 0; i < 30 * 60 * 60 && run.phase !== 'over'; i++) { if (run.phase === 'vote' && !run.vote.done && run.vote.t < 18) run.vote.t = 0; run.step(DT); const l = bird.tick(DT, run.events.splice(0)); if (l) said.push(l.text); }
  said.push(...Array.from({ length: 60 }, () => bird.tick(DT, run.events.splice(0))?.text).filter(Boolean));
  assert.ok(said.length > 30); for (const s of said) assert.doesNotMatch(s, /[{}]|undefined|NaN|  | [!?.,]|^[!?.,]/, s);
  run.bird = false; run.toLobby(); run.start(); for (let i = 0; i < 300; i++) { run.step(DT); assert.equal(bird.tick(DT, run.events.splice(0)), null); }
});

test('egg: everything in the game is in the tables, and the written guide is up to date', () => {
  const names = TABLES.flatMap((t) => t.rows.map((r) => r[1]));
  for (const set of [ROLES, PERKS, EGG_POWERS, SUPERS, BIOMES, HATCHLINGS, ENEMIES, AFFIXES, ISLANDS, GIFTS, GOODS, LEVELS]) for (const d of Object.values(set)) assert.equal(names.includes(d.name), !d.secret, d.name);
  for (const u of UNLOCKS) assert.ok(thing(u));
  const doc = fs.readFileSync(new URL('../docs/EGG_RUN.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const t of TABLES) assert.ok(doc.includes(toMarkdown(t).trim()), `run "npm run egg:tables": ${t.title} changed`);
});
