// What there is to do on every kind of island, and the order they come in. run.js calls `start` when the flock
// arrives and `step` while it plays; an island is over when it calls run.clear(). `have` of `need` is the
// progress everybody sees at the top of the screen.
import { ISLANDS, ENEMIES, AFFIXES, TEN, ageOf, biomeOf, BIOMES } from '../shared/data.js';
import { groundAt, clampTo, offThings, sink, TOSS_FAR } from '../shared/sim.js';
import { spotOn } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const by = (size, small, medium, big, huge) => ({ small, medium, big, huge })[size];

// --- the order ------------------------------------------------------------------------
const pickSize = (n, rnd) => { const k = rnd(); return n === 1 ? 'small' : n < 4 ? (k < 0.5 ? 'small' : 'medium') : k < 0.24 ? 'small' : k < 0.58 ? 'medium' : k < 0.86 || n < 6 ? 'big' : 'huge'; };
const GAMES = ['hunt', 'toss', 'stampede', 'harvest', 'stones'];
/** The next ten islands: nobody chooses, but it is mostly travelling and defending. Every ten have four kinds of
 *  travel, at least one last stand, a boss, one quiet island, one or two games and, at the end, a hatching. */
export function plan(age, rnd) {
  const first = age * TEN + 1, shuffle = (a) => a.map((k) => [rnd(), k]).sort((x, y) => x[0] - y[0]).map((e) => e[1]);
  const ok = (k, n) => ISLANDS[k].from <= n, one = (a) => a[Math.floor(rnd() * a.length)];
  let best = null;
  for (let tries = 0; tries < 400 && !best; tries++) {
    const head = age ? [] : ['trail', 'guard', one(['hunt', 'toss'])], run = [one(['hop', 'heist']), 'crumble', 'danger'], quiet = rnd() < 0.7 ? 'market' : 'spring', nine = ['trail', ...run, 'guard', one(['guard', 'sunbeam']), 'boss', quiet, age > 1 && rnd() < 0.5 ? 'boss' : one(GAMES)];
    const list = [...head, ...shuffle(age ? nine : [...run, one(['sunbeam', 'stones']), 'boss', quiet]), 'hatch'];
    const rest = (k) => ISLANDS[k].rest;
    if (list.every((k, i) => ok(k, first + i) && k !== list[i - 1] && !(rest(k) && (i === 0 || (i > 0 && rest(list[i - 1])))))) best = list;
  }
  best ||= ['trail', 'guard', 'hunt', 'crumble', 'boss', 'guard', 'spring', 'hop', 'danger', 'hatch'];
  return best.map((type, i) => ({ type, size: pickSize(first + i, rnd) }));
}

// --- helpers ------------------------------------------------------------------------------
/** A ring of stones, turned a bit further every round. */
function layStones(run) {
  const turn = run.random() * 6.283, R = run.world.platforms[0].r * 0.7;
  run.spots = Array.from({ length: run.many }, (_, i) => { const a = turn + (i / run.many) * 6.283, d = R * (i % 2 ? 0.75 : 1), s = offThings(run.world, { x: Math.sin(a) * d, z: Math.cos(a) * d }, 1.6); return { x: s.x, z: s.z, r: 1.35, k: 0, on: 0 }; });
}
const inNest = (run, r = 2) => { const e = run.egg, g = run.world.goal; return !e.thief && !e.air && dist(e, g) < r; };
/** New enemies every few seconds, from the islands around (`sources`) or the quiet edge of this one. */
function waves(run, dt, every, share, sources = []) {
  if ((run.waveT -= dt) > 0) return;
  run.waveT = every;
  if (run.awake >= run.cap) return;
  for (const t of run.buy(run.budget * share)) run.spawn(t, sources.length ? spotOn(run.world, sources[Math.floor(run.random() * sources.length)], run.random, 0, 0.7) : run.quietSpot(run.edgeIsland()));
}
const around = (w, from) => w.platforms.map((_, i) => i).filter((i) => i > from);
/** Solid ground near a spot, not inside a tree. */
const near = (run, at, r) => { const a = run.random() * 6.283, d = run.random() * r; return offThings(run.world, clampTo(run.world, at.x + Math.sin(a) * d, at.z + Math.cos(a) * d, 0.6), 1.2); };
/** An enormous piece of land is full of them: `n` packs, spread all over it. */
function crowd(run, i, n, share, extra = []) {
  const p = run.world.platforms[i], turn = run.random() * 6.283;
  for (let k = 0; k < n; k++) { const a = turn + (k / n) * 6.283, d = p.r * (k % 2 ? 0.35 : 0.65); run.packs.push({ i, at: { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d, r: 3 }, list: [...run.buy(run.budget * share), ...extra] }); }
}
const vast = (p) => p.r >= 12.9;
/** Enemies nap on their own bit of land, in plain sight, until somebody comes close or hits one. */
function packs(run) {
  const e = run.egg, w = run.world;
  for (const pack of run.packs) {
    const isle = w.platforms[pack.i], p = pack.at || isle; // on an enormous piece of land every pack has a corner of its own
    if (pack.out || isle.gone) continue;
    const close = (r) => [...run.live.map((q) => q.body), ...(e.thief ? [] : [e])].some((o) => dist(o, p) < p.r + r), doze = (x) => { x.doze = true; x.y = 0; pack.who.push(x); return x; };
    if (pack.who && (close(2.5) || pack.who.some((x) => !x.doze))) { pack.out = true; for (const x of pack.who) run.wake(x); if (pack.champion) run.emit('champion', {}); continue; }
    if (pack.who || !close(16) || (run.enemies.length > 22 && !pack.champion)) continue; // enough going on already
    pack.who = [];
    for (const t of pack.list) doze(run.spawn(t, pack.at ? near(run, pack.at, pack.at.r) : spotOn(w, pack.i, run.random)));
    if (pack.champion) for (let k = 0; k < run.champions; k++) doze(run.spawn(champion(run, k), spotOn(w, pack.i, run.random, 0, 0.4))).champion = true;
  }
}
function champion(run, k = 0) {
  const pool = Object.entries(ENEMIES).filter(([id, d]) => d.from <= run.stage + 1 && id !== 'nibbler').map(([id]) => id), kinds = Object.keys(AFFIXES);
  return `${pool[Math.floor(run.random() * pool.length)]}:${k ? kinds[1 + Math.floor(run.random() * 3)] : 'giant'}`;
}
function trailPacks(run, upTo) {
  const w = run.world, n = w.end;
  for (let i = 1; i <= upTo; i++) if (i !== w.far && vast(w.platforms[i])) crowd(run, i, 4 + Math.min(2, Math.floor(run.crowd / 2)), 0.2); else run.packs.push({ i, list: run.buy((run.budget / 6) * (w.platforms[i].r > 7 ? 1.4 : w.platforms[i].r < 4.5 ? 0.6 : 1) * (i === n ? 1.3 : 1)) });
  for (const i of w.side) { // a treasure, and somebody sleeping on it
    run.packs.push({ i, list: run.buy(run.budget / 8) });
    for (let k = 0; k < 4; k++) { const s = spotOn(w, i, run.random, 0.2, 0.6); run.dropLoot(s.x, s.z, 3, true); }
    run.dropLoot(w.platforms[i].x, w.platforms[i].z, 0, true);
  }
}
/** Dawdling is dangerous: after a while they come from behind. */
function dawdle(run, dt) {
  if (run.awake) run.busy = true; else if (run.busy) { run.busy = false; run.chaseT = Math.max(run.chaseT, 7); } // a moment to breathe after a fight
  if ((run.chaseT -= dt) > 0 || run.awake >= run.cap) return;
  run.chaseT = Math.max(4.5, 10 - run.stage * 0.3) / run.lv.foes;
  for (const t of run.buy(1 + run.budget * 0.09)) run.spawn(t, run.quietSpot(run.behind()));
}

// --- the islands ------------------------------------------------------------------------------
const travel = {
  start(run) { trailPacks(run, run.world.end); },
  step(run, dt) { packs(run); dawdle(run, dt); if (run.world.goalOpen && inNest(run)) run.clear(); },
};
export const TOSS_HOLD = 8;
export const ISLE = {
  trail: travel,
  danger: {
    start(run) { trailPacks(run, run.world.end); run.champions = run.stage < 12 ? 1 : run.stage < 30 ? 2 : 3; run.packs.push({ i: Math.ceil(run.world.end / 2), list: [], champion: true }); },
    step(run, dt) {
      travel.step(run, dt);
      const w = run.world;
      if (run.phase === 'play' && !w.goalOpen && run.packs.every((p) => !p.champion || p.who) && !run.enemies.some((x) => x.champion)) { w.goalOpen = true; run.emit('open', {}); }
    },
  },
  crumble: {
    start(run) {
      const w = run.world, gentle = run.level === 'chick', slack = Math.max(0.95, 1.28 - run.stage * 0.012) * (gentle ? 1.35 : 1); let t = gentle ? 11 : 7;
      run.falls = [];
      for (let i = 0; i < w.end; i++) { const l = w.links[i]; t += ((w.platforms[i].r + w.platforms[i + 1].r + 4) / 5) * slack + (l.gap ? 5 * slack : 0); run.falls.push({ i, t }); }
      const boing = Array(gentle ? 1 : run.stage > 14 ? 2 : 1).fill('boinger'); // one good bounce, and you are in the abyss too
      for (let i = 1; i <= w.end; i++) if (vast(w.platforms[i])) crowd(run, i, 3, 0.1, boing); else if (i % 2 === 0 || !gentle) run.packs.push({ i, list: [...run.buy(run.budget / 12), ...boing] });
    },
    step(run, dt) {
      packs(run);
      for (const f of run.falls) {
        if (f.done) continue;
        if ((f.t -= dt) < 3 && !f.warned) { f.warned = true; run.emit('quake', { i: f.i, t: 3 }); }
        if (f.t > 0) continue;
        f.done = true; sink(run.world, f.i); run.emit('sink', { i: f.i });
        const p = run.world.platforms[f.i];
        for (const x of run.enemies) if (!x.gone && dist(x, p) < p.r + 1 && !groundAt(run.world, x.x, x.z)) run.beat(x, null, true);
        if (!groundAt(run.world, run.egg.safe.x, run.egg.safe.z)) { const q = run.world.platforms[f.i + 1]; run.egg.safe = offThings(run.world, { x: q.x, z: q.z }); }
      }
      if (inNest(run)) run.clear();
    },
  },
  guard: {
    start(run) { run.need = by(run.world.size, 26, 32, 38, 45); },
    step(run, dt) {
      run.nestNow(inNest(run, 2.6));
      if (run.inNest && (run.have += dt) >= run.need) return run.clear();
      waves(run, dt, 5.5, 0.2, around(run.world, 0));
    },
  },
  hunt: {
    start(run) { run.need = Math.round((8 + run.crowd * 3.5) * by(run.world.size, 0.8, 1, 1.3, 1.6) * (1 + Math.min(1.2, run.stage * 0.03))); run.waveT = 1.5; run.nth = 0; },
    beaten(run) { run.have++; },
    step(run, dt) {
      if (run.have >= run.need) return run.clear();
      if (!run.awake) run.waveT = Math.min(run.waveT, 0.5);
      if (run.have >= run.need / 2 && !run.halfway) { run.halfway = true; run.emit('champion', {}); for (let k = 0; k < 1 + Math.floor(run.stage / 20); k++) run.spawn(champion(run, k), run.quietSpot(run.edgeIsland())); }
      if (run.waveT <= dt && run.awake < run.cap && ++run.nth % 5 === 0) run.spawn(champion(run, 1), run.quietSpot(run.edgeIsland())); // every fifth wave brings a tough one
      waves(run, dt, 3, 0.33, run.random() < 0.6 ? around(run.world, 0) : []);
    },
  },
  toss: {
    start(run) { run.need = Math.round((6 + Math.min(5, run.crowd) * 1.5) * by(run.world.size, 0.85, 1, 1.15, 1.3)); },
    caught(run, far) { if (far >= TOSS_FAR) { run.have++; run.best = Math.max(run.best || 0, run.have); run.emit('count', { n: run.have }); } else run.emit('short', {}); },
    dropped(run) { if (run.have > run.best >> 1) { run.have = Math.max(run.best >> 1, run.have - 1); // half of the best so far is safe
      run.emit('lost', { n: run.have }); } },
    step(run, dt) {
      if (run.have >= run.need) return run.clear();
      const p = run.players.get(run.egg.holder);
      if (p && p.heldT > TOSS_HOLD) { p.heldT -= 3; if (run.have > run.best >> 1) { run.have--; run.emit('lost', { n: run.have, slow: p.id }); } }
      waves(run, dt, 6, 0.16);
    },
  },
  hop: {
    start(run) { run.need = by(run.world.size, 3, 4, 5, 6); },
    step(run, dt) {
      const w = run.world;
      if (inNest(run, 2.2)) {
        if (++run.have >= run.need) return run.clear();
        const here = w.end, next = w.platforms.map((_, i) => i).filter((i) => i && i !== here && i !== run.lastNest);
        run.lastNest = here; w.end = next[Math.floor(run.random() * next.length)] ?? 0; w.goal = { x: w.platforms[w.end].x, z: w.platforms[w.end].z };
        run.healEgg(2); run.emit('goal', { ...w.goal, end: w.end, n: run.have });
      }
      waves(run, dt, 6.5, 0.13);
    },
  },
  heist: { // the gang sleeps on the last island, the egg in the biggest one's paws
    start(run) {
      const w = run.world, e = run.egg, p = w.platforms[w.far];
      trailPacks(run, w.far - 1);
      const boss = run.spawn('bandit:giant', { x: p.x, z: p.z }), gang = Array.from({ length: 1 + Math.min(4, Math.round(run.crowd * 0.6)) }, () => run.spawn('bandit', spotOn(w, w.far, run.random, 0.4, 0.8)));
      for (const x of [boss, ...gang]) x.doze = true;
      Object.assign(e, { thief: boss.id, x: p.x, y: 2, z: p.z, safe: { x: p.x, z: p.z } }); boss.carry = true; boss.bite = 1.5;
      run.packs.push({ i: w.far, list: [], who: [boss, ...gang] });
    },
    step(run, dt) {
      packs(run);
      if (run.egg.holder && !run.got) { run.got = true; run.chaseT = 5; run.emit('got', {}); }
      if (!run.got) return;
      dawdle(run, dt);
      if (inNest(run)) run.clear();
    },
  },
  sunbeam: {
    start(run) { run.need = by(run.world.size, 26, 30, 35, 40); run.spots = [{ x: 0, z: 0, r: run.lv.guard ? 4 : 3.2, k: 0, on: 0 }]; },
    step(run, dt) {
      const s = run.spots[0], e = run.egg;
      if (!s.to || dist(s, s.to) < 0.3) do s.to = spotOn(run.world, 0, run.random, 0, 0.8); while (dist(s, s.to) < 4);
      const d = dist(s, s.to), v = Math.min(d, (2 + Math.min(1.6, run.stage * 0.04)) * (run.lv.guard ? 0.75 : 1) * dt);
      s.x += ((s.to.x - s.x) / d) * v; s.z += ((s.to.z - s.z) / d) * v;
      s.on = !e.thief && dist(e, s) < s.r ? 1 : 0; s.k = run.have / run.need;
      if (s.on && (run.have += dt) >= run.need) return run.clear();
      waves(run, dt, 5, 0.2, around(run.world, 0));
    },
  },
  stones: {
    start(run) {
      const n = run.all.length; run.round = 0; run.rounds2go = by(run.world.size, 3, 4, 5, 6); run.many = Math.min(8, 3 + n);
      run.glow = (Math.ceil(run.many / n) * 2.7 + 5) * (run.lv.guard ? 1.4 : 1) - Math.min(2.5, run.stage * 0.06); run.need = run.many * run.rounds2go; layStones(run);
    },
    step(run, dt) {
      for (const s of run.spots) {
        const here = run.live.some((p) => p.body.grounded && dist(p.body, s) < s.r);
        if (here) { if ((s.k += dt / 1.1) >= 1) { if (!s.on) run.emit('glow', { x: s.x, z: s.z }); s.k = 1; s.on = 1; } } else if ((s.k -= dt / (s.on ? run.glow : 1.5)) <= 0) s.k = s.on = 0;
      }
      run.have = run.round * run.many + run.spots.filter((s) => s.on).length;
      if (run.have >= run.need) return run.clear();
      if (run.spots.every((s) => s.on)) { run.round++; run.healEgg(3); run.emit('round', { n: run.round, of: run.rounds2go }); layStones(run); }
      waves(run, dt, 5.5, 0.18, around(run.world, 0));
    },
  },
  harvest: {
    start(run) { run.need = by(run.world.size, 20, 22, 25, 28); run.rainT = 0; run.waveT = 6; },
    step(run, dt) {
      if ((run.have += dt) >= run.need) return run.clear();
      for (run.rainT -= dt; run.rainT <= 0 && run.have < run.need - 2; run.rainT += 0.7 / (0.6 + run.crowd * 0.35)) { const s = spotOn(run.world, 0, run.random, 0, 0.92), k = run.random(); run.dropLoot(s.x, s.z, k < 0.03 ? 0 : k < 0.13 ? 3 : 1); }
      if ((run.waveT -= dt) <= 0) { run.waveT = 8; for (let k = 0; k < 1 + run.stage / 12 && run.awake < run.cap; k++) run.spawn('bandit', run.quietSpot(0)); }
    },
  },
  stampede: {
    start(run) { run.need = by(run.world.size, 22, 26, 30, 34); run.waveT = 2; },
    step(run, dt) {
      if ((run.have += dt) >= run.need) return run.clear();
      if ((run.waveT -= dt) > 0 || run.have > run.need - 1.4) return;
      run.waveT = Math.max(0.75, 2.1 - run.stage * 0.03) / (0.7 + 0.3 * run.lv.foes);
      const R = run.world.platforms[0].r, list = run.live.map((p) => p.body), aim = run.random() < 0.6 && list.length ? list[Math.floor(run.random() * list.length)] : spotOn(run.world, 0, run.random, 0, 0.8);
      const h = run.random() * 6.283, ux = Math.sin(h), uz = Math.cos(h), n = 1 + (run.stage > 8 && run.random() < 0.4 ? 1 : 0) + (run.stage > 22 && run.random() < 0.4 ? 1 : 0);
      for (let k = 0; k < n; k++) { // side by side, right across the island
        const s = (k - (n - 1) / 2) * 3.4, x = aim.x + uz * s, z = aim.z - ux * s, b = x * ux + z * uz, half = Math.sqrt(Math.max(0, R * R - (x * x + z * z - b * b)));
        if (half < 2) continue;
        const x0 = x - ux * (b + half + 1), z0 = z - uz * (b + half + 1), len = half * 2 + 2;
        run.zone(x0, z0, 1.35, 1.3, () => { const r = run.spawn('ram', { x: x0, z: z0 }); Object.assign(r, { lane: len, h }); }, { line: [h, len], kind: 'line' });
      }
    },
  },
  boss: {
    start(run) {
      const both = run.stage > 2 * TEN && run.random() < 0.4, kinds = both ? ['baron', 'stormclaw'] : [run.stage <= TEN ? 'baron' : run.random() < 0.45 ? 'baron' : 'stormclaw'];
      run.bosses = kinds.map((k, i) => run.spawn(k, { x: both ? (i ? 4 : -4) : 0, z: -7 }));
      if (both) for (const b of run.bosses) b.hp = b.max = b.max * 0.65;
      run.boss = run.bosses[0];
    },
    step(run) { run.boss = run.bosses.find((b) => !b.gone) || run.boss; if (run.bosses.every((b) => b.gone)) run.clear(); },
  },
  hatch: {
    start(run) { trailPacks(run, run.world.end - 1); run.need = by(run.world.size, 30, 35, 40, 46); run.champions = 0; },
    step(run, dt) {
      packs(run);
      run.nestNow(inNest(run, 2.8));
      if (!run.nested) { dawdle(run, dt); if (!run.inNest) return; run.nested = true; run.waveT = 2.5; run.emit('nested', {}); }
      if (run.inNest && (run.have += dt) >= run.need) return run.hatch();
      waves(run, dt, 5.5, 0.2, around(run.world, run.world.end));
      if (run.have > run.need / 2 && !run.halfway) { run.halfway = true; run.emit('champion', {}); for (let k = 0; k < 1 + Math.floor(run.stage / 20); k++) run.spawn(champion(run, k), spotOn(run.world, run.world.platforms.length - 1, run.random, 0, 0.5)); }
    },
  },
  spring: { start() {}, step() {} }, market: { start() {}, step() {} },
};

// --- what each biome does to you --------------------------------------------------------------
/** After the last biome every trick comes back, two at a time. */
export const twistsOf = (stage) => { const a = ageOf(stage), t = [BIOMES[biomeOf(stage)].twist]; if (a >= BIOMES.length) t.push(BIOMES[1 + (a % (BIOMES.length - 1))].twist); return t; };
export function stepBiome(run, dt) {
  const tw = run.twists;
  if (!tw[0] || (run.biomeT -= dt) > 0) return;
  run.biomeT = 1.5;
  const hard = 1 + Math.max(0, ageOf(run.stage) - 4) * 0.25, at = run.live.map((p) => p.body);
  if (!at.length) return;
  if (tw.includes('wind') && !run.wind && run.random() < 0.14 * hard) { const a = run.random() * 6.28; run.wind = { x: Math.sin(a) * 3.4, z: Math.cos(a) * 3.4, t: 3 }; run.emit('gust', {}); }
  const drop = (n, r, t, hit) => {
    for (let k = 0; k < n; k++) {
      const p = at[Math.floor(run.random() * at.length)], s = k ? { x: p.x + (run.random() - 0.5) * 12, z: p.z + (run.random() - 0.5) * 12 } : p;
      if (!groundAt(run.world, s.x, s.z) || run.type === 'hatch' && dist(s, run.world.goal) < 3.5) continue; // never right on a nest that cannot be moved
      const { x, z } = clampTo(run.world, s.x, s.z, 0.5);
      run.zone(x, z, r, t, () => hit(x, z), {});
      if (t > 1.2) run.emit('lob', { id: 0, x, z, t, kind: 'rock' });
    }
  };
  if (tw.includes('rocks') && run.random() < 0.55 * hard) drop(1 + Math.floor(hard), 1.8, 1.5, (x, z) => { run.emit('boom', { x, z, r: 1.8 }); run.strike(x, z, 1.8, { egg: 2, push: 8 }); for (const e of run.enemies) if (!e.boss && dist(e, { x, z }) < 1.8 + e.r) run.hit(e, 4, null, { sky: true }); });
  if (tw.includes('bolts')) { // only those who stand about
    const lazy = run.live.filter((p) => (p.idleT = Math.hypot(p.body.x - (p.wasX ?? 99), p.body.z - (p.wasZ ?? 99)) < 2 ? (p.idleT || 0) + 1 : 0) >= 2); for (const p of run.live) { p.wasX = p.body.x; p.wasZ = p.body.z; }
    for (const p of lazy.slice(0, 2)) { p.idleT = 0; const { x, z } = p.body; run.zone(x, z, 1.7, 1.1, () => { run.emit('bolt', { x, z }); run.strike(x, z, 1.7, { egg: 1, push: 6 }); }, {}); }
  }
}
