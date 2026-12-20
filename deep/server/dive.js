// The rules of a dive. Divers who are awake move themselves on their own device, so swimming never feels late; the
// server decides about everything people share: air, pearls, who is asleep, who carries whom, and the end.
import { SEA, BUBBLERS, JELLIES, jellyAt, currentAt, shuffled, clear, setSea, goodSea, reachable, space, hull, map, CABIN, DOWN } from '../shared/sea.js';
import { pickTimes, riseTime } from '../shared/pick.js';
import { SKINS } from '../shared/looks.js';
import { Gear } from './gear.js';
import { GRAB } from '../shared/shop.js';
import { Octopus } from './octopus.js';
import { Eels } from './eels.js';
import { Beasts } from './beasts.js';
import { SWIM, arms, settle } from '../shared/swim.js';

export const R = {
  TANK: 38, TANK_LESS: 2, TANK_MIN: 26, // seconds of air: on the first layer, less on each deeper one, and never under
  WHOOSH: 0.025, REFILL: 0.45, GIVE: 0.16, GIVE_FAR: 3, GIVE_KEEP: 0.04, WAKE: 0.25, // parts of a tank (a second)
  DOCK: 1.5, FILL_FAR: 3.2, /* how near you must be to take air */ HATCH: 4.5, HOME: 5, PER_DIVER: 1.5, MORE: 1, ALONE: [2.5, 2], // refills in the submarine for each diver: at the start, and how many come back on every new layer. ALONE: the least of both
  SPRING: 0.085, SPRING_MAX: 0.5, NOZZLE: 0.22, HOT: 0.3, PEARLS: 3, SHOW: 5, SINK: 1.7, DOWN, WHALE: 11, AWAY: 90,
  VOTE: 20, DIZZY: 30, INSIDE: 0.5, // seconds to vote, how long you can swim after passing out, and how little air you need inside the submarine
  BABY_FAR: 2.4, BABY_SPEED: 6.2, // how near you must be for the baby whale to follow you, and how fast it swims
  STING: 0.12, OCTO_FROM: 3, // what a jellyfish costs, and the first layer with the octopus
};
/** How many hats (none is one of them) and patterns there are; see view.js. */
export const HATS = 10, SUITS = 5;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Dive {
  /** `same`: always the same first layer (for the tests). */
  constructor(rnd = Math.random, { same = false } = {}) { Object.assign(this, { rnd, same, players: new Map(), nextId: 1, ev: [], phase: 'free', phaseT: 0, layer: 1, best: 0, sub: 0, pearls: [], why: 0, saves: 0, kind: 'reef', seed: 0, order: shuffled(rnd), baby: null, won: false, picks: [], now: 0, octo: null }); this.gear = new Gear(this); }
  emit(k, o = {}) { this.ev.push({ k, ...o }); }
  get here() { return [...this.players.values()].filter((p) => p.online); }
  get tank() { return Math.max(R.TANK_MIN, R.TANK - R.TANK_LESS * (this.layer - 1)) * (1 + 0.18 * (this.gear.up.tank || 0)); }

  add({ name, color, ...look }) {
    if (this.players.size >= 8) return null;
    const p = { id: this.nextId++, name, color: this.freeColor(color), online: true, offT: 0, n: 0, w: 0, bag: [], ...this.clothes(look) };
    this.players.set(p.id, p); this.place(p);
    if (this.phase === 'dive') this.sub += 1;
    this.emit('roster'); return p;
  }
  clothes({ hat, suit, skin }) { const ok = (v, n, or = 0) => (Number.isInteger(v) && v >= 0 && v < n ? v : or); return { hat: ok(hat, HATS), suit: ok(suit, SUITS), skin: ok(skin, SKINS.length, 1) }; }
  /** Another name, colour, hat, pattern or skin tone. */
  dress(p, { name, color, ...look }) { p.color = -1; Object.assign(p, { name, color: this.freeColor(color), ...this.clothes(look) }); this.emit('roster'); }
  freeColor(want) { const used = new Set([...this.players.values()].map((p) => p.color)), c = Number.isInteger(want) && want >= 0 && want < 8 ? want : 0; for (let i = 0; i < 8; i++) if (!used.has((c + i) % 8)) return (c + i) % 8; return c; }
  remove(id) { const p = this.players.get(id); if (!p) return; if (p.grip) this.octo.letGo(); this.letGo(p); this.drop(p); this.players.delete(id); this.emit('roster'); }
  /** Everybody starts next to the submarine, awake and with a full tank. */
  place(p) { const i = p.id % 8; Object.assign(p, { x: SEA.sub.x + 8 + (i % 4) * 2.1, y: SEA.sub.y + 2 - (i >> 2) * 2.2, vx: 0, vy: 0, a: 0, air: 1, st: 'swim', faint: false, tired: false, dizzy: 0, pearl: 0, bag: [], hold: 0, by: 0, give: 0, fill: false, cover: 0, charge: 0, grip: 0, stung: 0, loud: 0 }); p.n++; }

  start() {
    if (this.phase !== 'free' && this.phase !== 'over') return;
    Object.assign(this, { layer: 1, sub: 0, poured: 0, why: 0, saves: 0, order: shuffled(this.rnd), won: false, picks: [] }); this.gear = new Gear(this); this.next();
  }
  /** After a dive: back to the lobby, everybody swimming by the submarine on the first reef. */
  lobby() {
    if (this.phase !== 'over') return;
    Object.assign(this, { pearls: [], octo: null, baby: null, eels: null, beasts: null, vote: null, layer: 1, kind: 'reef', seed: 0, sub: 0, won: false, picks: [] }); this.gear = new Gear(this); setSea('reef');
    for (const p of this.players.values()) if (p.st !== 'away') this.place(p); this.go('free');
  }
  next() {
    const n = Math.max(1, this.here.length), first = this.layer === 1; this.sub = Math.min(this.sub + Math.max(R.ALONE[first ? 0 : 1], (first ? R.PER_DIVER : R.MORE) * n), this.gear.room(n)); // a little extra for somebody alone
    for (const p of this.players.values()) { const air = p.air; this.place(p); if (!first) { p.air = clamp(air, 0.15, 1); /* your own air comes along */ p.x = SEA.sub.x + CABIN[0] + 0.6 + ((p.id * 3) % 8) * 0.6; this.inside(p); } } // we came down in the submarine, so that is where everybody is
    const spots = this.newSea(), pick = []; this.baby = this.vote = null; this.going = this.asked = false;
    this.octo = this.layer >= R.OCTO_FROM ? new Octopus(this, spots) : null;
    if (this.kind === 'den') { // the last layer has no pearls: the baby whale waits in the place that is furthest away
      const [x, y] = spots.sort((a, b) => hull(b[0], b[1]) - hull(a[0], a[1]))[Math.floor(this.rnd() * 3)]; this.baby = { x, y, vx: 0, vy: 0, by: 0, home: false };
    } else while (pick.length < R.PEARLS && spots.length) { const s = spots.splice(Math.floor(this.rnd() * spots.length), 1)[0]; if (pick.every((o) => Math.hypot(o[0] - s[0], o[1] - s[1]) > 18)) pick.push(s); }
    this.pearls = pick.map(([x, y], i) => ({ id: i + 1, x, y, vx: 0, vy: 0, st: 0, loose: false })); this.gear.layer(this.kind, this.near, this.pearls); // st: 0 in the sea, 1 carried, 2 on board
    this.eels = new Eels(this); this.beasts = new Beasts(this, spots, this.near); this.go('dive'); this.emit('layer', { n: this.layer });
  }
  /** The sea of this layer. Returns where pearls can lie. */
  newSea() {
    const n = this.layer; this.kind = this.order[n - 1]; if (n === 1) this.trail = [];
    if (n === 1 && this.same) { setSea('reef'); this.seed = 0; const r = reachable(); this.near = r.near; return r.pearls; }
    const good = goodSea(this.kind, this.rnd); this.seed = good.seed; this.kind = map.kind; this.near = good.near; (this.trail ||= [])[n - 1] = this.kind; return good.pearls;
  }
  go(phase) { if (phase !== 'dive') this.octo?.letGo(); this.phase = phase; this.phaseT = 0; this.emit('phase', { phase }); }

  /** What a device says about its own diver. `n` goes up whenever the server moved somebody, so old news is ignored. */
  hear(p, m) {
    if (m.n === p.n) p.fill = m.f === 1;
    if (m.n !== p.n || p.st === 'out' || p.faint) { if ((p.st === 'out' || p.faint) && m.n === p.n) p.cover = clamp(Number(m.c) || 0, 0, 1); return; }
    if (p.grip) { if (m.w === 1) this.octo?.wriggle(p); return; }
    if (p.st === 'in') { if (Number.isFinite(m.x)) p.x = clamp(m.x, SEA.sub.x + CABIN[0], SEA.sub.x + CABIN[1]); p.vx = clamp(Number(m.vx) || 0, -5, 5); return; }
    for (const k of ['x', 'y', 'vx', 'vy', 'a']) if (!Number.isFinite(m[k])) return;
    p.x = clamp(m.x, 0, SEA.w); p.y = clamp(m.y, -SEA.h, p.st === 'sub' ? 0 : SWIM.TOP); p.vx = clamp(m.vx, -30, 30); p.vy = clamp(m.vy, -30, 30); p.a = m.a % 7; p.charge = clamp(Number(m.h) || 0, 0, 1);
    if (p.st === 'swim') { p.give = Number(m.g) || 0; if (m.w === 1 && !p.hold) { p.w = (p.w + 1) % 100; p.loud = 0.4; this.octo?.rammed(p); if (this.phase === 'dive') p.air -= R.WHOOSH; } }
  }
  /** Take hold of the nearest sleeping friend, or let go. */
  grab(p) {
    if (p.st !== 'swim' || p.grip || !p.online || this.phase !== 'dive') return;
    if (p.hold) return this.letGo(p);
    const f = this.here.filter((o) => o.st === 'out' && !o.by && far(o, p) < GRAB[this.gear.up.rope ? 1 : 0]).sort((a, b) => far(a, p) - far(b, p))[0];
    if (!f) return; p.hold = f.id; f.by = p.id; p.rope = far(f, p) >= GRAB[0]; if (p.rope) this.gear.up.rope = 0; // only when you can't reach them without it
    this.emit('grab', { id: p.id, to: f.id, rope: p.rope });
  }
  letGo(p) {
    const f = this.players.get(p.hold); if (f) f.by = 0; p.hold = 0; const c = this.players.get(p.by); if (c) c.hold = 0; p.by = 0;
    for (const q of [p, c]) if (q?.rope) { q.rope = false; this.emit('snap', { id: q.id }); } // the rope only holds for one rescue
  }
  /** A dropped pearl drifts away from you and sinks, and so does all you carry. */
  drop(p) { this.gear.spill(p); const o = this.pearls.find((q) => q.id === p.pearl); p.pearl = 0; if (o) Object.assign(o, { st: 0, x: p.x, y: p.y, vx: (this.rnd() < 0.5 ? -1 : 1) * (3 + this.rnd() * 2.5), vy: 1.5, loose: true }); }
  /** The Captain shows everybody a place. */
  mark(p, m) { if (p.st === 'sub' && !(this.now - p.shown < R.SHOW) && Number.isFinite(m.x) && Number.isFinite(m.y)) p.shown = this.now, this.emit('mark', { id: p.id, x: clamp(m.x, 0, SEA.w), y: clamp(m.y, -SEA.h, 0) }); }

  step(dt) {
    this.phaseT += dt; this.now += dt;
    for (const p of [...this.players.values()]) if (!p.online) { p.offT += dt; if (p.st !== 'away' && p.offT > 3) { if (p.grip) this.octo.letGo(); this.letGo(p); this.drop(p); p.st = 'away'; } if (p.offT > R.AWAY) this.remove(p.id); } else if (p.st === 'away') this.place(p);
    if (this.phase === 'down' && this.phaseT > R.DOWN) { this.layer++; this.best = Math.max(this.best, this.layer); this.next(); }
    if (this.phase === 'whale' && this.phaseT > R.WHALE + pickTimes(this.picks).end + riseTime(this.layer)) this.go('over');
    this.empty = this.here.length ? 0 : (this.empty || 0) + dt;
    if (this.empty > 20 && this.phase !== 'free') { this.pearls = []; this.octo = this.baby = this.eels = this.beasts = null; this.layer = 1; this.kind = 'reef'; this.seed = 0; setSea('reef'); this.go('free'); } // everybody went home
    if (this.phase === 'free') return;
    if (this.phase === 'dive') this.breathe(dt);
    if (this.phase !== 'whale') this.sink(dt);
    if (this.phase === 'dive') { this.carryPearls(dt); if (this.baby) this.follow(dt); this.octo?.step(dt); this.sting(dt); this.eels.step(dt); this.beasts.step(dt); this.gear.step(dt); this.voting(dt); this.ending(); }
  }

  breathe(dt) {
    const all = this.here, alone = all.length < 2;
    for (const p of all) {
      const dock = hull(p.x, p.y) < R.DOCK, spring = BUBBLERS.some((b, i) => this.gear.alive(i) && Math.abs(p.x - b.x) < b.r && p.y - b.y < b.h), hot = this.gear.hot(p);
      if (p.st === 'sub' || p.st === 'in') { // in here you need little air, and it comes from the submarine
        if (p.faint) { // passed out in here: you pop bubbles to stay awake, until somebody brings air to the submarine
          if (this.sub > 0.02) { const d = clamp(Math.min(R.REFILL * dt, R.WAKE + 0.01 - p.air, this.sub), 0, 1); p.air += d; this.use(d); if (p.air >= R.WAKE) { p.faint = false; p.cover = 0; p.tired = true; p.n++; this.saves++; this.emit('awake', { id: p.id, by: this.poured || 0, in: 1 }); } }
          continue;
        }
        const had = p.air, need = (dt / this.tank) * R.INSIDE; p.air -= need; /* your own tank, also in here: take air when you need it */ if (p.fill) this.refill(p, dt); if (p.air <= 0) { p.air = 0; if (had > 0) { p.tired = true; if (!alone) { p.faint = true; p.cover = 0; p.fill = false; p.n++; } this.emit('faint', { id: p.id }); } } continue;
      }
      if (p.st === 'swim') {
        p.air -= (dt / this.tank) * (p.grip ? 3 : 1);
        if (hot) p.air = Math.min(1, p.air + R.HOT * dt); else if (spring && this.gear.up.nozzle) p.air = Math.min(1, p.air + R.NOZZLE * dt); else if (spring && p.air < R.SPRING_MAX) p.air += R.SPRING * dt;
        if (p.give) {
          const f = this.players.get(p.give);
          if (f && f !== p && f.online && (f.st === 'swim' || f.st === 'out') && far(f, p) < R.GIVE_FAR) { const d = clamp(Math.min(R.GIVE * dt, p.air - R.GIVE_KEEP, 1 - f.air), 0, 1); p.air -= d; f.air += d; f.from = p.id; } else p.give = 0;
        }
        if (p.fill && hull(p.x, p.y) < R.FILL_FAR) this.refill(p, dt); // only when you want to: it belongs to everybody
        if (p.tired && !alone && !p.grip) { const was = p.dizzy; p.dizzy -= dt; if (was > 10 && p.dizzy <= 10) this.emit('dizzy', { id: p.id }); if (p.dizzy <= 0) p.air = 0; } // it is too soon to swim for long
        if (p.air <= 0) { if (p.grip) this.octo.letGo(); p.air = 0; p.st = 'out'; p.give = 0; p.cover = 0; p.n++; this.letGo(p); this.drop(p); p.from = 0; this.emit('asleep', { id: p.id }); }
      } else if (p.st === 'out') {
        if ((spring || hot) && !p.by) { p.air += R.SPRING * dt; p.from = 0; }
        const c = this.players.get(p.by);
        if (dock || (c && hull(c.x, c.y) < R.DOCK)) this.board(p); // at the door, or carried to it
        else if (p.air >= R.WAKE) { this.letGo(p); p.st = 'swim'; p.tired = true; p.dizzy = R.DIZZY; p.n++; p.vx = p.vy = 0; this.saves++; this.emit('awake', { id: p.id, by: p.from || 0 }); }
      }
    }
  }
  /** Air from the submarine. */
  refill(p, dt) {
    const d = clamp(Math.min(R.REFILL * dt, 1 - p.air, this.sub), 0, 1); p.air += d; this.use(d);
  }
  use(d) {
    const had = this.sub; this.sub = Math.max(0, had - d); if (had > 0 && this.sub <= 1e-6) { this.sub = 0; this.emit('empty'); }
  }
  /** Through the hatch: into the submarine, or out again. Whoever passed out can only swim for a short while. */
  hatch(p) {
    if (this.phase !== 'dive' || !p.online) return;
    if (p.st === 'swim' && !p.grip && !p.hold && hull(p.x, p.y) < R.HATCH) {
      if (p.pearl) this.stow(p); this.gear.bank(p); if (this.gear.bell?.by === p.id) this.gear.away(); this.inside(p); this.emit('in', { id: p.id });
    } else if ((p.st === 'in' || p.st === 'sub') && p.air > 0.05) { p.st = 'swim'; p.n++; p.x = SEA.sub.x + 0.4 + ((p.id % 4) - 1.5) * 0.5; p.y = SEA.sub.y + 4.3; p.vx = 0; p.vy = 3; p.a = Math.PI / 2; /* out of the hatch on top */ p.dizzy = R.DIZZY; this.emit('go', { id: p.id }); }
  }
  inside(p) { p.x = clamp(p.x, SEA.sub.x + CABIN[0], SEA.sub.x + CABIN[1]); p.y = SEA.sub.y; p.st = 'in'; p.give = 0; p.vx = p.vy = 0; p.n++; }
  /** Take the wheel of the buoy, or let go of it. There is only one. */
  helm(p) {
    if (p.st === 'sub') { p.x = SEA.sub.x + CABIN[1]; return this.inside(p); }
    if (p.st !== 'in' || this.phase !== 'dive' || this.here.some((q) => q.st === 'sub')) return;
    p.st = 'sub'; p.n++; p.x = SEA.sub.x; p.y = SEA.sub.y - 5; p.vx = p.vy = 0; this.emit('captain', { id: p.id });
  }
  stow(p) { const o = this.pearls.find((q) => q.id === p.pearl); o.st = 2; p.pearl = 0; this.emit('pearl', { id: p.id, home: true }); }
  /** Somebody who passed out is carried into the submarine. */
  board(p) {
    const asleep = p.st === 'out', by = p.by;
    if (p.pearl) this.stow(p);
    this.letGo(p); p.give = 0;
    if (this.here.length < 2) { p.st = 'swim'; p.air = Math.max(p.air, R.WAKE); p.n++; p.tired = true; this.emit('awake', { id: p.id, by: 0 }); return; } // alone there is nobody else to go out
    p.cover = 0; p.tired = true; p.air = Math.max(p.air, 0.1); this.inside(p);
    if (asleep) this.saves++;
    this.emit('aboard', { id: p.id, by });
  }
  sink(dt) {
    for (const p of this.here) if (p.st === 'out') {
      const c = this.players.get(p.by);
      if (c) { const k = 1 - Math.exp(-(far(p, c) > 2.5 ? 4 : 9) * dt), [ax, ay] = arms(c.x, c.y, c.a); p.x += (ax - p.x) * k; p.y += (ay - p.y) * k; p.vx = c.vx; p.vy = c.vy; continue; }
      const [ax, ay] = currentAt(p.x, p.y); p.vx += ax * dt; p.vy += ay * dt; // the current out of the hole lifts you out again
      p.vx *= Math.exp(-1.2 * dt); p.vy += (-R.SINK - p.vy) * (1 - Math.exp(-1.6 * dt)); p.x += p.vx * dt; p.y += p.vy * dt; settle(p);
    }
  }
  carryPearls(dt) {
    for (const o of this.pearls) {
      if (o.st === 2) continue;
      const p = [...this.players.values()].find((q) => q.pearl === o.id);
      if (p) {
        o.x = p.x; o.y = p.y;
        if (hull(p.x, p.y) < R.DOCK && p.st === 'swim') this.stow(p);
        continue;
      }
      if (o.loose) { o.bump = 0; o.vx *= Math.exp(-0.7 * dt); o.vy += (-1.4 - o.vy) * (1 - Math.exp(-1.2 * dt)); o.x += o.vx * dt; o.y += o.vy * dt; settle(o, 0.45); if (Math.abs(o.vx) < 0.05 && space(o.x, o.y - 0.3) < 0.45) o.loose = false; }
      const q = this.here.find((d) => d.st === 'swim' && !d.grip && !d.pearl && Math.hypot(d.x - o.x, d.y - o.y) < 1.5);
      if (q) { q.pearl = o.id; o.st = 1; o.loose = false; this.emit('pearl', { id: q.id }); }
    }
  }
  sting(dt) {
    for (const p of this.here) {
      p.stung = Math.max(0, p.stung - dt); p.loud = Math.max(0, p.loud - dt); if (p.st !== 'swim' || p.stung || p.grip || this.gear.up.suit) continue;
      for (const j of JELLIES) { const [x, y] = jellyAt(j, this.phaseT); if (Math.hypot(p.x - x, p.y - y) < 1.35) { p.stung = 1.6; p.air = Math.max(0.01, p.air - R.STING); this.emit('sting', { id: p.id, x, y }); break; } }
    }
  }
  /** The baby whale swims after whoever found it. When that diver falls asleep it waits for somebody else. */
  follow(dt) {
    const b = this.baby; let p = this.players.get(b.by); if (p && (p.st !== 'swim' || !p.online)) { p = null; b.by = 0; }
    if (!p) { p = this.here.find((q) => q.st === 'swim' && far(q, b) < R.BABY_FAR); if (p) { b.by = p.id; b.trail = []; this.emit('baby', { id: p.id }); } }
    // it swims exactly where its diver swam, so it never gets stuck behind a rock
    const d = p ? far(p, b) : 0, way = b.trail || []; if (p && far(p, way.at(-1) || b) > 0.7) way.push({ x: p.x, y: p.y });
    while (way.length > 1 && far(way[0], b) < 0.9) way.shift();
    const to = way[0], e = to ? far(to, b) || 1 : 1, v = to && d > 2 ? Math.min(R.BABY_SPEED * 1.6, 2 + (d - 2) * 2.5) : 0, k = 1 - Math.exp(-6 * dt);
    b.vx += ((to ? ((to.x - b.x) / e) * v : 0) - b.vx) * k; b.vy += ((to ? ((to.y - b.y) / e) * v : 0) - b.vy) * k; b.x += b.vx * dt; b.y += b.vy * dt; settle(b, 0.55);
    if (p && (d > 16 || way.length > 40)) { b.by = 0; b.trail = []; } // it lost you
    b.home = hull(b.x, b.y) < R.HOME;
  }
  /** All the pearls are on board: stay for more, or go deeper? Everybody who is awake has one vote. */
  ready() { return this.phase === 'dive' && !this.baby && this.pearls.length > 0 && this.pearls.every((o) => o.st === 2); }
  call(p) { if (!this.ready() || this.vote || this.going || p.st === 'out' || (p.st === 'swim' && hull(p.x, p.y) > R.HATCH)) return; this.vote = { t: R.VOTE, by: new Map([[p.id, true]]) }; this.emit('vote', { id: p.id }); }
  say(p, yes) { if (this.vote && p.st !== 'out' && p.online) this.vote.by.set(p.id, !!yes); }
  voting(dt) {
    if (this.ready() && !this.asked) { this.asked = true; this.vote = { t: R.VOTE, by: new Map() }; this.emit('vote', { id: 0 }); }
    const v = this.vote; if (!v) return; v.t -= dt;
    const can = this.here.filter((p) => p.st !== 'out' && !p.faint); if (v.t > 0 && !(can.length && can.every((p) => v.by.has(p.id)))) return;
    const yes = [...v.by.values()].filter(Boolean).length, no = v.by.size - yes; this.vote = null; this.going = yes > no; this.emit('voted', { go: this.going, yes, no });
  }
  ending() {
    const all = this.here; if (!all.length) return;
    const lost = all.find((p) => (p.st === 'out' || p.faint) && p.cover >= 1), awake = all.some((p) => p.st === 'swim' || (p.st !== 'out' && p.air > 0));
    if (lost || (!awake && (all.length > 1 || all[0].st !== 'out'))) { this.why = lost ? lost.id : 0; for (const p of all) p.give = 0; this.picks = all.filter((p) => p.st === 'out').sort((a, b) => a.x - b.x).map((p) => { this.letGo(p); p.vx = p.vy = 0; return [p.id, p.x, p.y]; }); return this.go('whale'); }
    if ((this.baby ? this.baby.home : this.going) && all.every((p) => p.st === 'sub' || p.st === 'in' || (this.baby && p.st === 'swim' && hull(p.x, p.y) < R.HOME))) { this.won = !!this.baby; for (const p of all) this.gear.bank(p); this.go(this.won ? 'whale' : 'down'); }
  }

  full() { return { t: 'full', phase: this.phase, layer: this.layer, best: this.best, why: this.why, saves: this.saves, won: this.won, picks: this.picks, map: [this.kind, this.seed], trail: Array.from({ length: this.layer }, (_, i) => this.trail?.[i] || 'reef'), divers: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, hat: p.hat, suit: p.suit, skin: p.skin, online: p.online })) }; }
  snap() {
    const r = (v, k = 100) => Math.round(v * k) / k;
    return { t: 's', ph: this.phase, pt: r(this.phaseT), l: this.layer, sub: r(this.sub), tank: this.tank,
      d: [...this.players.values()].filter((p) => p.st !== 'away').map((p) => ({ i: p.id, x: r(p.x), y: r(p.y), vx: r(p.vx), vy: r(p.vy), a: r(p.a), o: r(p.air, 1000), s: p.st, ...(p.faint && { ft: 1 }), p: p.pearl, bg: p.bag.join(''), h: p.hold, ...(p.rope && { rp: 1 }), b: p.by, g: p.give, c: r(p.cover), w: p.w, n: p.n, t: p.tired && this.here.length > 1 ? (p.st === 'swim' ? Math.max(1, Math.ceil(p.dizzy)) : 99) : 0, k: p.grip, q: r(p.charge) })),
      p: this.pearls.map((o) => [o.id, r(o.x), r(o.y), o.st]), ...(this.vote && { vo: [Math.ceil(this.vote.t), [...this.vote.by]] }), ...(this.going && { go: 1 }), ...(this.baby && { y: [r(this.baby.x), r(this.baby.y), r(this.baby.vx), r(this.baby.vy), this.baby.by] }), ...(this.octo && this.octo.mode !== 'gone' && { o: this.octo.snap() }), ...(this.eels?.list.length && { e: this.eels.snap() }), ...this.beasts?.snap(), ...this.gear.snap() };
  }
}
