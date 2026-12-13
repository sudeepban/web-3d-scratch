// Helper birds: they carry, pass, hop ahead to catch, and keep enemies off the egg. Used to fill a small
// flock and to play whole runs in the balance tests. `run.sloppy` (0-1) makes them react late, like people.
import { groundAt, nodeAt } from '../shared/sim.js';
import { wayTo } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function helperThink(run, p, dt) {
  const ai = p.ai, b = p.body, e = run.egg, w = run.world, rnd = run.random, sloppy = run.sloppy ?? 0.35;
  ai.t = (ai.t ?? 0) - dt; ai.act = Math.max(0, (ai.act ?? 0) - dt);
  const go = (to, k = 1) => { const d = dist(b, to); if (d < 0.25) { p.input.x = p.input.z = 0; return d; } p.input.x = ((to.x - b.x) / d) * k; p.input.z = ((to.z - b.z) / d) * k; return d; };
  const press = (to) => { p.actBuf = 0.2; const d = dist(b, to) || 1; p.actPow = e.holder === p.id ? Math.max(0, Math.min(1, d / run.rangeOf(p) - 0.3)) : 0.5; p.actDir = { x: (to.x - b.x) / d, z: (to.z - b.z) / d }; ai.act = 0.35 + rnd() * 0.5; };
  const node = (x, z) => nodeAt(w, x, z);
  const path = (to) => { // walk there, using hop pads over gaps
    const way = wayTo(w, node, b.x, b.z, to.x, to.z);
    if (way.link?.gap) { const pad = w.pads.find((k) => w.links[k.link] === way.link && !!k.home === !way.ahead); if (pad) return go(pad); }
    return go(way);
  };
  const steer = () => { // round obstacles
    for (const o of w.obstacles) { const ox = o.x - b.x, oz = o.z - b.z, d = Math.hypot(ox, oz); if (d < o.r + 1.5 && ox * p.input.x + oz * p.input.z > 0) { const s = ox * p.input.z - oz * p.input.x > 0 ? 1 : -1; p.input.x += ((s * oz) / d) * -0.9; p.input.z += ((s * -ox) / d) * -0.9; } }
  };
  if (p.ghost) { path(e); steer(); return; }

  // Get out of a warning on the ground, unless too slow to notice.
  if (ai.t <= 0) { ai.t = 0.25 + rnd() * 0.3; ai.alert = rnd() > sloppy; }
  const bad = ai.alert && run.zones.find((k) => {
    if (!k.line) return dist(k, b) < k.r + 0.7;
    const dx = b.x - k.x, dz = b.z - k.z, ux = Math.sin(k.line[0]), uz = Math.cos(k.line[0]), a = dx * ux + dz * uz;
    return a > -1 && a < k.line[1] && Math.abs(dx * uz - dz * ux) < k.r + 0.7;
  });
  if (bad) {
    let dx = b.x - bad.x, dz = b.z - bad.z;
    if (bad.line) { const ux = Math.sin(bad.line[0]), uz = Math.cos(bad.line[0]), s = dx * uz - dz * ux >= 0 ? 1 : -1; dx = uz * s; dz = -ux * s; }
    const d = Math.hypot(dx, dz) || 1;
    if (!groundAt(w, b.x + (dx / d) * 1.5, b.z + (dz / d) * 1.5)) { dx = -b.x + w.platforms[node(b.x, b.z)].x; dz = -b.z + w.platforms[node(b.x, b.z)].z; }
    const m = Math.hypot(dx, dz) || 1; p.input.x = dx / m; p.input.z = dz / m;
    return;
  }
  const foes = run.enemies.filter((x) => run.reachable(x) && !x.spiky && !x.doze), close = run.near(foes, b, 4)[0], goal = w.goal || { x: 0, z: 0 };

  if (p.skillCd <= 0 && rnd() < dt * 1.5) {
    const threat = run.enemies.filter((x) => !x.gone && !x.doze && dist(x, e) < 6).length, boss = run.boss && dist(run.boss, b) < 6;
    const use = { guardian: threat > 1 || run.zones.some((k) => !k.line && dist(k, e) < 3), mender: e.hp < e.max - 12 || run.live.some((q) => q.hearts < 3), stomper: run.near(foes, b, 3.5).length > (boss ? 0 : 1), scout: (e.holder && !threat) || close && run.near(foes, b, 4).length > 1, catcher: e.thief || (!e.holder && !e.air && dist(e, b) > 5) || (e.holder && run.near(foes, e, 3.5).length > 1), singer: threat > 2 || !!boss }[p.role];
    if (use) p.skillBuf = 0.2;
  }
  // the nearest dark stone that nobody else is nearer to
  const stone = run.type === 'stones' ? run.spots.filter((s) => !s.on && !run.live.some((q) => q !== p && dist(q.body, s) < dist(b, s))).sort((s, t) => dist(s, b) - dist(t, b))[0] || run.spots.find((s) => !s.on) : null;
  if (e.holder === p.id) {
    const way = wayTo(w, node, b.x, b.z, goal.x, goal.z), mates = run.live.filter((q) => q !== p && dist(q.body, b) < run.rangeOf(p));
    if (run.ep('ember') && p.heldT > 4.5 && mates.length && ai.act <= 0) { press(mates[0].body); return; }
    if (close && dist(close, b) < 2.6 && mates.length && ai.act <= 0 && rnd() < dt * 2) { press(mates.sort((a, c) => dist(c.body, close) - dist(a.body, close))[0].body); return; }
    if (run.type === 'toss') { // to whoever is furthest away
      const to = mates.filter((q) => dist(q.body, b) > 4.8).sort((a, c) => dist(c.body, b) - dist(a.body, b))[0];
      if (to && ai.act <= 0 && b.grounded && rnd() < dt * 2.5) { p.input.x = p.input.z = 0; press(to.body); return; }
      go({ x: Math.sin(p.id) * 3, z: Math.cos(p.id) * 3 }); steer(); return;
    }
    if (run.type === 'sunbeam') { go(run.spots[0]); steer(); return; }
    if (run.type === 'stones') { go(stone || run.spots[0]); steer(); return; }
    if (run.type === 'stampede' || run.type === 'harvest' || run.type === 'hunt') { if (close && dist(close, b) < 4) { const d = dist(b, close) || 1; go({ x: b.x + ((b.x - close.x) / d) * 3 - b.x * 0.3, z: b.z + ((b.z - close.z) / d) * 3 - b.z * 0.3 }); } else go({ x: Math.sin(run.time / 3) * 3, z: Math.cos(run.time / 3) * 3 }); steer(); return; }
    if (run.type === 'boss') { // keep away from the boss
      const x = run.boss, d = dist(b, x) || 1, to = { x: b.x + ((b.x - x.x) / d) * 3 - b.x * 0.35, z: b.z + ((b.z - x.z) / d) * 3 - b.z * 0.35 }; go(to); steer(); return;
    }
    if (way.link?.gap && !way.hop && dist(b, way) > 1) { go(way); steer(); return; }
    if (way.link?.gap) { // at the edge: throw once someone is waiting on the other side, or after a while anyway
      ai.wait = (ai.wait || 0) + dt; p.input.x = p.input.z = 0;
      const over = w.platforms[way.link[way.ahead === false ? 'from' : 'to']], there = run.live.some((q) => q !== p && q.body.grounded && dist(q.body, over) < over.r);
      if ((there || ai.wait > 3.5) && ai.act <= 0) { ai.wait = 0; press(way); }
      return;
    }
    ai.wait = 0;
    if (run.type === 'guard' || run.type === 'hatch' ? dist(b, goal) > 1.2 : true) go(way); else p.input.x = p.input.z = 0;
    steer();
    return;
  }
  const dash = (x) => { const d = dist(b, x); if (d < 3.4 && ai.act <= 0 && b.ch >= 1 && rnd() > sloppy * 0.5) { const ux = (x.x - b.x) / d, uz = (x.z - b.z) / d; if (run.lv.guard || groundAt(w, b.x + ux * 4.6, b.z + uz * 4.6)) press(x); } };
  const thief = e.thief && run.enemies.find((x) => x.id === e.thief);
  if (thief) { path(thief); dash(thief); steer(); return; }
  if (stone && !(close && dist(close, e) < 5)) { go(stone); steer(); return; }
  const holder = run.players.get(e.holder);
  if (!holder && !e.air) { // somebody should fetch it; people first, if one is near
    const closest = run.live.slice().sort((x, y) => dist(x.body, e) - dist(y.body, e))[0], people = run.live.some((q) => !q.bot && dist(q.body, e) < 6);
    const guardOk = (run.type === 'guard' || run.type === 'hatch') && dist(e, goal) < 2.4;
    if (closest === p && !guardOk && (!people || e.idle > 3) && p.noCatch <= 0) { const foe = run.near(foes, e, 2.4)[0]; if (foe) { path(foe); dash(foe); } else path(e); steer(); return; }
  }
  if (run.type === 'toss' && holder) { // spread out, and be easy to throw to
    const k = p.id * 2.4 + Math.floor(run.time / 5), r = w.platforms[0].r * 0.55, at = { x: Math.sin(k) * r, z: Math.cos(k) * r };
    if (close && dist(close, e) < 4 && rnd() < 0.7) { go(close); dash(close); } else go(at);
    steer(); return;
  }
  if (run.type === 'harvest' && p.id % 3) { const c = [...run.loot.values()].sort((x, y) => dist(x, b) - dist(y, b))[0]; if (c) { go(c); steer(); return; } }
  if (holder && w.links.some((l) => l.gap)) { // one bird hops ahead to catch
    const way = wayTo(w, node, holder.body.x, holder.body.z, goal.x, goal.z), first = run.live.filter((q) => q !== holder && q.bot)[0];
    if (way.link?.gap && first === p && dist(holder.body, way) < 7) { const far = way.ahead ? way.link.to : way.link.from, spot = way.ahead ? way.link.b : way.link.a; if (node(b.x, b.z) !== far) path(w.platforms[far]); else { go(spot); if (close) dash(close); } steer(); return; }
  }
  const champ = !w.goalOpen && run.enemies.find((x) => x.champion && !x.gone);
  if (champ && node(e.x, e.z) === w.end) { path(champ); dash(champ); steer(); return; } // the nest stays shut until it is beaten
  const at = e, target = (run.boss && !run.boss.gone && run.reachable(run.boss) && (run.boss.tired || rnd() < 0.5) ? run.boss : null) || run.near(foes, at, 11)[0];
  if (target && (dist(target, at) < 11 || target.boss)) { path(target); dash(target); } else { const k = p.id * 2.1; path({ x: at.x + Math.sin(k) * 2.6, z: at.z + Math.cos(k) * 2.6 }); }
  steer();
}
