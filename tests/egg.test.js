import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Run, RULES } from '../egg/server/run.js';
import { Caller } from '../egg/server/caller.js';
import { loadSave, writeSave } from '../egg/server/save.js';
import { buildWorld } from '../egg/shared/world.js';
import { TUNE, makeBody, stepBody, groundAt, aimThrow } from '../egg/shared/sim.js';
import { ROLES, PERKS, EGG_POWERS, HATCHLINGS, ENEMIES, AFFIXES, ISLANDS, GIFTS, GOODS, LEVELS, UNLOCKS, LAST, HEARTS, EGG_HP, thing } from '../egg/shared/data.js';
import { TABLES, toMarkdown } from '../egg/shared/tables.js';

const DT = 1 / 30;
const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const steps = (run, sec, each) => { for (let i = 0; i < sec / DT; i++) { run.step(DT); each?.(i); } };
/** A run with people on an island of our choosing, with no enemies unless asked for. */
function at(type, stage = 1, people = 2, feathers = 99) {
  const run = new Run({ random: rng(7), feathers }); run.helpers = 0;
  const ps = Array.from({ length: people }, (_, i) => run.add({ name: `P${i + 1}`, color: i, role: 'guardian' }));
  run.start(); run.stage = stage - 1; run.enter(type);
  Object.assign(run, { enemies: [], packs: [], boss: type === 'boss' ? run.boss : null }); if (run.boss) run.enemies = [run.boss];
  run.chaseT = run.waveT = 1e9;
  steps(run, RULES.INTRO + 0.1);
  run.events.length = 0;
  return { run, ps, e: run.egg };
}
const put = (p, x, z) => Object.assign(p.body, { x, z, y: 0, vx: 0, vy: 0, vz: 0, grounded: true, stunT: 0, launchT: 0, dashT: 0, dead: false });
const give = (run, p) => { Object.assign(run.egg, { holder: p.id, air: false, thief: 0 }); p.noCatch = 0; };

test('egg: worlds are sound: crossings line up, and starts, nests and pads are on solid ground', () => {
  for (let n = 1; n <= 200; n++) for (const [type, stage] of [['trail', 1], ['trail', 7], ['danger', 5], ['guard', 3], ['boss', 4], ['spring', 3]]) {
    const w = buildWorld(type, stage, rng(n * 131 + stage));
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
  for (const [type, stage] of [['ram', 6], ['crow', 6], ['baron', 4], ['stormclaw', LAST]]) {
    const { run, ps: [a], e } = at(stage === 4 || stage === LAST ? 'boss' : 'guard', stage, 1);
    run.world.obstacles = []; put(a, 0, 9); a.noCatch = 1e9; a.hearts = 1e9; Object.assign(e, { x: 0, z: 2, hp: 1000, max: 1000 });
    const foe = run.boss || run.spawn(type, { x: 0, z: -3 }); Object.assign(foe, { x: 0, z: -3, y: 0 });
    let blows = 0, line = null, from = null, most = 0; const hurt = run.hurtEgg.bind(run); run.hurtEgg = (n, raw) => { if (n > 0) blows++; hurt(n, raw); };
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
  t = at('trail', 2, 1); t.run.takeEgg('shell'); assert.equal(t.e.max, EGG_HP + 30); t.run.takeEgg('mirror'); t.run.hurtEgg(9); assert.equal(t.e.hp, EGG_HP + 30); t.run.hurtEgg(9); assert.ok(t.e.hp < EGG_HP + 30);
  t = at('trail', 2, 1); t.run.takeEgg('mossy'); t.e.hp = 50; steps(t.run, 4); assert.ok(t.e.hp > 51);
  t = at('trail', 2, 1); t.run.takeEgg('bouncy'); t.run.lostEgg(); assert.equal(t.e.hp, EGG_HP, 'falling does not hurt a bouncy egg');
  t.run.takeEgg('golden'); f = t.run.spawn('ram', { x: 0, z: 0 }); t.run.dropSeeds(f); assert.equal([...t.run.loot.values()].reduce((n, c) => n + c.v, 0), ENEMIES.ram.cost * 2);
});

test('egg: the strongest element decides what hatches, and the newest wins a tie', () => {
  const { run } = at('trail');
  assert.equal(run.element(), 'none'); run.takeEgg('shell'); assert.equal(run.element(), 'none');
  run.takeEgg('frost'); run.takeEgg('ember'); assert.equal(run.element(), 'ember'); run.takeEgg('frost'); assert.equal(run.element(), 'frost');
  for (const [k, p] of Object.entries(EGG_POWERS)) assert.equal(!!p.element, k in HATCHLINGS, k);
});

test('egg: at half health Stormclaw waits while the egg hatches, then every hatchling joins in', () => {
  for (const kind of Object.keys(HATCHLINGS)) {
    const { run, ps: [a], e } = at('boss', LAST, 1);
    if (kind !== 'none') run.takeEgg(kind);
    const boss = run.boss; boss.y = 0; a.hearts = 50;
    run.hit(boss, boss.max, a, {});
    assert.equal(e.hatched.kind, kind); assert.equal(boss.hp, boss.max / 2); assert.ok(!boss.gone);
    run.hit(boss, 50, a, {}); assert.equal(boss.hp, boss.max / 2, 'shielded while hatching');
    put(a, 0, 3); steps(run, 14, () => { a.hearts = 50; a.ghost = false; }); assert.ok(boss.hp < boss.max / 2, `${kind} does nothing`);
    boss.shield = 0; boss.y = 0; run.hit(boss, 1e4, a, {}); run.step(DT);
    assert.equal(run.phase, 'over'); assert.ok(run.over.won); assert.equal(run.over.hatch, kind);
  }
});

test('egg: votes: the majority wins, powers are personal, and a timer moves things along', () => {
  const { run, ps: [a, b, c] } = at('guard', 2, 3);
  run.clear(); steps(run, RULES.CLEAR + 0.1);
  assert.equal(run.vote.kind, 'egg'); const [x, y] = run.vote.options;
  run.pick(a, y); run.pick(b, x); run.pick(c, y); run.pick(a, 'nonsense'); run.step(DT); assert.equal(run.vote.winner, y);
  steps(run, 2); assert.equal(run.egg.powers[y], 1); assert.equal(run.vote.kind, 'perk');
  run.pick(a, a.offer[1]); run.pick(a, a.offer[0]); run.pick(b, 'storm-of-cheating'); assert.deepEqual(Object.values(a.perks), [1], 'one pick each'); assert.deepEqual(b.perks, {});
  steps(run, RULES.PICK + 1.5); assert.equal(Object.keys(b.perks).length, 1, 'too slow: the first card'); assert.equal(run.vote.kind, 'path');
  const way = run.vote.options[0]; for (const p of [a, b, c]) run.pick(p, way); steps(run, 2.2); assert.equal(run.stage, 3); assert.equal(run.type, way);
});

test('egg: the market needs more than half, and cannot spend seeds twice', () => {
  const { run, ps: [a, b] } = at('trail', 2, 2);
  run.seeds = GOODS.soup.price; run.egg.hp = 40; run.enter('market'); steps(run, RULES.INTRO + 0.1);
  run.vote.options = ['soup', 'cake', 'book', 'charm'];
  run.pick(a, 'soup'); assert.equal(run.seeds, GOODS.soup.price); run.pick(b, 'soup'); assert.equal(run.seeds, 0); assert.ok(run.egg.hp >= 69);
  run.pick(a, 'cake'); run.pick(b, 'cake'); assert.deepEqual(run.vote.bought, ['soup']);
});

test('egg: whole runs finish on every level and flock size, with sane numbers', () => {
  const won = {};
  for (const [level, n, seed] of [['chick', 2, 3], ['chick', 5, 4], ['bird', 3, 5], ['bird', 8, 6], ['eagle', 4, 7], ['eagle', 1, 8]]) {
    const run = new Run({ random: rng(seed * 7919), feathers: seed * 10 }); run.setLevel(level); run.setHelpers(n); run.start();
    for (let i = 0; i < 30 * 60 * 40 && run.phase !== 'over'; i++) {
      if (run.phase === 'vote' && !run.vote.done) run.vote.t = 0;
      run.step(DT); run.events.length = 0;
      for (const v of [run.egg.x, run.egg.hp, run.seeds, ...run.all.flatMap((p) => [p.body.x, p.body.y, p.hearts]), ...run.enemies.flatMap((e) => [e.x, e.y, e.hp])]) assert.ok(Number.isFinite(v));
      assert.ok(run.enemies.length < 60 && run.egg.hp <= run.egg.max);
    }
    assert.equal(run.phase, 'over', `${level} ${n} never ended`); won[level] = (won[level] || 0) + run.over.won;
  }
  assert.ok(won.chick === 2, 'Chick should be winnable');
});

test('egg: people can come, go and sleep; late birds get powers; the run waits when every phone sleeps', () => {
  const { run, ps: [a, b], e } = at('trail', 5, 2);
  give(run, a); const late = run.add({ name: 'Late', color: 5, role: 'mender' });
  assert.equal(Object.values(late.perks).reduce((x, y) => x + y, 0), 4);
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
  assert.equal(loadSave(file).feathers, 0); writeSave(file, { feathers: 12, best: 4, runs: 2, wins: 0, found: ['ember'] }); assert.equal(loadSave(file).feathers, 12);
  fs.writeFileSync(file, '{oops'); const quiet = console.error; console.error = () => {}; assert.equal(loadSave(file).feathers, 0); console.error = quiet; assert.ok(fs.existsSync(`${file}.broken`));
  fs.rmSync(dir, { recursive: true });
});

test('egg: The Bird talks in complete sentences through a whole run, and is quiet when switched off', () => {
  const run = new Run({ random: rng(21), feathers: 60 }); run.setHelpers(4); const bird = new Caller(run, rng(5)), said = [];
  run.start();
  for (let i = 0; i < 30 * 60 * 30 && run.phase !== 'over'; i++) { if (run.phase === 'vote' && !run.vote.done && run.vote.t < 18) run.vote.t = 0; run.step(DT); const l = bird.tick(DT, run.events.splice(0)); if (l) said.push(l.text); }
  said.push(...Array.from({ length: 60 }, () => bird.tick(DT, run.events.splice(0))?.text).filter(Boolean));
  assert.ok(said.length > 30); for (const s of said) assert.doesNotMatch(s, /[{}]|undefined|NaN/, s);
  run.bird = false; run.toLobby(); run.start(); for (let i = 0; i < 300; i++) { run.step(DT); assert.equal(bird.tick(DT, run.events.splice(0)), null); }
});

test('egg: everything in the game is in the tables, and the written guide is up to date', () => {
  const names = TABLES.flatMap((t) => t.rows.map((r) => r[1]));
  for (const set of [ROLES, PERKS, EGG_POWERS, HATCHLINGS, ENEMIES, AFFIXES, ISLANDS, GIFTS, GOODS, LEVELS]) for (const d of Object.values(set)) assert.ok(names.includes(d.name), d.name);
  for (const u of UNLOCKS) assert.ok(thing(u));
  const doc = fs.readFileSync(new URL('../docs/EGG_RUN.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const t of TABLES) assert.ok(doc.includes(toMarkdown(t).trim()), `run "npm run egg:tables": ${t.title} changed`);
});
