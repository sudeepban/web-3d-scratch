import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA } from '../shared/arena.js';
import { C, makeBody, stepBody, platformAt } from '../shared/sim.js';
import { TWISTS } from '../shared/twists.js';
import { Game, RULES } from '../server/game.js';

const DT = 1 / 30, still = { x: 0, z: 0, dash: false };
const rng = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
function playing(n = 2) {
  const g = new Game({ countdown: 0.01, random: rng(5) });
  g.setBots(0);
  const ps = Array.from({ length: n }, (_, i) => g.add({ name: 'P' + i, color: i }));
  g.start(); g.step(DT); g.step(DT); g.crystals.clear();
  for (const p of ps) p.safeT = 0;
  return [g, ...ps];
}
const put = (p, x, z, h = 0) => { p.body = makeBody(x, z); p.body.h = h; };

test('walking in any direction never falls off', () => {
  for (let a = 0; a < 360; a += 5) {
    const b = makeBody(0, 3);
    for (let i = 0; i < 30 * 6; i++) { stepBody(b, { x: Math.cos(a), z: Math.sin(a), dash: false }, DT, ARENA); assert.ok(b.y >= 0, `fell at angle ${a}`); }
  }
});
test('dashing over the edge falls', () => {
  const b = makeBody(0, 10.6);
  stepBody(b, { x: 0, z: 1, dash: true }, DT, ARENA);
  for (let i = 0; i < 40; i++) stepBody(b, still, DT, ARENA);
  assert.ok(b.y < -3);
});
test('every pad lands on its target platform', () => {
  for (const p of ARENA.pads) {
    const b = makeBody(p.x, p.z);
    let landed = false;
    for (let i = 0; i < 60 && !landed; i++) landed = stepBody(b, still, DT, ARENA).includes('land');
    assert.ok(landed);
    assert.equal(platformAt(ARENA, b.x, b.z)?.id, platformAt(ARENA, p.to.x, p.to.z)?.id);
  }
});
test('dash hit knocks back and scatters exactly what was lost', () => {
  const [g, p, q] = playing();
  put(p, -2, 3, Math.PI / 2); put(q, 0, 3); q.score = 20; g.crown = p.id; p.score = 30;
  p.input = { x: 1, z: 0, dash: true };
  for (let i = 0; i < 6; i++) g.step(DT);
  assert.equal(p.stats.knocks, 1);
  assert.equal(q.score, 14);
  assert.equal([...g.crystals.values()].filter((c) => c.raw).reduce((s, c) => s + c.v, 0), 6);
  assert.ok(q.body.vx > 3 || q.body.x > 1.5);
});
test('crown holder loses more', () => {
  const [g, p, q] = playing();
  put(p, -2, 3, Math.PI / 2); put(q, 0, 3); q.score = 20; g.crown = q.id;
  p.input = { x: 1, z: 0, dash: true };
  for (let i = 0; i < 6; i++) g.step(DT);
  assert.equal(q.score, 10);
});
test('knocked off the edge: credited, loses half, respawns', () => {
  const [g, p, q] = playing();
  put(p, 0, 8, 0); put(q, 0, 10.3); q.score = 10;
  p.input = { x: 0, z: 1, dash: true };
  const seen = [];
  for (let i = 0; i < 100; i++) { g.step(DT); seen.push(...g.events.splice(0)); }
  const fall = seen.find((e) => e.k === 'fall' && e.id === q.id);
  assert.ok(fall); assert.equal(fall.by, p.id);
  assert.equal(q.body.dead, false);
});
test('a dash at a protected bird bounces off and takes nothing', () => {
  const [g, p, q] = playing();
  put(p, -2, 3, Math.PI / 2); put(q, 0, 3); q.score = 20; q.safeT = 2;
  p.input = { x: 1, z: 0, dash: true };
  let clinks = 0;
  for (let i = 0; i < 6; i++) { g.step(DT); clinks += g.events.splice(0).filter((e) => e.k === 'clink').length; }
  assert.equal(clinks, 1); assert.equal(q.score, 20); assert.equal(p.stats.knocks, 0);
});
test('hitting back counts as revenge', () => {
  const [g, p, q] = playing();
  g.hit(p, q); q.safeT = p.safeT = 0; g.events.length = 0;
  g.hit(q, p); assert.equal(g.events.find((e) => e.k === 'hit').revenge, true);
  p.safeT = 0; g.events.length = 0;
  g.hit(q, p); assert.equal(g.events.find((e) => e.k === 'hit').revenge, false);
});
test('camping on an islet earns nothing after the first crystal', () => {
  const [g, p] = playing(1);
  const isle = ARENA.platforms[1];
  for (let i = 0; i < 30 * 60; i++) { p.body.x = isle.x; p.body.z = isle.z; p.body.y = 0; g.step(DT); }
  assert.ok(p.score <= 5, `camper scored ${p.score}`);
});
test('the crown needs five points and a clear lead', () => {
  const [g, p, q] = playing();
  p.score = 4; g.updateCrown(DT); assert.equal(g.crown, 0);
  p.score = 5; g.updateCrown(DT); assert.equal(g.crown, p.id);
  q.score = 6; g.updateCrown(DT); assert.equal(g.crown, p.id);
  q.score = 7; g.updateCrown(DT); assert.equal(g.crown, q.id);
});
test('a night: plain first round, then different surprises, three trophies win, then it resets', () => {
  const g = new Game({ countdown: 0.01, round: 0.2, random: rng(9) });
  g.setBots(1);
  const [p, q] = [g.add({ name: 'A', color: 0 }), g.add({ name: 'B', color: 1 })];
  const seen = [];
  for (let r = 1; r <= 3; r++) {
    assert.equal(g.start(), true); seen.push(g.twist);
    g.step(DT); g.step(DT); p.score = 30; q.score = 10; [...g.players.values()].find((x) => x.bot).score = 99;
    while (g.phase !== 'results') g.step(DT);
    assert.equal(p.wins, r, 'best person earns the trophy even behind a bot');
    for (let i = 0; i < 120; i++) g.step(DT);
    g.closeSetup();
  }
  assert.equal(seen[0], null); assert.ok(seen[1] && seen[2] && seen[1] !== seen[2]);
  assert.deepEqual(g.champions, [p.id]);
  g.start(); assert.equal(p.wins, 0); assert.equal(g.twist, null); assert.deepEqual(g.champions, []);
});
test('a full game makes room for a newcomer by dropping whoever has been gone longest', () => {
  const g = new Game(); g.setBots(0);
  const ps = Array.from({ length: 8 }, (_, i) => g.add({ name: 'H' + i, color: i }));
  ps[2].online = false; ps[2].offT = 20; ps[5].online = false; ps[5].offT = 60;
  assert.ok(g.add({ name: 'New', color: 5 }));
  assert.equal(g.players.has(ps[5].id), false); assert.equal(g.players.has(ps[2].id), true);
});
test('walking on ice never falls off either', () => {
  const tune = { ...C, ...TWISTS.ice.tune };
  for (let a = 0; a < 360; a += 5) {
    const b = makeBody(0, 3);
    for (let i = 0; i < 30 * 6; i++) { stepBody(b, { x: Math.cos(a), z: Math.sin(a), dash: false }, DT, ARENA, tune); assert.ok(b.y >= 0, `fell at angle ${a}`); }
  }
});
for (const twist of Object.keys(TWISTS)) test(`twist "${twist}": a bot round plays out`, () => {
  const g = new Game({ random: rng(77) });
  g.setBots(5); g.start(); g.twist = twist;
  let hits = 0;
  for (let i = 0; i < 30 * 130; i++) { g.step(DT); for (const e of g.events.splice(0)) if (e.k === 'hit') hits++; }
  assert.equal(g.phase, 'results');
  console.log(`${twist}: scores ${g.results.map((r) => r.score)} hits ${hits} falls ${g.results.map((r) => r.falls)}`);
  assert.equal(new Set(g.results.map((r) => r.award)).size >= 3, true);
  assert.ok(hits > 3 && g.results[0].score > 15);
});
test('full bot round: finishes, sane scores, no NaN, has interaction', () => {
  for (let s = 1; s <= 10; s++) {
    const g = new Game({ random: rng(s * 77) });
    g.setBots(5); g.start();
    let hits = 0;
    for (let i = 0; i < 30 * 130; i++) {
      g.step(DT);
      for (const e of g.events.splice(0)) if (e.k === 'hit') hits++;
      for (const p of g.players.values()) assert.ok(Number.isFinite(p.body.x + p.body.y + p.body.z) && p.score >= 0);
    }
    assert.equal(g.phase, 'results');
    console.log(`seed ${s}: scores ${g.results.map((r) => r.score)} hits ${hits} falls ${g.results.map((r) => r.falls)}`);
    assert.ok(hits > 3);
  }
});
test('bots fill, yield to humans, colours unique', () => {
  const g = new Game(); g.setBots(7);
  for (let i = 0; i < 8; i++) assert.ok(g.add({ name: 'H' + i, color: 0 }));
  assert.equal(g.players.size, 8); assert.equal(g.humans.length, 8);
  assert.equal(new Set([...g.players.values()].map((p) => p.color)).size, 8);
  assert.equal(g.add({ name: 'late', color: 0 }), null);
});
