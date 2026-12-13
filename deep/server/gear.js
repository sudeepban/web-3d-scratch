// Metal, the workshop, the bell and the volcanoes: how a team earns more air.
import { BUBBLERS, SEA, hull, space } from '../shared/sea.js';
import { FIRE, price } from '../shared/shop.js';
import { settle } from '../shared/swim.js';

export const G = { METAL: 5, NEAR: 1.5, SHOP_FAR: 4.5, BELL_FAR: 2.6, FILL: 2.6, AIR: [1.6, 3], SLEEPY: 0.7 };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), home = () => ({ x: SEA.sub.x + 7.6, y: SEA.sub.y - 1.6, vx: 0, vy: 0 });
const over = (f, p) => f.st === 2 && Math.abs(p.x - f.x) < FIRE.W && p.y > f.y && p.y < f.y + FIRE.H;

export class Gear {
  constructor(dive) { Object.assign(this, { d: dive, metal: 0, up: {}, bell: null, bits: [], fire: [] }); }
  /** A new layer: new metal, the volcanoes wake up, and the bell waits at the submarine. */
  layer(spots, pearls) {
    const pick = [], left = spots.filter(([x, y]) => hull(x, y) > 9 && pearls.every((o) => Math.hypot(o.x - x, o.y - y) > 4)); let guard = 0;
    while (pick.length < G.METAL && left.length && guard++ < 99) { const s = left.splice(Math.floor(this.d.rnd() * left.length), 1)[0]; if (pick.every((o) => Math.hypot(o.x - s[0], o.y - s[1]) > 7)) { const o = { x: s[0], y: s[1] }; while (space(o.x, o.y) > 0.5 && o.y > -SEA.h) o.y -= 0.1; pick.push({ ...o, got: false }); } }
    this.bits = pick; this.fire = BUBBLERS.map((b, i) => ({ x: b.x, y: b.y, st: 0, t: -i * 14 - this.d.rnd() * 6, off: false })); if (this.bell) Object.assign(this.bell, home(), { by: 0, fill: 0, full: false });
  }
  /** Near enough to a volcano that erupts? */
  hot(p) { return this.fire.some((f) => over(f, p)); }
  /** Are there still bubbles coming out of this one? */
  alive(i) { return this.fire[i]?.st !== 3; }
  buy(p, k) {
    const cost = price(k, this.up), ok = p.online && (p.st === 'sub' || (p.st === 'swim' && !p.grip && hull(p.x, p.y) < G.SHOP_FAR));
    if (cost === null || cost > this.metal || !ok || this.d.phase !== 'dive') return;
    this.metal -= cost; this.up[k] = (this.up[k] || 0) + 1; if (k === 'bell' && !this.bell) this.bell = { ...home(), by: 0, fill: 0, full: false };
    this.d.emit('built', { id: p.id, what: k, n: this.up[k] });
  }
  /** Pick the bell up, or put it down. */
  take(p) {
    const b = this.bell; if (!b || p.st !== 'swim' || p.grip || p.hold || !p.online || this.d.phase !== 'dive') return;
    if (b.by === p.id) b.by = 0; else if (!b.by && far(b, p) < G.BELL_FAR) { b.by = p.id; b.vx = b.vy = 0; }
  }
  step(dt) {
    const d = this.d, all = d.here;
    this.fire.forEach((f, i) => { // the volcanoes
      if (f.st === 3) return; f.t += dt;
      if (f.st === 0 && f.t > FIRE.QUIET) { f.st = 1; f.t = 0; d.emit('rumble', { i }); } else if (f.st === 1 && f.t > FIRE.RUMBLE) { f.st = 2; f.t = 0; d.emit('erupt', { i }); } else if (f.st === 2 && f.t > FIRE.ERUPT) { f.st = f.off ? 3 : 0; f.t = 0; if (f.off) d.emit('dormant', { i }); }
    });
    for (const o of this.bits) if (!o.got) { const p = all.find((q) => q.st === 'swim' && !q.grip && far(q, o) < G.NEAR); if (p) { o.got = true; this.metal++; d.emit('metal', { id: p.id, n: this.metal }); } }
    const b = this.bell; if (!b) return;
    const p = d.players.get(b.by); if (p && (p.st !== 'swim' || p.grip || p.hold || !p.online)) b.by = 0;
    if (b.by) { b.x = p.x; b.y = p.y + 1.25; } else { b.vy = Math.max(-2.2, b.vy - 2 * dt); b.y += b.vy * dt; settle(b, 0.6); }
    const i = this.fire.findIndex((f) => over(f, b));
    if (i >= 0 && !b.full) { b.fill = Math.min(1, b.fill + dt / G.FILL); if (b.fill >= 1) { b.full = true; if (d.rnd() < G.SLEEPY) this.fire[i].off = true; d.emit('full', { id: b.by }); } }
    if (b.full && hull(b.x, b.y) < 2.2) { const n = Math.max(1, all.length), had = d.sub; d.sub = Math.max(had, Math.min(had + G.AIR[(this.up.bell || 1) - 1], 4 * n + 2)); b.full = false; b.fill = 0; d.emit('poured', { id: b.by, n: Math.round((d.sub - had) * 10) / 10 }); }
  }
  snap() {
    const r = (v) => Math.round(v * 100) / 100;
    return { m: this.metal, up: this.up, mt: this.bits.map((o) => (o.got ? 0 : [r(o.x), r(o.y)])), f: this.fire.map((f) => f.st), ...(this.bell && { bl: [r(this.bell.x), r(this.bell.y), this.bell.by, r(this.bell.fill)] }) };
  }
}
