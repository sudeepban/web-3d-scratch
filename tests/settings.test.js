// The Leader's settings, their turn to choose, and The Bird.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, buildArena } from '../shared/arena.js';
import { SETTINGS, NORMAL, SURPRISES, applySettings, changes } from '../shared/settings.js';
import { C, makeBody, stepBody, platformAt } from '../shared/sim.js';
import { Game, RULES, split } from '../server/game.js';
import { Commentator } from '../server/commentator.js';

const DT = 1 / 30, still = { x: 0, z: 0, dash: false };
const rng = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
function playing(settings, n = 2) {
  const g = new Game({ countdown: 0.01, random: rng(5) });
  g.setBots(0);
  const ps = Array.from({ length: n }, (_, i) => g.add({ name: 'P' + i, color: i }));
  g.change(settings); g.start(); g.step(DT); g.step(DT);
  for (const p of ps) p.safeT = 0;
  return [g, ...ps];
}
const put = (p, x, z, h = 0) => { p.body = makeBody(x, z); p.body.h = h; };
const run = (g, seconds, each) => { for (let i = 0; i < seconds * 30; i++) { g.step(DT); each?.(g.events.splice(0)); } };

test('settings are clamped, rounded, and nonsense is ignored', () => {
  assert.deepEqual(applySettings(NORMAL, null), NORMAL);
  assert.deepEqual(applySettings(NORMAL, { crystals: 'x', knock: NaN, surprise: 'hax', islands: null, evil: 1, push: Infinity }), NORMAL);
  for (const [k, s] of Object.entries(SETTINGS)) {
    assert.equal(applySettings(NORMAL, { [k]: 1e9 })[k], s.max); assert.equal(applySettings(NORMAL, { [k]: -1e9 })[k], s.min);
    assert.equal(applySettings(NORMAL, { [k]: s.normal })[k], s.normal, `${k}: normal is a reachable value`);
  }
  assert.equal(applySettings(NORMAL, { islands: 3.4 }).islands, 3);
  assert.equal(applySettings({ ...NORMAL, surprise: 'isles' }, { islands: 0 }).surprise, 'random');
  assert.deepEqual(changes(NORMAL), []);
});
test('every layout is playable: nothing overlaps and every pad lands safely', () => {
  for (let islands = 0; islands <= 8; islands++) for (let mushrooms = 0; mushrooms <= 8; mushrooms++) for (let rocks = 0; rocks <= 8; rocks++) {
    const a = buildArena({ islands, mushrooms, rocks }), at = `${islands}/${mushrooms}/${rocks}`;
    assert.equal(a.platforms.length, 1 + islands); assert.equal(a.pads.length, islands * 2); assert.equal(a.obstacles.length, mushrooms + rocks);
    const solid = [...a.pads.filter((p) => !p.home), ...a.obstacles];
    solid.forEach((p, i) => solid.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > p.r + q.r, `overlap at ${at}`)));
    for (const p of a.pads) {
      const b = makeBody(p.x, p.z), seen = [];
      for (let i = 0; i < 45; i++) seen.push(...stepBody(b, still, DT, a));
      assert.ok(seen.includes('land') && !seen.includes('bounce'), `bad landing at ${at}`);
      assert.equal(platformAt(a, b.x, b.z)?.id, platformAt(a, p.to.x, p.to.z)?.id);
    }
  }
  assert.deepEqual(buildArena(), ARENA);
});
test('outer islands hold exactly the chosen value', () => {
  for (let v = 5; v <= 300; v += 5) { const s = split(v); assert.equal(s.reduce((a, b) => a + b, 0), v); assert.ok(s.length <= 14); }
  const [g] = playing({ islands: 6, islandValue: 85, surprise: 'none' });
  for (const p of g.arena.platforms.slice(1)) {
    const on = [...g.crystals.values()].filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < p.r);
    assert.equal(on.reduce((s, c) => s + c.v, 0), 85);
  }
});
test('knock strength is the percentage dropped', () => {
  for (const [knock, left] of [[10, 180], [30, 140], [50, 100], [100, 0]]) {
    const [g, p, q] = playing({ knock, crystals: 2 });
    q.score = 200; p.score = 300; g.crown = p.id; g.hit(p, q);
    assert.equal(q.score, left, `${knock}%`);
  }
});
test('falling means waiting as long as chosen', () => {
  const [g, p] = playing({ fallWait: 7 });
  let gone = 0;
  put(p, 0, 14); p.body.y = -8.9; p.body.grounded = false;
  run(g, 9, () => { if (p.body.dead) gone += DT; });
  assert.ok(Math.abs(gone - 7) < 0.2, `waited ${gone}`);
});
test('vent timing, size and strength follow the settings', () => {
  for (const [ventEvery, ventSize, blast] of [[5, 100, 5], [12, 10, 0], [20, 14, 1]]) {
    const [g, p] = playing({ ventEvery, ventSize, blast, surprise: 'none' });
    const at = []; let fresh = 0, speed = 0, blasts = 0;
    run(g, ventEvery * 2.8, (ev) => {
      put(p, 1, 0); p.body.grounded = true;
      if (ev.some((e) => e.k === 'geyser')) { at.push(g.phaseT); fresh = ev.filter((e) => e.k === 'c+' && e.from?.[1] === 1).length; }
      blasts += ev.filter((e) => e.k === 'blast').length;
    });
    assert.ok(Math.abs(at[1] - at[0] - ventEvery) < 0.1); assert.equal(fresh, ventSize); assert.equal(blasts > 0, blast > 0);
    speed = C.KNOCK * 0.8 * blast; assert.ok(Number.isFinite(speed));
  }
});
test('mushroom push scales the bounce', () => {
  const bounce = (push) => { const [g] = playing({ push }), m = g.arena.obstacles[0], b = makeBody(m.x - 1.3, m.z); stepBody(b, { x: 1, z: 0, dash: false }, DT, g.arena, g.tune); return Math.hypot(b.vx, b.vz); };
  assert.ok(Math.abs(bounce(5) / bounce(0.5) - 10) < 0.01);
});
test('crystals slider changes how many appear', () => {
  const count = (crystals) => { const [g, p, q] = playing({ crystals, islands: 0, ventEvery: 60, surprise: 'none' }); p.body.dead = q.body.dead = true; p.deadT = q.deadT = 99; run(g, 15); return g.crystals.size; };
  const [few, normal, many] = [count(0.1), count(1), count(10)];
  assert.ok(few >= 2 && few < normal && normal < many, `${few} ${normal} ${many}`); assert.ok(many >= 100);
});
test('a picked surprise is used from the first round; random never picks treasure isles without islands', () => {
  for (const s of SURPRISES.filter((x) => x !== 'random')) { const [g] = playing({ surprise: s }); assert.equal(g.twist, s === 'none' ? null : s); }
  const g = new Game({ countdown: 0.01, round: 0.1, random: rng(3) });
  g.add({ name: 'A', color: 0 }); g.change({ islands: 0 });
  for (let i = 0; i < 30; i++) { g.phase = 'lobby'; g.champions = []; g.roundNo ||= 1; g.start(); assert.ok(g.twist && g.twist !== 'isles'); }
});
test('the best person becomes Leader, gets 20 seconds, and only then can the next round start', () => {
  const g = new Game({ countdown: 0.01, round: 0.2, random: rng(9) });
  g.setBots(0);
  const [a, b] = [g.add({ name: 'A', color: 0 }), g.add({ name: 'B', color: 1 })];
  g.start(); g.step(DT); g.step(DT); a.score = 5; b.score = 30;
  while (g.phase !== 'results') g.step(DT);
  assert.equal(g.leader, b.id); assert.equal(g.setup, 'wait');
  run(g, RULES.SETUP_AT + 0.1); assert.equal(g.setup, 'open'); assert.equal(g.start(), false);
  run(g, 19); assert.equal(g.setup, 'open');
  g.change({ islands: 8, rocks: 0 }); assert.equal(g.arena.platforms.length, 5, 'nothing moves until the next round');
  run(g, 1.2); assert.equal(g.setup, 'done');
  assert.equal(g.start(), true); assert.equal(g.arena.platforms.length, 9); assert.equal(g.settings.islands, 8);
  g.step(DT); g.step(DT); a.score = b.score = 9; // a tie: the Leader stays
  while (g.phase !== 'results') g.step(DT);
  assert.equal(g.leader, b.id);
  g.openSetup(); b.online = false; b.offT = 0; run(g, 5.5);
  assert.equal(g.setup, 'done', 'an absent Leader does not hold everybody up');
});
test('extreme settings: rounds still finish with sane numbers', () => {
  const ends = (pick) => Object.fromEntries(Object.entries(SETTINGS).map(([k, s], i) => [k, pick(s, i)]));
  const all = [ends((s) => s.max), ends((s) => s.min), ends((s, i) => (i % 2 ? s.max : s.min)), ends((s, i) => (i % 2 ? s.min : s.max)), { ...ends((s) => s.max), ventEvery: 5 }];
  for (const s of all) for (const surprise of SURPRISES) {
    const g = new Game({ random: rng(77) });
    g.setBots(7); g.change({ ...s, surprise }); g.start();
    let most = 0, t = performance.now();
    run(g, 126, () => { most = Math.max(most, g.crystals.size); for (const p of g.players.values()) assert.ok(Number.isFinite(p.body.x + p.body.y + p.body.z) && p.score >= 0); });
    t = (performance.now() - t) / (126 * 30);
    assert.equal(g.phase, 'results'); assert.ok(most <= RULES.MAX_CRYSTALS); assert.ok(t < 8, `a tick took ${t} ms`);
  }
});
test('The Bird talks in complete sentences, predicts a winner, and stops when switched off', () => {
  let lines = 0, predicted = 0, random = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = new Game({ random: rng(seed * 31) }), c = new Commentator(g, rng(seed));
    g.setBots(5); g.change({ islands: seed % 9, blast: seed % 6, surprise: SURPRISES[seed % SURPRISES.length] }); g.start();
    let free = 0, t = 0;
    for (let i = 0; i < 30 * 140; i++) {
      g.step(DT); t += DT;
      const s = c.tick(DT, g.events.splice(0));
      if (!s) continue;
      lines++; assert.ok(s.cut || t >= free - 0.05, 'never talks over itself'); free = t + s.ms / 1000;
      assert.doesNotMatch(s.text, /[{}]|undefined|NaN|null|somebody[^.!]*(bonks|knocks)/, s.text);
      if (c.level === 1) random++;
    }
    if (c.tip) predicted++;
  }
  assert.ok(lines > 250 && predicted >= 8 && random > 45, `${lines} lines, ${predicted} predictions, ${random} asides`);
  const g = new Game({ random: rng(4) }), c = new Commentator(g, rng(4));
  g.setBots(5); g.change({ bird: false }); g.start();
  for (let i = 0; i < 3000; i++) { g.step(DT); assert.equal(c.tick(DT, g.events.splice(0)), null); }
});
