// What every enemy does. Each has a state `st`, a timer `t` and a warning before anything that hurts.
import { ENEMIES, BOSSES } from '../shared/data.js';
import { clampTo, groundAt, nodeAt } from '../shared/sim.js';
import { wayTo, spotOn } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const head = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export function makeEnemy(run, type, at, affix) {
  const d = ENEMIES[type] || BOSSES[type], boss = !!BOSSES[type], giant = affix === 'giant';
  const hp = boss ? d.hp * (0.1 + 0.5 * run.crowd) * (0.6 + 0.4 * run.lv.foes) : d.hp * (1 + 0.07 * (run.stage - 1)) * (giant ? 3 : affix ? 2 : 1) * (0.75 + 0.07 * run.crowd);
  return {
    id: run.nextId++, type, boss, affix, x: at.x, z: at.z, y: d.fly ? 2.6 : 0, h: Math.PI, r: d.r * (giant ? 1.8 : affix ? 1.3 : 1), hp, max: hp, speed: (d.speed || 5) * (affix === 'speedy' ? 1.5 : 1), pace: affix === 'speedy' ? 1.5 : 1,
    st: 'go', t: 1 + run.random() * 1.5, stun: 0.5, frozen: 0, sleep: 0, burn: 0, slow: 0, kx: 0, kz: 0, kT: 0, hopT: 0, hitT: 0, bite: 0, n: 0, a: run.random() * 6.28, under: false, spiky: false, carry: false, gone: false, vy: 0, nth: 0,
  };
}
/** The egg if it matters to this enemy, and whoever carries it. */
const prize = (run) => { const e = run.egg; return e.hatched ? (run.near(run.live.map((p) => p.body), e.hatched, 99)[0] || e.hatched) : e; };
const birds = (run) => run.live.map((p) => p.body);

function walk(run, e, to, dt, k = 1) {
  const way = wayTo(run.world, (x, z) => nodeAt(run.world, x, z), e.x, e.z, to.x, to.z);
  if (way.hop && !e.fly) { // jump the gap
    e.hopT = 0.8; e.hop = { x0: e.x, z0: e.z, x1: way.x, z1: way.z }; e.h = head(e, way); return;
  }
  const d = dist(e, way);
  if (d < 0.05) return;
  const s = Math.min(d, e.speed * k * (1 - e.slow) * dt), ux = (way.x - e.x) / d, uz = (way.z - e.z) / d;
  let x = e.x + ux * s, z = e.z + uz * s;
  for (const o of run.world.obstacles) { // slide round things
    const ox = x - o.x, oz = z - o.z, m = Math.hypot(ox, oz), min = o.r + e.r * 0.8;
    if (m < min && !e.boss) { const side = uz * ox - ux * oz > 0 ? 1 : -1; x = o.x + (ox / m) * min - (oz / m) * side * s; z = o.z + (oz / m) * min + (ox / m) * side * s; }
  }
  const p = clampTo(run.world, x, z, 0.3);
  e.x = p.x; e.z = p.z; e.h = Math.atan2(ux, uz);
}
/** Runs along a line and hurts whatever it meets. Returns true when it is over. */
function rush(run, e, speed, dt, o) {
  const x = e.x + Math.sin(e.h) * speed * dt, z = e.z + Math.cos(e.h) * speed * dt, wall = !o.fly && run.world.obstacles.some((k) => k.kind !== 'mushroom' && Math.hypot(k.x - x, k.z - z) < k.r + e.r * 0.7);
  run.strike(e.x, e.z, e.r + 0.35, { egg: o.egg, push: o.push || 13, ux: Math.sin(e.h), uz: Math.cos(e.h), src: e });
  if (!o.fly && (wall || !groundAt(run.world, x, z))) return 'wall';
  e.x = x; e.z = z;
  return (e.t -= dt) <= 0;
}

export function stepEnemy(run, e, dt) {
  const d = ENEMIES[e.type] || BOSSES[e.type];
  e.hitT = Math.max(0, e.hitT - dt); e.frozen = Math.max(0, e.frozen - dt); e.sleep = Math.max(0, e.sleep - dt); e.bite = Math.max(0, e.bite - dt);
  if (e.shield) e.shield = Math.max(0, e.shield - dt);
  if (e.burn > 0) { e.burn -= dt; if ((e.burnT = (e.burnT || 0) + dt) >= 0.5) { e.burnT = 0; run.hit(e, 0.5 * e.burnD, run.players.get(e.burnBy), { quiet: true, sky: true }); if (e.gone) return; } }
  if (e.kT > 0) { // knocked: can go over the edge
    e.kT -= dt; e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= 1 - 4 * dt; e.kz *= 1 - 4 * dt;
    if (!d.fly && !groundAt(run.world, e.x, e.z, 0.2)) { run.beat(e, run.players.get(e.by), true); return; }
    return;
  }
  if (e.frozen > 0 || e.sleep > 0) return;
  if (e.stun > 0) { e.stun -= dt; e.spiky = false; if (d.fly && !e.boss) e.y = Math.max(0.9, e.y - dt * 4); return; }
  if (e.hopT > 0) {
    e.hopT -= dt; const k = 1 - Math.max(0, e.hopT) / 0.8;
    e.x = e.hop.x0 + (e.hop.x1 - e.hop.x0) * k; e.z = e.hop.z0 + (e.hop.z1 - e.hop.z0) * k; e.y = Math.sin(k * Math.PI) * 2.4;
    if (e.hopT <= 0) e.y = 0;
    return;
  }
  AI[e.type](run, e, dt * e.pace, d);
  e.slow = 0;
}

const AI = {
  nibbler(run, e, dt, d) {
    const p = prize(run);
    if (dist(e, p) > e.r + 0.9 || p.y > 3) walk(run, e, p, dt);
    else if (e.bite <= 0) { e.bite = 0.9; e.h = head(e, p); run.emit('bite', { id: e.id }); run.strike(e.x, e.z, e.r + 1, { egg: d.egg, heavy: false, push: 5, src: e }); }
  },
  hedgehog(run, e, dt, d) {
    e.t -= dt;
    if (e.st === 'go' && e.t <= 0) { e.st = 'warn'; e.t = 0.45; e.wind = true; } else if (e.st === 'warn' && e.t <= 0) { e.st = 'spike'; e.t = 1.7; e.spiky = true; e.wind = false; } else if (e.st === 'spike' && e.t <= 0) { e.st = 'go'; e.t = 2.2; e.spiky = false; }
    const p = run.near([...birds(run), prize(run)], e, 99)[0];
    if (!p || e.st === 'warn') return;
    if (dist(e, p) > e.r + 0.7) walk(run, e, p, dt, e.spiky ? 1.5 : 1);
    if (e.bite <= 0 && dist(e, p) < e.r + 1) { e.bite = 1.1; run.strike(e.x, e.z, e.r + 0.7, { egg: d.egg, heavy: e.spiky, push: 7, src: e }); }
  },
  crow(run, e, dt, d) {
    const p = prize(run);
    e.t -= dt;
    if (e.st === 'go') {
      e.a += dt * 0.9; e.y += (2.7 - e.y) * Math.min(1, dt * 3);
      const tx = p.x + Math.cos(e.a) * 5.5, tz = p.z + Math.sin(e.a) * 5.5, m = Math.hypot(tx - e.x, tz - e.z) || 1, s = Math.min(m, e.speed * (1 - e.slow) * dt);
      e.x += ((tx - e.x) / m) * s; e.z += ((tz - e.z) / m) * s; e.h = head(e, p);
      if (e.t <= 0 && dist(e, p) < 9) { e.st = 'aim'; e.t = 0.85; e.h = head(e, p); e.wind = true; run.zone(e.x, e.z, 0.9, 0.85 / e.pace, null, { line: [e.h, 13], kind: 'line' }); }
    } else if (e.st === 'aim') { e.y += (1 - e.y) * Math.min(1, dt * 4); if (e.t <= 0) { e.st = 'swoop'; e.t = 0.75; e.wind = false; } }
    else if (e.st === 'swoop') { e.y = 0.8; if (rush(run, e, 17 / e.pace, dt, { egg: d.egg, fly: true, push: 9 })) { e.st = 'rest'; e.t = 1.4; } }
    else if (e.t <= 0) { e.st = 'go'; e.t = 2.2 + run.random() * 1.5; } else if (!groundAt(run.world, e.x, e.z)) { const s = clampTo(run.world, e.x, e.z, 0.6); e.x += (s.x - e.x) * dt * 5; e.z += (s.z - e.z) * dt * 5; }
  },
  frog(run, e, dt, d) {
    const p = run.near([prize(run), ...birds(run)], e, 99)[0];
    e.t -= dt;
    if (!p) return;
    const m = dist(e, p), far = { x: e.x + ((e.x - p.x) / m) * 4, z: e.z + ((e.z - p.z) / m) * 4 };
    if (m > 9) walk(run, e, p, dt); else if (m < 4.5 && groundAt(run.world, far.x, far.z)) walk(run, e, far, dt, 0.8); else e.h = head(e, p);
    if (e.t > 0 || m > 12) return;
    e.t = 2.7;
    const x = p.x + (p.vx || 0) * 0.3, z = p.z + (p.vz || 0) * 0.3;
    run.emit('lob', { id: e.id, x, z, t: 1.05, kind: 'bubble' });
    run.zone(x, z, 1.5, 1.05, () => run.strike(x, z, 1.5, { egg: d.egg, heavy: false, push: 4 }), {});
  },
  bandit(run, e, dt) {
    const g = run.egg;
    e.t -= dt;
    if (e.carry) { // away with it: back the way the flock came
      if (e.st !== 'flee') { e.st = 'flee'; e.goal = run.world.links.length ? run.world.start : spotOn(run.world, 0, run.random, 0.7, 0.9); }
      walk(run, e, e.goal, dt, 0.92);
      if (dist(e, e.goal) < 1.2) e.goal = spotOn(run.world, nodeAt(run.world, e.x, e.z), run.random, 0.4, 0.9);
      if (e.bite <= 0) { e.bite = 1; run.hurtEgg(1.5); }
      return;
    }
    if (g.hatched) return AI.nibbler(run, e, dt, { egg: 1 });
    const take = () => { g.holder = 0; g.air = false; g.thief = e.id; e.carry = true; e.bite = 1.5; run.emit('steal', { id: e.id }); };
    if (e.st === 'lunge') { e.y = Math.sin(Math.max(0, e.t / 0.4) * Math.PI) * 0.9; const s = clampTo(run.world, e.x + Math.sin(e.h) * 11 * dt, e.z + Math.cos(e.h) * 11 * dt, 0.4); e.x = s.x; e.z = s.z; if (dist(e, g) < 1.5 && !g.thief && !run.safe(g)) { const p = run.players.get(g.holder); if (!p || p.safeT <= 0) { if (p) { p.noCatch = 1; p.body.stunT = 0.3; } e.y = 0; return take(); } } if (e.t <= 0) { e.y = 0; e.st = 'go'; e.t = 1.6; } return; }
    if (e.st === 'aim') { if (e.t <= 0) { e.st = 'lunge'; e.t = 0.4; e.wind = false; } return; }
    if (!g.holder && !g.thief && !g.air && dist(e, g) < 1.3 && !run.safe(g)) return take();
    walk(run, e, g, dt);
    if (g.holder && e.t <= 0 && dist(e, g) < 4) { e.st = 'aim'; e.t = 0.55; e.h = head(e, g); e.wind = true; run.emit('warn', { id: e.id }); }
  },
  ram(run, e, dt, d) {
    const p = run.near([prize(run), ...birds(run)], e, 99)[0];
    e.t -= dt;
    if (e.st === 'charge') { const r = rush(run, e, 15, dt, { egg: d.egg, push: 15 }); if (r) { e.st = 'go'; e.t = 2.4; e.stun = r === 'wall' ? 2.2 : 1.3; run.emit('thump', { x: e.x, z: e.z }); } return; }
    if (e.st === 'aim') { if (e.t <= 0) { e.st = 'charge'; e.t = 0.85; e.wind = false; } return; }
    if (!p) return;
    walk(run, e, p, dt);
    if (e.t <= 0 && dist(e, p) < 9) { e.st = 'aim'; e.t = 0.95; e.h = head(e, p); e.wind = true; run.zone(e.x, e.z, e.r + 0.3, 0.95 / e.pace, null, { line: [e.h, 12], kind: 'line' }); }
  },
  cloud(run, e, dt, d) {
    const p = prize(run), m = dist(e, p);
    e.t -= dt; e.y += (1.5 - e.y) * Math.min(1, dt * 2);
    if (e.st === 'aim') { if (e.t <= 0) { e.st = 'go'; e.t = 2.4; e.wind = false; } return; }
    if (m > 0.6) { const s = e.speed * (1 - e.slow) * dt; e.x += ((p.x - e.x) / m) * s; e.z += ((p.z - e.z) / m) * s; e.h = head(e, p); }
    if (e.t <= 0 && m < 3.5) { e.st = 'aim'; e.t = 1; e.wind = true; const { x, z } = e, r = 2.3 * (e.affix === 'giant' ? 1.4 : 1); run.zone(x, z, r, 1 / e.pace, () => { if (e.gone) return; run.emit('bolt', { x, z }); run.strike(x, z, r, { egg: d.egg, push: 8 }); }, {}); }
  },
  mole(run, e, dt, d) {
    const p = prize(run);
    e.t -= dt;
    if (e.st === 'go') { e.under = true; if (dist(e, p) > 0.7) walk(run, e, p, dt); if (e.t <= 0 && dist(e, p) < 2.2) { e.st = 'aim'; e.t = 1; const { x, z } = e; run.zone(x, z, 1.8, 1 / e.pace, () => { if (!e.gone) run.strike(x, z, 1.8, { egg: d.egg, push: 10 }); }, { kind: 'dig' }); } }
    else if (e.st === 'aim') { if (e.t <= 0) { e.st = 'up'; e.t = 3; e.under = false; run.emit('thump', { x: e.x, z: e.z }); } }
    else if (e.t <= 0) { e.st = 'go'; e.t = 1.2; }
  },

  // --- bosses ---
  baron(run, e, dt) {
    const g = run.egg, mad = e.hp < e.max / 2 ? 1.3 : 1, next = (st, t) => { e.st = st; e.t = t; };
    e.t -= dt * mad; e.tired = e.st === 'rest';
    if (e.carry) {
      if (!e.goal || dist(e, e.goal) < 1.5) e.goal = spotOn(run.world, 0, run.random, 0.5, 0.85);
      walk(run, e, e.goal, dt, 1.05);
      if (e.bite <= 0) { e.bite = 1; run.hurtEgg(2); }
      return;
    }
    const p = run.near(birds(run), e, 99)[0] || g;
    switch (e.st) {
      case 'rest': if (e.t <= 0) next('go', 0.8); return;
      case 'go': {
        walk(run, e, p, dt, 0.6);
        if (e.t > 0) return;
        const move = ['charge', 'bombs', 'leap', 'charge', 'call'][e.nth++ % 5];
        e.n = move === 'charge' ? (mad > 1 ? 3 : 2) : 0;
        return next(move, 0);
      }
      case 'charge': e.h = head(e, p); e.wind = true; run.zone(e.x, e.z, 1.9, 0.9 / mad, null, { line: [e.h, 15], kind: 'line' }); return next('aim', 0.9);
      case 'aim': if (e.t <= 0) { e.wind = false; next('rush', 0.9); } return;
      case 'rush': if (rush(run, e, 16, dt, { egg: 6, push: 16 })) { run.emit('thump', { x: e.x, z: e.z }); if (--e.n > 0) next('charge', 0); else next('rest', 3); } return;
      case 'bombs':
        for (const q of [...birds(run), ...Array.from({ length: 3 }, () => spotOn(run.world, 0, run.random, 0.1, 0.9))]) { const x = q.x, z = q.z; run.emit('lob', { id: e.id, x, z, t: 1.3, kind: 'bomb' }); run.zone(x, z, 2.1, 1.3, () => { run.emit('boom', { x, z, r: 2.1 }); run.strike(x, z, 2.1, { egg: 5, push: 12 }); }, {}); }
        return next('rest', 2.8);
      case 'leap': {
        if (g.hatched) return next('rest', 1);
        const { x, z } = g, s = clampTo(run.world, x, z, 0.6);
        e.hopT = 0; e.jump = { x0: e.x, z0: e.z, x1: s.x, z1: s.z }; e.h = head(e, s);
        run.zone(s.x, s.z, 2.4, 1.2 / mad, null, {}); return next('air', 1.2);
      }
      case 'air': {
        const k = Math.min(1, 1 - e.t / 1.2); e.x = e.jump.x0 + (e.jump.x1 - e.jump.x0) * k; e.z = e.jump.z0 + (e.jump.z1 - e.jump.z0) * k; e.y = Math.sin(k * Math.PI) * 6;
        if (e.t > 0) return;
        e.y = 0; run.emit('boom', { x: e.x, z: e.z, r: 2.4 }); run.strike(e.x, e.z, 2.4, { egg: 4, push: 12 });
        if (!g.thief && dist(e, g) < 3 && !run.safe(g)) { g.holder = 0; g.air = false; g.thief = e.id; e.carry = true; e.grip = 4 + 2 * run.crowd; e.goal = null; e.bite = 1.5; run.emit('steal', { id: e.id }); return; }
        return next('rest', 2.6);
      }
      case 'call': for (let i = 0; i < 2 + run.crowd; i++) run.spawn('nibbler', spotOn(run.world, 0, run.random, 0.75, 0.92)); run.emit('whistle', { id: e.id }); return next('rest', 2);
      default: next('go', 1);
    }
  },
  stormclaw(run, e, dt) {
    const mad = (e.hp < e.max / 2 ? 1.2 : 1) * (run.slowBoss > 0 ? 0.65 : 1), next = (st, t) => { e.st = st; e.t = t; };
    run.slowBoss = Math.max(0, run.slowBoss - dt);
    e.t -= dt * mad; e.tired = e.st === 'rest';
    const p = run.near([...birds(run), prize(run)], e, 99)[Math.floor(run.random() * 2)] || prize(run);
    const up = (y) => { e.y += (y - e.y) * Math.min(1, dt * 3); };
    switch (e.st) {
      case 'go': {
        e.a += dt * 0.7; up(4.5);
        const tx = Math.cos(e.a) * 9, tz = Math.sin(e.a) * 9; e.x += (tx - e.x) * dt * 1.6; e.z += (tz - e.z) * dt * 1.6; e.h = head(e, { x: 0, z: 0 });
        if (e.t > 0) return;
        const move = ['dive', 'rain', 'dive', 'gust', 'call'][e.nth++ % 5];
        e.n = move === 'dive' ? 3 : 0;
        return next(move, 0);
      }
      case 'dive': e.h = head(e, p); e.wind = true; run.zone(e.x, e.z, 1.8, 1 / mad, null, { line: [e.h, 24], kind: 'line' }); return next('aim', 1);
      case 'aim': up(1.2); if (e.t <= 0) { e.wind = false; next('rush', 1.25); } return;
      case 'rush': e.y = 0.9; if (rush(run, e, 19, dt, { egg: 5, push: 15, fly: true })) { if (--e.n > 0) next('back', 0.5); else next('land', 0.8); } return;
      case 'back': if (e.t <= 0) next('dive', 0); return;
      case 'rain':
        up(4.5);
        for (const q of [...birds(run), ...Array.from({ length: 6 }, () => spotOn(run.world, 0, run.random, 0, 0.92))]) { const x = q.x, z = q.z, t = 1.1 + run.random() * 0.9; run.zone(x, z, 1.6, t, () => { run.emit('feather', { x, z }); run.strike(x, z, 1.6, { egg: 4, push: 7, heavy: run.random() < 0.5 }); }, {}); }
        return next('pause', 2.4);
      case 'pause': up(4.5); if (e.t <= 0) next('land', 0.8); return;
      case 'gust': { const a = run.random() * 6.28; run.wind = { x: Math.sin(a) * 4.2, z: Math.cos(a) * 4.2, t: 4 }; run.emit('gust', {}); return next('pause', 3); }
      case 'call': for (let i = 0; i < 1 + run.crowd * 0.5; i++) { const s = spotOn(run.world, 0, run.random, 0.8, 0.95); run.spawn(i % 2 ? 'cloud' : 'crow', s); } run.emit('whistle', { id: e.id }); return next('pause', 1);
      case 'land': { const s = clampTo(run.world, e.x * 0.6, e.z * 0.6, 1); e.x += (s.x - e.x) * dt * 4; e.z += (s.z - e.z) * dt * 4; up(0); if (e.t <= 0) { e.y = 0; next('rest', 4.2); } return; }
      case 'rest': e.y = 0; if (e.t <= 0) next('go', 1.6); return;
      default: next('go', 1);
    }
  },
};
