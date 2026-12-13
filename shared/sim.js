// Deterministic player movement, shared by the server (authority) and client (prediction).
export const C = {
  SPEED: 7, ACCEL: 48, AIR_ACCEL: 8, STUN_DRAG: 16,
  DASH_SPEED: 18, DASH_TIME: 0.2, DASH_CD: 1.2,
  RADIUS: 0.62, GRAVITY: 30, PAD_TIME: 0.95, KILL_Y: -9,
  KNOCK: 15, STUN: 0.5, BUMPER: 12,
};

export function makeBody(x = 0, z = 0) {
  return { x, y: 0, z, vx: 0, vy: 0, vz: 0, h: 0, grounded: true, dashT: 0, dashCd: 0, stunT: 0, launchT: 0, dead: false };
}

export function platformAt(arena, x, z, margin = 0) {
  for (const p of arena.platforms) if (Math.hypot(x - p.x, z - p.z) <= p.r + margin) return p;
  return null;
}

/** Advances one body. `input` = {x, z, dash}, `tune` = this round's constants; returns names of things that happened. */
export function stepBody(b, input, dt, arena, tune = C) {
  const happened = [];
  if (b.dead) return happened;
  b.dashT = Math.max(0, b.dashT - dt);
  b.dashCd = Math.max(0, b.dashCd - dt);
  b.stunT = Math.max(0, b.stunT - dt);
  b.launchT = Math.max(0, b.launchT - dt);

  let ix = input.x, iz = input.z;
  const mag = Math.hypot(ix, iz);
  if (mag > 1) { ix /= mag; iz /= mag; }
  const free = b.stunT <= 0 && b.launchT <= 0;

  if (input.dash && free && b.grounded && b.dashCd <= 0) {
    if (mag > 0.15) b.h = Math.atan2(ix, iz);
    b.vx = Math.sin(b.h) * C.DASH_SPEED;
    b.vz = Math.cos(b.h) * C.DASH_SPEED;
    b.dashT = C.DASH_TIME;
    b.dashCd = tune.DASH_CD;
    happened.push('dash');
  }

  if (b.launchT <= 0 && b.dashT <= 0) {
    const stunned = b.stunT > 0;
    const tx = stunned ? 0 : ix * C.SPEED, tz = stunned ? 0 : iz * C.SPEED;
    const fast = Math.hypot(b.vx, b.vz) > C.SPEED + 0.5; // even on ice, a dash ends promptly
    const rate = (stunned ? C.STUN_DRAG : b.grounded ? Math.max(tune.ACCEL, fast ? 34 : 0) : C.AIR_ACCEL) * dt;
    const dx = tx - b.vx, dz = tz - b.vz, d = Math.hypot(dx, dz);
    if (d <= rate) { b.vx = tx; b.vz = tz; } else { b.vx += (dx / d) * rate; b.vz += (dz / d) * rate; }
    if (!stunned && mag > 0.15) b.h = Math.atan2(ix, iz);
  }

  let nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;

  if (b.y > -0.3 && b.y < 1.4 && b.launchT <= 0) {
    for (const o of arena.obstacles) {
      const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz) || 1e-4, min = o.r + C.RADIUS;
      if (d >= min) continue;
      const ux = dx / d, uz = dz / d;
      nx = o.x + ux * min; nz = o.z + uz * min;
      if (o.bouncy) {
        b.vx = ux * tune.BUMPER; b.vz = uz * tune.BUMPER;
        b.dashT = 0; b.stunT = Math.max(b.stunT, 0.22);
        happened.push('bounce');
      } else {
        const into = b.vx * ux + b.vz * uz;
        if (into < 0) { b.vx -= into * ux; b.vz -= into * uz; }
      }
    }
  }

  // Edge guard: walking never drops you off. Only dashes, knocks and bumpers do.
  if (b.grounded && free && b.dashT <= 0 && Math.hypot(b.vx, b.vz) <= C.SPEED + 0.5 && !platformAt(arena, nx, nz)) {
    const p = platformAt(arena, b.x, b.z, 0.6);
    if (p) {
      const dx = nx - p.x, dz = nz - p.z, d = Math.hypot(dx, dz);
      nx = p.x + (dx / d) * (p.r - 0.02); nz = p.z + (dz / d) * (p.r - 0.02);
    }
  }
  b.x = nx; b.z = nz;

  b.vy -= C.GRAVITY * dt;
  b.y += b.vy * dt;
  if (b.vy <= 0 && b.y <= 0 && b.y > -0.8 && platformAt(arena, b.x, b.z, 0.15)) {
    if (!b.grounded) happened.push('land');
    b.y = 0; b.vy = 0; b.grounded = true; b.launchT = 0;
  } else if (b.y < -0.01 || b.vy > 0) b.grounded = false;

  if (b.grounded && b.launchT <= 0) {
    for (const p of arena.pads) {
      if (Math.hypot(b.x - p.x, b.z - p.z) > p.r) continue;
      const T = C.PAD_TIME;
      b.vx = (p.to.x - b.x) / T; b.vz = (p.to.z - b.z) / T; b.vy = (C.GRAVITY * T) / 2;
      b.h = Math.atan2(b.vx, b.vz);
      b.launchT = T + 0.1; b.dashT = 0; b.stunT = 0; b.grounded = false;
      happened.push('pad');
      break;
    }
  }
  return happened;
}
