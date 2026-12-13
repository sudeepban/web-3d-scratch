// Friendly bots: greedy for crystals, occasionally mischievous, deliberately beatable.
import { platformAt } from '../shared/sim.js';

export function botThink(g, p, dt) {
  const ai = p.ai, b = p.body, rnd = g.random, ARENA = g.arena;
  const easy = g.botLevel === 'easy';
  ai.t = (ai.t ?? 0) - dt;
  const here = platformAt(ARENA, b.x, b.z, 0.5);
  if (ai.t <= 0) {
    ai.t = (0.35 + rnd() * 0.4) * (easy ? 1.8 : 1);
    ai.wobble = (rnd() - 0.5) * 0.5;
    ai.prey = 0;
    let best = null;
    for (const c of g.crystals.values()) {
      if (platformAt(ARENA, c.x, c.z, 0.3) !== here) continue;
      const score = Math.hypot(c.x - b.x, c.z - b.z) / (0.6 + c.v * 0.4) + rnd() * 2;
      if (!best || score < best.score) best = { x: c.x, z: c.z, score };
    }
    if (rnd() < (easy ? 0.07 : 0.16)) for (const q of g.players.values()) {
      if (q === p || q.body.dead || q.safeT > 0 || q.score < 3) continue;
      const d = Math.hypot(q.body.x - b.x, q.body.z - b.z);
      if (d < (q.id === g.crown ? 7 : 4.5)) { ai.prey = q.id; break; }
    }
    if (here && here.id !== 'main' && !best) { // nothing left on this islet: hop home
      const pad = ARENA.pads.filter((k) => k.home).reduce((m, k) => (Math.hypot(k.x - b.x, k.z - b.z) < Math.hypot(m.x - b.x, m.z - b.z) ? k : m));
      best = pad;
    } else if (here?.id === 'main' && ARENA.pads.length && rnd() < 0.03) best = ARENA.pads[Math.floor(rnd() * (ARENA.pads.length / 2))];
    ai.goal = best || { x: (rnd() - 0.5) * 10, z: (rnd() - 0.5) * 10 };
  }
  const prey = g.players.get(ai.prey);
  const goal = prey && !prey.body.dead ? prey.body : ai.goal;
  let dx = goal.x - b.x, dz = goal.z - b.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  for (const o of ARENA.obstacles) { // steer round obstacles
    const ox = o.x - b.x, oz = o.z - b.z, od = Math.hypot(ox, oz);
    if (od < o.r + 1.6 && ox * dx + oz * dz > 0) {
      const side = ox * dz - oz * dx > 0 ? 1 : -1;
      dx += (side * oz) / od * -0.9; dz += (side * -ox) / od * -0.9;
    }
  }
  const a = Math.atan2(dx, dz) + ai.wobble, speed = d < 0.3 ? 0 : easy ? 0.5 : 0.82;
  p.input.x = Math.sin(a) * speed; p.input.z = Math.cos(a) * speed;
  // Dash only with ground to land on.
  const ahead = platformAt(ARENA, b.x + Math.sin(a) * 4.5, b.z + Math.cos(a) * 4.5);
  p.input.dash = !!(prey && d < 3 && ahead && rnd() < 0.25);
}
