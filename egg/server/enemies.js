// What every enemy does. Each has a state `st`, a timer `t` and a warning before anything that hurts.
import { ENEMIES, BOSSES, foeHealth } from '../shared/data.js';
import { clampTo, groundAt, nodeAt } from '../shared/sim.js';
import { wayTo, spotOn } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const head = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export function makeEnemy(run, type, at, affix) {
  const d = ENEMIES[type] || BOSSES[type], boss = !!BOSSES[type], giant = affix === 'giant';
  const hp = boss ? d.hp * (0.1 + 0.5 * run.crowd) * run.lv.boss * foeHealth(run.stage) * 0.7 : d.hp * foeHealth(run.stage) * (giant ? 3 : affix ? 2 : 1) * (0.75 + 0.07 * run.crowd);
  return {
    id: run.nextId++, type, boss, affix, x: at.x, z: at.z, y: d.fly ? 2.6 : 0, h: Math.PI, r: d.r * (giant ? 1.8 : affix ? 1.3 : 1), hp, max: hp, speed: (d.speed || 5) * (run.lv.speed || 1) * (affix === 'speedy' ? 1.5 : 1), pace: (affix === 'speedy' ? 1.5 : 1) * (boss ? 1 : 0.75 ** run.sup('time')),
    st: 'go', t: 1 + run.random() * 1.5, stun: 0.5, frozen: 0, sleep: 0, burn: 0, slow: 0, kx: 0, kz: 0, kT: 0, hopT: 0, hitT: 0, bite: 0, n: 0, a: run.random() * 6.28, under: false, spiky: false, carry: false, gone: false, vy: 0, nth: 0,
  };
}
/** The egg if it matters to this enemy, and whoever carries it. */
const prize = (run) => run.egg;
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
  if (run.strike(e.x, e.z, e.r + 0.35, { egg: e.struck ? 0 : o.egg, push: o.push || 13, ux: Math.sin(e.h), uz: Math.cos(e.h), src: e })) e.struck = true; // one charge, one knock on the egg
  if (!o.fly && (wall || !groundAt(run.world, x, z))) return 'wall';
  e.x = x; e.z = z;
  return e.t <= 0;
}

/** On harder levels a boss sometimes only pretends, then attacks for real after a shorter warning. What gives it away: it does not
 *  tremble while it pretends. Returns how long to warn, in seconds. */
function bluff(run, e, t) {
  const again = e.faked;
  e.faked = false; e.feint = !again && run.random() < (run.lv.fake || 0); e.wind = !e.feint;
  return again ? Math.max(0.6, t * 0.72) : t;
}
/** The moment it stops pretending. */
function fooled(run, e) {
  if (!e.feint || !e.zone || e.zone.t > 0.28) return false;
  run.unzone(e.zone); Object.assign(e, { zone: null, feint: false, faked: true }); run.emit('feint', { id: e.id });
  return true;
}
/** A boss marks a line towards `p`, and runs along it next. */
function markLine(run, e, p, r, len, t, mad) {
  e.h = head(e, p); t = bluff(run, e, t / mad);
  e.zone = run.zone(e.x, e.z, r, t, null, { line: [e.h, len], kind: 'line' });
  e.st = 'aim'; e.t = t * mad;
}
/** Bosses do not like birds at their feet: a stomp, after a warning, for everybody who stays close. Not on Chick. */
const crowded = (run, e) => !run.lv.calm && !(e.stompT > 0) && birds(run).some((b) => dist(b, e) < e.r + 1.9);
function stomp(run, e, dt, mad) {
  if (e.st !== 'stomp' || fooled(run, e)) {
    const r = e.r + 2.2, t = bluff(run, e, (0.95 * Math.sqrt(run.lv.rest)) / mad), { x, z } = e; // gentler levels warn longer
    Object.assign(e, { st: 'stomp', t: 0, y: 0, stompT: 5 });
    e.zone = run.zone(x, z, r, t, () => { e.y = 0; if (e.gone) return; run.emit('boom', { x, z, r }); run.strike(x, z, r, { egg: 3, push: 14, src: e }); }, {});
  } else if (e.zone) e.y = e.zone.t < 0.4 ? Math.sin((1 - e.zone.t / 0.4) * Math.PI) * 1.3 : 0; // up it goes
  else { e.y = 0; e.wind = false; return true; }
  return false;
}

export function stepEnemy(run, e, dt) {
  const d = ENEMIES[e.type] || BOSSES[e.type];
  if (e.lane) { // part of a stampede: straight across, whatever is in the way
    const s = 15 * dt; e.lane -= s; e.x += Math.sin(e.h) * s; e.z += Math.cos(e.h) * s;
    if (!e.struck && run.strike(e.x, e.z, 1.15, { egg: 5, push: 14 })) e.struck = true;
    if (e.lane <= 0) e.gone = true;
    return;
  }
  e.hitT = Math.max(0, e.hitT - dt); e.frozen = Math.max(0, e.frozen - dt); e.sleep = Math.max(0, e.sleep - dt); e.bite = Math.max(0, e.bite - dt);
  e.stompT = Math.max(0, (e.stompT || 0) - dt);
  if (e.shield) e.shield = Math.max(0, e.shield - dt);
  if (e.sleep > 0 && e.mare && (e.mareT = (e.mareT || 0) + dt) >= 0.5) { e.mareT = 0; run.hit(e, 0.5 * e.mare, run.players.get(e.mareBy), { quiet: true, sky: true }); if (e.gone) return; }
  if (e.burn > 0) { e.burn -= dt; if ((e.burnT = (e.burnT || 0) + dt) >= 0.5) { e.burnT = 0; run.hit(e, 0.5 * e.burnD, run.players.get(e.burnBy), { quiet: true, sky: true }); if (e.gone) return; } }
  if (e.zone && (e.kT > 0 || e.stun > 0 || e.frozen > 0 || e.sleep > 0)) { run.unzone(e.zone); e.zone = null; Object.assign(e, { st: 'go', t: 1.2, wind: false }); } // interrupted: no blow without its warning
  e.shy = Math.max(0, (e.shy || 0) - dt);
  if (e.kT > 0) { // knocked: can go over the edge
    e.kT -= dt; e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= 1 - 4 * dt; e.kz *= 1 - 4 * dt;
    if (!d.fly && !groundAt(run.world, e.x, e.z, 0.2)) { run.beat(e, run.players.get(e.by), true); return; }
    return;
  }
  if (e.frozen > 0 || e.sleep > 0 || e.doze) return;
  if (e.stun > 0) { e.stun -= dt; e.spiky = false; if (e.type === 'nibbler') { e.st = 'go'; e.wind = false; } if (d.fly && !e.boss) e.y = Math.max(0.9, e.y - dt * 4); return; }
  if (e.hopT > 0) {
    e.hopT -= dt; const k = 1 - Math.max(0, e.hopT) / 0.8;
    e.x = e.hop.x0 + (e.hop.x1 - e.hop.x0) * k; e.z = e.hop.z0 + (e.hop.z1 - e.hop.z0) * k; e.y = Math.sin(k * Math.PI) * 2.4;
    if (e.hopT <= 0) e.y = 0;
    return;
  }
  if (e.zone && e.zone.t <= 0) e.zone = null;
  AI[e.type](run, e, dt * e.pace, d);
  if (!['charge', 'swoop', 'rush'].includes(e.st)) e.struck = false;
  e.slow = 0;
}

const AI = {
  nibbler(run, e, dt, d) {
    const p = prize(run);
    e.t -= dt;
    if (e.st === 'aim') { // it opens its mouth first: take the egg away, or bonk it
      e.h = head(e, p);
      if (e.t > 0) return;
      e.st = 'go'; e.wind = false; e.bite = 1;
      if (dist(e, p) > e.r + 1.5 || p.y > 3) return;
      run.emit('bite', { id: e.id });
      run.hurtEgg(d.egg, false, e);
    } else if (dist(e, p) > e.r + 0.9 || p.y > 3) walk(run, e, p, dt);
    else if (e.bite <= 0) { e.st = 'aim'; e.t = 0.7; e.wind = true; }
  },
  hedgehog(run, e, dt, d) {
    e.t -= dt;
    if (e.st === 'go' && e.t <= 0) { e.st = 'warn'; e.t = 0.7; e.wind = true; } else if (e.st === 'warn' && e.t <= 0) { e.st = 'spike'; e.t = 1.7; e.spiky = true; e.wind = false; } else if (e.st === 'spike' && e.t <= 0) { e.st = 'go'; e.t = 2.2; e.spiky = false; }
    const p = run.near([...birds(run), prize(run)], e, 99)[0];
    if (!p || e.st === 'warn') return;
    if (dist(e, p) > e.r + 0.7) walk(run, e, p, dt, e.spiky ? 1.5 : 1);
    if (e.spiky && e.bite <= 0 && dist(e, p) < e.r + 1) { e.bite = 1.1; run.strike(e.x, e.z, e.r + 0.7, { egg: d.egg, push: 7, src: e }); } // only its spikes hurt
  },
  crow(run, e, dt, d) {
    const p = prize(run);
    e.t -= dt;
    if (e.st === 'go') {
      e.a += dt * 0.9; e.y += (2.7 - e.y) * Math.min(1, dt * 3);
      const tx = p.x + Math.cos(e.a) * 5.5, tz = p.z + Math.sin(e.a) * 5.5, m = Math.hypot(tx - e.x, tz - e.z) || 1, s = Math.min(m, e.speed * (1 - e.slow) * dt);
      e.x += ((tx - e.x) / m) * s; e.z += ((tz - e.z) / m) * s; e.h = head(e, p);
      if (e.t <= 0 && dist(e, p) < 9) { e.st = 'aim'; e.t = 0.85; e.h = head(e, p); e.wind = true; e.zone = run.zone(e.x, e.z, 0.9, 0.85 / e.pace, null, { line: [e.h, 10.5], kind: 'line' }); }
    } else if (e.st === 'aim') { e.y += (1 - e.y) * Math.min(1, dt * 4); if (e.t <= 0) { e.st = 'swoop'; e.t = 0.55; e.wind = false; } }
    else if (e.st === 'swoop') { e.y = 0.8; if (rush(run, e, 17, dt, { egg: d.egg, fly: true, push: 9 })) { e.st = 'rest'; e.t = 1.4; } }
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
  boinger(run, e, dt, d) { // a leap, onto a marked spot: whoever is there goes up
    const p = run.near([...birds(run), prize(run)], e, 99)[0];
    e.t -= dt;
    if (e.st === 'aim' || e.st === 'leap') {
      if (!e.zone) { e.y = 0; e.wind = false; e.st = 'rest'; e.t = 1.7; return; }
      if (e.zone.t > 0.5) return;
      const k = 1 - e.zone.t / 0.5, j = e.jump; e.st = 'leap'; e.wind = false;
      e.x = j.x0 + (j.x1 - j.x0) * k; e.z = j.z0 + (j.z1 - j.z0) * k; e.y = Math.sin(k * Math.PI) * 3.2;
      return;
    }
    e.y = 0;
    if (e.st === 'rest') { if (e.t <= 0) { e.st = 'go'; e.t = 0.6; } return; }
    if (!p) return;
    const m = dist(e, p);
    if (m > 3) walk(run, e, p, dt); else e.h = head(e, p);
    if (e.t > 0 || m > 7.5 || m < 0.2) return;
    const at = clampTo(run.world, p.x + (p.vx || 0) * 0.25, p.z + (p.vz || 0) * 0.25, 0.3), r = 1.6 * (e.affix === 'giant' ? 1.5 : 1);
    Object.assign(e, { st: 'aim', wind: true, h: head(e, at), jump: { x0: e.x, z0: e.z, x1: at.x, z1: at.z } });
    e.zone = run.zone(at.x, at.z, r, 1.1, () => { e.y = 0; if (e.gone) return; run.emit('thump', { x: at.x, z: at.z }); run.strike(at.x, at.z, r, { egg: d.egg, bounce: true, src: e }); }, {});
  },
  bandit(run, e, dt) {
    const g = run.egg;
    e.t -= dt;
    if (e.carry) { // away with it: back the way the flock came
      if (e.st !== 'flee') { e.st = 'flee'; e.goal = run.type !== 'heist' && run.world.links.length && groundAt(run.world, run.world.start.x, run.world.start.z) ? run.world.start : spotOn(run.world, 0, run.random, 0.7, 0.9); }
      walk(run, e, e.goal, dt, 0.92);
      if (dist(e, e.goal) < 1.2) e.goal = spotOn(run.world, nodeAt(run.world, e.x, e.z), run.random, 0.4, 0.9);
      if (e.bite <= 0) { e.bite = 1; run.hurtEgg(1.5, false, e); }
      return;
    }
    if (e.shy > 0) { const m = dist(e, g) || 1, away = { x: e.x + ((e.x - g.x) / m) * 3, z: e.z + ((e.z - g.z) / m) * 3 }; e.st = 'go'; e.wind = false; if (m < 7 && groundAt(run.world, away.x, away.z)) walk(run, e, away, dt, 0.8); return; } // sulking: no second try straight away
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
    if (e.st === 'aim') { if (e.t <= 0) { e.st = 'charge'; e.t = 0.6; e.wind = false; } return; }
    if (!p) return;
    walk(run, e, p, dt);
    if (e.t <= 0 && dist(e, p) < 9) { e.st = 'aim'; e.t = 0.95; e.h = head(e, p); e.wind = true; e.zone = run.zone(e.x, e.z, e.r + 0.3, 0.95 / e.pace, null, { line: [e.h, 10], kind: 'line' }); }
  },
  cloud(run, e, dt, d) {
    const p = prize(run), m = dist(e, p);
    e.t -= dt; e.y += (1.5 - e.y) * Math.min(1, dt * 2);
    if (e.st === 'aim') { if (e.t <= 0) { e.st = 'go'; e.t = 2.4; e.wind = false; } return; }
    if (m > 0.6) { const s = e.speed * (1 - e.slow) * dt; e.x += ((p.x - e.x) / m) * s; e.z += ((p.z - e.z) / m) * s; e.h = head(e, p); }
    if (e.t <= 0 && m < 3.5) { e.st = 'aim'; e.t = 1; e.wind = true; const { x, z } = e, r = 2.3 * (e.affix === 'giant' ? 1.4 : 1); e.zone = run.zone(x, z, r, 1 / e.pace, () => { if (e.gone) return; run.emit('bolt', { x, z }); run.strike(x, z, r, { egg: d.egg, push: 8 }); }, {}); }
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
      case 'stomp': if (stomp(run, e, dt, mad)) next('go', 0.8); return;
      case 'go': {
        e.y = 0;
        if (crowded(run, e)) return void stomp(run, e, dt, mad);
        walk(run, e, p, dt, 0.6);
        if (e.t > 0) return;
        const move = ['charge', 'bombs', 'leap', 'charge', 'call'][e.nth++ % 5];
        e.n = move === 'charge' ? (mad > 1 ? 3 : 2) : 0;
        return next(move, 0);
      }
      case 'charge': return markLine(run, e, p, 1.9, 12, 0.9, mad);
      case 'aim': if (fooled(run, e)) return next('charge', 0); if (e.t <= 0) { e.wind = false; next('rush', 0.65 * mad); } return;
      case 'rush': if (rush(run, e, 16, dt, { egg: 6, push: 16 })) { run.emit('thump', { x: e.x, z: e.z }); if (--e.n > 0) next('charge', 0); else next('rest', 3 * run.lv.rest); } return;
      case 'bombs':
        for (const q of [...birds(run), ...Array.from({ length: 3 }, () => spotOn(run.world, 0, run.random, 0.1, 0.9))]) { const x = q.x, z = q.z; run.emit('lob', { id: e.id, x, z, t: 1.3, kind: 'bomb' }); run.zone(x, z, 2.1, 1.3, () => { run.emit('boom', { x, z, r: 2.1 }); run.strike(x, z, 2.1, { egg: 5, push: 12 }); }, {}); }
        return next('rest', 2.8 * run.lv.rest);
      case 'leap': {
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
        const far = run.world.platforms[0].r * 0.7, tx = Math.cos(e.a) * far, tz = Math.sin(e.a) * far; e.x += (tx - e.x) * dt * 1.6; e.z += (tz - e.z) * dt * 1.6; e.h = head(e, { x: 0, z: 0 });
        if (e.t > 0) return;
        const move = ['dive', 'rain', 'dive', 'gust', 'call'][e.nth++ % 5];
        e.n = move === 'dive' ? 3 : 0;
        return next(move, 0);
      }
      case 'dive': return markLine(run, e, p, 1.8, 19, 1, mad);
      case 'aim': up(1.2); if (fooled(run, e)) return next('dive', 0); if (e.t <= 0) { e.wind = false; next('rush', 0.9 * mad); } return;
      case 'rush': e.y = 0.9; if (rush(run, e, 19, dt, { egg: 5, push: 15, fly: true })) { if (--e.n > 0) next('back', 0.5); else next('land', 0.8); } return;
      case 'back': if (e.t <= 0) next('dive', 0); return;
      case 'rain':
        up(4.5);
        for (const q of [...birds(run), ...Array.from({ length: 6 }, () => spotOn(run.world, 0, run.random, 0, 0.92))]) { const x = q.x, z = q.z, t = 1.1 + run.random() * 0.9; run.zone(x, z, 1.6, t, () => { run.emit('feather', { x, z }); run.strike(x, z, 1.6, { egg: 4, push: 7, heavy: run.random() < 0.5 }); }, {}); }
        return next('pause', 2.4);
      case 'pause': up(4.5); if (e.t <= 0) next('land', 0.8); return;
      case 'gust': { const a = run.random() * 6.28; run.wind = { x: Math.sin(a) * 4.2, z: Math.cos(a) * 4.2, t: 4 }; run.emit('gust', {}); return next('pause', 3); }
      case 'call': for (let i = 0; i < 1 + run.crowd * 0.5; i++) { const s = spotOn(run.world, 0, run.random, 0.8, 0.95); run.spawn(i % 2 ? 'cloud' : 'crow', s); } run.emit('whistle', { id: e.id }); return next('pause', 1);
      case 'land': { const s = clampTo(run.world, e.x * 0.6, e.z * 0.6, 1); e.x += (s.x - e.x) * dt * 4; e.z += (s.z - e.z) * dt * 4; up(0); if (e.t <= 0) { e.y = 0; next('rest', 4.2 * run.lv.rest); } return; }
      case 'stomp': if (stomp(run, e, dt, mad)) next('go', 1.6); return;
      case 'rest': e.y = 0; if (e.t <= 0) { if (crowded(run, e)) stomp(run, e, dt, mad); else next('go', 1.6); } return; // a last warning before it takes off
      default: next('go', 1);
    }
  },
};
