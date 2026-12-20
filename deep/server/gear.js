// Materials, the workshop, the bell and the volcanoes: how a team earns more air and better things.
import { BUBBLERS, JELLIES, SEA, floorAt, hull, inCave, space } from '../shared/sea.js';
import { FIRE, USES, bagSize, enough, price } from '../shared/shop.js';
import { settle } from '../shared/swim.js';

/** METAL: pieces on every layer. MORE: pieces of the layer's own material (in sunken ships: more metal). */
export const G = { METAL: 5, MORE: 6, NEAR: 1.5, DOCK: 1.5, SHOP_FAR: 4.5, BELL_FAR: 2.6, FILL: 2.6, AIR: [1.6, 3], TANK: 2, SLEEPY: 0.3 }; // SLEEPY: how often a volcano falls asleep after it erupted, whether somebody caught its air or not
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), nook = () => ({ x: SEA.sub.x - 2.25, y: SEA.sub.y + 0.75, vx: 0, vy: 0, by: 0, in: true }); // where the bell hangs in the submarine
const over = (f, p) => f.st === 2 && Math.abs(p.x - f.x) < FIRE.W && p.y > f.y && p.y < f.y + FIRE.H;
const open = (x, y) => !inCave(x, y) && y - floorAt(x) < 1.5;
/** Where the material of a layer lies. Jelly floats near the jellyfish; everything else sinks to the ground first. */
const PLACE = {
  kelp: ['k', open], vents: ['l', (x, y) => !inCave(x, y) && BUBBLERS.some((b) => Math.abs(b.x - x) < 11)], crystal: ['c', inCave], wreck: ['m', inCave],
  dark: ['j', (x, y) => JELLIES.some((j) => Math.abs(j.x - x) < 3.5 && Math.abs(j.y - y) < j.up + 1.5)],
};

export class Gear {
  constructor(dive) { Object.assign(this, { d: dive, store: {}, up: {}, bell: null, bits: [], fire: [], horn: 0, med: 0 }); }
  /** A new layer: new materials, the volcanoes wake up, and the bell came along in the submarine, with the air that is still in it. `near`: can you swim there? */
  layer(kind, near, pearls) {
    this.bits = []; this.scatter('m', G.METAL, () => true, near, pearls); const own = PLACE[kind]; if (own) this.scatter(own[0], G.MORE, own[1], near, pearls);
    this.fire = BUBBLERS.map((b, i) => ({ x: b.x, y: b.y, st: 0, t: -i * 14 - this.d.rnd() * 6, off: false })); if (this.bell) { this.away(); if (!this.bell.full) this.bell.fill = 0; } this.horn = this.up.horn || 0;
  }
  scatter(k, n, ok, near, pearls) {
    for (let i = 0, got = 0; i < 4000 && got < n; i++) {
      const x = 4 + this.d.rnd() * (SEA.w - 8), o = { x, y: -4 - this.d.rnd() * (SEA.h - 8), k, vx: 0, vy: 0, loose: false }, gap = i < 1500 ? 7 : 3;
      if (space(x, o.y) < 0.9 || !near(x, o.y)) continue;
      if (k !== 'j') while (space(o.x, o.y) > 0.5 && o.y > -SEA.h) o.y -= 0.1;
      if (hull(x, o.y) < 14 || !near(x, o.y) || space(x, o.y) <= 0.3 || !ok(x, o.y) || this.bits.some((b) => far(b, o) < gap) || pearls.some((p) => far(p, o) < 3)) continue;
      this.bits.push(o); got++;
    }
  }
  /** Near enough to a volcano that erupts? */
  hot(p) { return this.fire.some((f) => over(f, p)); }
  /** Are there still bubbles coming out of this one? */
  alive(i) { return this.fire[i]?.st !== 3; }
  /** How many refills fit into the submarine. */
  room(n) { return 4 * n + G.TANK * (this.up.air || 0); }
  buy(p, k) {
    const cost = price(k, this.up), ok = p.online && (p.st === 'sub' || p.st === 'in' || (p.st === 'swim' && !p.grip && hull(p.x, p.y) < G.SHOP_FAR));
    if (!enough(cost, this.store) || !ok || this.d.phase !== 'dive') return;
    for (const m in cost) this.store[m] -= cost[m]; this.up[k] = (this.up[k] || 0) + 1;
    if (k === 'bell') { if (this.up.big) this.up.bell = 2; if (this.up.bell === 2) this.up.big = 1; this.bell ||= { ...nook(), fill: 0, full: false }; this.bell.uses = USES; }
    if (k === 'air') { this.d.sub += G.TANK; this.d.poured = p.id; /* who brought air: whoever passed out inside wakes up */ } if (k === 'horn') this.horn++; if (k === 'med') this.med++;
    this.d.emit('built', { id: p.id, what: k, n: this.up[k] }); if (k === 'med' && p.tired) this.cure(p);
  }
  /** Take the medicine: you are not dizzy any more. */
  cure(p) { if (!this.med || !p.tired || p.st === 'out' || p.grip || hull(p.x, p.y) > G.SHOP_FAR && p.st === 'swim') return; this.med--; p.tired = false; p.dizzy = 0; this.d.emit('cured', { id: p.id }); }
  /** Hang the bell up in the submarine. */
  away() { Object.assign(this.bell, nook()); }
  /** Pick the bell up, or put it down; near the submarine it goes inside. From inside you swim out with it. */
  take(p) {
    const b = this.bell; if (b?.in && p.st === 'in') this.d.hatch(p);
    if (!b || p.st !== 'swim' || p.grip || p.hold || !p.online || this.d.phase !== 'dive') return;
    const door = hull(p.x, p.y) < G.SHOP_FAR;
    if (b.by === p.id) { if (door) this.away(); else b.by = 0; } else if (!b.by && (b.in ? door : far(b, p) < G.BELL_FAR)) { b.by = p.id; b.in = false; b.vx = b.vy = 0; }
  }
  /** The horn: the octopus lets go and swims away, wherever it is. */
  toot(p) { if (!this.horn || !p.online || p.st === 'out' || this.d.phase !== 'dive' || !this.d.octo?.scare(p)) return; this.horn--; this.d.emit('horn', { id: p.id }); }
  /** What you carry sinks and drifts away from you, like a pearl. */
  spill(p) { for (const k of p.bag) this.bits.push({ x: p.x, y: p.y, k, vx: (this.d.rnd() - 0.5) * 9, vy: 1 + this.d.rnd(), loose: true, wait: 1.2 }); p.bag = []; }
  /** Put everything you carry into the submarine. */
  bank(p) { if (!p.bag.length) return; for (const k of p.bag) this.store[k] = (this.store[k] || 0) + 1; this.d.emit('stored', { id: p.id, bag: p.bag.join('') }); p.bag = []; }
  step(dt) {
    const d = this.d, all = d.here;
    this.fire.forEach((f, i) => { // the volcanoes
      if (f.st === 3) return; f.t += dt;
      if (f.st === 0 && f.t > FIRE.QUIET) { f.st = 1; f.t = 0; d.emit('rumble', { i }); } else if (f.st === 1 && f.t > FIRE.RUMBLE) { f.st = 2; f.t = 0; f.off = d.rnd() < G.SLEEPY; d.emit('erupt', { i }); } else if (f.st === 2 && f.t > FIRE.ERUPT) { f.st = f.off ? 3 : 0; f.t = 0; if (f.off) d.emit('dormant', { i }); }
    });
    for (const o of [...this.bits]) {
      if (o.loose) { o.bump = 0; o.vx *= Math.exp(-0.9 * dt); o.vy += (-1.6 - o.vy) * (1 - Math.exp(-1.2 * dt)); o.x += o.vx * dt; o.y += o.vy * dt; settle(o, 0.45); if (Math.abs(o.vx) < 0.05 && space(o.x, o.y - 0.3) < 0.45) o.loose = false; }
      if (o.wait > 0) { o.wait -= dt; continue; } // you can't catch it at once
      const p = all.find((q) => q.st === 'swim' && !q.grip && far(q, o) < G.NEAR); if (!p) continue;
      if (p.bag.length >= bagSize(this.up)) { if (!(d.now - p.full < 5)) { p.full = d.now; d.emit('full-bag', { id: p.id }); } continue; }
      this.bits.splice(this.bits.indexOf(o), 1); p.bag.push(o.k); d.emit('bit', { id: p.id, m: o.k });
    }
    for (const p of all) if (p.bag.length && p.st === 'swim' && hull(p.x, p.y) < G.DOCK) this.bank(p);
    const b = this.bell; if (!b) return;
    const p = d.players.get(b.by); if (p && (p.st !== 'swim' || p.grip || p.hold || !p.online)) b.by = 0;
    if (b.by) { b.x = p.x; b.y = p.y + 1.25; } else if (!b.in) { b.vy = Math.max(-2.2, b.vy - 2 * dt); b.y += b.vy * dt; settle(b, 0.6); }
    const i = b.in ? -1 : this.fire.findIndex((f) => over(f, b));
    if (i >= 0 && !b.full) { b.fill = Math.min(1, b.fill + dt / G.FILL); if (b.fill >= 1) { b.full = true; d.emit('full', { id: b.by }); } }
    if (!b.full || hull(b.x, b.y) >= 2.2) return;
    const had = d.sub, most = this.room(Math.max(1, all.length)) + 2; // no room? Then it keeps its air for later
    if (most - had < 0.5) { if (b.by && !b.told) { b.told = true; d.emit('no-room', { id: b.by }); } return; }
    d.sub = Math.min(had + G.AIR[(this.up.bell || 1) - 1], most); b.full = b.told = false; b.fill = 0; b.uses--; d.poured = b.by; d.emit('poured', { id: b.by, n: Math.round((d.sub - had) * 10) / 10, left: b.uses });
    if (!b.uses) { this.bell = null; this.up.bell = 0; }
  }
  snap() {
    const r = (v) => Math.round(v * 100) / 100;
    return { m: this.store, up: this.up, mt: this.bits.map((o) => [r(o.x), r(o.y), o.k]), f: this.fire.map((f) => f.st), ...(this.horn && { hn: this.horn }), ...(this.med && { md: this.med }), ...(this.bell && { bl: [r(this.bell.x), r(this.bell.y), this.bell.by, r(this.bell.fill), this.bell.uses, this.bell.in ? 1 : 0] }) };
  }
}
