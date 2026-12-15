// The octopus. It wanders about until it sees a diver or hears a whoosh, and then it comes. At first it is a
// little slower than a diver, deeper down it is faster. It also pounces: it pulls back for a moment, and shoots straight
// at where you were (LATE: so long before it jumps it makes up its mind). It is too big for narrow tunnels, and stays away
// from the light of the submarine. Whoever it catches loses their pearl and a lot of air, until a friend whooshes into it,
// or they wriggle free.
import { SEA, clear, currentAt, hull, room, space } from '../shared/sea.js';
import { settle } from '../shared/swim.js';
import { FINS } from '../shared/shop.js';

export const O = { R: 1.5, SEE: 15, HEAR: 22, REACH: 2.1, SAFE: 8, ROAM: 2.4, HUNT: 6, DEEPER: 0.22, FINS: 0.6, FLEE: 8, HUNT_TIME: 18, LOST: 2.5, GRIP: 6, WRIGGLE: 0.36, BUMP: 4, REST: 4.5, LEAP: { NEAR: 10, AIM: 0.6, LATE: 0.4, V: 20, TIME: 0.57, DAZED: 0.75, WAIT: 2.2 }, HUNTS: 4, ZOOM: 17, WAIT: [16, 55], PASS: 2 }; // HUNTS: the first layer where it hunts. Before that it is nowhere to be seen, and shoots past you into the deep (PASS times, after WAIT seconds)
export const MODES = ['roam', 'hunt', 'grip', 'flee', 'zoom', 'gone'];
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Octopus {
  constructor(dive, spots) {
    this.d = dive; this.homes = spots.filter(([x, y]) => space(x, y + 1.5) > O.R + 0.6 && hull(x, y) > 24).map(([x, y]) => ({ x, y: y + 1.5 }));
    if (!this.homes.length) this.homes = [{ x: 98, y: -18 }];
    const h = this.any(); Object.assign(this, { x: h.x, y: h.y, vx: 0, vy: 0, mode: 'roam', t: 0, lost: 0, rest: 5, prey: 0, to: this.any(), bump: 0 }); /* bump: how hard it touched a rock, see settle */ settle(this, O.R);
    if (dive.layer < O.HUNTS) { this.mode = 'gone'; this.rest = O.WAIT[0] * (0.7 + dive.rnd() * 0.8); this.passed = 0; }
  }
  any() { return this.homes[Math.floor(this.d.rnd() * this.homes.length)]; }
  set(mode) { this.mode = mode; this.t = 0; this.lost = 0; this.leap = null; this.wait = 0.4; this.dazed = 0; }
  can(p) { return p && p.online && p.st === 'swim' && !p.grip && hull(p.x, p.y) > O.SAFE; }
  /** Somebody whooshed. Right into it: it lets go and swims away. */
  rammed(p) {
    if (!['hunt', 'grip'].includes(this.mode)) return; if (p.id === this.prey && this.mode === 'grip') return;
    if (far(p, this) > O.BUMP) return; if (this.mode === 'hunt' && p.id === this.prey) return;
    const was = this.mode === 'grip' ? this.prey : 0; this.letGo(p.id); this.set('flee'); if (!was) this.d.emit('shoo', { id: p.id });
  }
  /** Somebody blew the horn. False when there was nothing to scare. */
  scare(p) { if (!['hunt', 'grip'].includes(this.mode)) return false; if (this.mode === 'grip') this.letGo(p.id); else this.set('flee'); this.calm = 14; return true; }
  wriggle(p) { if (this.mode === 'grip' && p.id === this.prey) this.t += O.WRIGGLE; }
  letGo(by = 0) {
    if (this.mode !== 'grip') return;
    const p = this.d.players.get(this.prey); if (p) { p.grip = 0; p.n++; p.vx = p.vy = 0; } this.set('flee'); this.d.emit('free', { id: this.prey, by });
  }
  /** Before it hunts: straight down past a diver, as fast as it can, and gone. Only where there is open water all the way. */
  haunt(dt) {
    if (this.mode === 'zoom') { this.vx = 0; this.vy = -O.ZOOM; this.y += this.vy * dt; if (this.y < this.end) { this.mode = 'gone'; this.rest = O.WAIT[1]; } return; }
    if (this.rest || this.passed >= O.PASS) return; this.rest = 0.4; const who = this.d.here.filter((p) => this.can(p) && p.y < -9), p = who[Math.floor(this.d.rnd() * who.length)]; if (!p) return;
    let best = null; for (const dx of [-6, -5, -4, 4, 5, 6]) { // the deepest way down, close to the diver
      const x = p.x + dx; let y = Math.min(-3, p.y + 10); while (y > -SEA.h && y > p.y - 16 && room(x, y) > O.R) y -= 0.5; if (y < p.y - 3 && (!best || y < best.y)) best = { x, y };
    }
    if (best) { Object.assign(this, { x: best.x, y: p.y + 13, end: best.y + 0.5, vx: 0, vy: -O.ZOOM, mode: 'zoom' }); this.passed++; this.d.emit('zoom', { id: p.id }); }
  }
  step(dt) {
    this.t += dt; this.rest = Math.max(0, this.rest - dt); if (this.d.layer < O.HUNTS) return this.haunt(dt); const all = this.d.here; let p = this.d.players.get(this.prey), gx = this.to.x, gy = this.to.y, v = O.ROAM;
    if (this.mode === 'roam') {
      if (far(this, this.to) < 2 || this.t > 14) { this.to = this.any(); this.t = 0; }
      if (!this.rest) {
        p = all.filter((q) => this.can(q) && ((far(q, this) < O.SEE && clear(this.x, this.y, q.x, q.y)) || (q.loud && far(q, this) < O.HEAR))).sort((a, b) => far(a, this) - far(b, this))[0];
        if (p) { this.prey = p.id; this.set('hunt'); this.d.emit('hunt', { id: p.id }); }
      }
    }
    if (this.mode === 'hunt') {
      this.lost = this.can(p) && clear(this.x, this.y, p.x, p.y) ? 0 : this.lost + dt;
      if (!this.can(p) || this.lost > O.LOST || this.t > O.HUNT_TIME) { this.set('roam'); this.rest = O.REST; this.to = this.any(); this.d.emit('lost', { id: this.prey }); } else {
        gx = p.x; gy = p.y; v = (O.HUNT + (this.d.layer - O.HUNTS) * O.DEEPER) * (1 + (FINS[this.d.gear.up.fins || 0] - 1) * O.FINS); const l = this.leap;
        if (l) { // pull back, aim, and go
          l.t += dt; if (!l.go) { v = 1; gx = this.x * 2 - p.x; gy = this.y * 2 - p.y; if (!l.to && l.t > O.LEAP.AIM - O.LEAP.LATE) { const n = far(p, this) || 1; l.to = [(p.x - this.x) / n, (p.y - this.y) / n]; } if (l.t > O.LEAP.AIM) { l.go = true; l.t = 0; } } else if (l.t > O.LEAP.TIME) { this.leap = null; this.wait = O.LEAP.WAIT; this.dazed = O.LEAP.DAZED; }
        } else if (this.dazed > 0) { this.dazed -= dt; v = 0.6; // it missed: your chance
        } else if ((this.wait -= dt) < 0 && !this.lost && far(p, this) < O.LEAP.NEAR) { this.leap = { t: 0, go: false }; this.d.emit('aim', { id: p.id }); }
        if (far(p, this) < O.REACH && !(this.dazed > 0)) { this.d.letGo(p); this.d.drop(p); p.give = 0; p.grip = 1; p.n++; this.set('grip'); this.d.emit('grip', { id: p.id }); }
      }
    }
    if (this.mode === 'grip') {
      if (!p || p.st !== 'swim') this.letGo(); else if (this.t > O.GRIP) this.letGo();
      else { v = 0.8; gx = this.x; gy = this.y - 4; const k = 1 - Math.exp(-6 * dt); p.x += (this.x + Math.sin(this.t * 5) * 0.25 - p.x) * k; p.y += (this.y - 1.5 - p.y) * k; p.vx = p.vy = 0; settle(p); }
    }
    if (this.mode === 'flee') {
      v = O.FLEE; const q = all.filter((o) => o.st === 'swim').sort((a, b) => far(a, this) - far(b, this))[0]; if (q) { gx = this.x * 2 - q.x; gy = this.y * 2 - q.y + 2; }
      if (this.t > 2.2) { this.set('roam'); this.rest = O.REST + (this.calm || 0); this.calm = 0; this.to = this.homes.reduce((m, h) => (far(h, this) > far(m, this) ? h : m)); }
    }
    const d = Math.hypot(gx - this.x, gy - this.y) || 1, k = 1 - Math.exp(-(this.mode === 'hunt' ? 2.6 : 2) * dt); // it needs a moment to turn
    this.vx += (((gx - this.x) / d) * v - this.vx) * k; this.vy += (((gy - this.y) / d) * v - this.vy) * k;
    if (this.leap?.go) { [this.vx, this.vy] = this.leap.to.map((v) => v * O.LEAP.V); }
    if (this.mode !== 'zoom') { const [ax, ay] = currentAt(this.x, this.y); this.vx += ax * dt; this.vy += ay * dt; } // the current out of the hole pushes it out too
    const bx = this.x, by = this.y; this.x += this.vx * dt; this.y = Math.min(-2, this.y + this.vy * dt); settle(this, O.R);
    if (this.mode === 'roam' && Math.hypot(this.x - bx, this.y - by) < v * dt * 0.25) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 1.5) { this.stuck = 0; this.to = this.any(); } } else this.stuck = 0;
    if (room(this.x, this.y) < 0.4) { const h = this.any(); this.x = h.x; this.y = h.y; } // never inside stone
  }
  snap() { const r = (v) => Math.round(v * 100) / 100; return [r(this.x), r(this.y), r(this.vx), r(this.vy), MODES.indexOf(this.mode), this.mode === 'hunt' || this.mode === 'grip' ? this.prey : 0, this.leap ? (this.leap.go ? 2 : 1) : 0]; }
}
