// Two more monsters. The anglerfish hides in the dark and holds up a light that looks just like a pearl; come close, and
// it bites. The thief crab walks over the ground and carries materials away, until somebody whooshes into it.
import { SEA, clear, floorAt, hull, room, space } from '../shared/sea.js';
import { settle } from '../shared/swim.js';

/** How many anglerfish each kind of layer has, from layer FROM on. */
export const A = { FROM: 5, MANY: { dark: 2, crystal: 1, wreck: 1, vents: 1, kelp: 1 }, NEAR: 2.6, WAKE: 0.4, LUNGE: 0.22, REACH: 3.4, BITE: 1.5, AIR: 0.15, AWAY: 1.5, HIDE: 7 };
export const C = { FROM: 2, KEEP: 3, WALK: 1.9, RUN: 4.3, SHY: 5, PICK: 1.3, RAM: 2, PINCH: 1.35, AIR: 0.05, STUN: 3.5, R: 0.7, HIGH: 13, WAIT: 4 };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), r = (v) => Math.round(v * 100) / 100;

export class Beasts {
  /** `spots`: places where a pearl could have been. `near`: can you swim there? */
  constructor(dive, spots, near) {
    this.d = dive; const n = dive.layer >= A.FROM ? A.MANY[dive.kind] || 0 : 0;
    this.homes = spots.filter(([x, y]) => hull(x, y) > 18 && dive.pearls.every((p) => far(p, { x, y }) > 7)).map(([x, y]) => this.lair(x, y)).filter(Boolean);
    this.fish = []; while (this.fish.length < n && this.homes.length) this.fish.push({ ...this.homes.splice(Math.floor(dive.rnd() * this.homes.length), 1)[0], st: 0, t: 0 });
    this.crab = null; if (dive.layer >= C.FROM && dive.kind !== 'den') for (let i = 0, best = -1, seen = 0; i < 400 && seen < 40; i++) { // where there is a lot to steal
      const x = 8 + dive.rnd() * (SEA.w - 16); let y = floorAt(x) + 4; while (space(x, y) > C.R && y > -SEA.h) y -= 0.1; if (hull(x, y) < 14 || room(x, y) < 0.3 || !near(x, y + 0.8)) continue;
      const loot = dive.gear.bits.filter((o) => o.k !== 'j' && Math.abs(o.x - x) < 10 && Math.abs(o.y - y) < 4).length; seen++; if (loot <= best) continue; best = loot;
      this.crab = { x, y, vx: 0, vy: 0, bump: 0, dir: dive.rnd() < 0.5 ? -1 : 1, bag: [], stun: 0, turn: 0, lean: 0, blind: 0, rest: 0 };
    }
  }
  /** The light hangs at x, y. The fish is behind it, on the side with more room. */
  lair(x, y) { const at = (dir) => ({ lx: x, ly: y, x: x - dir * 1.75, y: y - 0.75, hx: x - dir * 1.75, hy: y - 0.75, dir }), [a, b] = [at(1), at(-1)].sort((p, q) => room(q.x, q.y) - room(p.x, p.y)); return room(a.x, a.y) > 0.9 ? a : null; }
  step(dt) { for (const f of this.fish) this.angler(f, dt); if (this.crab) this.thief(this.crab, dt); }

  angler(f, dt) {
    f.t += dt; const d = this.d, can = (p) => p.st === 'swim' && !p.grip;
    if (f.st === 0) { // 0: only the light can be seen
      const p = d.here.find((q) => can(q) && Math.hypot(q.x - f.lx, q.y - f.ly) < A.NEAR && clear(f.lx, f.ly, q.x, q.y)); if (p) { f.st = 1; f.t = 0; f.prey = p.id; d.emit('lure', { id: p.id }); }
    } else if (f.st === 1 && f.t > A.WAKE) { // 1: the light goes out, and it opens its mouth
      const p = d.players.get(f.prey) || f, dx = p.x - f.hx, dy = p.y - f.hy, n = Math.hypot(dx, dy) || 1, k = Math.min(A.REACH, Math.max(0, n - 0.4)); f.tx = f.hx + (dx / n) * k; f.ty = f.hy + (dy / n) * k; if (Math.abs(dx) > 0.2) f.dir = Math.sign(dx); f.st = 2; f.t = 0; f.bit = false;
    } else if (f.st === 2) { // 2: snap!
      const k = Math.min(1, f.t / A.LUNGE); f.x = f.hx + (f.tx - f.hx) * k; f.y = f.hy + (f.ty - f.hy) * k;
      const q = !f.bit && d.here.find((p) => can(p) && far(p, { x: f.x + f.dir * 0.7, y: f.y }) < A.BITE); if (q) { f.bit = true; q.air = Math.max(0.01, q.air - A.AIR); d.drop(q); d.emit('chomp', { id: q.id, x: f.x, y: f.y }); }
      if (f.t > A.LUNGE + 0.25) { f.st = 3; f.t = 0; }
    } else if (f.st === 3 && f.t > A.AWAY) { // 3: it goes away into the dark, and 4: waits in another place
      const i = Math.floor(d.rnd() * this.homes.length), h = this.homes[i]; if (h) { this.homes[i] = this.lair(f.lx, f.ly) || h; Object.assign(f, h); } f.x = f.hx; f.y = f.hy; f.st = 4; f.t = 0;
    } else if (f.st === 4 && f.t > A.HIDE && d.here.every((p) => Math.hypot(p.x - f.lx, p.y - f.ly) > 9)) { f.st = 0; f.t = 0; }
  }

  thief(c, dt) {
    const d = this.d, gear = d.gear; c.stun = Math.max(0, c.stun - dt); c.blind = Math.max(0, c.blind - dt); c.rest = Math.max(0, c.rest - dt);
    const all = d.here.filter((p) => p.st === 'swim' && !p.grip), p = all.sort((a, b) => far(a, c) - far(b, c))[0], gap = p ? far(p, c) : 99; let v = 0;
    if (p?.loud && gap < C.RAM && !c.stun) { // whoosh! It falls on its back and loses everything
      const n = c.bag.length; for (const k of c.bag) gear.bits.push({ x: c.x, y: c.y + 0.8, k, vx: (d.rnd() - 0.5) * 7, vy: 4 + d.rnd() * 2, loose: true, wait: 0.6 }); c.bag = []; c.stun = C.STUN; c.rest = C.STUN + C.WAIT; d.emit('crab', { id: p.id, n });
    }
    if (!c.stun) {
      if (gap < C.PINCH && !c.rest && !p.loud) { c.rest = C.WAIT; p.air = Math.max(0.01, p.air - C.AIR); gear.spill(p); d.emit('pinch', { id: p.id, x: c.x, y: c.y }); }
      const bit = c.bag.length < C.KEEP && !c.blind ? gear.bits.filter((o) => Math.abs(o.y - c.y) < 6 && Math.abs(o.x - c.x) < 45 && !(o.wait > 0)).sort((a, b) => far(a, c) - far(b, c))[0] : null;
      if (bit && far(bit, c) < C.PICK) { gear.bits.splice(gear.bits.indexOf(bit), 1); c.bag.push(bit.k); d.emit('steal', { x: r(c.x), y: r(c.y), m: bit.k }); }
      if (c.bag.length && gap < C.SHY) { c.dir = p.x > c.x ? -1 : 1; v = C.RUN; } else { if (bit && Math.abs(bit.x - c.x) > 0.3) c.dir = Math.sign(bit.x - c.x); v = C.WALK; }
    }
    // it crawls along the stone, up and down, but not upside down and not too high
    const e = 0.15, gx = space(c.x + e, c.y) - space(c.x - e, c.y), gy = space(c.x, c.y + e) - space(c.x, c.y - e), n = Math.hypot(gx, gy) || 1, nx = gx / n, ny = gy / n, off = space(c.x, c.y) - C.R;
    const up = -c.dir * nx; if (!c.turn && v && ((ny < 0.05 && up > 0) || (c.y - floorAt(c.x) > C.HIGH && up > 0.3) || (c.x < 4 && c.dir < 0) || (c.x > SEA.w - 4 && c.dir > 0))) { c.dir *= -1; c.blind = 4; c.turn = 0.7; } c.turn = Math.max(0, c.turn - dt);
    if (off > 0.5) c.y -= 4 * dt; else { c.x += c.dir * ny * v * dt - nx * off * 0.3; c.y += -c.dir * nx * v * dt - ny * off * 0.3; } settle(c, C.R * 0.9); c.lean = Math.atan2(-nx, ny);
  }
  snap() { return { ...(this.fish.length && { af: this.fish.map((f) => [f.st, r(f.x), r(f.y), f.dir, r(f.lx), r(f.ly)]) }), ...(this.crab && { cb: [r(this.crab.x), r(this.crab.y), this.crab.dir, this.crab.bag.join(''), this.crab.stun ? 1 : 0, r(this.crab.lean)] }) }; }
}
