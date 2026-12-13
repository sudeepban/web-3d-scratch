// Movement on a chain of islands, shared by the server (authority) and the client (prediction).
// Ground is y = 0. A world has round platforms, straight bridges, hop pads and obstacles.
export const B = {
  SPEED: 7, ACCEL: 48, AIR_ACCEL: 8, STUN_DRAG: 16, DASH_SPEED: 18, DASH_TIME: 0.2, DASH_CD: 1, DASH_GAP: 0.26,
  RADIUS: 0.62, GRAVITY: 30, PAD_TIME: 0.95, KILL_Y: -9, BUMPER: 12, STUN: 0.45, OOPS: 0.9,
};
/** The bar that fills while a bird holds its button: `t` is 0-1 (a second, or a little more with a power). It starts slowly and speeds up. */
export const BAR = { TIME: 1, GOLD: 0.75 };
export const barAt = (t, start = 0) => start + (1 - start) * (0.35 * t + 0.65 * t * t);
/** How far a throw goes, from the thrower's range and how full the bar is. */
export const throwFar = (range, pow) => range * (0.3 + pow);
/** Constants that powers change. `carry` means the egg is in our wings: no dashing and no pads. */
export const TUNE = { SPEED: B.SPEED, ACCEL: B.ACCEL, DASH_SPEED: B.DASH_SPEED, DASH_CD: B.DASH_CD, charges: 1, carry: false, guard: false, wx: 0, wz: 0, start: 0, grace: 0, sure: false };

export const makeBody = (x = 0, z = 0, charges = 1) => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, h: Math.PI, grounded: true, dashT: 0, ch: charges, stunT: 0, launchT: 0, dead: false });

const near = (w, x, z) => { // closest point of all ground to (x, z)
  let best = null;
  const take = (px, pz, d) => { if (!best || d < best.d) best = { x: px, z: pz, d }; };
  for (const p of w.platforms) {
    if (p.gone) continue;
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d <= p.r) return { x, z, d: 0 };
    take(p.x + (dx / d) * p.r, p.z + (dz / d) * p.r, d - p.r);
  }
  for (const b of w.bridges) {
    const lx = b.x2 - b.x1, lz = b.z2 - b.z1, len = Math.hypot(lx, lz), ux = lx / len, uz = lz / len, dx = x - b.x1, dz = z - b.z1;
    const along = Math.max(0, Math.min(len, dx * ux + dz * uz)), side = dz * ux - dx * uz, s = Math.max(-b.w / 2, Math.min(b.w / 2, side));
    const px = b.x1 + ux * along - uz * s, pz = b.z1 + uz * along + ux * s, d = Math.hypot(x - px, z - pz);
    if (d < 1e-6) return { x, z, d: 0 };
    take(px, pz, d);
  }
  return best;
};
export const groundAt = (w, x, z, margin = 0) => near(w, x, z).d <= Math.max(0, margin);
/** The closest solid spot, a little inside the edge. */
export function clampTo(w, x, z, inside = 0.02) {
  const p = near(w, x, z);
  if (p.d === 0) return p;
  const k = (p.d + inside) / p.d;
  return { x: x + (p.x - x) * k, z: z + (p.z - z) * k, d: p.d };
}
export const nodeAt = (w, x, z) => w.platforms.reduce((m, p, i) => { if (p.gone) return m; const d = Math.hypot(x - p.x, z - p.z) - p.r; return d < m.d ? { d, i } : m; }, { d: 1e9, i: 0 }).i;

/** An island falls out of the sky, with everything on it. The server and every screen do this the same way. */
export function sink(w, i) {
  const p = w.platforms[i], on = (x, z) => Math.hypot(x - p.x, z - p.z) < p.r + 0.2;
  if (p.gone) return;
  p.gone = true;
  w.bridges = w.bridges.filter((b) => !on(b.x1, b.z1) && !on(b.x2, b.z2)); w.obstacles = w.obstacles.filter((o) => !on(o.x, o.z)); w.pads = w.pads.filter((q) => !on(q.x, q.z) && !on(q.to.x, q.to.z));
}

/** Advances one bird; returns names of things that happened. `input.pow` (0-1) is how full the bar was for a dash, `input.oops` that its end was reached. */
export function stepBody(b, input, dt, w, tune = TUNE) {
  const happened = [];
  if (b.dead) return happened;
  b.dashT = Math.max(0, b.dashT - dt); b.stunT = Math.max(0, b.stunT - dt); b.launchT = Math.max(0, b.launchT - dt);
  b.ch = Math.min(tune.charges, b.ch + dt / tune.DASH_CD);

  let ix = input.x, iz = input.z;
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const free = b.stunT <= 0 && b.launchT <= 0;
  if (input.dash && free && b.grounded && b.ch >= 0.999 && b.dashT <= 0 && !tune.carry) {
    if (mag > 0.15) b.h = Math.atan2(ix, iz);
    const pow = input.pow ?? 0.5, v = tune.DASH_SPEED * (0.75 + 0.5 * pow);
    b.vx = Math.sin(b.h) * v; b.vz = Math.cos(b.h) * v;
    b.dashT = B.DASH_TIME * (0.6 + 0.8 * pow); b.ch -= 1; // however long it was, it is ready again just as soon
    happened.push('dash');
  }
  if (input.oops && free && b.grounded && b.dashT <= 0) { b.vx *= 0.3; b.vz *= 0.3; b.stunT = B.OOPS; happened.push('oops'); }
  if (b.launchT <= 0 && b.dashT <= 0) {
    const stunned = b.stunT > 0, tx = (stunned ? 0 : ix * tune.SPEED) + tune.wx, tz = (stunned ? 0 : iz * tune.SPEED) + tune.wz;
    const fast = Math.hypot(b.vx, b.vz) > tune.SPEED + 0.5;
    const rate = (stunned ? B.STUN_DRAG : b.grounded ? Math.max(tune.ACCEL, fast ? 34 : 0) : B.AIR_ACCEL) * dt;
    const dx = tx - b.vx, dz = tz - b.vz, d = Math.hypot(dx, dz);
    if (d <= rate) { b.vx = tx; b.vz = tz; } else { b.vx += (dx / d) * rate; b.vz += (dz / d) * rate; }
    if (!stunned && mag > 0.15) b.h = Math.atan2(ix, iz);
  }
  let nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
  if (b.y > -0.3 && b.y < 1.4 && b.launchT <= 0) for (const o of w.obstacles) {
    const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz) || 1e-4, min = o.r + B.RADIUS;
    if (d >= min) continue;
    const ux = dx / d, uz = dz / d;
    nx = o.x + ux * min; nz = o.z + uz * min;
    if (o.bouncy) { b.vx = ux * B.BUMPER; b.vz = uz * B.BUMPER; b.dashT = 0; b.stunT = Math.max(b.stunT, 0.22); happened.push('bounce'); }
    else { const into = b.vx * ux + b.vz * uz; if (into < 0) { b.vx -= into * ux; b.vz -= into * uz; } }
  }
  // Walking never drops you off; only dashes, knocks and mushrooms do (on Chick, nothing does while your feet are on the ground), or the whole island falling away.
  if (b.grounded && b.launchT <= 0 && (tune.guard || (free && b.dashT <= 0 && Math.hypot(b.vx, b.vz) <= tune.SPEED + 3.5 + Math.hypot(tune.wx, tune.wz)))) { const p = clampTo(w, nx, nz); if (p.d > 0 && p.d < 1.5) { nx = p.x; nz = p.z; } }
  b.x = nx; b.z = nz;
  b.vy -= B.GRAVITY * dt; b.y += b.vy * dt;
  if (b.vy <= 0 && b.y <= 0 && b.y > -0.8 && groundAt(w, b.x, b.z, 0.15)) {
    if (!b.grounded) happened.push('land');
    b.y = 0; b.vy = 0; b.grounded = true; b.launchT = 0;
  } else if (b.y < -0.01 || b.vy > 0) b.grounded = false;
  if (b.grounded && b.launchT <= 0 && !tune.carry) for (const p of w.pads) {
    if (Math.hypot(b.x - p.x, b.z - p.z) > p.r) continue;
    const T = B.PAD_TIME;
    b.vx = (p.to.x - b.x) / T; b.vz = (p.to.z - b.z) / T; b.vy = (B.GRAVITY * T) / 2; b.h = Math.atan2(b.vx, b.vz);
    b.launchT = T + 0.1; b.dashT = 0; b.stunT = 0; b.grounded = false;
    happened.push('pad');
    break;
  }
  return happened;
}

/** The way a dash would go if the button were let go right now: spots along it, and whether it ends in the abyss. */
export function dashPath(body, input, w, tune = TUNE, dt = 1 / 60) {
  const b = { ...body }, pts = [{ x: b.x, z: b.z }]; let far = 0;
  const go = { x: input.x, z: input.z, dash: true, pow: input.pow };
  for (let i = 0; i < 90; i++) {
    const was = { x: b.x, z: b.z }, h = stepBody(b, i ? { x: 0, z: 0 } : go, dt, w, tune);
    if (!i && !h.includes('dash')) return null;
    if ((far += Math.hypot(b.x - was.x, b.z - was.z)) > 0.5) { far = 0; pts.push({ x: b.x, z: b.z }); }
    if (b.y < -0.8 || h.includes('pad')) break;
    if (b.grounded && b.dashT <= 0 && Math.hypot(b.vx - tune.wx, b.vz - tune.wz) < 1) break;
  }
  return { x: b.x, z: b.z, pts, fall: b.y < -0.5 };
}

/** In Egg toss, a throw counts from this many metres. */
export const TOSS_FAR = 2.5;
/**
 * Where a throw from (x, z) facing `h` would land, `far` metres away. Helps out: a friend (or the nest) roughly
 * there becomes the target, and a throw that would just miss the ground is pulled onto it.
 */
export function aimThrow(w, x, z, h, far, friends, homing = false, kind = false) {
  let best = null; const slack = homing ? 8 : kind ? 5 : 3.2;
  const spots = [...friends, ...(w.goalOpen && w.goal ? [{ x: w.goal.x, z: w.goal.z, goal: true }] : [])];
  for (const f of spots) {
    const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz), off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - h), Math.cos(Math.atan2(dx, dz) - h)));
    if (d < 1.8 || Math.abs(d - far) > slack || off > (homing ? 1.6 : 0.7)) continue;
    const score = off * 5 + Math.abs(d - far) * 0.3 - (f.goal ? 1 : 0);
    if (!best || score < best.score) best = { score, x: f.x, z: f.z, id: f.id || 0 };
  }
  if (best) return best;
  let spot = { x: x + Math.sin(h) * far, z: z + Math.cos(h) * far };
  for (const k of [1, 0.92, 1.08, 0.84, 1.16]) { // prefer a distance that has ground under it
    const tx = x + Math.sin(h) * far * k, tz = z + Math.cos(h) * far * k;
    if (groundAt(w, tx, tz)) { spot = { x: tx, z: tz }; break; }
  }
  const p = clampTo(w, spot.x, spot.z, 1);
  return { ...offThings(w, p.d > 0 && (kind || p.d < 5) ? p : spot), id: 0 };
}
/** The same spot, moved out of any tree, rock or mushroom, so an egg never lands where nobody can reach it. */
export function offThings(w, at, room = 0.95) {
  let { x, z } = at;
  for (let k = 0; k < 4; k++) {
    const o = w.obstacles.find((q) => Math.hypot(q.x - x, q.z - z) < q.r + room - 0.01);
    if (!o) break;
    const a = Math.hypot(x - o.x, z - o.z) < 0.05 ? k * 2 : Math.atan2(x - o.x, z - o.z), p = { x: o.x + Math.sin(a) * (o.r + room), z: o.z + Math.cos(a) * (o.r + room) };
    if (groundAt(w, p.x, p.z)) ({ x, z } = p); else { const c = w.platforms[nodeAt(w, o.x, o.z)], b = Math.atan2(c.x - o.x, c.z - o.z); x = o.x + Math.sin(b) * (o.r + room); z = o.z + Math.cos(b) * (o.r + room); }
  }
  return { x, z };
}
export const throwTime = (d) => 0.5 + d * 0.035;
