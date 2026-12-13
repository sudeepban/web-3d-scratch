// The rules of Egg Run. No networking in here, so tests and simulations can drive it directly.
import { ROLES, PERKS, EGG_POWERS, ISLANDS, GIFTS, GOODS, LEVELS, ENEMIES, AFFIXES, UNLOCKS, LAST, HEARTS, EGG_HP, CLEAR_HEAL, isOpen } from '../shared/data.js';
import { B, makeBody, stepBody, groundAt, clampTo, nodeAt, aimThrow, throwTime, offThings } from '../shared/sim.js';
import { buildWorld, spotOn } from '../shared/world.js';
import { makeEnemy, stepEnemy } from './enemies.js';
import { helperThink } from './helpers.js';

export const RULES = { MAX: 8, INTRO: 3, CLEAR: 3, GUARD: 40, PICK: 30, VOTE: 22, MARKET: 35, AWAY: 60, FALL_EGG: 10, REVIVE: 2, SONG: 8, REVIVE_R: 3.2 };
const NAMES = ['Pip', 'Waddles', 'Biscuit', 'Noodle', 'Pickle', 'Mango', 'Tofu'];
const r2 = (n) => Math.round(n * 100) / 100;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const newStats = () => ({ kos: 0, throws: 0, catches: 0, carried: 0, revives: 0, downs: 0, falls: 0, healed: 0, skills: 0 });

export class Run {
  constructor({ random = Math.random, feathers = 0, onFeathers = () => {}, first = '' } = {}) {
    Object.assign(this, { random, feathers, onFeathers, first });
    this.players = new Map(); this.events = []; this.nextId = 1; this.time = 0;
    this.level = 'bird'; this.helpers = null; this.bird = true;
    this.reset('lobby');
  }
  reset(phase) {
    Object.assign(this, { phase, phaseT: 0, stage: 0, type: 'trail', world: { ...buildWorld('spring', 1, this.random), obstacles: [], lobby: true }, enemies: [], seeds: 0, luck: 0, loot: new Map(), zones: [], bubbles: [], pools: [], vote: null, screens: [], boss: null, wind: null, over: null, windT: 0, trail: [], earned: 0, opened: [], slowBoss: 0, hold: 0 });
    this.egg = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hp: EGG_HP, max: EGG_HP, holder: 0, thief: 0, air: false, airT: 0, from: 0, to: 0, safe: { x: 0, z: 0 }, powers: {}, last: null, mirror: 0, hatched: null, bounces: 0, tick: 0, idle: 0 };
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
      hearts: HEARTS, ghost: false, reviveT: 0, safeT: 0, skillCd: 0, perks: {}, stats: newStats(), actBuf: 0, actDir: { x: 0, z: 0 }, skillBuf: 0, angry: false, phoenix: true, heldT: 0, noCatch: 0, hits: new Set(), orbitA: 0, orbitHit: new Map(), elbowT: 0, deadT: 0, ai: {}, owed: 0,
    };
    this.players.set(p.id, p);
    if (this.phase !== 'lobby' && !bot) while (Object.values(p.perks).reduce((a, b) => a + b, 0) < Math.max(0, this.stage - 1)) this.grant(p, this.offer(p)[0]); // late arrivals are not left behind
    p.hearts = this.maxHearts(p);
    if (this.vote?.kind === 'perk' && !this.vote.done) p.offer = this.offer(p, this.rare); // in time to choose a card too
    this.place(p); this.syncHelpers(); this.emit('roster');
    return p;
  }
  roleOk(r) { return Object.hasOwn(ROLES, r) && isOpen('role', r, this.feathers); }
  remove(id) { if (this.egg.holder === id) this.popEgg(); if (this.players.delete(id)) { this.syncHelpers(); this.emit('roster'); } }
  setHelpers(n) { this.helpers = Math.max(0, Math.min(7, n | 0)); this.syncHelpers(); this.emit('roster'); }
  setLevel(v) { if (Object.hasOwn(LEVELS, v)) { this.level = v; for (const p of this.all) p.hearts = this.maxHearts(p); this.emit('roster'); } }
  syncHelpers() {
    if (this.phase !== 'lobby') return;
    const bots = this.all.filter((p) => p.bot), n = this.humans.length, want = Math.min(this.helpers ?? (n === 0 ? 0 : n === 1 ? 2 : n === 2 ? 1 : 0), RULES.MAX - n);
    while (bots.length > want) this.players.delete(bots.pop().id);
    const open = Object.keys(ROLES).filter((r) => this.roleOk(r));
    for (let i = bots.length; i < want; i++) this.add({ name: NAMES.find((x) => !this.all.some((p) => p.name === x)), bot: true, role: open[(i + 1) % open.length] });
  }
  maxHearts(p) { return HEARTS + this.lv.hearts + 2 * (p.perks.heart || 0); }
  /** Next to the egg, or at the start. */
  place(p) {
    const at = this.egg.hatched || this.egg.safe, k = this.all.indexOf(p), w = this.world;
    let s = null;
    for (let j = 0; j < 24 && !s; j++) { // beside it, but not in a tree, on a hop pad or over the edge
      const a = k * 2.4 + j * 0.7, r = 1.8 + (j >> 3) * 0.8, q = { x: at.x + Math.sin(a) * r, z: at.z + Math.cos(a) * r };
      if (groundAt(w, q.x, q.z) && w.platforms.some((o) => dist(o, q) < o.r - 0.6) && w.obstacles.every((o) => dist(o, q) > o.r + 1) && w.pads.every((o) => dist(o, q) > o.r + 0.5)) s = q;
    }
    s ||= clampTo(w, at.x, at.z, 0.8);
    p.body = makeBody(s.x, s.z, this.tuneOf(p).charges); p.safeT = 1.5; p.hits.clear();
  }
  tuneOf(p) {
    const k = p.perks, carry = this.egg.holder === p.id, team = p.teamAura || 0;
    const speed = B.SPEED * (1 + 0.1 * (k.swift || 0) + 0.15 * team) * (this.windT > 0 ? 1.4 : 1) * (carry ? Math.min(0.97, 0.7 + 0.13 * (k.wings || 0)) : 1);
    return {
      SPEED: r2(speed), ACCEL: carry && this.ep('frost') ? 13 : B.ACCEL, DASH_SPEED: r2(B.DASH_SPEED * (1 + 0.25 * (k.reach || 0))), DASH_CD: r2(B.DASH_CD * 0.8 ** (k.quick || 0) * 0.87 ** team),
      charges: 1 + (k.double || 0), carry, guard: this.lv.guard, wx: this.wind ? this.wind.x : 0, wz: this.wind ? this.wind.z : 0,
    };
  }

  // --- stages -----------------------------------------------------------------
  start() {
    if (this.phase !== 'lobby' || !this.players.size) return false;
    const { level, helpers } = this;
    this.reset('intro'); Object.assign(this, { level, helpers });
    this.startedAt = this.time;
    for (const p of this.all) Object.assign(p, { perks: {}, stats: newStats(), ghost: false, angry: false, skillCd: 0, owed: 0, hearts: HEARTS + this.lv.hearts });
    const [n, type] = String(this.first || '1').split(':'), stage = Math.min(LAST, Math.max(1, n | 0));
    for (this.stage = 0; this.stage < stage - 1; this.stage++) { // a later start comes with the powers it would have by then
      this.trail.push('trail'); for (const p of this.all) this.grant(p, this.offer(p)[0]);
      if (this.stage % 2) this.takeEgg(['ember', 'frost', 'thunder', 'mossy'][Math.floor(this.random() * 4)]);
    }
    this.enter(stage === 4 || stage === LAST ? 'boss' : ISLANDS[type] ? type : 'trail');
    return true;
  }
  enter(type) {
    this.stage++; this.type = type; this.trail.push(type);
    this.world = buildWorld(type, this.stage, this.random);
    Object.assign(this, { enemies: [], loot: new Map(), zones: [], bubbles: [], pools: [], boss: null, wind: null, windT: 0, vote: null, hold: 0, waveT: 3, chaseT: this.stage === 1 ? 40 : 14, busy: false, songT: 0, inNest: false, packs: [], champion: 0 });
    const e = this.egg, s = this.world.start;
    Object.assign(e, { x: s.x, y: 0, z: s.z, air: false, holder: 0, thief: 0, safe: { ...s }, idle: 0 });
    for (const p of this.all) { p.ghost = false; p.quit = false; p.phoenix = true; p.heldT = 0; p.hearts = Math.max(p.hearts, Math.ceil(this.maxHearts(p) / 2)); this.place(p); }
    if (type === 'spring' || type === 'market') { this.setPhase('intro'); return; }
    const budget = ([0, 3, 7, 13][this.stage] ?? 2 + this.stage * 4.6) * (0.2 + 0.58 * this.crowd) * this.lv.foes;
    if (type === 'trail' || type === 'danger') {
      const n = this.world.platforms.length;
      for (let i = 1; i < n; i++) this.packs.push({ i, list: this.buy(budget / (n - 1) * (i === n - 1 ? 1.3 : 1)) });
      if (type === 'danger') this.packs[Math.floor(n / 2) - 1].champion = true;
    }
    if (type === 'boss') this.boss = this.spawn(this.stage === LAST ? 'stormclaw' : 'baron', { x: 0, z: -7 });
    this.setPhase('intro');
  }
  /** Picks enemies worth about `budget`. */
  buy(budget) {
    const list = [], open = Object.entries(ENEMIES).filter(([k, e]) => e.from <= this.stage && (this.stage > 1 || k === 'nibbler'));
    let left = budget;
    for (let k = 0; k < 30 && left > 0.4; k++) {
      const [type, e] = open[Math.floor(this.random() ** 0.8 * open.length)];
      if (e.cost > left + 0.6 || list.filter((t) => t === type).length >= 3) continue;
      list.push(type); left -= e.cost;
    }
    if (this.ep('golden') && this.stage >= 2 && this.random() < 0.25) list.push('bandit');
    return list;
  }
  spawn(type, at, affix) {
    const e = makeEnemy(this, type, at, affix);
    this.enemies.push(e); this.emit('spawn', { id: e.id, type, x: r2(at.x), z: r2(at.z), affix });
    return e;
  }
  setPhase(phase) { this.phase = phase; this.phaseT = 0; this.emit('phase', { phase }); }

  step(dt) {
    this.time += dt; this.phaseT += dt;
    for (const p of this.all) if (!p.online && (p.offT += dt) > RULES.AWAY) this.remove(p.id);
    if (this.paused) return; // every phone is asleep: the enemies wait politely
    if (this.phase === 'intro' && this.phaseT >= RULES.INTRO) {
      if (this.type === 'spring') this.next(['gift', 'path']); else if (this.type === 'market') this.next(['market', 'path']); else this.setPhase('play');
    } else if (this.phase === 'play') this.play(dt);
    else if (this.phase === 'clear' && this.phaseT >= RULES.CLEAR) this.next();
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
    this.stepZones(dt); this.stepLoot(dt); this.stepHatchling(dt);
    if (this.phase === 'play') this.stepGoal(dt);
    if (this.phase === 'play') this.checkLost();
  }
  stepGoal(dt) {
    const e = this.egg, w = this.world, cap = 7 + this.crowd * 2.5;
    for (const pack of this.packs) {
      const p = w.platforms[pack.i];
      if (pack.out) continue;
      const close = (r) => [...this.live.map((q) => q.body), e].some((o) => dist(o, p) < p.r + r), doze = (x) => { x.doze = true; x.y = 0; pack.who.push(x); return x; };
      // They nap on their own bit of land, in plain sight, until somebody comes close or hits one.
      if (pack.who && (close(2.5) || pack.who.some((x) => !x.doze))) { pack.out = true; for (const x of pack.who) this.wake(x); if (pack.champion) this.emit('champion', {}); continue; }
      if (pack.who || !close(16)) continue;
      pack.who = [];
      for (const t of pack.list) doze(this.spawn(t, spotOn(w, pack.i, this.random)));
      if (pack.champion) {
        const pool = Object.entries(ENEMIES).filter(([k, d]) => d.from <= this.stage + 1 && k !== 'nibbler').map(([k]) => k), kinds = Object.keys(AFFIXES);
        const n = this.stage >= 6 ? 2 : 1, a = 'giant', b = kinds[1 + Math.floor(this.random() * 3)];
        for (let k = 0; k < n; k++) doze(this.spawn(pool[Math.floor(this.random() * pool.length)], spotOn(w, pack.i, this.random, 0, 0.4), k ? b : a)).champion = true;
        this.champion = n;
      }
    }
    if (this.type === 'trail' || this.type === 'danger') {
      const awake = this.enemies.filter((x) => !x.doze).length;
      if (awake) this.busy = true; else if (this.busy) { this.busy = false; this.chaseT = Math.max(this.chaseT, 7); } // a moment to breathe after a fight
      if ((this.chaseT -= dt) <= 0 && awake < cap) { // dawdling is dangerous
        this.chaseT = (10 - this.stage * 0.35) / this.lv.foes;
        for (const t of this.buy(1 + this.stage * 0.3 + this.crowd * 0.25)) this.spawn(t, this.quietSpot(Math.max(0, nodeAt(w, e.x, e.z) - 1)));
      }
      if (this.type === 'danger' && !w.goalOpen && this.packs.every((p) => !p.champion || p.who) && !this.enemies.some((x) => x.champion)) { w.goalOpen = true; this.emit('open', {}); }
      if (w.goalOpen && !e.thief && !e.air && dist(e, w.goal) < 2) return this.clear();
    } else if (this.type === 'guard') {
      const inNest = !e.thief && !e.air && dist(e, w.goal) < 2.6;
      if (inNest !== this.inNest) { this.inNest = inNest; this.emit('nest', { in: inNest }); }
      if (inNest && (this.hold += dt) >= RULES.GUARD) return this.clear();
      if ((this.waveT -= dt) <= 0 && this.enemies.length < cap + 2) {
        this.waveT = 5.5;
        for (const t of this.buy((1.3 + this.stage * 0.5) * (0.2 + 0.62 * this.crowd) * this.lv.foes)) this.spawn(t, spotOn(w, 1 + Math.floor(this.random() * 3), this.random, 0, 0.7));
      }
    } else if (this.type === 'boss' && this.boss.gone) return this.clear();
  }
  /** On that bit of land, as far from every bird as it goes. */
  quietSpot(i) {
    const room = (s) => Math.min(...this.live.map((p) => dist(p.body, s)), dist(this.egg, s));
    return Array.from({ length: 8 }, () => spotOn(this.world, i, this.random, 0.6, 0.95)).sort((a, b) => room(b) - room(a))[0];
  }
  checkLost() {
    const e = this.egg;
    if (!e.hatched && e.hp <= 0) return this.finish(false, 'egg');
    if (e.hatched && this.all.filter((p) => this.here(p)).every((p) => p.ghost)) return this.finish(false, 'flock');
  }
  clear() {
    const bossy = this.type === 'boss';
    this.earn(1 + (bossy ? 2 : 0));
    for (const e of this.enemies) if (!e.gone) this.dropSeeds(e, 1);
    this.enemies = []; this.zones = []; this.bubbles = []; this.wind = null;
    for (const c of this.loot.values()) if (c.v) this.seeds += c.v; // nobody has to run back for them
    this.loot.clear();
    this.healEgg(CLEAR_HEAL);
    for (const p of this.all) { p.ghost = false; p.hearts = Math.min(this.maxHearts(p), p.hearts + 2); if (p.body.dead) this.place(p); }
    if (this.stage >= LAST) return this.finish(true);
    this.rare = bossy || this.type === 'danger' || this.stage === 1; // the very first power should feel special
    this.screens = [...(this.type === 'trail' ? [] : ['egg']), 'perk', ...(this.stage === 1 ? [] : ['path'])]; // no vote yet: the second island is a trail too
    this.setPhase('clear');
  }
  finish(won, why) {
    this.enemies = []; this.zones = []; this.bubbles = []; this.wind = null;
    if (!this.earned && why !== 'quit') this.earn(1); // nobody goes home with nothing
    const awards = [['kos', 'Egg guard', 'enemy', 'enemies', 'beaten'], ['catches', 'Safe wings', 'catch', 'catches'], ['carried', 'Egg taxi', 'metre', 'metres', 'with the egg'], ['revives', 'Best friend', 'friend', 'friends', 'brought back'], ['throws', 'Pitcher', 'throw', 'throws'], ['skills', 'Show-off', 'skill', 'skills', 'used'], ['falls', 'Frequent flyer', 'fall', 'falls']];
    const given = new Map();
    for (const [k, title, one, many, rest = ''] of awards) {
      const p = this.all.filter((q) => !given.has(q.id) && q.stats[k] >= 1).sort((a, b) => b.stats[k] - a.stats[k])[0];
      const n = p && Math.round(p.stats[k]);
      if (p) given.set(p.id, { title, text: `${n} ${n === 1 ? one : many} ${rest}`.trim() });
    }
    this.over = { won, why, stage: this.stage, type: this.type, time: Math.round(this.time - this.startedAt), earned: this.earned, feathers: this.feathers, opened: this.opened, hatch: won || this.egg.hatched ? this.element() : null, trail: this.trail, birds: this.all.map((p) => ({ id: p.id, name: p.name, color: p.color, kos: p.stats.kos, ...given.get(p.id) })) };
    this.setPhase('over');
  }
  /** Stopping early needs everybody's yes. */
  giveUp(p) {
    if (this.phase === 'lobby' || this.phase === 'over') return;
    p.quit = !p.quit;
    const who = this.voters(), yes = who.filter((q) => q.quit).length;
    this.emit('quit', { n: yes, of: who.length });
    if (yes >= who.length) this.finish(false, 'quit');
  }
  abandon() { this.phaseT = 9; this.phase = 'over'; this.toLobby(); }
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
  offer(p, rare = false) {
    const pool = Object.entries(PERKS).filter(([k, d]) => (p.perks[k] || 0) < d.max && isOpen('perk', k, this.feathers) && (k !== 'magnet' || this.stage > 2)), out = [];
    while (out.length < 3 && out.length < pool.length) {
      const roll = this.random() - this.luck * 0.12, want = rare && !out.length ? (roll < 0.15 ? 2 : 1) : roll < 0.04 ? 2 : roll < (rare ? 0.6 : 0.3) ? 1 : 0;
      const left = pool.filter(([k]) => !out.includes(k)), fit = left.filter(([, d]) => d.rare === want), from = fit.length ? fit : left;
      out.push(from[Math.floor(this.random() * from.length)][0]);
    }
    return out;
  }
  grant(p, k) {
    if (!PERKS[k] || (p.perks[k] || 0) >= PERKS[k].max) return;
    p.perks[k] = (p.perks[k] || 0) + 1;
    if (k === 'heart') p.hearts = (p.hearts || 0) + 2;
  }
  takeEgg(k) {
    const e = this.egg;
    if (!EGG_POWERS[k] || this.ep(k) >= EGG_POWERS[k].max) return;
    e.powers[k] = this.ep(k) + 1;
    if (EGG_POWERS[k].element) e.last = k;
    if (k === 'shell') { e.max += 30; e.hp += 30; }
    this.emit('eggpower', { id: k });
  }
  /** The strongest element decides what hatches; on a tie, the newest. */
  element() {
    const own = Object.keys(this.egg.powers).filter((k) => EGG_POWERS[k].element), top = Math.max(0, ...own.map((k) => this.ep(k)));
    return !own.length ? 'none' : this.ep(this.egg.last) === top ? this.egg.last : own.find((k) => this.ep(k) === top);
  }
  next(screens) {
    if (screens) this.screens = screens;
    const kind = this.screens.shift();
    if (!kind) return this.enter(this.stage + 1 === LAST || this.stage + 1 === 4 ? 'boss' : 'trail');
    const v = { kind, options: [], picks: new Map(), t: RULES.VOTE, done: 0, bought: [] };
    const some = (list, n) => list.map((k) => [this.random(), k]).sort((a, b) => a[0] - b[0]).slice(0, n).map((e) => e[1]);
    if (kind === 'perk') { v.t = RULES.PICK; for (const p of this.all) { p.offer = this.offer(p, this.rare); if (p.bot) { this.grant(p, p.offer[Math.floor(this.random() * 3)]); v.picks.set(p.id, 'bot'); } } }
    if (kind === 'egg') v.options = some(Object.keys(EGG_POWERS).filter((k) => isOpen('egg', k, this.feathers) && this.ep(k) < EGG_POWERS[k].max), 3);
    if (kind === 'gift') v.options = Object.keys(GIFTS);
    if (kind === 'market') { v.t = RULES.MARKET; v.options = some(Object.keys(GOODS), 4); }
    if (kind === 'path') {
      const to = this.stage + 1;
      if (to === 4 || to === LAST) return this.enter('boss');
      const quiet = this.type === 'spring' || this.type === 'market'; // never two quiet islands in a row
      const late = to === 3 || to === LAST - 1, danger = to >= 5 ? ['danger'] : [];
      const shop = !quiet && this.seeds >= 12 ? ['market'] : [];
      v.options = late && !quiet ? ['spring', ...some(['trail', ...danger, 'guard', ...shop], 2)] : some(['trail', 'guard', ...danger, ...shop], 3);
    }
    this.vote = v; this.setPhase('vote');
  }
  voters() { return this.humans.filter((p) => p.online); }
  pick(p, k) {
    const v = this.vote;
    if (this.phase !== 'vote' || !v || v.done) return;
    if (v.kind === 'perk') { if (!v.picks.has(p.id) && p.offer?.includes(k)) { this.grant(p, k); v.picks.set(p.id, k); this.emit('picked', { id: p.id, v: k }); } }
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
    if (k === 'soup') this.healEgg(30);
    if (k === 'cake') for (const p of this.all) p.hearts = this.maxHearts(p);
    if (k === 'book') { this.rare = false; this.screens.unshift('perk'); }
    if (k === 'charm') this.screens.unshift('egg');
    if (k === 'bell') this.luck++;
    this.emit('bought', { v: k });
  }
  stepVote(dt) {
    const v = this.vote, who = this.voters();
    v.t -= dt;
    if (v.done) { if ((v.done -= dt) <= 0) { const w = v.winner; this.vote = null; this.after(v.kind, w); } return; }
    const all = who.length > 0 && who.every((p) => (v.kind === 'market' ? v.picks.get(p.id)?.has('done') : v.picks.has(p.id)));
    if (!all && v.t > 0 && who.length + (this.humans.length ? 1 : 0) > 0) return;
    if (v.kind === 'perk') for (const p of this.all) if (!v.picks.has(p.id)) { const k = p.offer?.[0] || this.offer(p)[0]; this.grant(p, k); v.picks.set(p.id, k); }
    if (v.kind !== 'perk' && v.kind !== 'market') {
      const n = (k) => [...v.picks.values()].filter((x) => x === k).length, top = Math.max(...v.options.map(n)), best = v.options.filter((k) => n(k) === top);
      v.winner = best[Math.floor(this.random() * best.length)]; v.tie = best.length > 1 && top > 0;
    }
    v.done = v.kind === 'perk' ? 0.9 : v.kind === 'market' ? 0.5 : 1.8;
    this.emit('vote', {});
  }
  after(kind, w) {
    if (kind === 'egg') this.takeEgg(w);
    if (kind === 'gift') {
      if (w === 'warm') { this.healEgg(40); for (const p of this.all) p.hearts = this.maxHearts(p); }
      if (w === 'tough') { this.egg.max += 20; this.healEgg(20); }
      if (w === 'train') { this.rare = false; this.screens.unshift('perk'); }
      this.earn(1);
    }
    if (kind === 'market') this.earn(1);
    if (kind === 'path') return this.enter(w);
    this.next();
  }

  // --- birds ----------------------------------------------------------------------
  stepPlayer(p, dt) {
    const b = p.body;
    if (b.dead) { if ((p.deadT -= dt) <= 0) { this.place(p); this.emit('back', { id: p.id }); } return; }
    for (const k of ['safeT', 'noCatch', 'skillCd', 'elbowT']) p[k] = Math.max(0, p[k] - dt);
    if (p.bot) helperThink(this, p, dt); else if (!p.online) p.input = { x: 0, z: 0 };
    p.actBuf = Math.max(0, p.actBuf - dt); p.skillBuf = Math.max(0, p.skillBuf - dt);
    const tune = this.tuneOf(p), holding = tune.carry;
    let input = { x: p.input.x, z: p.input.z, dash: false };
    if (p.actBuf > 0 && b.stunT <= 0) {
      if (holding) { if (b.grounded) { p.actBuf = 0; if (Math.hypot(p.actDir.x, p.actDir.z) > 0.15) b.h = Math.atan2(p.actDir.x, p.actDir.z); this.throwEgg(p); } }
      else if (b.grounded && b.ch >= 0.999 - dt / tune.DASH_CD && b.launchT <= 0 && b.dashT <= 0) input = { ...p.actDir, dash: true };
    }
    for (const h of stepBody(b, input, dt, this.world, holding && this.egg.holder !== p.id ? this.tuneOf(p) : tune)) {
      if (h === 'dash') { p.actBuf = 0; p.hits.clear(); p.hitMul = p.angry ? 3 : 1; p.angry = false; }
      if (h !== 'land') this.emit(h, { id: p.id });
    }
    if (p.skillBuf > 0 && p.skillCd <= 0 && !p.ghost && b.stunT <= 0) { p.skillBuf = 0; this.useSkill(p); }
    if (b.dashT > 0) this.dashHits(p);
    if (!p.ghost) this.passives(p, dt);
    if (b.y < -2.5 && this.egg.holder === p.id) { this.egg.holder = 0; this.lostEgg(); }
    if (b.y < B.KILL_Y) {
      b.dead = true; p.deadT = 0.9; p.stats.falls++;
      this.emit('fall', { id: p.id });
      if (!p.ghost) this.loseHeart(p, 1);
    }
    if (p.ghost) this.stepGhost(p, dt);
  }
  stepGhost(p, dt) {
    const at = this.egg.hatched || this.egg, c = this.ep('cosy');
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
        for (const e of this.enemies) if (this.reachable(e) && dist(e, at) < e.r + 0.45 && this.time > (p.orbitHit.get(e.id) || 0)) { p.orbitHit.set(e.id, this.time + 0.7); this.hit(e, 1, p, { push: 4 }); }
      }
    }
    if (this.egg.holder === p.id) {
      p.heldT += dt; p.stats.carried += Math.hypot(b.vx, b.vz) * dt;
      if (this.ep('ember') && p.heldT > 7) { p.heldT = 5; this.emit('hot', { id: p.id }); if (p.safeT <= 0 && !this.safe(b)) this.loseHeart(p, 1); }
      if (k.juggle && p.elbowT <= 0) { const list = this.enemies.filter((e) => this.reachable(e) && dist(e, b) < e.r + 1.3); if (list.length) { p.elbowT = 0.7; for (const e of list) this.hit(e, 2, p, { from: b, push: 10 }); } }
    } else p.heldT = Math.max(0, p.heldT - dt * 2);
  }
  reachable(e) { return !e.gone && !e.under && e.y < 1.9 && !(e.hopT > 0); }
  dashHits(p) {
    const b = p.body, s = Math.hypot(b.vx, b.vz) || 1, ux = b.vx / s, uz = b.vz / s;
    for (const e of this.enemies) {
      if (!this.reachable(e) || p.hits.has(e.id)) continue;
      const dx = e.x - b.x, dz = e.z - b.z, d = Math.hypot(dx, dz);
      if (d > e.r + B.RADIUS + 0.45 || (dx * ux + dz * uz) < -0.2 * d) continue;
      p.hits.add(e.id);
      if (p.ghost) { e.stun = Math.max(e.stun, 0.9); this.emit('spook', { id: e.id }); if (e.doze) this.wake(e); if (e.carry && (!e.boss || (e.grip -= 1) <= 0)) this.letGo(e, p); if (p.perks.spirit) this.hit(e, 1 + (p.perks.beak || 0), p, { ux, uz, push: 6 }); continue; }
      if (e.spiky && !(e.frozen > 0)) { this.emit('clink', { id: e.id, by: p.id }); this.hurtBird(p, { ux: -ux, uz: -uz, push: 9, src: e }); b.dashT = 0; return; }
      const guard = p.perks.guard && dist(b, this.egg) < 5 ? 2 * p.perks.guard : 0;
      const dmg = (2 + (p.perks.beak || 0) + guard) * p.hitMul, big = e.boss || e.affix === 'giant' || e.type === 'ram';
      this.hit(e, dmg, p, { ux, uz, push: 13, dash: true });
      if (p.perks.chain) for (const q of this.near(this.enemies.filter((x) => x !== e && this.reachable(x)), e, 5.5).slice(0, 2 * p.perks.chain)) { this.emit('zap', { x: r2(e.x), z: r2(e.z), x2: r2(q.x), z2: r2(q.z) }); this.hit(q, Math.max(1, dmg / 2), p, {}); }
      if (big && !e.gone) { b.dashT = 0; b.vx = -ux * 6; b.vz = -uz * 6; this.emit('thud', { id: p.id }); return; }
    }
  }
  useSkill(p) {
    const b = p.body, e = this.egg, r = ROLES[p.role];
    const h = this.players.get(e.holder), stuck = h && h !== p && h.stillT > 3 && !this.inNest; // somebody who fell asleep with it
    if (p.role === 'catcher' && !e.hatched && ((e.holder && !stuck) || dist(e, b) > 16)) { p.skillCd = 0.5; return; }
    p.skillCd = r.cd * 0.75 ** (p.perks.skill || 0); p.stats.skills++;
    this.emit('skill', { id: p.id, role: p.role, x: r2(b.x), z: r2(b.z) });
    const foes = (rad) => this.enemies.filter((x) => this.reachable(x) && dist(x, b) < rad + x.r);
    if (p.role === 'guardian') this.bubbles.push({ id: p.id, t: 4.5, r: 3.6 });
    if (p.role === 'mender') { if (this.time > (this.songT || 0)) { this.songT = this.time + RULES.SONG; this.healEgg(8); p.stats.healed += 8; } for (const q of this.live) if (dist(q.body, b) < 8) q.hearts = Math.min(this.maxHearts(q), q.hearts + 1); }
    if (p.role === 'stomper') for (const x of foes(3.6)) { x.spiky = false; this.hit(x, 4 + (p.perks.beak || 0), p, { from: b, push: 16 }); }
    if (p.role === 'scout') this.windT = 4;
    if (p.role === 'singer') for (const x of foes(6.5)) { x.sleep = x.boss ? 1.2 : 3.5; x.spiky = false; }
    if (p.role === 'catcher' && e.hatched) { e.hatched.t = 0; p.skillCd *= 0.5; } // after hatching it calls the chick to strike now
    else if (p.role === 'catcher') {
      if (h) h.noCatch = 1;
      e.holder = 0;
      if (e.thief) { const t = this.enemies.find((x) => x.id === e.thief); if (t) { this.letGo(t, p); t.stun = 1; } }
      const T = throwTime(dist(e, b));
      Object.assign(e, { thief: 0, air: true, airT: 0, from: 0, to: p.id, T, vy: (B.GRAVITY * T) / 2 + (1 - e.y) / T, bounces: 9 }); p.noCatch = 0;
    }
    if (p.perks.storm) for (const x of this.near(this.enemies.filter((q) => !q.gone && !q.under), b, 12).slice(0, 4)) { this.emit('bolt', { x: r2(x.x), z: r2(x.z) }); this.hit(x, 4, p, { sky: true }); }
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
  hurtBird(p, { ux = 0, uz = 0, push = 8, heavy = true, egg = 0, src = null }) {
    if (p.ghost || p.body.dead || p.safeT > 0) return false;
    if (this.safe(p.body)) { this.emit('blocked', { x: r2(p.body.x), z: r2(p.body.z) }); return false; }
    const holds = this.egg.holder === p.id;
    if (holds && egg) this.hurtEgg(egg);
    if (holds && !heavy) return true;
    if (holds) this.popEgg(ux, uz);
    if (src && p.perks.thorns && !src.gone) this.hit(src, 3 * p.perks.thorns, p, {});
    Object.assign(p.body, { vx: ux * push, vz: uz * push, stunT: B.STUN, dashT: 0 });
    this.emit('ouch', { id: p.id });
    this.loseHeart(p, 1);
    return true;
  }
  /** Everything a blow at (x, z) reaches. */
  strike(x, z, r, o = {}) {
    const at = { x, z }; let egg = false;
    for (const p of this.live) { const d = dist(p.body, at); if (d < r + B.RADIUS * 0.6 && p.body.y < 1.6) egg = (this.egg.holder === p.id) & this.hurtBird(p, { ux: d > 0.1 ? (p.body.x - x) / d : 0, uz: d > 0.1 ? (p.body.z - z) / d : 1, ...o }) || egg; }
    const e = this.egg;
    if (!e.hatched && !e.holder && !e.thief && !e.air && dist(e, at) < r + 0.4) { this.hurtEgg(o.egg || 0); egg = true; }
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
  rangeOf(p) { return 9 * (1 + 0.3 * (p.perks.arm || 0)) * 0.92 ** this.ep('mossy') * (this.ep('homing') ? 1.3 : 1); }
  friendsOf(p) { return this.live.filter((q) => q !== p && q.body.grounded).map((q) => ({ x: q.body.x, z: q.body.z, id: q.id })); }
  throwEgg(p) {
    const e = this.egg, b = p.body, to = aimThrow(this.world, b.x, b.z, b.h, this.rangeOf(p), this.friendsOf(p), !!this.ep('homing'), this.lv.guard);
    const d = Math.hypot(to.x - b.x, to.z - b.z), T = throwTime(d);
    Object.assign(e, { holder: 0, air: true, airT: 0, x: b.x, y: 1.6, z: b.z, from: p.id, to: to.id, T, vx: (to.x - b.x) / T, vz: (to.z - b.z) / T, vy: (B.GRAVITY * T) / 2 - 1.2 / T, bounces: 0 });
    b.h = Math.atan2(to.x - b.x, to.z - b.z); p.noCatch = 0.7; p.stats.throws++;
    this.emit('throw', { id: p.id, to: to.id });
  }
  popEgg(ux = 0, uz = 0) {
    const e = this.egg, p = this.players.get(e.holder), s = offThings(this.world, clampTo(this.world, e.x + ux * 3, e.z + uz * 3, 1));
    if (p) p.noCatch = 0.8;
    Object.assign(e, { holder: 0, thief: 0, air: true, airT: 0, from: 0, to: 0, T: 0.7, vx: (s.x - e.x) / 0.7, vz: (s.z - e.z) / 0.7, y: Math.max(1, e.y), vy: 9, bounces: 9 });
    this.emit('pop', {});
  }
  healEgg(n) { const e = this.egg; e.hp = Math.min(e.max, e.hp + n); this.emit('heal', { n }); }
  hurtEgg(n, raw = false) {
    const e = this.egg;
    if (n <= 0 || e.hatched || this.phase !== 'play') return;
    if (!raw && this.safe(e)) { this.emit('blocked', { x: r2(e.x), z: r2(e.z) }); return; }
    if (!raw && this.ep('mirror') && e.mirror <= 0) { e.mirror = 12 - 4 * this.ep('mirror') + 2; this.emit('mirror', {}); return; }
    const d = n * this.lv.hurt * Math.min(2, 0.3 + 0.2 * this.crowd) * (1 + 0.05 * (this.stage - 1)), was = e.hp / e.max;
    e.hp -= d;
    this.emit('crack', { n: Math.max(1, Math.round(d)), low: was > 0.3 && e.hp / e.max <= 0.3 });
  }
  lostEgg() { // a friendly cloud carries it back to the last solid ground
    const e = this.egg;
    if (!this.ep('bouncy')) this.hurtEgg(RULES.FALL_EGG, true);
    Object.assign(e, { holder: 0, thief: 0, air: true, airT: 0, from: 0, to: 0, x: e.safe.x, z: e.safe.z, y: 7, vx: 0, vz: 0, vy: 0, T: 0, bounces: 9 });
    this.emit('cloud', { x: r2(e.x), z: r2(e.z) });
  }
  stepEgg(dt) {
    const e = this.egg, w = this.world;
    if (e.hatched) return;
    e.mirror = Math.max(0, e.mirror - dt);
    if (this.ep('mossy')) e.hp = Math.min(e.max, e.hp + dt * 0.35 * this.ep('mossy'));
    const p = this.players.get(e.holder), thief = e.thief && this.enemies.find((x) => x.id === e.thief && !x.gone);
    if (e.thief && !thief) this.popEgg();
    if (e.holder && (!p || p.ghost)) this.popEgg();
    if (p && !p.ghost) {
      if (!p.online && !p.bot && p.offT > 1.5) return this.popEgg();
      Object.assign(e, { x: p.body.x, y: p.body.y + 1.5, z: p.body.z, idle: 0 });
      if (p.body.grounded && w.platforms.some((k) => dist(k, e) < k.r - 0.8)) e.safe = { x: e.x, z: e.z };
    } else if (thief) Object.assign(e, { x: thief.x, y: thief.y + thief.r * 1.4 + 0.4, z: thief.z });
    else if (e.air) {
      e.airT += dt;
      const q = this.players.get(e.to), left = (e.T || 0) - e.airT;
      if (q && !q.ghost && left > 0.05) { e.vx = (q.body.x - e.x) / left; e.vz = (q.body.z - e.z) / left; } // a throw to a friend finds its friend
      e.vy -= B.GRAVITY * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      if (e.y <= 0 && e.y > -1.5 && groundAt(w, e.x, e.z, 0.1)) this.landEgg(); else if (e.y < -7) this.lostEgg();
    } else e.idle += dt;
    if (!e.holder && !e.thief) for (const c of this.live.sort((a, b) => dist(a.body, e) - dist(b.body, e))) {
      const b = c.body, quick = c.id === e.to ? 1.7 : 1.25;
      if (e.holder) break;
      if (c.noCatch > 0 || b.stunT > 0 || b.dashT > 0 || b.launchT > 0 || dist(b, e) > quick || e.y > 2.3 || e.y < -0.6 || (e.air && e.airT < 0.22)) continue;
      const flew = e.air && e.from && e.from !== c.id;
      Object.assign(e, { holder: c.id, air: false, to: 0 }); c.heldT = 0;
      this.emit('catch', { id: c.id, from: flew ? e.from : 0 });
      if (flew) this.caught(c);
      break;
    }
    if (p && !p.ghost && p.stillT > 3 && !this.inNest) { // gently take it from somebody who stopped playing
      const c = this.live.find((q) => q !== p && q.noCatch <= 0 && q.stillT < 1 && q.body.grounded && q.body.dashT <= 0 && dist(q.body, p.body) < 1.5);
      if (c) { Object.assign(e, { holder: c.id, to: 0 }); c.heldT = 0; p.noCatch = 2; this.emit('catch', { id: c.id, from: 0 }); }
    }
    this.eggAura(dt);
  }
  caught(c) {
    c.stats.catches++;
    if (c.perks.hands) { this.healEgg(2 * c.perks.hands); c.hearts = Math.min(this.maxHearts(c), c.hearts + 0.5 * c.perks.hands); }
    if (this.ep('thunder')) for (const x of this.near(this.enemies.filter((q) => !q.gone && !q.under), this.egg, 9).slice(0, 3)) { this.emit('bolt', { x: r2(x.x), z: r2(x.z) }); this.hit(x, 1 + this.ep('thunder'), c, { sky: true }); }
  }
  landEgg() {
    const e = this.egg, p = this.players.get(e.from), bump = (r, n) => { for (const x of this.enemies) if (this.reachable(x) && dist(x, e) < r + x.r) this.hit(x, n, p, { from: e, push: 10 }); };
    if (p?.perks.arm && e.bounces === 0) { bump(2.4, 3 * p.perks.arm); this.emit('boom', { x: r2(e.x), z: r2(e.z), r: 2.4 }); }
    const n = this.ep('bouncy');
    if (n && e.bounces < 2) {
      e.bounces++; bump(2.2, 1 + n); this.emit('boing', { x: r2(e.x), z: r2(e.z) });
      const s = clampTo(this.world, e.x + e.vx * 0.3, e.z + e.vz * 0.3, 0.8);
      Object.assign(e, { y: 0.01, vy: 8, vx: (s.x - e.x) / 0.53, vz: (s.z - e.z) / 0.53, to: 0 });
      return;
    }
    Object.assign(e, offThings(this.world, e), { y: 0, vx: 0, vy: 0, vz: 0, air: false, to: 0, idle: 0 });
    if (this.world.platforms.some((k) => dist(k, e) < k.r - 0.5)) e.safe = { x: e.x, z: e.z };
    this.emit('land', {});
  }
  eggAura(dt) {
    const e = this.egg, hot = this.ep('ember'), cold = this.ep('frost');
    if (!hot && !cold) return;
    const pulse = (e.tick += dt) >= 0.5;
    if (pulse) e.tick = 0;
    for (const x of this.enemies) if (!x.gone && !x.under && dist(x, e) < 3 + 0.5 * (hot + cold) + x.r) { if (cold) x.slow = 0.25 + 0.15 * cold; if (hot && pulse) this.hit(x, 0.5 * hot, null, { quiet: true }); }
  }
  hatch() {
    const e = this.egg, kind = this.element(), p = this.players.get(e.holder);
    if (e.thief) { const t = this.enemies.find((x) => x.id === e.thief); if (t) t.carry = false; }
    const s = p ? p.body : groundAt(this.world, e.x, e.z) ? e : e.safe;
    e.hatched = { kind, x: s.x, y: 0, z: s.z, h: 0, t: 2.5, heal: 4 };
    Object.assign(e, { holder: 0, thief: 0, air: false });
    this.emit('hatch', { kind, x: r2(s.x), z: r2(s.z) });
  }
  stepHatchling(dt) {
    const h = this.egg.hatched;
    if (!h || !this.boss || this.boss.gone) return;
    const lead = this.near(this.live.map((p) => p.body), this.boss, 99)[0] || this.boss, d = dist(h, lead), lvl = Math.max(1, this.ep(h.kind));
    if (d > 2.5) { const s = clampTo(this.world, h.x + ((lead.x - h.x) / d) * 6 * dt, h.z + ((lead.z - h.z) / d) * 6 * dt, 0.5); h.h = Math.atan2(lead.x - h.x, lead.z - h.z); h.x = s.x; h.z = s.z; }
    if ((h.heal -= dt) <= 0) { h.heal = h.kind === 'mossy' ? 4 : h.kind === 'golden' ? 6 : 1e9; if (h.kind === 'mossy') { for (const p of this.live) p.hearts = Math.min(this.maxHearts(p), p.hearts + 1); this.emit('bloom', {}); } else if (h.kind === 'golden') this.dropLoot(h.x, h.z, 0); }
    if ((h.t -= dt) > 0) return;
    const foes = this.near(this.enemies.filter((x) => !x.gone && !x.under), h, 14), hits = { thunder: 4, ember: 3, bouncy: 3, frost: 2 }[h.kind] || 1;
    if (!foes.length) return;
    h.t = 1.7; h.h = Math.atan2(foes[0].x - h.x, foes[0].z - h.z);
    this.emit('peck', { kind: h.kind, x: r2(foes[0].x), z: r2(foes[0].z) });
    for (const x of foes.slice(0, hits)) { this.hit(x, { none: 4, ember: 2, frost: 2, thunder: 2, bouncy: 2.5, golden: 2.5, mossy: 2.5 }[h.kind] + lvl, null, { sky: true }); if (h.kind === 'frost' && !x.boss) x.frozen = 1.5; }
    if (h.kind === 'frost') this.slowBoss = 2;
  }

  // --- enemies ------------------------------------------------------------------------
  hit(e, dmg, p, { ux, uz, from, push = 0, dash = false, quiet = false, sky = false } = {}) {
    if (e.gone || (e.y > 2.2 && !sky && !quiet) || (e.boss && e.shield)) return;
    if (e.affix === 'armoured') { dmg = Math.max(0.5, dmg - 1); push = 0; }
    if (e.doze) this.wake(e);
    if (e.frozen > 0) dmg *= 2;
    e.hp -= dmg; e.hitT = 0.15;
    if (from) { const d = dist(e, from) || 1; ux = (e.x - from.x) / d; uz = (e.z - from.z) / d; }
    if (push && ux !== undefined && !e.boss) { const k = (push / Math.sqrt(e.r * 1.6)) * (e.affix === 'giant' ? 0.3 : 1); e.kx = ux * k; e.kz = uz * k; e.kT = 0.4; e.stun = Math.max(e.stun, 0.35); e.by = p?.id || 0; }
    if (e.carry && !quiet) { if (e.boss) { if ((e.grip -= dmg) <= 0) this.letGo(e, p); } else this.letGo(e, p); }
    if (dash && p && !e.boss) { if (p.perks.frost) e.frozen = Math.max(e.frozen, 0.8 + 0.6 * p.perks.frost); }
    if (dash && p?.perks.fire) { e.burn = 3; e.burnBy = p.id; e.burnD = p.perks.fire; }
    if (!quiet) this.emit('hit', { id: e.id, by: p?.id || 0, n: Math.round(dmg * 10) / 10, dash: dash ? 1 : 0 });
    if (e.boss && e.type === 'stormclaw' && !this.egg.hatched && e.hp <= e.max / 2) { e.hp = e.max / 2; this.hatch(); e.shield = 2.6; }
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
    if (p) { p.stats.kos++; if (p.perks.berry && this.random() < 0.14 * p.perks.berry) this.dropLoot(e.x, e.z, 0); }
    this.emit('ko', { id: e.id, type: e.type, by: p?.id || 0, edge, x: r2(e.x), z: r2(e.z) });
    if (!edge) this.dropSeeds(e);
    else this.seeds += this.worth(e);
    if (this.random() < 0.035 * (this.level === 'chick' ? 2 : 1)) this.dropLoot(...Object.values(clampTo(this.world, e.x, e.z, 0.8)).slice(0, 2), 0);
    if (e.affix === 'splitting') for (let i = 0; i < 3; i++) { const s = clampTo(this.world, e.x + Math.sin(i * 2.1) * 1.5, e.z + Math.cos(i * 2.1) * 1.5, 0.5); this.spawn('nibbler', s); }
    if (e.boss) { for (const x of this.enemies) if (!x.gone) { x.gone = true; this.emit('ko', { id: x.id, type: x.type, by: 0, x: r2(x.x), z: r2(x.z) }); } }
  }
  worth(e) { return (e.boss ? 25 : ENEMIES[e.type].cost * (e.affix ? 3 : 1)) * (1 + this.ep('golden')); }
  dropSeeds(e, min = 0) {
    const n = this.worth(e), v = n > 8 ? 3 : 1;
    for (let left = Math.max(min, n), k = 0; left > 0 && k < 14; left -= v, k++) this.dropLoot(e.x + (this.random() - 0.5) * 2.4, e.z + (this.random() - 0.5) * 2.4, v);
  }
  /** v = 0 is a berry. */
  dropLoot(x, z, v) { const s = clampTo(this.world, x, z, 0.5), c = { id: this.nextId++, x: r2(s.x), z: r2(s.z), v, t: 0 }; this.loot.set(c.id, c); this.emit('c+', { c: [c.id, c.x, c.z, v] }); }
  stepLoot(dt) {
    for (const c of this.loot.values()) {
      if ((c.t += dt) < 0.35) continue;
      const p = this.live.filter((q) => (c.v || q.hearts < this.maxHearts(q)) && dist(q.body, c) < 1.4 + 2.6 * (q.perks.magnet || 0)).sort((a, b) => dist(a.body, c) - dist(b.body, c))[0];
      if (!p) { if (c.t > 25) { this.loot.delete(c.id); this.emit('c-', { c: c.id, id: 0, v: 0 }); } continue; }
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
    for (const k of this.bubbles) k.t -= dt;
    this.bubbles = this.bubbles.filter((k) => k.t > 0 && this.players.has(k.id));
  }

  // --- what the clients get ---------------------------------------------------------------
  roster() { return this.all.map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, online: p.online, role: p.role, perks: p.perks, max: this.maxHearts(p) })); }
  voteInfo() {
    const v = this.vote;
    if (!v) return null;
    return { kind: v.kind, options: v.options, offers: v.kind === 'perk' ? Object.fromEntries(this.humans.map((p) => [p.id, p.offer])) : undefined, picks: [...v.picks].map(([id, k]) => [id, k instanceof Set ? [...k] : k]), winner: v.done ? v.winner : undefined, done: !!v.done, tie: !!v.tie, bought: v.bought, rare: !!this.rare };
  }
  full() {
    const e = this.egg;
    return { t: 'full', phase: this.phase, roster: this.roster(), stage: this.stage, type: this.type, trail: this.trail, world: this.world, level: this.level, bird: this.bird, feathers: this.feathers, seeds: this.seeds, powers: e.powers, hatched: e.hatched?.kind || null, vote: this.voteInfo(), over: this.over, loot: [...this.loot.values()].map((c) => [c.id, c.x, c.z, c.v]), luck: this.luck };
  }
  snapshot() {
    const e = this.egg, h = e.hatched, b = this.boss;
    return {
      t: 's', time: r2(this.time), phase: this.phase, left: r2(this.phase === 'vote' ? Math.max(0, this.vote?.t ?? 0) : this.phase === 'intro' ? RULES.INTRO - this.phaseT : 0),
      egg: h ? [0, r2(h.x), 0, r2(h.z), 1, 1, 'h', r2(h.h)] : [e.holder, r2(e.x), r2(e.y), r2(e.z), r2(e.hp), e.max, e.thief ? 't' : e.air ? 'a' : '', this.ep('mirror') ? (e.mirror <= 0 ? 1 : 0) : 0],
      seeds: this.seeds, prog: this.type === 'guard' ? r2(this.hold / RULES.GUARD) : this.world.goalOpen ? 1 : 0, boss: b && !b.gone ? r2(b.hp / b.max) : 0, wind: this.wind ? [r2(this.wind.x), r2(this.wind.z)] : 0, rush: this.windT > 0 ? 1 : 0, nest: this.inNest ? 1 : 0, paused: this.paused ? 1 : 0,
      ps: this.all.map((p) => { const q = p.body; return [p.id, r2(q.x), r2(q.y), r2(q.z), r2(q.h), (q.dead ? 1 : 0) | (q.dashT > 0 ? 2 : 0) | (q.stunT > 0 ? 4 : 0) | (p.safeT > 0 ? 8 : 0) | (q.grounded ? 16 : 0) | (p.ghost ? 32 : 0), p.hearts, p.ghost ? r2(p.reviveT) : 0, p.perks.orbit ? r2(p.orbitA) : 0]; }),
      es: this.enemies.filter((x) => !x.gone).map((x) => [x.id, x.type, r2(x.x), r2(x.y), r2(x.z), r2(x.h), (x.under ? 1 : 0) | (x.spiky ? 2 : 0) | (x.frozen > 0 ? 4 : 0) | (x.sleep > 0 || x.doze ? 8 : 0) | (x.burn > 0 ? 16 : 0) | (x.stun > 0 || x.tired ? 32 : 0) | (x.hitT > 0 ? 64 : 0) | (x.wind ? 128 : 0), r2(Math.max(0, x.hp / x.max)), x.affix || 0]),
      bs: this.bubbles.map((k) => [k.id, k.r]),
    };
  }
  selfState(p) {
    const b = p.body, t = this.tuneOf(p);
    return { ack: p.ack, b: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.h, b.grounded ? 1 : 0, b.dashT, b.ch, b.stunT, b.launchT, b.dead ? 1 : 0].map((n) => Math.round(n * 1000) / 1000), tn: [t.SPEED, t.ACCEL, t.DASH_SPEED, t.DASH_CD, t.charges, t.carry ? 1 : 0, t.guard ? 1 : 0, t.wx, t.wz], cd: r2(p.skillCd), rg: r2(this.rangeOf(p)), hot: this.ep('ember') && this.egg.holder === p.id ? r2(p.heldT / 7) : 0, angry: p.angry ? 1 : 0 };
  }
}
