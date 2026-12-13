// The rules of Egg Run. No networking in here, so tests and simulations can drive it directly.
import { ROLES, PERKS, EGG_POWERS, SUPERS, ISLANDS, GIFTS, GOODS, HATCHLINGS, LEVELS, ENEMIES, AFFIXES, UNLOCKS, HEARTS, EGG_HP, CLEAR_HEAL, TEN, ageOf, biomeOf, flockPower, foeDamage, foeBudget, isOpen } from '../shared/data.js';
import { B, BAR, throwFar, makeBody, stepBody, groundAt, clampTo, nodeAt, aimThrow, throwTime, offThings } from '../shared/sim.js';
import { buildWorld, spotOn } from '../shared/world.js';
import { makeEnemy, stepEnemy } from './enemies.js';
import { helperThink } from './helpers.js';
import { ISLE, plan, twistsOf, stepBiome } from './islands.js';
import { makeChick, stepChicks, stepSupers } from './family.js';

export const RULES = { MAX: 8, INTRO: 4.5, CLEAR: 3, LAID: 6, PICK: 30, VOTE: 22, MARKET: 45, AWAY: 60, FALL_EGG: 10, REVIVE: 2, SONG: 8, REVIVE_R: 3.2, DODGE: 0.5, SHARP: 4, TRIPLE: 3 };
const NAMES = ['Pip', 'Waddles', 'Biscuit', 'Noodle', 'Pickle', 'Mango', 'Tofu'];
const r2 = (n) => Math.round(n * 100) / 100;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const newStats = () => ({ kos: 0, throws: 0, catches: 0, carried: 0, revives: 0, downs: 0, falls: 0, healed: 0, skills: 0 });
/** Would a blow on this marked ground reach a bird at `b`? */
const within = (k, b) => {
  const dx = b.x - k.x, dz = b.z - k.z, r = k.r + B.RADIUS * 0.6;
  if (!k.line) return Math.hypot(dx, dz) < r;
  const ux = Math.sin(k.line[0]), uz = Math.cos(k.line[0]), a = dx * ux + dz * uz;
  return a > -r && a < k.line[1] + r && Math.abs(dx * uz - dz * ux) < r;
};

export class Run {
  constructor({ random = Math.random, feathers = 0, onFeathers = () => {}, first = '', records = {} } = {}) {
    Object.assign(this, { random, feathers, onFeathers, first, records });
    this.players = new Map(); this.events = []; this.nextId = 1; this.time = 0;
    this.level = 'bird'; this.helpers = null; this.bird = true;
    this.reset('lobby');
  }
  reset(phase) {
    Object.assign(this, { phase, phaseT: 0, stage: 0, type: 'trail', world: { ...buildWorld('spring', 1, this.random), obstacles: [], lobby: true }, enemies: [], seeds: 0, luck: 0, spare: false, loot: new Map(), zones: [], bubbles: [], pools: [], spots: [], vote: null, screens: [], boss: null, wind: null, over: null, windT: 0, plan: [], size: 'medium', twists: [''], bosses: [], supers: {}, chicks: [], rounds: 0, record: 0, beatRecord: false, earned: 0, opened: [], slowBoss: 0, have: 0, need: 0 });
    this.egg = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hp: EGG_HP, max: EGG_HP, holder: 0, thief: 0, air: false, airT: 0, from: 0, to: 0, safe: { x: 0, z: 0 }, powers: {}, last: null, mirror: 0, bounces: 0, tick: 0, idle: 0 };
  }
  emit(k, data = {}) { this.events.push({ k, ...data }); }
  get all() { return [...this.players.values()]; }
  get humans() { return this.all.filter((p) => !p.bot); }
  get live() { return this.all.filter((p) => !p.ghost && !p.body.dead && this.here(p)); }
  /** Somebody whose device went to sleep is not part of the fight. */
  here(p) { return p.bot || p.online || p.offT < 4; }
  get lv() { return LEVELS[this.level]; }
  get crowd() { return this.all.reduce((n, p) => n + (p.bot ? 0.7 : p.online ? 1 : 0), 0) || 1; }
  get paused() { const h = this.humans; return h.length > 0 && h.every((p) => !p.online && p.offT > 2); }
  ep(k) { return this.egg.powers[k] || 0; }
  sup(k) { return this.supers[k] || 0; }
  get awake() { return this.enemies.filter((x) => !x.gone && !x.doze).length; }
  /** How many may be awake at once. */
  get cap() { return Math.min(20, 7 + this.crowd * 2.5); }
  /** A power taken as often as it goes. */
  top(p, k) { return (p.perks[k] || 0) >= PERKS[k].max; }
  near(list, at, r) { return list.filter((o) => dist(o, at) < r).sort((a, b) => dist(a, at) - dist(b, at)); }

  // --- the flock --------------------------------------------------------------
  freeColor(want) {
    const used = new Set(this.all.map((p) => p.color));
    return Number.isInteger(want) && want >= 0 && want < 8 && !used.has(want) ? want : [...Array(8).keys()].find((i) => !used.has(i)) ?? 0;
  }
  add({ name, color, role, bot = false }) {
    if (this.players.size >= RULES.MAX) {
      const spare = !bot && (this.all.find((p) => p.bot) || this.humans.filter((p) => !p.online && p.offT > 10)[0]);
      if (!spare) return null;
      this.players.delete(spare.id); if (this.egg.holder === spare.id) this.popEgg();
    }
    const clash = !bot && this.all.find((p) => p.bot && p.color === color);
    if (clash) { clash.color = -1; clash.color = this.freeColor([...Array(8).keys()].find((c) => c !== color && !this.all.some((p) => p.color === c))); }
    const p = {
      id: this.nextId++, name, color: this.freeColor(color), bot, role: this.roleOk(role) ? role : Object.keys(ROLES).filter((r) => this.roleOk(r)).find((r) => !this.humans.some((q) => q.role === r)) || 'guardian', online: true, offT: 0, body: makeBody(), input: { x: 0, z: 0 }, ack: 0,
      hearts: HEARTS, ghost: false, reviveT: 0, safeT: 0, skillCd: 0, perks: {}, stats: newStats(), actBuf: 0, actDir: { x: 0, z: 0 }, actPow: 0.5, oops: false, skillBuf: 0, angry: false, dodge: null, sharpT: 0, phoenix: true, heldT: 0, noCatch: 0, hits: new Set(), orbitA: 0, orbitHit: new Map(), elbowT: 0, deadT: 0, ai: {}, owed: 0,
    };
    this.players.set(p.id, p);
    if (this.phase !== 'lobby' && !bot) for (let k = 0; k < this.rounds; k++) this.grant(p, this.offer(p)[0]); // late arrivals are not left behind
    p.hearts = this.maxHearts(p);
    if (this.vote?.kind === 'perk' && !this.vote.done) this.deal(p); // in time to choose a card too
    this.place(p); this.syncHelpers(); this.emit('roster');
    return p;
  }
  roleOk(r) { return Object.hasOwn(ROLES, r) && isOpen('role', r, this.feathers); }
  remove(id) { if (this.egg.holder === id) this.popEgg(); if (this.players.delete(id)) { this.syncHelpers(); this.emit('roster'); } }
  setHelpers(n) { this.helpers = Math.max(0, Math.min(7, n | 0)); this.syncHelpers(); this.emit('roster'); }
  setLevel(v) { if (Object.hasOwn(LEVELS, v)) { if (LEVELS[v].secret && v !== this.level) this.emit('secret', {}); this.level = v; for (const p of this.all) p.hearts = this.maxHearts(p); this.emit('roster'); } }
  syncHelpers() {
    if (this.phase !== 'lobby') return;
    const bots = this.all.filter((p) => p.bot), n = this.humans.length, want = Math.min(this.helpers ?? (n === 0 ? 0 : n === 1 ? 2 : n === 2 ? 1 : 0), RULES.MAX - n);
    while (bots.length > want) this.players.delete(bots.pop().id);
    const open = Object.keys(ROLES).filter((r) => this.roleOk(r));
    for (let i = bots.length; i < want; i++) this.add({ name: NAMES.find((x) => !this.all.some((p) => p.name === x)), bot: true, role: open[(i + 1) % open.length] });
  }
  maxHearts(p) { return HEARTS + this.lv.hearts + 2 * (p.perks.heart || 0) + 2 * (p.perks.big || 0) + 3 * this.sup('gold'); }
  /** Next to the egg, or at the start. */
  place(p) {
    const at = this.type === 'heist' && !this.got && this.phase !== 'lobby' ? this.world.start : this.egg.safe, k = this.all.indexOf(p), w = this.world;
    let s = null;
    for (let j = 0; j < 24 && !s; j++) { // beside it, but not in a tree, on a hop pad or over the edge
      const a = k * 2.4 + j * 0.7, r = 1.8 + (j >> 3) * 0.8, q = { x: at.x + Math.sin(a) * r, z: at.z + Math.cos(a) * r };
      if (groundAt(w, q.x, q.z) && w.platforms.some((o) => !o.gone && dist(o, q) < o.r - 0.6) && w.obstacles.every((o) => dist(o, q) > o.r + 1) && w.pads.every((o) => dist(o, q) > o.r + 0.5)) s = q;
    }
    s ||= clampTo(w, at.x, at.z, 0.8);
    p.body = makeBody(s.x, s.z, this.tuneOf(p).charges); p.safeT = 1.5; p.hits.clear();
  }
  tuneOf(p) {
    const k = p.perks, carry = this.egg.holder === p.id, team = p.teamAura || 0;
    const speed = B.SPEED * (1 + 0.1 * (k.swift || 0) + 0.15 * team) * (this.windT > 0 ? this.windBy : 1) * (!carry ? 1 : this.sup('winged') ? 1 + 0.1 * this.sup('winged') : this.top(p, 'swift') ? 1 : Math.min(0.97, 0.7 + 0.13 * (k.wings || 0)));
    const ice = this.twists.includes('ice') && this.phase !== 'lobby';
    return {
      SPEED: r2(speed), ACCEL: carry && this.ep('frost') ? 13 : ice ? 17 : B.ACCEL, DASH_SPEED: r2(B.DASH_SPEED * (1 + 0.25 * (k.reach || 0))), DASH_CD: r2(B.DASH_CD * 0.8 ** (k.quick || 0) * 0.87 ** team * (this.windT > 0 && this.windKite ? 0.5 : 1)),
      start: 0.15 * (k.starter || 0), grace: 0.2 * (k.steady || 0), sure: this.top(p, 'steady'),
      charges: 1 + (k.double || 0), carry, guard: this.lv.guard, wx: this.wind ? this.wind.x : 0, wz: this.wind ? this.wind.z : 0,
    };
  }

  // --- stages -----------------------------------------------------------------
  start() {
    if (this.phase !== 'lobby' || !this.players.size) return false;
    const { level, helpers } = this;
    this.reset('intro'); Object.assign(this, { level, helpers });
    this.startedAt = this.time; this.record = this.records[level] || 0;
    for (const p of this.all) Object.assign(p, { perks: {}, stats: newStats(), ghost: false, angry: false, dodge: null, sharpT: 0, skillCd: 0, owed: 0, hearts: HEARTS + this.lv.hearts });
    const [n, type, size] = String(this.first || '1').split(':'), stage = Math.max(1, n | 0);
    for (this.stage = 1; this.stage < stage; this.stage++) { // a later start comes with the powers it would have by then
      this.rounds++; for (const p of this.all) this.grant(p, this.offer(p)[0]);
      if (this.stage % TEN === 0) { this.family(); const left = Object.keys(SUPERS).filter((k) => this.sup(k) < SUPERS[k].max); this.takeSuper(left[Math.floor(this.random() * left.length)]); }
      else if (this.stage % 2) this.takeEgg(['ember', 'frost', 'thunder', 'mossy', 'shell', 'cuddle', 'loud'][Math.floor(this.random() * 7)]);
    }
    this.stage--; this.egg.hp = this.egg.max;
    this.advance(ISLANDS[type] ? type : undefined, size);
    return true;
  }
  /** On to the next island. Nobody chooses: the plan is made ten at a time. */
  advance(type, size) {
    const n = this.stage, at = n % TEN;
    if (at === 0 || !this.plan.length) this.plan = plan(ageOf(n + 1), this.random);
    const next = this.plan[at];
    if (type) next.type = type;
    if (size) next.size = size;
    if (next.type === 'toss' && this.all.length < 2) next.type = 'hunt'; // nobody to throw to
    if (next.type === 'market' && this.seeds < Math.min(...Object.values(GOODS).map((g) => g.price))) next.type = this.type === 'spring' || this.type === 'market' ? 'trail' : 'spring';
    this.enter(next.type, next.size);
  }
  enter(type, size = 'medium') {
    this.stage++; this.type = type; this.size = size; this.twists = twistsOf(this.stage);
    this.world = { id: this.nextId++, ...buildWorld(type, this.stage, this.random, size, this.all.length > 1) };
    Object.assign(this, { enemies: [], loot: new Map(), zones: [], bubbles: [], pools: [], boss: null, bosses: [], wind: null, windT: 0, windBy: 1.4, windKite: false, vote: null, have: 0, need: 0, waveT: 3, chaseT: this.stage === 1 ? 40 : 14, biomeT: 6, busy: false, songT: 0, inNest: false, nested: false, halfway: false, lastNest: 0, packs: [], falls: [], champions: 1, got: false, best: 0, spots: [], reborn: false, supT: {} });
    const e = this.egg, s = this.world.start;
    Object.assign(e, { x: s.x, y: 0, z: s.z, air: false, holder: 0, thief: 0, safe: { ...s }, idle: 0 });
    for (const p of this.all) { p.ghost = false; p.quit = false; p.phoenix = true; p.heldT = 0; p.encoreT = 0; p.waveT = 0; p.hearts = Math.max(p.hearts, Math.ceil(this.maxHearts(p) / 2)); this.place(p); }
    this.chicks.forEach((c, i) => { const a = Math.PI + (i % 2 ? 1 : -1) * (0.45 + (i >> 1) * 0.5); Object.assign(c, { x: s.x + Math.sin(a) * 3.3, z: s.z + Math.cos(a) * 3.3, y: 0, h: 0 }); });
    this.budget = foeBudget(this.stage) * (0.2 + 0.58 * this.crowd) * this.lv.foes;
    ISLE[type].start(this);
    if (this.record && this.stage > this.record && !this.beatRecord) { this.beatRecord = true; this.emit('record', { n: this.stage }); }
    this.setPhase('intro');
  }
  /** Picks enemies worth about `budget`. 'crow:giant' is a Swooper with something extra; a big purse buys those, not a crowd. */
  buy(budget) {
    const list = [], open = Object.entries(ENEMIES).filter(([k, e]) => e.from <= this.stage && (this.stage > 1 || k === 'nibbler')), age = ageOf(this.stage);
    const odd = (this.twists.includes('mutant') ? 0.3 : 0) + age * 0.04 + (this.lv.mean || 0), kinds = Object.keys(AFFIXES);
    let left = budget;
    for (let k = 0; k < 40 && left > 0.4 && list.length < 7; k++) {
      const [type, e] = open[Math.floor(this.random() ** 0.8 * open.length)], extra = (age > 0 || this.lv.mean) && type !== 'nibbler' && left > e.cost * 2.5 && this.random() < odd + left / 120;
      if (e.cost > left + 0.6 || list.filter((t) => t.startsWith(type)).length >= 3) continue;
      list.push(extra ? `${type}:${kinds[Math.floor(this.random() * kinds.length)]}` : type); left -= e.cost * (extra ? 2.5 : 1);
    }
    if (this.ep('golden') && this.stage >= 2 && this.random() < 0.25) list.push('bandit');
    return list;
  }
  spawn(what, at) {
    const [type, affix] = what.split(':'), e = makeEnemy(this, type, at, affix);
    this.enemies.push(e); this.emit('spawn', { id: e.id, type, x: r2(at.x), z: r2(at.z), affix });
    return e;
  }
  setPhase(phase) { this.phase = phase; this.phaseT = 0; this.emit('phase', { phase }); }

  step(dt) {
    this.time += dt; this.phaseT += dt;
    for (const p of this.all) if (!p.online && (p.offT += dt) > RULES.AWAY) this.remove(p.id);
    if (this.paused) return; // every phone is asleep: the enemies wait politely
    if (this.phase === 'intro' && this.phaseT >= RULES.INTRO) {
      if (this.type === 'spring') this.next(['gift']); else if (this.type === 'market') this.next(['market']); else this.setPhase('play');
    } else if (this.phase === 'play') this.play(dt);
    else if (this.phase === 'clear' && this.type === 'hatch' && this.phaseT > 2.8 && this.phaseT < 4) { const c = this.chicks.filter((k) => !k.small).at(-1), g = this.world.goal; c.x += (g.x + 2.9 - c.x) * 4 * dt; c.z += (g.z + 0.6 - c.z) * 4 * dt; c.h = 0; } // it steps aside: look, a new egg!
    else if (this.phase === 'clear' && this.phaseT >= (this.type === 'hatch' ? RULES.LAID : RULES.CLEAR)) this.next();
    else if (this.phase === 'vote') this.stepVote(dt);
  }
  play(dt) {
    this.windT = Math.max(0, this.windT - dt);
    if (this.wind && (this.wind.t -= dt) <= 0) this.wind = null;
    for (const p of this.all) p.teamAura = this.all.reduce((n, q) => n + (q !== p && !q.ghost && q.perks.team && dist(q.body, p.body) < 6 ? q.perks.team : 0), 0);
    for (const p of this.all) { p.teamAura = Math.min(2, p.teamAura); p.stillT = Math.hypot(p.input.x, p.input.z) > 0.1 || p.actBuf > 0 ? 0 : (p.stillT || 0) + dt; }
    for (const p of this.all) this.stepPlayer(p, dt);
    this.shove();
    this.stepEgg(dt);
    for (const e of [...this.enemies]) { if (!e.gone) stepEnemy(this, e, dt); if (this.phase !== 'play') return; }
    this.enemies = this.enemies.filter((e) => !e.gone);
    this.spread();
    this.stepZones(dt); this.stepLoot(dt); stepChicks(this, dt); stepSupers(this, dt); stepBiome(this, dt);
    if (this.phase === 'play') this.checkLost();
    if (this.phase === 'play') ISLE[this.type].step(this, dt);
  }
  nestNow(is) { if (is !== this.inNest) { this.inNest = is; this.emit('nest', { in: is }); } }
  /** Where the next ones come from: the island before the egg's, or any but the one it is on. */
  behind() { if (this.type === 'heist') return Math.min(this.world.far, nodeAt(this.world, this.egg.x, this.egg.z) + 1); return Math.max(0, Math.min(nodeAt(this.world, this.egg.x, this.egg.z), this.world.end) - 1); }
  edgeIsland() { const w = this.world, at = nodeAt(w, this.egg.x, this.egg.z), list = w.platforms.map((_, i) => i).filter((i) => i !== at && dist(w.platforms[i], this.egg) < 26); return list.length ? list[Math.floor(this.random() * list.length)] : at; }
  /** On that bit of land, as far from every bird as it goes. */
  quietSpot(i) {
    const room = (s) => Math.min(...this.live.map((p) => dist(p.body, s)), dist(this.egg, s));
    return Array.from({ length: 8 }, () => spotOn(this.world, i, this.random, 0.6, 0.95)).sort((a, b) => room(b) - room(a))[0];
  }
  checkLost() {
    const e = this.egg, n = this.sup('rebirth');
    if (e.hp > 0) return;
    if ((!n || this.reborn) && this.spare) { this.spare = false; e.hp = e.max; this.emit('spare', { x: r2(e.x), z: r2(e.z) }); for (const p of this.all) p.safeT = Math.max(p.safeT, 2); return; }
    if (!n || this.reborn) return this.finish('egg');
    this.reborn = true; e.hp = e.max * (0.35 + 0.15 * n); this.emit('rebirth', { x: r2(e.x), z: r2(e.z) });
    for (const x of [...this.enemies]) if (!x.gone && dist(x, e) < 12) this.hit(x, 10 + 8 * n, null, { from: e, push: 16, sky: true });
    for (const p of this.all) { p.safeT = Math.max(p.safeT, 2); if (p.ghost) p.reviveT = 1; }
  }
  clear() {
    const now = ISLANDS[this.type], hatched = this.type === 'hatch';
    this.earn(1 + (this.type === 'boss' ? 2 : hatched ? 3 : 0));
    for (const e of this.enemies) if (!e.gone && !e.lane) this.dropSeeds(e);
    this.enemies = []; this.zones = []; this.bubbles = []; this.wind = null;
    if (this.type !== 'harvest') for (const c of this.loot.values()) if (c.v) this.seeds += c.v; // nobody has to run back for them
    this.loot.clear();
    this.healEgg(CLEAR_HEAL);
    for (const p of this.all) { p.ghost = false; p.hearts = Math.min(this.maxHearts(p), p.hearts + 2); if (p.body.dead) this.place(p); }
    this.rare = hatched ? 2 : now.rare || this.stage === 1 ? 1 : 0; // the very first power should feel special
    this.screens = hatched ? ['super', 'perk'] : [...(now.egg ? ['egg'] : []), 'perk'];
    this.setPhase('clear');
  }
  /** The egg opens, the chick joins the flock and lays the next egg, which keeps everything but the elements. */
  hatch() {
    const e = this.egg, g = this.world.goal, kind = this.element();
    this.family(); Object.assign(this.chicks.filter((c) => !c.small).at(-1), { x: g.x, z: g.z });
    this.popHolder(); Object.assign(e, { thief: 0, air: false, x: g.x, y: 0, z: g.z });
    this.emit('hatch', { kind, x: g.x, z: g.z });
    this.clear();
  }
  family() {
    const e = this.egg, kind = this.element(), level = this.ep(kind);
    this.chicks.push(makeChick(this, kind, level));
    for (const k of Object.keys(e.powers)) if (EGG_POWERS[k].element) delete e.powers[k];
    e.last = null; e.max += 25; e.hp = e.max;
  }
  popHolder() { const p = this.players.get(this.egg.holder); if (p) p.noCatch = 1; this.egg.holder = 0; }
  finish(why) {
    this.enemies = []; this.zones = []; this.bubbles = []; this.wind = null;
    if (!this.earned && why !== 'quit') this.earn(1); // nobody goes home with nothing
    const awards = [['kos', 'Egg guard', 'enemy', 'enemies', 'beaten'], ['catches', 'Safe wings', 'catch', 'catches'], ['carried', 'Egg taxi', 'metre', 'metres', 'with the egg'], ['revives', 'Best friend', 'friend', 'friends', 'brought back'], ['throws', 'Pitcher', 'throw', 'throws'], ['skills', 'Show-off', 'skill', 'skills', 'used'], ['falls', 'Frequent flyer', 'fall', 'falls']];
    const given = new Map();
    for (const [k, title, one, many, rest = ''] of awards) {
      const p = this.all.filter((q) => !given.has(q.id) && q.stats[k] >= 1).sort((a, b) => b.stats[k] - a.stats[k])[0];
      const n = p && Math.round(p.stats[k]);
      if (p) given.set(p.id, { title, text: `${n} ${n === 1 ? one : many} ${rest}`.trim() });
    }
    const record = this.stage > this.record;
    this.over = { record, was: this.record, why, stage: this.stage, type: this.type, level: this.level, time: Math.round(this.time - this.startedAt), earned: this.earned, feathers: this.feathers, opened: this.opened, chicks: this.chicks.filter((c) => !c.small).map((c) => c.kind), supers: this.supers, birds: this.all.map((p) => ({ id: p.id, name: p.name, color: p.color, kos: p.stats.kos, ...given.get(p.id) })) };
    if (record) this.records = { ...this.records, [this.level]: this.stage };
    this.setPhase('over');
  }
  /** Stopping early needs everybody's yes. */
  giveUp(p) {
    if (this.phase === 'lobby' || this.phase === 'over') return;
    p.quit = !p.quit;
    const who = this.voters(), yes = who.filter((q) => q.quit).length;
    this.emit('quit', { n: yes, of: who.length });
    if (yes >= who.length) this.finish('quit');
  }
  /** Everybody left. However far they got still counts. */
  abandon() { if (this.phase !== 'over') this.finish('quit'); this.phaseT = 9; this.toLobby(); }
  toLobby() {
    if (this.phase !== 'over' || this.phaseT < 2) return;
    const { level, helpers } = this; this.reset('lobby'); Object.assign(this, { level, helpers });
    for (const p of this.all) { p.perks = {}; p.ghost = false; p.quit = false; p.hearts = this.maxHearts(p); this.place(p); }
    this.syncHelpers(); this.emit('phase', { phase: 'lobby' });
  }
  earn(n) {
    const was = this.feathers;
    this.feathers += n; this.earned += n;
    for (const u of UNLOCKS) if (was < u.at && this.feathers >= u.at) this.opened.push(u);
    this.onFeathers(this.feathers);
  }

  // --- choosing -----------------------------------------------------------------
  offer(p, rare = 0) {
    const pool = Object.entries(PERKS).filter(([k, d]) => (p.perks[k] || 0) < d.max && (!d.role || d.role === p.role) && isOpen('perk', k, this.feathers) && (k !== 'magnet' || this.stage > 2)), out = [], luck = this.luck * 0.12 + Math.min(0.12, this.stage * 0.006);
    while (out.length < 3 && out.length < pool.length) {
      const roll = this.random() - luck, want = rare && !out.length ? (rare > 1 || roll < 0.15 ? 2 : 1) : roll < 0.05 ? 2 : roll < (rare ? 0.6 : 0.32) ? 1 : 0;
      const left = pool.filter(([k]) => !out.includes(k)), fit = left.filter(([, d]) => d.rare === want), own = fit.filter(([k]) => p.perks[k]), mine = fit.filter(([, d]) => d.role);
      const from = mine.length && this.random() < 0.22 ? mine : own.length && this.random() < 0.3 ? own : fit.length ? fit : left; // building on what you have should be possible
      out.push(from[Math.floor(this.random() * from.length)][0]);
    }
    return out;
  }
  /** Three cards for somebody. Now and then one is worth two levels at once. */
  deal(p) { p.offer = this.offer(p, this.rare); p.twice = p.offer.find((k) => PERKS[k].max - (p.perks[k] || 0) >= 2 && this.random() < 0.1 + this.luck * 0.1) || ''; }
  grant(p, k) {
    if (!PERKS[k] || (p.perks[k] || 0) >= PERKS[k].max) return;
    p.perks[k] = (p.perks[k] || 0) + 1;
    if (k === 'heart' || k === 'big') p.hearts = (p.hearts || 0) + 2;
  }
  takeEgg(k) {
    const e = this.egg;
    if (!EGG_POWERS[k] || this.ep(k) >= EGG_POWERS[k].max) return;
    e.powers[k] = this.ep(k) + 1;
    if (EGG_POWERS[k].element) e.last = k;
    if (k === 'shell') { e.max += 40; e.hp += 40; }
    this.emit('eggpower', { id: k });
  }
  takeSuper(k) {
    if (!Object.hasOwn(SUPERS, k) || this.sup(k) >= SUPERS[k].max) return;
    this.supers = { ...this.supers, [k]: this.sup(k) + 1 };
    if (k === 'parade') for (let i = 0; i < 2; i++) this.chicks.push(makeChick(this, 'none', 0, true));
    if (k === 'gold') for (const p of this.all) p.hearts += 3;
    this.emit('super', { id: k });
  }
  /** The strongest element decides what hatches; on a tie, the newest. */
  element() {
    const own = Object.keys(this.egg.powers).filter((k) => EGG_POWERS[k].element), top = Math.max(0, ...own.map((k) => this.ep(k)));
    return !own.length ? 'none' : this.ep(this.egg.last) === top ? this.egg.last : own.find((k) => this.ep(k) === top);
  }
  next(screens) {
    if (screens) this.screens = screens;
    let kind = this.screens.shift();
    if (kind === 'book' || kind === 'chest') { this.rare = kind === 'chest' ? 2 : 0; kind = 'perk'; }
    if (!kind) return this.advance();
    const v = { id: this.nextId++, kind, options: [], picks: new Map(), t: RULES.VOTE, done: 0, bought: [] };
    const some = (list, n) => list.map((k) => [this.random(), k]).sort((a, b) => a[0] - b[0]).slice(0, n).map((e) => e[1]);
    if (kind === 'perk') { v.t = RULES.PICK; this.rounds++; for (const p of this.all) { this.deal(p); if (p.bot) { this.choose(p, p.offer[Math.floor(this.random() * p.offer.length)]); v.picks.set(p.id, 'bot'); } } }
    if (kind === 'super') v.options = some(Object.keys(SUPERS).filter((k) => this.sup(k) < SUPERS[k].max), 3);
    if (kind === 'super' && !v.options.length) return this.next();
    if (kind === 'egg') v.options = some(Object.keys(EGG_POWERS).filter((k) => isOpen('egg', k, this.feathers) && this.ep(k) < EGG_POWERS[k].max), 3);
    if (kind === 'gift') v.options = Object.keys(GIFTS);
    if (kind === 'market') { v.t = RULES.MARKET; const of = (grand) => some(Object.keys(GOODS).filter((k) => !!GOODS[k].grand === grand && !(k === 'spare' && this.spare) && !(k === 'star' && Object.keys(SUPERS).every((s) => this.sup(s) >= SUPERS[s].max))), 3); v.options = [...of(false), ...of(true)]; }
    this.vote = v; this.setPhase('vote');
  }
  choose(p, k) { this.grant(p, k); if (p.twice === k) this.grant(p, k); }
  voters() { return this.humans.filter((p) => p.online); }
  pick(p, k) {
    const v = this.vote;
    if (this.phase !== 'vote' || !v || v.done) return;
    if (v.kind === 'perk') { if (!v.picks.has(p.id) && p.offer?.includes(k)) { this.choose(p, k); v.picks.set(p.id, k); this.emit('picked', { id: p.id, v: k }); } }
    else if (v.kind === 'market') {
      const mine = v.picks.get(p.id) || new Set();
      v.picks.set(p.id, mine);
      if (k === 'done' || (v.options.includes(k) && !v.bought.includes(k))) { if (mine.has(k)) mine.delete(k); else mine.add(k); }
      const want = Math.floor(this.voters().length / 2) + 1;
      if (GOODS[k] && this.seeds >= GOODS[k].price && this.voters().filter((q) => v.picks.get(q.id)?.has(k)).length >= want) this.buyGood(k);
    } else if (v.options.includes(k)) v.picks.set(p.id, k);
    this.emit('vote', {});
  }
  buyGood(k) {
    const v = this.vote;
    this.seeds -= GOODS[k].price; v.bought.push(k);
    if (k === 'soup') this.healEgg(40);
    if (k === 'cake') for (const p of this.all) p.hearts = this.maxHearts(p);
    if (k === 'book' || k === 'chest') this.screens.unshift(k);
    if (k === 'charm') this.screens.unshift('egg');
    if (k === 'bell') this.luck++;
    if (k === 'dragon') { this.egg.max += 150; this.egg.hp = this.egg.max; }
    if (k === 'spare') this.spare = true;
    if (k === 'mystery') { const kinds = Object.keys(HATCHLINGS).filter((h) => h !== 'none'), c = makeChick(this, kinds[Math.floor(this.random() * kinds.length)], 2); this.chicks.push(Object.assign(c, { x: this.egg.x, z: this.egg.z })); this.emit('mystery', { kind: c.kind }); }
    if (k === 'star') this.screens.unshift('super');
    this.emit('bought', { v: k });
  }
  stepVote(dt) {
    const v = this.vote, who = this.voters();
    v.t -= dt;
    if (v.done) { if ((v.done -= dt) <= 0) { const w = v.winner; this.vote = null; this.after(v.kind, w); } return; }
    const all = who.length > 0 && who.every((p) => (v.kind === 'market' ? v.picks.get(p.id)?.has('done') : v.picks.has(p.id)));
    if (!all && v.t > 0 && who.length + (this.humans.length ? 1 : 0) > 0) return;
    if (v.kind === 'perk') for (const p of this.all) if (!v.picks.has(p.id)) { const k = p.offer?.[0] || this.offer(p)[0]; this.choose(p, k); v.picks.set(p.id, k); }
    if (v.kind !== 'perk' && v.kind !== 'market') {
      const n = (k) => [...v.picks.values()].filter((x) => x === k).length, top = Math.max(...v.options.map(n)), best = v.options.filter((k) => n(k) === top);
      v.winner = best[Math.floor(this.random() * best.length)]; v.tie = best.length > 1 && top > 0;
    }
    v.done = v.kind === 'perk' ? 0.9 : v.kind === 'market' ? 0.5 : 1.8;
    this.emit('vote', {});
  }
  after(kind, w) {
    if (kind === 'egg') this.takeEgg(w);
    if (kind === 'super') this.takeSuper(w);
    if (kind === 'gift') {
      if (w === 'warm') { this.healEgg(40); for (const p of this.all) p.hearts = this.maxHearts(p); }
      if (w === 'tough') { this.egg.max += 30; this.healEgg(30); }
      if (w === 'train') { this.rare = 0; this.screens.unshift('perk'); }
      this.earn(1);
    }
    if (kind === 'market') this.earn(1);
    this.next();
  }

  // --- birds ----------------------------------------------------------------------
  stepPlayer(p, dt) {
    const b = p.body;
    if (b.dead) { if ((p.deadT -= dt) <= 0) { this.place(p); this.emit('back', { id: p.id }); } return; }
    if (p.waveT > 0 && (p.waveT -= dt) <= 0 && !p.ghost) this.stomp(p, 0.6);
    if (p.encoreT > 0 && (p.encoreT -= dt) <= 0 && !p.ghost) this.doSkill(p);
    for (const k of ['safeT', 'noCatch', 'skillCd', 'elbowT', 'sharpT']) p[k] = Math.max(0, p[k] - dt);
    if (p.bot) helperThink(this, p, dt); else if (!p.online) p.input = { x: 0, z: 0 };
    p.actBuf = Math.max(0, p.actBuf - dt); p.skillBuf = Math.max(0, p.skillBuf - dt);
    const tune = this.tuneOf(p), holding = tune.carry;
    let input = { x: p.input.x, z: p.input.z, dash: false };
    const from = { x: b.x, z: b.z };
    if (p.actBuf > 0 && b.stunT <= 0) {
      if (holding) { if (b.grounded) { p.actBuf = 0; if (Math.hypot(p.actDir.x, p.actDir.z) > 0.15) b.h = Math.atan2(p.actDir.x, p.actDir.z); this.throwEgg(p); } }
      else if (b.grounded && b.ch >= 0.999 - dt / tune.DASH_CD && b.launchT <= 0 && b.dashT <= 0) input = { ...p.actDir, dash: true, pow: p.actPow };
    }
    if (p.oops) { p.oops = false; p.actBuf = 0; input.oops = true; }
    for (const h of stepBody(b, input, dt, this.world, holding && this.egg.holder !== p.id ? this.tuneOf(p) : tune)) {
      if (h === 'dash') { p.actBuf = 0; p.hits.clear(); this.tryDodge(p, from); const pow = input.pow ?? 0.5, gold = pow >= BAR.GOLD; p.hitMul = this.mulOf(p) * (0.5 + pow) * (gold ? 1 + 0.5 * (p.perks.golden || 0) : 1); if (gold && p.perks.rocket) { p.rocketT = b.dashT + 0.1; p.safeT = Math.max(p.safeT, p.rocketT); } p.angry = false; p.cometT = p.perks.comet ? b.dashT + 0.1 : 0; if (this.top(p, 'reach')) p.safeT = Math.max(p.safeT, b.dashT + 0.1); }
      if (h !== 'land') this.emit(h, { id: p.id });
    }
    if (p.skillBuf > 0 && p.skillCd <= 0 && !p.ghost && b.stunT <= 0) { p.skillBuf = 0; this.useSkill(p); }
    if (b.dashT > 0) this.dashHits(p);
    if (p.dodge) this.stepDodge(p, dt);
    if (p.cometT > 0 && (p.cometT -= dt) <= 0 && !p.ghost) { this.emit('comet', { x: r2(b.x), z: r2(b.z) }); this.blast(b, 2.8, 10 * p.perks.comet, p); }
    if (p.rocketT > 0 && (p.rocketT -= dt) <= 0 && !p.ghost) { this.emit('boom', { x: r2(b.x), z: r2(b.z), r: 2.8 }); this.blast(b, 2.8, 8 * p.perks.rocket, p); }
    if (!p.ghost) this.passives(p, dt);
    if (b.y < -2.5 && this.egg.holder === p.id) { this.egg.holder = 0; this.lostEgg(); }
    if (b.y < B.KILL_Y) {
      b.dead = true; p.deadT = 0.9; p.stats.falls++;
      this.emit('fall', { id: p.id });
      if (!p.ghost) this.loseHeart(p, 1);
    }
    if (p.ghost) this.stepGhost(p, dt);
  }
  /** How hard the next bonk is: three times after a perfect dodge or with a grudge. */
  mulOf(p) { return p.sharpT > 0 ? RULES.TRIPLE + (p.perks.counter || 0) : p.angry ? RULES.TRIPLE : 1; }
  /** Perfect dodge: a dash out of a blow that is about to land. The next bonk does triple damage. */
  tryDodge(p, at) {
    p.dodge = null;
    if (p.ghost || p.safeT > 0 || this.safe(p.body)) return;
    const window = RULES.DODGE + 0.15 * (p.perks.nimble || 0), zone = this.zones.filter((k) => k.t <= window && within(k, at)).sort((a, b) => a.t - b.t)[0];
    if (zone) { p.dodge = { zone, area: zone, t: zone.t + 0.08 }; return; }
    for (const e of this.enemies) { // already on its way: rams, swoopers, bosses and stampedes
      if (e.gone || !(e.lane || (['charge', 'swoop', 'rush'].includes(e.st) && !e.wind)) || e.frozen > 0 || e.sleep > 0 || e.stun > 0) continue;
      const area = { x: e.x, z: e.z, r: e.r + 0.35, line: [e.h, 8] };
      if (within(area, at)) { p.dodge = { e, area, t: 0.35 }; return; }
    }
  }
  stepDodge(p, dt) {
    const d = p.dodge, off = d.zone && d.zone.t > 0 && !this.zones.includes(d.zone); // interrupted: there was nothing to dodge
    if (off || p.ghost || p.body.dead || (d.e && (d.e.gone || p.hits.has(d.e.id)))) { p.dodge = null; return; }
    if ((d.t -= dt) > 0) return;
    p.dodge = null;
    if (within(d.area, p.body) || !groundAt(this.world, p.body.x, p.body.z) || this.safe(p.body)) return; // over the edge does not count
    p.sharpT = RULES.SHARP; this.emit('dodge', { id: p.id, n: this.mulOf(p) });
    if (this.top(p, 'nimble')) p.body.ch = Math.min(1 + (p.perks.double || 0), Math.max(p.body.ch, 1));
    if (p.perks.footwork) p.hearts = Math.min(this.maxHearts(p), p.hearts + 0.5 * p.perks.footwork);
    if (p.perks.dizzy) for (const e of this.enemies) if (this.reachable(e) && dist(e, p.body) < 9 + e.r) {
      e.stun = Math.max(e.stun, p.perks.dizzy);
      if (['charge', 'swoop', 'rush'].includes(e.st)) Object.assign(e, { st: 'go', t: 1.2, wind: false }); // no blow without a new warning
    }
  }
  /** Everything around a spot gets hurt and pushed away. */
  blast(at, r, dmg, p, but = null) { for (const x of [...this.enemies]) if (x !== but && this.reachable(x) && dist(x, at) < r + x.r) this.hit(x, dmg, p, { from: at, push: 9 }); }
  stepGhost(p, dt) {
    const at = this.egg, c = this.ep('cosy') + this.sup('gold');
    const far = this.egg.thief || dist(p.body, at) > RULES.REVIVE_R + c * 1.5; // slower away from the egg, but nobody is stuck as a ghost
    p.reviveT += (dt / RULES.REVIVE) * (far ? 0.2 : 1) * (1 + c) * (p.perks.spirit ? 2 : 1);
    if (p.reviveT < 1) return;
    p.ghost = false; p.hearts = Math.ceil(this.maxHearts(p) / 2); p.safeT = 2;
    const h = this.players.get(this.egg.holder);
    if (h) h.stats.revives++;
    this.emit('revive', { id: p.id, by: h?.id || 0 });
  }
  passives(p, dt) {
    const k = p.perks, b = p.body;
    if (k.orbit) {
      p.orbitA += dt * 3.4;
      for (let i = 0; i < k.orbit; i++) {
        const a = p.orbitA + (i / k.orbit) * Math.PI * 2, at = { x: b.x + Math.cos(a) * 2.1, z: b.z + Math.sin(a) * 2.1 };
        for (const e of this.enemies) if (this.reachable(e) && dist(e, at) < e.r + 0.45 && this.time > (p.orbitHit.get(e.id) || 0)) { p.orbitHit.set(e.id, this.time + 0.7); this.hit(e, this.top(p, 'orbit') ? 4 : 2, p, { push: 4 }); }
      }
    }
    if (this.egg.holder === p.id) {
      p.heldT += dt; p.stats.carried += Math.hypot(b.vx, b.vz) * dt;
      if (this.ep('ember') && p.heldT > 7) { p.heldT = 5; this.emit('hot', { id: p.id }); if (p.safeT <= 0 && !this.safe(b)) this.loseHeart(p, 1); }
      if (k.juggle && p.elbowT <= 0) { const list = this.enemies.filter((e) => this.reachable(e) && dist(e, b) < e.r + 1.3); if (list.length) { p.elbowT = 0.7; for (const e of list) this.hit(e, 4 * k.juggle, p, { from: b, push: 10 }); } }
    } else p.heldT = Math.max(0, p.heldT - dt * 2);
  }
  reachable(e) { return !e.gone && !e.lane && !e.under && e.y < 1.9 && !(e.hopT > 0); }
  dashHits(p) {
    const b = p.body, s = Math.hypot(b.vx, b.vz) || 1, ux = b.vx / s, uz = b.vz / s;
    for (const e of this.enemies) {
      if (!this.reachable(e) || p.hits.has(e.id)) continue;
      const dx = e.x - b.x, dz = e.z - b.z, d = Math.hypot(dx, dz);
      if (d > e.r + B.RADIUS + 0.45 || (dx * ux + dz * uz) < -0.2 * d) continue;
      p.hits.add(e.id); if (!p.ghost) p.sharpT = 0; // used up, hit or clink
      if (p.ghost) { e.stun = Math.max(e.stun, 0.9); this.emit('spook', { id: e.id }); if (e.doze) this.wake(e); if (e.carry && (!e.boss || (e.grip -= 1) <= 0)) this.letGo(e, p); if (p.perks.spirit) this.hit(e, 2 + 2 * (p.perks.beak || 0), p, { ux, uz, push: 6 }); continue; }
      if (e.spiky && !(e.frozen > 0)) { this.emit('clink', { id: e.id, by: p.id }); this.hurtBird(p, { ux: -ux, uz: -uz, push: 9, src: e }); b.dashT = 0; return; }
      const guard = p.perks.guard && dist(b, this.egg) < 5 ? 3 * p.perks.guard : 0;
      const dmg = (2 + 2 * (p.perks.beak || 0) + guard) * p.hitMul, big = e.boss || e.affix === 'giant' || e.type === 'ram';
      this.hit(e, dmg, p, { ux, uz, push: 13, dash: true });
      if (this.top(p, 'beak')) { this.emit('boom', { x: r2(e.x), z: r2(e.z), r: 2.2 }); this.blast(e, 2.2, dmg / 2, p, e); }
      if (p.perks.boomer && (p.boomN = (p.boomN || 0) + 1) % 3 === 0) { this.emit('boom', { x: r2(e.x), z: r2(e.z), r: 2.8 }); this.blast(e, 2.8, 6 * p.perks.boomer, p); }
      if (p.perks.chain) for (const q of this.near(this.enemies.filter((x) => x !== e && this.reachable(x)), e, 5.5).slice(0, 2 * p.perks.chain)) { this.emit('zap', { x: r2(e.x), z: r2(e.z), x2: r2(q.x), z2: r2(q.z) }); this.hit(q, Math.max(1, dmg / 2), p, {}); }
      if (big && !e.gone) { b.dashT = 0; b.vx = -ux * 6; b.vz = -uz * 6; this.emit('thud', { id: p.id }); return; }
    }
  }
  useSkill(p) {
    const b = p.body, e = this.egg;
    if (p.role === 'catcher' && (dist(e, b) > 16 + 5 * (p.perks.line || 0))) { p.skillCd = 0.5; return; }
    p.skillCd = ROLES[p.role].cd * 0.8 ** (p.perks.skill || 0); p.stats.skills++;
    if (p.perks.encore) p.encoreT = 1.2;
    this.doSkill(p);
  }
  /** Somebody else fell asleep holding the egg. */
  stuck(p) { const h = this.players.get(this.egg.holder); return h && h !== p && h.stillT > 3 && !this.inNest; }
  /** The Catcher's egg shoves everything around it. */
  bump(p, at) { this.emit('boom', { x: r2(at.x), z: r2(at.z), r: 3.5 }); this.blast(at, 3.5, 6 + 8 * (p.perks.grand || 0), p); }
  /** The Stomper's slam. `k`: the second wave is weaker, but wider, as the first one threw everybody back. */
  stomp(p, k = 1) {
    const b = p.body, q = p.perks, r = 3.6 * (1 + 0.25 * (q.quake || 0)) * (k < 1 ? 1.4 : 1);
    if (k < 1) this.emit('boom', { x: r2(b.x), z: r2(b.z), r: r2(r) });
    for (const x of this.enemies.filter((o) => this.reachable(o) && dist(o, b) < r + o.r)) {
      x.spiky = false; this.hit(x, (4 + 2 * (q.beak || 0) + 3 * (q.quake || 0)) * k, p, { from: b, push: 16 });
      if (!q.daze || x.gone) continue;
      x.stun = Math.max(x.stun, q.daze); if (['charge', 'swoop', 'rush'].includes(x.st)) Object.assign(x, { st: 'go', t: 1.2, wind: false }); // no blow without a new warning
    }
  }
  doSkill(p) {
    const b = p.body, e = this.egg, h = this.players.get(e.holder), q = p.perks, reach = { guardian: 3.6 * (1 + 0.2 * (q.bubble || 0)), mender: 8 + 2 * (q.song || 0), stomper: 3.6 * (1 + 0.25 * (q.quake || 0)), singer: 6.5 * (1 + 0.2 * (q.lull || 0)), scout: this.top(p, 'gale') ? 9 : 4.5 }[p.role] || 2.4;
    this.emit('skill', { id: p.id, role: p.role, x: r2(b.x), z: r2(b.z), r: r2(reach) });
    const foes = (rad) => this.enemies.filter((x) => this.reachable(x) && dist(x, b) < rad + x.r);
    if (p.role === 'guardian') this.bubbles.push({ id: p.id, t: 4.5 + (q.bubble || 0), r: r2(reach), heal: this.top(p, 'bubble'), pop: 8 * (q.pop || 0) });
    if (p.role === 'mender') { if (this.time > (this.songT || 0)) { this.songT = this.time + RULES.SONG; const n = 8 + 4 * (q.song || 0); this.healEgg(n); p.stats.healed += n; } for (const o of this.all) if (dist(o.body, b) < reach) { if (!o.ghost) o.hearts = Math.min(this.maxHearts(o), o.hearts + (this.top(p, 'song') ? 2 : 1)); else if (q.rally) o.reviveT = 1; } }
    if (p.role === 'stomper') { this.stomp(p); if (this.top(p, 'quake')) p.waveT = 0.5; }
    if (p.role === 'scout') { const old = this.windT > 0; this.windBy = Math.max(old ? this.windBy : 0, 1.4 + 0.1 * (q.gale || 0)); this.windKite = !!q.kite || (old && this.windKite); this.windT = Math.max(this.windT, 5 + (q.gale || 0)); for (const x of foes(reach)) this.hit(x, this.top(p, 'gale') ? 9 : 3, p, { from: b, push: 18 }); }
    if (p.role === 'singer') for (const x of foes(reach)) { x.sleep = x.boss ? 1.2 + 0.3 * (q.lull || 0) : 4 + (q.lull || 0); x.spiky = false; x.deep = this.top(p, 'lull'); x.mare = 2 * (q.mare || 0); x.mareBy = p.id; }
    if (p.role === 'catcher' && h && !this.stuck(p)) this.bump(p, h.body);
    else if (p.role === 'catcher' && (!h || this.stuck(p)) && dist(e, b) <= 16 + 5 * (q.line || 0)) {
      if (h) h.noCatch = 1;
      e.holder = 0;
      if (e.thief) { const t = this.enemies.find((x) => x.id === e.thief); if (t) { this.letGo(t, p); t.stun = 1; } }
      const d = dist(e, b), T = throwTime(d);
      if (this.top(p, 'line')) for (const x of [...this.enemies]) { const ux = (b.x - e.x) / (d || 1), uz = (b.z - e.z) / (d || 1), dx = x.x - e.x, dz = x.z - e.z, a = dx * ux + dz * uz; if (this.reachable(x) && a > -1 && a < d && Math.abs(dx * uz - dz * ux) < 1 + x.r) this.hit(x, 8, p, { ux, uz, push: 9 }); }
      Object.assign(e, { thief: 0, air: true, airT: 0, from: 0, to: p.id, T, vy: (B.GRAVITY * T) / 2 + (1 - e.y) / T, bounces: 9, hook: p.id }); p.noCatch = 0;
    }
    if (p.perks.storm) for (const x of this.near(this.enemies.filter((q) => !q.gone && !q.under), b, 12).slice(0, 4)) { this.emit('bolt', { x: r2(x.x), z: r2(x.z) }); this.hit(x, 6 * p.perks.storm, p, { sky: true }); }
  }
  loseHeart(p, n) {
    p.hearts -= n; p.angry = !!p.perks.revenge; p.safeT = Math.max(p.safeT, 1.3);
    if (p.hearts > 0) return;
    if (p.perks.phoenix && p.phoenix) { p.phoenix = false; p.hearts = Math.ceil(this.maxHearts(p) / 2); p.safeT = 2.5; this.emit('phoenix', { id: p.id }); return; }
    p.hearts = 0; p.ghost = true; p.reviveT = 0; p.stats.downs++;
    if (this.egg.holder === p.id) this.popEgg();
    this.emit('down', { id: p.id });
  }
  safe(at) { return this.bubbles.some((k) => { const p = this.players.get(k.id); return p && dist(p.body, at) < k.r; }); }
  /** An enemy's blow. `heavy` ones knock the egg out of a carrier's wings. */
  hurtBird(p, { ux = 0, uz = 0, push = 8, heavy = true, egg = 0, src = null, bounce = false }) {
    if (p.ghost || p.body.dead || p.safeT > 0) return false;
    p.dodge = null;
    if (this.safe(p.body)) { this.emit('blocked', { x: r2(p.body.x), z: r2(p.body.z) }); return false; }
    const holds = this.egg.holder === p.id;
    if (holds && egg) this.hurtEgg(egg, false, src);
    if (p.perks.fluff && !(holds && !heavy) && this.random() < p.perks.fluff / 6) { p.safeT = 0.6; this.emit('fluff', { id: p.id }); return false; }
    if (bounce) return this.fling(p, ux, uz);
    if (holds && !heavy) return true;
    if (holds) this.popEgg(ux, uz);
    if (p.perks.thorns) { if (src && !src.gone) this.hit(src, 5 * p.perks.thorns, p, {}); if (this.top(p, 'thorns')) this.blast(p.body, 4, 5 * p.perks.thorns, p, src); }
    Object.assign(p.body, { vx: ux * push, vz: uz * push, stunT: B.STUN, dashT: 0 });
    this.emit('ouch', { id: p.id });
    this.loseHeart(p, 1);
    return true;
  }
  /** Boing! High up and a good way off, with hardly any steering. On Chick always back onto the island. */
  fling(p, ux, uz) {
    const b = p.body, T = 0.9, to = { x: b.x + ux * 5.5, z: b.z + uz * 5.5 }, s = this.lv.guard ? clampTo(this.world, to.x, to.z, 1) : to;
    if (this.egg.holder === p.id) this.popEgg(ux, uz);
    Object.assign(b, { y: 0.02, vx: (s.x - b.x) / T, vz: (s.z - b.z) / T, vy: (B.GRAVITY * T) / 2, grounded: false, launchT: this.lv.guard ? T : 0.55, dashT: 0, stunT: 0 });
    p.safeT = Math.max(p.safeT, 1.3); this.emit('fling', { id: p.id });
    return true;
  }
  /** Everything a blow at (x, z) reaches. */
  strike(x, z, r, o = {}) {
    const at = { x, z }; let egg = false;
    for (const p of this.live) { const d = dist(p.body, at); if (d < r + B.RADIUS * 0.6 && p.body.y < 1.6) egg = (this.egg.holder === p.id) & this.hurtBird(p, { ux: d > 0.1 ? (p.body.x - x) / d : 0, uz: d > 0.1 ? (p.body.z - z) / d : 1, ...o }) || egg; }
    const e = this.egg;
    if (!e.holder && !e.thief && !e.air && dist(e, at) < r + 0.4) { this.hurtEgg(o.egg || 0, false, o.src); egg = true; if (o.bounce) { const d = dist(e, at) || 1; this.popEgg((e.x - x) / d, (e.z - z) / d); } }
    return !!egg;
  }
  /** Makes room for birds standing still. One that walks is never pushed: its own screen would not know, and tremble. */
  shove() {
    const list = this.live.filter((p) => p.body.grounded);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i].body, b = list[j].body, d = dist(a, b) || 1e-3, push = Math.min(0.05, (B.RADIUS * 1.7 - d) / 2), idle = (p) => Math.hypot(p.input.x, p.input.z) < 0.1;
      if (push <= 0) continue;
      const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
      if (idle(list[i]) && groundAt(this.world, a.x - ux * push, a.z - uz * push)) { a.x -= ux * push; a.z -= uz * push; }
      if (idle(list[j]) && groundAt(this.world, b.x + ux * push, b.z + uz * push)) { b.x += ux * push; b.z += uz * push; }
    }
  }

  /** Enemies keep a little room between them instead of standing inside each other. */
  spread() {
    const list = this.enemies.filter((e) => !e.boss && !(e.hopT > 0) && !(e.kT > 0));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], d = dist(a, b) || 1e-3, push = Math.min(0.06, ((a.r + b.r) * 0.85 - d) / 2);
      if (push <= 0 || (a.y > 1) !== (b.y > 1)) continue;
      const ux = d < 0.01 ? Math.sin(a.id) : (b.x - a.x) / d, uz = d < 0.01 ? Math.cos(a.id) : (b.z - a.z) / d;
      if (groundAt(this.world, a.x - ux * push, a.z - uz * push)) { a.x -= ux * push; a.z -= uz * push; }
      if (groundAt(this.world, b.x + ux * push, b.z + uz * push)) { b.x += ux * push; b.z += uz * push; }
    }
  }

  // --- the egg ----------------------------------------------------------------------
  rangeOf(p) { return 9 * (1 + 0.25 * (p.perks.arm || 0)) * 0.92 ** this.ep('mossy') * (this.ep('homing') ? 1.3 : 1); }
  friendsOf(p) { return this.live.filter((q) => q !== p && q.body.grounded).map((q) => ({ x: q.body.x, z: q.body.z, id: q.id })); }
  throwEgg(p) {
    const e = this.egg, b = p.body, to = aimThrow(this.world, b.x, b.z, b.h, throwFar(this.rangeOf(p), p.actPow), this.friendsOf(p), !!this.ep('homing'), this.lv.guard);
    const d = Math.hypot(to.x - b.x, to.z - b.z), T = throwTime(d);
    Object.assign(e, { holder: 0, air: true, airT: 0, x: b.x, y: 1.6, z: b.z, cast: { x: b.x, z: b.z }, from: p.id, to: to.id, hook: 0, T, vx: (to.x - b.x) / T, vz: (to.z - b.z) / T, vy: (B.GRAVITY * T) / 2 - 1.2 / T, bounces: 0 });
    b.h = Math.atan2(to.x - b.x, to.z - b.z); p.noCatch = 0.7; p.stats.throws++;
    if (p.perks.sling && p.actPow >= BAR.GOLD) for (const x of [...this.enemies]) { // everything under its path
      const ux = (to.x - b.x) / d, uz = (to.z - b.z) / d, dx = x.x - b.x, dz = x.z - b.z, a = dx * ux + dz * uz;
      if (this.reachable(x) && a > 0 && a < d && Math.abs(dx * uz - dz * ux) < 1 + x.r) this.hit(x, 6 * p.perks.sling, p, { ux, uz, push: 9 });
    }
    this.emit('throw', { id: p.id, to: to.id });
  }
  popEgg(ux = 0, uz = 0) {
    const e = this.egg, p = this.players.get(e.holder), s = offThings(this.world, clampTo(this.world, e.x + ux * 3, e.z + uz * 3, 1));
    if (p) p.noCatch = 0.8;
    Object.assign(e, { holder: 0, thief: 0, air: true, airT: 0, from: 0, to: 0, hook: 0, T: 0.7, vx: (s.x - e.x) / 0.7, vz: (s.z - e.z) / 0.7, y: Math.max(1, e.y), vy: 9, bounces: 9 });
    this.emit('pop', {});
  }
  healEgg(n) { const e = this.egg; e.hp = Math.min(e.max, e.hp + n); this.emit('heal', { n }); }
  hurtEgg(n, raw = false, src = null) {
    const e = this.egg;
    if (n <= 0 || this.phase !== 'play') return;
    if (!raw && this.safe(e)) { this.emit('blocked', { x: r2(e.x), z: r2(e.z) }); return; }
    if (!raw && this.ep('mirror') && e.mirror <= 0) { e.mirror = 12 - 4 * this.ep('mirror') + 2; this.emit('mirror', {}); return; }
    if (!raw && src && !src.gone && this.ep('spiky')) this.hit(src, 5 * this.ep('spiky'), null, {});
    const cover = raw ? 1 : this.live.reduce((k, p) => (p.perks.shelter && dist(p.body, e) < 5 ? k * 0.85 ** p.perks.shelter : k), 1);
    const d = n * this.lv.hurt * Math.min(2, 0.3 + 0.2 * this.crowd) * foeDamage(this.stage) * 0.7 ** this.sup('diamond') * Math.max(0.35, cover), was = e.hp / e.max;
    e.hp -= d;
    this.emit('crack', { n: Math.max(1, Math.round(d)), low: was > 0.3 && e.hp / e.max <= 0.3 });
  }
  lostEgg() { // a friendly cloud carries it back to the last solid ground
    const e = this.egg; ISLE[this.type].dropped?.(this);
    if (!this.ep('bouncy') && !this.sup('winged')) this.hurtEgg(RULES.FALL_EGG, true);
    Object.assign(e, { holder: 0, thief: 0, air: true, airT: 0, from: 0, to: 0, x: e.safe.x, z: e.safe.z, y: 7, vx: 0, vz: 0, vy: 0, T: 0, bounces: 9 });
    this.emit('cloud', { x: r2(e.x), z: r2(e.z) });
  }
  stepEgg(dt) {
    const e = this.egg, w = this.world;
    e.mirror = Math.max(0, e.mirror - dt);
    if (this.ep('mossy')) e.hp = Math.min(e.max, e.hp + dt * 0.35 * this.ep('mossy'));
    const p = this.players.get(e.holder), thief = e.thief && this.enemies.find((x) => x.id === e.thief && !x.gone);
    if (e.thief && !thief) this.popEgg();
    if (e.holder && (!p || p.ghost)) this.popEgg();
    if (p && !p.ghost) {
      if (!p.online && !p.bot && p.offT > 1.5) return this.popEgg();
      Object.assign(e, { x: p.body.x, y: p.body.y + 1.5, z: p.body.z, idle: 0 });
      if (p.body.grounded && w.platforms.some((k) => !k.gone && dist(k, e) < k.r - 0.8)) e.safe = { x: e.x, z: e.z };
    } else if (thief) Object.assign(e, { x: thief.x, y: thief.y + thief.r * 1.4 + 0.4, z: thief.z });
    else if (e.air) {
      e.airT += dt;
      const q = this.players.get(e.to), left = (e.T || 0) - e.airT;
      if (q && !q.ghost && left > 0.05) { e.vx = (q.body.x - e.x) / left; e.vz = (q.body.z - e.z) / left; } // a throw to a friend finds its friend
      e.vy -= B.GRAVITY * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      if (e.y <= 0 && e.y > -1.5 && groundAt(w, e.x, e.z, 0.1)) this.landEgg(); else if (e.y < -7) this.lostEgg();
    } else { e.idle += dt; if (!groundAt(w, e.x, e.z, 0.3)) Object.assign(e, { air: true, airT: 0, from: 0, to: 0, T: 0, vx: 0, vz: 0, vy: 0, bounces: 9 }); } // its island is gone
    if (!e.holder && !e.thief) for (const c of this.live.sort((a, b) => dist(a.body, e) - dist(b.body, e))) {
      const b = c.body, quick = c.id === e.to ? 1.7 : 1.25;
      if (e.holder) break;
      if (c.noCatch > 0 || b.stunT > 0 || b.dashT > 0 || b.launchT > 0 || dist(b, e) > quick || e.y > 2.3 || e.y < -0.6 || (e.air && e.airT < 0.22)) continue;
      const flew = e.air && e.from && e.from !== c.id && e.cast ? dist(e.cast, b) : 0;
      Object.assign(e, { holder: c.id, air: false, to: 0 }); c.heldT = 0;
      this.emit('catch', { id: c.id, from: flew ? e.from : 0 });
      if (e.hook === c.id) this.arrived(c);
      e.hook = 0;
      if (flew) { this.caught(c); ISLE[this.type].caught?.(this, flew); }
      break;
    }
    if (p && !p.ghost && p.stillT > 3 && !this.inNest) { // gently take it from somebody who stopped playing
      const c = this.live.find((q) => q !== p && q.noCatch <= 0 && q.stillT < 1 && q.body.grounded && q.body.dashT <= 0 && dist(q.body, p.body) < 1.5);
      if (c) { Object.assign(e, { holder: c.id, to: 0 }); c.heldT = 0; p.noCatch = 2; this.emit('catch', { id: c.id, from: 0 }); }
    }
    this.eggAura(dt);
  }
  /** The egg that the Catcher called is here. */
  arrived(c) { if (c.perks.line) this.healEgg(2 * c.perks.line); this.bump(c, c.body); }
  caught(c) {
    c.stats.catches++;
    if (c.perks.hands) { this.healEgg(3 * c.perks.hands); if (this.top(c, 'hands')) for (const q of this.live) if (dist(q.body, c.body) < 4) q.safeT = Math.max(q.safeT, 2); c.hearts = Math.min(this.maxHearts(c), c.hearts + 0.5 * c.perks.hands); }
    if (this.ep('thunder')) for (const x of this.near(this.enemies.filter((q) => !q.gone && !q.under), this.egg, 9).slice(0, 3)) { this.emit('bolt', { x: r2(x.x), z: r2(x.z) }); this.hit(x, 2 + 2 * this.ep('thunder'), c, { sky: true }); }
  }
  landEgg() {
    const e = this.egg, p = this.players.get(e.from), bump = (r, n) => { for (const x of this.enemies) if (this.reachable(x) && dist(x, e) < r + x.r) this.hit(x, n, p, { from: e, push: 10 }); };
    if (p?.perks.arm && e.bounces === 0) { const r = this.top(p, 'arm') ? 4.5 : 2.4; bump(r, 4 * p.perks.arm); this.emit('boom', { x: r2(e.x), z: r2(e.z), r }); }
    const n = this.ep('bouncy');
    if (n && e.bounces < 2) {
      e.bounces++; bump(2.2, 2 + 2 * n); this.emit('boing', { x: r2(e.x), z: r2(e.z) });
      const s = clampTo(this.world, e.x + e.vx * 0.3, e.z + e.vz * 0.3, 0.8);
      Object.assign(e, { y: 0.01, vy: 8, vx: (s.x - e.x) / 0.53, vz: (s.z - e.z) / 0.53, to: 0 });
      return;
    }
    Object.assign(e, offThings(this.world, e), { y: 0, vx: 0, vy: 0, vz: 0, air: false, to: 0, idle: 0 });
    if (this.world.platforms.some((k) => !k.gone && dist(k, e) < k.r - 0.5)) e.safe = { x: e.x, z: e.z };
    ISLE[this.type].dropped?.(this); this.emit('land', {});
  }
  eggAura(dt) {
    const e = this.egg, hot = this.ep('ember'), cold = this.ep('frost'), hug = this.ep('cuddle'), loud = this.ep('loud'), every = (k, t) => { const s = this.supT; if ((s[k] = (s[k] ?? t) - dt) > 0) return false; s[k] = t; return true; };
    if (hug && every('hug', 6 / hug)) { let n = 0; for (const p of this.live) if (dist(p.body, e) < 4.5 && p.hearts < this.maxHearts(p)) { p.hearts = Math.min(this.maxHearts(p), p.hearts + 0.5); n++; } if (n) this.emit('bloom', {}); }
    if (loud && this.enemies.some((x) => this.reachable(x) && dist(x, e) < 5 + x.r) && every('loud', 8)) { this.emit('loud', { x: r2(e.x), z: r2(e.z) }); for (const x of this.enemies) if (this.reachable(x) && dist(x, e) < 5 + x.r) this.hit(x, 2 * loud, null, { from: e, push: 10 + 3 * loud }); }
    if (!hot && !cold) return;
    const pulse = (e.tick += dt) >= 0.5;
    if (pulse) e.tick = 0;
    for (const x of this.enemies) if (!x.gone && !x.under && dist(x, e) < 3 + 0.5 * (hot + cold) + x.r) { if (cold) x.slow = 0.25 + 0.15 * cold; if (hot && pulse) this.hit(x, hot, null, { quiet: true }); }
  }
  // --- enemies ------------------------------------------------------------------------
  hit(e, dmg, p, { ux, uz, from, push = 0, dash = false, quiet = false, sky = false } = {}) {
    if (e.gone || e.lane || (e.y > 2.2 && !sky && !quiet)) return;
    let crit = false;
    dmg *= flockPower(this.stage) * (1 + 0.5 * this.sup('royal'));
    if (p) {
      dmg *= (1 + 0.5 * (p.perks.big || 0)) * (1 + 0.25 * this.all.reduce((n, q) => Math.max(n, q !== p && !q.ghost && q.perks.cheer && dist(q.body, p.body) < 8 ? q.perks.cheer : 0), 0));
      if (p.perks.lucky && !quiet && this.random() < p.perks.lucky / 8) { dmg *= 3; crit = true; }
    }
    if (e.affix === 'armoured') { dmg *= 0.7; push = 0; }
    if (e.doze) this.wake(e);
    if (e.frozen > 0) dmg *= 2;
    if (e.sleep > 0) dmg *= e.deep ? 2 : 1.3;
    e.hp -= dmg; e.hitT = 0.15;
    if (from) { const d = dist(e, from) || 1; ux = (e.x - from.x) / d; uz = (e.z - from.z) / d; }
    if (push && ux !== undefined && !e.boss) { const k = (push / Math.sqrt(e.r * 1.6)) * (e.affix === 'giant' ? 0.3 : 1); e.kx = ux * k; e.kz = uz * k; e.kT = 0.4; e.stun = Math.max(e.stun, 0.35); e.by = p?.id || 0; }
    if (e.carry && !quiet) { if (e.boss) { if ((e.grip -= dmg) <= 0) this.letGo(e, p); } else this.letGo(e, p); }
    if (dash && p && !e.boss) { if (p.perks.frost) e.frozen = Math.max(e.frozen, 0.8 + 0.6 * p.perks.frost); }
    if (dash && p?.perks.fire) { e.burn = 3; e.burnBy = p.id; e.burnD = 2 * p.perks.fire; }
    if (!quiet) this.emit('hit', { id: e.id, by: p?.id || 0, n: Math.round(dmg * 10) / 10, dash: dash ? 1 : 0, ...(crit && { crit: 1 }) });
    if (e.hp <= (e.boss ? 0 : 0.4)) this.beat(e, p); // a sliver of health left would only look like a mistake
  }
  wake(e) { if (e.doze) { e.doze = false; e.stun = Math.max(e.stun, 0.8); } }
  /** Drops the egg towards whoever made it, and sulks for a while. */
  letGo(e, p) {
    const d = p ? dist(p.body, e) || 1 : 1;
    e.carry = false; e.shy = 4;
    if (this.egg.thief === e.id) { Object.assign(this.egg, { x: e.x, z: e.z }); this.popEgg(p ? (p.body.x - e.x) / d : 0, p ? (p.body.z - e.z) / d : 0); if (!e.boss) this.emit('shy', { id: e.id }); }
    e.st = 'go'; e.t = 1.5;
  }
  beat(e, p, edge = false) {
    if (e.gone) return;
    e.gone = true;
    if (e.carry) this.letGo(e);
    ISLE[this.type].beaten?.(this, e);
    if (p) { p.stats.kos++; if (p.perks.nurse && p.stats.kos % 4 === 0) this.healEgg(3 * p.perks.nurse); if (this.top(p, 'quick')) p.body.ch = Math.min(1 + (p.perks.double || 0), Math.max(p.body.ch, 1)); if (this.top(p, 'skill')) p.skillCd = Math.max(0, p.skillCd - 1); if (e.burn > 0 && this.top(p, 'fire')) { this.emit('boom', { x: r2(e.x), z: r2(e.z), r: 2.6 }); this.blast(e, 2.6, 8, p); } if (p.perks.berry && this.random() < 0.14 * p.perks.berry) this.dropLoot(e.x, e.z, 0); }
    this.emit('ko', { id: e.id, type: e.type, by: p?.id || 0, edge, x: r2(e.x), z: r2(e.z) });
    if (!edge) this.dropSeeds(e);
    else this.seeds += this.worth(e);
    if (this.random() < 0.035 * (this.level === 'chick' ? 2 : 1)) this.dropLoot(...Object.values(clampTo(this.world, e.x, e.z, 0.8)).slice(0, 2), 0);
    if (e.affix === 'splitting') for (let i = 0; i < 3; i++) { const s = clampTo(this.world, e.x + Math.sin(i * 2.1) * 1.5, e.z + Math.cos(i * 2.1) * 1.5, 0.5); this.spawn('nibbler', s); }
    if (e.boss && this.enemies.every((x) => !x.boss || x.gone)) { for (const x of this.enemies) if (!x.gone) { x.gone = true; this.emit('ko', { id: x.id, type: x.type, by: 0, x: r2(x.x), z: r2(x.z) }); } }
  }
  /** Seeds are precious: about four in ten enemies drop some. Later on, and for big flocks, there are far more enemies, so each brings less. */
  worth(e) {
    const n = (1 + this.ep('golden')) * (e.boss ? 20 : (ENEMIES[e.type].cost * (e.affix ? 3 : 1) * 0.42) / (1 + this.stage * 0.06) / (0.7 + 0.1 * this.all.length));
    return Math.floor(n) + (this.random() < n % 1 ? 1 : 0);
  }
  dropSeeds(e) {
    const n = this.worth(e), v = n > 8 ? 3 : 1;
    for (let left = n, k = 0; left > 0 && k < 14; left -= v, k++) this.dropLoot(e.x + (this.random() - 0.5) * 2.4, e.z + (this.random() - 0.5) * 2.4, v);
  }
  /** v = 0 is a berry. */
  dropLoot(x, z, v, keep = false) { const s = clampTo(this.world, x, z, 0.5), c = { id: this.nextId++, x: r2(s.x), z: r2(s.z), v, t: 0, keep }; this.loot.set(c.id, c); this.emit('c+', { c: [c.id, c.x, c.z, v, keep ? 1 : 0] }); }
  stepLoot(dt) {
    for (const c of this.loot.values()) {
      if ((c.t += dt) < 0.35) continue;
      const p = this.live.filter((q) => (c.v || q.hearts < this.maxHearts(q)) && dist(q.body, c) < 1.4 + 2.6 * (q.perks.magnet || 0)).sort((a, b) => dist(a.body, c) - dist(b.body, c))[0];
      if (!p) { if (c.t > 25 && !c.keep) { this.loot.delete(c.id); this.emit('c-', { c: c.id, id: 0, v: 0 }); } continue; }
      const v = c.v * (p.perks.magnet && this.random() < 0.25 * p.perks.magnet ? 2 : 1);
      if (c.v) this.seeds += v; else p.hearts = Math.min(this.maxHearts(p), p.hearts + 1);
      this.loot.delete(c.id); this.emit('c-', { c: c.id, id: p.id, v });
    }
  }
  /** A warning on the ground first, the blow after `t` seconds. `line` = [heading, length]. */
  zone(x, z, r, t, go, { line, kind = 'ring' } = {}) {
    const k = { n: this.nextId++, x: r2(x), z: r2(z), r, t, go, line, kind };
    this.zones.push(k); this.emit('zone', { n: k.n, x: k.x, z: k.z, r, t: r2(t), line: line && line.map(r2), kind });
    return k;
  }
  unzone(k) { if (this.zones.includes(k)) { this.zones = this.zones.filter((z) => z !== k); this.emit('unzone', { n: k.n }); } }
  stepZones(dt) {
    for (const k of this.zones) if ((k.t -= dt) <= 0) k.go?.();
    this.zones = this.zones.filter((k) => k.t > 0);
    for (const k of this.bubbles) {
      const p = this.players.get(k.id); k.t -= dt; if (!p) continue;
      if (k.heal) for (const q of this.live) if (dist(q.body, p.body) < k.r) q.hearts = Math.min(this.maxHearts(q), q.hearts + dt / 2);
      if (k.t <= 0 && k.pop) { this.emit('boom', { x: r2(p.body.x), z: r2(p.body.z), r: r2(k.r + 0.8) }); this.blast(p.body, k.r + 0.8, k.pop, p); }
    }
    this.bubbles = this.bubbles.filter((k) => k.t > 0 && this.players.has(k.id));
  }

  // --- what the clients get ---------------------------------------------------------------
  roster() { return this.all.map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, online: p.online, role: p.role, perks: p.perks, max: this.maxHearts(p) })); }
  voteInfo() {
    const v = this.vote;
    if (!v) return null;
    return { id: v.id, kind: v.kind, options: v.options, offers: v.kind === 'perk' ? Object.fromEntries(this.humans.map((p) => [p.id, p.offer])) : undefined, picks: [...v.picks].map(([id, k]) => [id, k instanceof Set ? [...k] : k]), winner: v.done ? v.winner : undefined, done: !!v.done, tie: !!v.tie, bought: v.bought, rare: !!this.rare, twice: v.kind === 'perk' ? Object.fromEntries(this.humans.map((p) => [p.id, p.twice])) : undefined };
  }
  full() {
    const e = this.egg;
    return { t: 'full', phase: this.phase, roster: this.roster(), stage: this.stage, type: this.type, size: this.size, plan: this.plan.map((k) => k.type), supers: this.supers, spare: !!this.spare, foes: this.bosses.map((b) => b.type), record: this.records[this.level] || 0, world: this.world, level: this.level, bird: this.bird, feathers: this.feathers, seeds: this.seeds, powers: e.powers, vote: this.voteInfo(), over: this.over, loot: [...this.loot.values()].map((c) => [c.id, c.x, c.z, c.v, c.keep ? 1 : 0]), luck: this.luck };
  }
  snapshot() {
    const e = this.egg, bs = this.bosses, sum = (k) => bs.reduce((n, b) => n + (b.gone && k === 'hp' ? 0 : b[k]), 0);
    return {
      t: 's', time: r2(this.time), phase: this.phase, left: r2(this.phase === 'vote' ? Math.max(0, this.vote?.t ?? 0) : this.phase === 'intro' ? RULES.INTRO - this.phaseT : 0),
      egg: [e.holder, r2(e.x), r2(e.y), r2(e.z), r2(e.hp), e.max, e.thief ? 't' : e.air ? 'a' : '', this.ep('mirror') ? (e.mirror <= 0 ? 1 : 0) : 0],
      ch: this.chicks.map((c) => [c.kind, r2(c.x), r2(c.y), r2(c.z), r2(c.h), r2(c.size)]),
      seeds: this.seeds, have: Math.floor(this.have), need: this.need, boss: bs.some((b) => !b.gone) ? Math.max(0.01, r2(sum('hp') / sum('max'))) : 0, wind: this.wind ? [r2(this.wind.x), r2(this.wind.z)] : 0, rush: this.windT > 0 ? 1 : 0, nest: this.inNest ? 1 : 0, paused: this.paused ? 1 : 0,
      ps: this.all.map((p) => { const q = p.body; return [p.id, r2(q.x), r2(q.y), r2(q.z), r2(q.h), (q.dead ? 1 : 0) | (q.dashT > 0 ? 2 : 0) | (q.stunT > 0 ? 4 : 0) | (p.safeT > 0 ? 8 : 0) | (q.grounded ? 16 : 0) | (p.ghost ? 32 : 0), p.hearts, p.ghost ? r2(p.reviveT) : 0, p.perks.orbit ? r2(p.orbitA) : 0]; }),
      es: this.enemies.filter((x) => !x.gone && !(x.lane && x.hold)).map((x) => [x.id, x.type, r2(x.x), r2(x.y), r2(x.z), r2(x.h), (x.under ? 1 : 0) | (x.spiky ? 2 : 0) | (x.frozen > 0 ? 4 : 0) | (x.sleep > 0 || x.doze ? 8 : 0) | (x.burn > 0 ? 16 : 0) | (x.stun > 0 || x.tired ? 32 : 0) | (x.hitT > 0 ? 64 : 0) | (x.wind ? 128 : 0), r2(Math.max(0, x.hp / x.max)), x.affix || 0]),
      bs: this.bubbles.map((k) => [k.id, k.r]),
      sp: this.spots.map((s) => [r2(s.x), r2(s.z), s.r, r2(s.k), s.on]),
    };
  }
  selfState(p) {
    const b = p.body, t = this.tuneOf(p);
    return { ack: p.ack, b: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.h, b.grounded ? 1 : 0, b.dashT, b.ch, b.stunT, b.launchT, b.dead ? 1 : 0].map((n) => Math.round(n * 1000) / 1000), tn: [t.SPEED, t.ACCEL, t.DASH_SPEED, t.DASH_CD, t.charges, t.carry ? 1 : 0, t.guard ? 1 : 0, t.wx, t.wz, t.start, t.grace, t.sure ? 1 : 0], cd: r2(p.skillCd), rg: r2(this.rangeOf(p)), hot: this.ep('ember') && this.egg.holder === p.id ? r2(p.heldT / 7) : 0, angry: this.mulOf(p) > 1 ? this.mulOf(p) : 0 };
  }
}
