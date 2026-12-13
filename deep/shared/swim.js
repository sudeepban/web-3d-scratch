// How swimming feels. `y` is up. No drawing in here, so a game server can use it later.
import { space } from './sea.js';

/** The family tried three and chose this floaty one. speed: top speed. accel: how fast you get there. glide: how soon
 *  you stop after letting go. turn: how soon you stop drifting the old way after a change of direction. */
export const FEEL = { speed: 6.4, accel: 13, glide: 0.8, turn: 2 };
export const SWIM = { R: 0.62, WHOOSH: 17, WHOOSH_TIME: 0.16, REST: 0.45, CHARGE: 0.7, TOP: -0.7, STEP: 1 / 60 };

/** Where somebody who passed out hangs in the arms of the friend `c` who carries them: under their belly, a bit behind. */
export const arms = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a), k = c >= 0 ? 0.8 : -0.8; return [x - c * 0.3 + s * k, y - s * 0.3 - c * k]; };

export const diver = (x, y) => ({ x, y, vx: 0, vy: 0, a: 0, boostT: 0, rest: 0, bump: 0 });

/** One step. `input`: x and y from -1 to 1, and `kick` from 0 to 1 on the step the button is let go (otherwise null). */
export function swim(s, input, dt, feel = FEEL) {
  const m = Math.min(1, Math.hypot(input.x, input.y));
  s.rest = Math.max(0, s.rest - dt); s.boostT = Math.max(0, s.boostT - dt); s.bump = 0;
  if (m > 0.02) {
    const dx = input.x / Math.hypot(input.x, input.y), dy = input.y / Math.hypot(input.x, input.y);
    let on = s.vx * dx + s.vy * dy, ox = s.vx - dx * on, oy = s.vy - dy * on;
    const keep = Math.exp(-feel.turn * dt), top = feel.speed * m;
    ox *= keep; oy *= keep;
    if (on < top) on = Math.min(top, on + feel.accel * dt);
    else if (!s.boostT) on = top + (on - top) * Math.exp(-2.6 * dt); // a whoosh fades into normal swimming
    s.vx = dx * on + ox; s.vy = dy * on + oy;
    s.a = Math.atan2(dy, dx);
  } else if (!s.boostT) { const keep = Math.exp(-feel.glide * dt); s.vx *= keep; s.vy *= keep; }
  if (input.kick !== null && input.kick !== undefined && !s.rest) {
    const v = SWIM.WHOOSH * (0.62 + 0.5 * Math.min(1, input.kick));
    s.vx = Math.cos(s.a) * v; s.vy = Math.sin(s.a) * v; s.boostT = SWIM.WHOOSH_TIME; s.rest = SWIM.REST;
  }
  s.x += s.vx * dt; s.y += s.vy * dt;
  return settle(s);
}

/** Keep something round out of the rock: it slides along the stone instead of sticking to it. */
export function settle(s, R = SWIM.R) {
  for (let i = 0; i < 4; i++) { // slide along the rock instead of sticking to it
    const d = space(s.x, s.y) - R;
    if (d >= 0) break;
    const e = 0.05; let nx = space(s.x + e, s.y) - space(s.x - e, s.y), ny = space(s.x, s.y + e) - space(s.x, s.y - e);
    const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
    s.x -= nx * d; s.y -= ny * d;
    const into = s.vx * nx + s.vy * ny;
    if (into < 0) { s.vx -= nx * into; s.vy -= ny * into; s.bump = Math.max(s.bump, -into); }
  }
  if (s.y > SWIM.TOP) { s.y = SWIM.TOP; s.vy = Math.min(0, s.vy); }
  return s;
}
