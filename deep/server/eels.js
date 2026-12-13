// Moray eels. Each lives in a hole and only looks out. Come too close and it opens its mouth: a moment later it snaps,
// as far as its neck is long. It costs a little air, and you drop what you carry. Then it goes back and has to rest.
import { EELS, clear } from '../shared/sea.js';

export const E = { FROM: 4, SEE: 3.8, WARN: 0.65, SNAP: 0.16, REACH: 3.9, BITE: 0.95, BACK: 0.9, REST: 4.5, AIR: 0.1 };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Eels {
  constructor(dive) { this.d = dive; this.list = dive.layer >= E.FROM ? EELS.map((o) => ({ ...o, st: 0, t: 0, rest: 2, hx: o.x, hy: o.y, tx: o.x, ty: o.y, bit: false })) : []; }
  step(dt) {
    for (const e of this.list) {
      e.t += dt; const out = { x: e.x + e.nx * 0.9, y: e.y + e.ny * 0.9 }, can = (p) => p.st === 'swim' && !p.grip && far(p, out) < E.SEE && clear(out.x, out.y, p.x, p.y);
      const p = this.d.here.filter(can).sort((a, b) => far(a, out) - far(b, out))[0];
      if (e.st === 0) { e.rest -= dt; if (p && e.rest <= 0) { e.st = 1; e.t = 0; this.d.emit('eel', { id: p.id }); } }
      else if (e.st === 1 && e.t > E.WARN) {
        if (!p) { e.st = 0; e.rest = 0.6; continue; } // you were quick
        const dx = p.x - e.x, dy = p.y - e.y, n = Math.hypot(dx, dy) || 1, k = Math.min(E.REACH, n + 0.2); e.tx = e.x + (dx / n) * k; e.ty = e.y + (dy / n) * k; e.st = 2; e.t = 0; e.bit = false;
      } else if (e.st === 2) {
        const k = Math.min(1, e.t / E.SNAP); e.hx = e.x + (e.tx - e.x) * k; e.hy = e.y + (e.ty - e.y) * k;
        const q = !e.bit && this.d.here.find((o) => o.st === 'swim' && !o.grip && Math.hypot(o.x - e.hx, o.y - e.hy) < E.BITE);
        if (q && this.d.gear.up.suit > 1) { e.bit = true; this.d.emit('bite', { id: q.id, x: e.x, y: e.y, safe: 1 }); } else if (q) { e.bit = true; q.air = Math.max(0.01, q.air - E.AIR); this.d.gear.spill(q); this.d.emit('bite', { id: q.id, x: e.x, y: e.y }); }
        if (k >= 1 && (e.bit || e.t > E.SNAP + 0.1)) { e.st = 3; e.t = 0; }
      } else if (e.st === 3) { const k = Math.max(0, 1 - e.t / E.BACK); e.hx = e.x + (e.tx - e.x) * k; e.hy = e.y + (e.ty - e.y) * k; if (!k) { e.st = 0; e.rest = E.REST; } }
    }
  }
  snap() { const r = (v) => Math.round(v * 100) / 100; return this.list.map((e) => [e.st, r(e.hx), r(e.hy)]); }
}
