// Authoritative game rules. No networking in here, so tests can drive it directly.
import { buildArena } from '../shared/arena.js';
import { C, makeBody, stepBody, platformAt } from '../shared/sim.js';
import { TWISTS } from '../shared/twists.js';
import { NORMAL, applySettings, tuneFor } from '../shared/settings.js';
import { botThink } from './bots.js';

export const RULES = {
  MAX: 8, COUNTDOWN: 3.5, ROUND: 120, FRENZY: 20,
  GEYSER_WARN: 2.5, SAFE: 1.1, SAFE_LOW: 2.8, SAFE_SPAWN: 1.5, HIT_RANGE: 1.5, // SAFE_LOW protects the bottom half from being picked on
  CROWN_EXTRA: 5 / 3, HIT_CAP: 30, FALL_LOSS: 0.5, // the crown drops 5/3 of what others drop (50% against the normal 30%)
  CROWN_MIN: 5, CROWN_LEAD: 2, LUCKY_AFTER: 20, ISLET_REFILL: 20, NIGHT: 3, // trophies needed to win the night
  RESULTS_MIN: 3.5, SETUP_AT: 6, SETUP: 20, MAX_CRYSTALS: 450, // the Leader gets 20 s to change the rules
  AWAY_PLAY: 30, AWAY_IDLE: 180, // seconds before an absent player is removed
};
const BOT_NAMES = ['Pip', 'Waddles', 'Biscuit', 'Noodle', 'Pickle', 'Mango', 'Tofu'];
const AUTO_BOTS = [3, 3, 3, 2, 1, 1, 0, 0, 0]; // by number of people, until somebody picks a number
const newStats = () => ({ knocks: 0, falls: 0, got: 0, gold: 0, hops: 0, hurt: 0, revenge: 0, crownT: 0, by: new Map() });
/** Splits points into crystals: small ones where possible, bigger ones rather than a huge heap. */
export function split(points, pieces = 10) {
  const out = [], size = [5, 10, 25].find((d) => points / d <= pieces) || 25;
  for (const d of [25, 10, 5, 3, 1]) while (d <= size && points >= d) { out.push(d); points -= d; }
  return out;
}
const r2 = (n) => Math.round(n * 100) / 100;

export class Game {
  constructor({ round = RULES.ROUND, countdown = RULES.COUNTDOWN, random = Math.random } = {}) {
    Object.assign(this, { round, countdown, random });
    this.players = new Map();
    this.crystals = new Map();
    this.events = [];
    this.time = 0; this.phase = 'lobby'; this.phaseT = 0;
    this.nextId = 1; this.nextCrystal = 1;
    this.botTarget = null; this.botLevel = 'normal'; this.crown = 0; this.lucky = 0; this.results = null;
    this.roundNo = 0; this.twist = null; this.twistBag = []; this.champions = []; this.cdLen = countdown;
    this.leader = 0; this.setup = 'done'; this.setupT = 0; // the Leader's turn: wait -> open -> done
    this.settings = { ...NORMAL, bird: true };
    this.applyRules();
    this.syncBots();
  }
  emit(k, data = {}) { this.events.push({ k, ...data }); }
  get humans() { return [...this.players.values()].filter((p) => !p.bot); }
  get timeLeft() { return this.phase === 'play' ? Math.max(0, this.round - this.phaseT) : this.round; }
  get tune() { return tuneFor(this.twist, this.cfg); }
  /** Settings chosen between rounds only take effect here, so nothing changes under anybody's feet. */
  applyRules() { this.cfg = { ...this.settings }; this.arena = buildArena(this.cfg); }
  change(wish) { this.settings = applySettings(this.settings, wish); this.emit('rules', { s: this.settings }); }
  openSetup() { if (this.phase === 'results' && this.setup === 'wait') { this.setup = 'open'; this.setupT = RULES.SETUP; this.emit('setup', { id: this.leader }); this.emit('sync'); } }
  closeSetup() { if (this.setup !== 'done') { this.setup = 'done'; this.emit('sync'); } }
  stepSetup(dt) {
    if (this.setup === 'done') return;
    const p = this.players.get(this.leader);
    if (!p || p.offT > 5) this.closeSetup(); // gone: don't keep the others waiting
    else if (this.setup === 'wait') { if (this.phaseT >= RULES.SETUP_AT) this.openSetup(); }
    else if ((this.setupT -= dt) <= 0) this.closeSetup();
  }
  get frenzy() { return this.phase === 'play' && this.timeLeft <= RULES.FRENZY; }

  // --- roster -------------------------------------------------------------
  freeColor(want) {
    const used = new Set([...this.players.values()].map((p) => p.color));
    if (Number.isInteger(want) && want >= 0 && want < RULES.MAX && !used.has(want)) return want;
    for (let i = 0; i < RULES.MAX; i++) if (!used.has(i)) return i;
    return 0;
  }
  add({ name, color, bot = false }) {
    if (this.players.size >= RULES.MAX) {
      // Make room: a bot first, otherwise whoever has been gone longest.
      const spare = !bot && ([...this.players.values()].find((p) => p.bot) || this.humans.filter((p) => !p.online && p.offT > 10).sort((a, b) => b.offT - a.offT)[0]);
      if (!spare) return null;
      this.remove(spare.id, false);
    }
    if (!bot) { // a person's colour pick beats a bot's
      const clash = [...this.players.values()].find((p) => p.bot && p.color === color);
      if (clash) { clash.color = -1; clash.color = this.freeColor([...Array(8).keys()].find((c) => c !== color && ![...this.players.values()].some((p) => p.color === c))); }
    }
    const p = {
      id: this.nextId++, name, color: this.freeColor(color), bot, body: makeBody(),
      input: { x: 0, z: 0, dash: false }, ack: 0, score: 0, wins: 0, online: true, offT: 0,
      deadT: 0, safeT: 0, lastHitBy: 0, lastHitAt: -99, ai: {}, stats: newStats(), grudge: 0, combo: 0, comboAt: -99,
    };
    this.players.set(p.id, p);
    this.spawn(p);
    this.syncBots();
    this.emit('roster');
    return p;
  }
  remove(id, sync = true) {
    if (!this.players.delete(id)) return;
    if (this.crown === id) this.crown = 0;
    if (this.leader === id) this.leader = 0;
    if (sync) this.syncBots();
    this.emit('roster');
  }
  setLevel(v) { this.botLevel = v === 'easy' ? 'easy' : 'normal'; this.emit('roster'); }
  recolor(p, want) {
    if (!Number.isInteger(want) || want === p.color) return;
    const bot = [...this.players.values()].find((q) => q.bot && q.color === want);
    if (bot) { bot.color = p.color; p.color = want; } else { const old = p.color; p.color = -1; p.color = this.freeColor(want) === want ? want : old; }
  }
  setBots(n) { this.botTarget = Math.max(0, Math.min(RULES.MAX - 1, n | 0)); this.syncBots(); this.emit('roster'); }
  syncBots() {
    const bots = [...this.players.values()].filter((p) => p.bot);
    const want = Math.min(this.botTarget ?? AUTO_BOTS[this.humans.length], RULES.MAX - this.humans.length);
    while (bots.length > want) this.players.delete(bots.pop().id);
    for (let n = bots.length; n < want; n++) {
      const used = new Set([...this.players.values()].map((p) => p.name));
      const id = this.nextId++;
      const p = {
        id, name: BOT_NAMES.find((b) => !used.has(b)) || `Bot ${id}`, color: this.freeColor(), bot: true, body: makeBody(),
        input: { x: 0, z: 0, dash: false }, ack: 0, score: 0, wins: 0, online: true, offT: 0,
        deadT: 0, safeT: 0, lastHitBy: 0, lastHitAt: -99, ai: {}, stats: newStats(), grudge: 0, combo: 0, comboAt: -99,
      };
      this.players.set(id, p);
      this.spawn(p);
    }
  }
  spawn(p) {
    // The candidate spot that is furthest from everybody else.
    let best = null;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2, x = Math.cos(a) * 4, z = Math.sin(a) * 4;
      let d = 99;
      for (const q of this.players.values()) if (q !== p && !q.body.dead) d = Math.min(d, Math.hypot(q.body.x - x, q.body.z - z));
      if (!best || d > best.d) best = { x, z, d };
    }
    p.body = makeBody(best.x, best.z);
    p.body.h = Math.atan2(best.x, best.z);
    p.safeT = RULES.SAFE_SPAWN; p.deadT = 0;
  }

  // --- phases -------------------------------------------------------------
  start() {
    if (this.phase === 'countdown' || this.phase === 'play') return false;
    if (this.phase === 'results' && (this.phaseT < RULES.RESULTS_MIN || this.setup !== 'done')) return false;
    if (!this.players.size) return false;
    if (this.champions.length) { for (const p of this.players.values()) p.wins = 0; this.roundNo = 0; this.champions = []; } // a new night
    this.roundNo++;
    this.applyRules();
    this.pickTwist();
    this.cdLen = this.countdown + (this.twist && this.countdown > 1 ? 1.5 : 0); // time to read the surprise
    this.setPhase('countdown');
    this.crystals.clear(); this.crown = this.lucky = 0; this.luckyT = 0; this.results = null;
    for (const p of this.players.values()) {
      p.score = 0; p.stats = newStats(); p.grudge = 0; p.combo = 0; p.comboAt = -99; p.lastHitAt = -99; p.input = { x: 0, z: 0, dash: false };
      p.body.x = p.body.z = 999; // so spawn spacing only counts players already placed
    }
    for (const p of this.players.values()) this.spawn(p);
    this.nextGeyser = this.geyserEvery * 0.6; this.geyserWarned = false;
    this.isletT = this.arena.platforms.slice(1).map(() => 0); this.trickleT = 0; this.wasFrenzy = false;
    for (let i = Math.max(2, Math.round(14 * this.cfg.crystals)); i > 0; i--) this.spawnOnMain();
    this.emit('sync');
    return true;
  }
  get geyserEvery() { return this.cfg.ventEvery / (this.twist === 'eruption' ? 2 : 1); }
  get warnTime() { return Math.min(RULES.GEYSER_WARN, this.geyserEvery * 0.6); }
  /** The Leader's pick, or at random: the first round is plain so newcomers learn the rules, then every twist once before any repeats. */
  pickTwist() {
    const pick = this.cfg.surprise;
    if (pick !== 'random') { this.twist = TWISTS[pick] ? pick : null; return; }
    if (this.roundNo === 1) { this.twist = null; return; }
    if (!this.twistBag.length) {
      this.twistBag = Object.keys(TWISTS).map((k) => [this.random(), k]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
      if (this.twistBag.at(-1) === this.twist) this.twistBag.reverse();
    }
    this.twist = this.twistBag.pop();
    if (this.twist === 'isles' && !this.cfg.islands) this.pickTwist();
  }
  toLobby() {
    if (this.phase !== 'results' || this.setup !== 'done') return;
    this.applyRules(); this.setPhase('lobby'); this.crystals.clear(); this.emit('sync');
  }
  setPhase(phase) { this.phase = phase; this.phaseT = 0; this.emit('phase', { phase }); }
  finish() {
    const ranked = [...this.players.values()].sort((a, b) => b.score - a.score);
    const top = ranked[0]?.score ?? 0;
    // Trophies are a family affair: with two or more people, the best-placed person gets one even if a bot came first.
    const people = ranked.filter((p) => !p.bot), bestHuman = people[0]?.score ?? 0;
    const trophy = people.filter((p) => p.score > 0 && p.score === bestHuman && (people.length > 1 || p.score === top)).map((p) => p.id);
    for (const p of people) if (trophy.includes(p.id)) p.wins++;
    this.champions = people.filter((p) => p.wins >= RULES.NIGHT && trophy.includes(p.id)).map((p) => p.id);
    this.crown = top > 0 ? ranked[0].id : 0; this.lucky = 0;
    // The round's best person becomes the Leader; on a tie, whoever already was one keeps it.
    const best = people.filter((p) => p.score > 0 && p.score === bestHuman);
    if (best.length && !best.some((p) => p.id === this.leader)) this.leader = best[0].id;
    if (!this.players.has(this.leader)) this.leader = people[0]?.id || 0;
    this.setup = this.leader ? 'wait' : 'done';
    const awards = this.awards(ranked);
    this.results = ranked.map((p) => {
      const [foe, n] = [...p.stats.by].sort((a, b) => b[1] - a[1])[0] || [0, 0];
      return {
        id: p.id, name: p.name, color: p.color, bot: p.bot, score: p.score, wins: p.wins, rank: ranked.findIndex((q) => q.score === p.score) + 1,
        knocks: p.stats.knocks, falls: p.stats.falls, award: awards.get(p.id), trophy: trophy.includes(p.id),
        nemesis: n > 1 && this.players.has(foe) ? { name: this.players.get(foe).name, n } : null,
      };
    });
    this.setPhase('results');
  }

  /** Everybody gets a different award; the most impressive ones are handed out first. */
  awards(ranked) {
    const out = new Map();
    for (const [k, title, min] of [['knocks', 'Biggest bruiser', 3], ['crownT', 'Crown keeper', 15], ['revenge', 'Sweet revenge', 2], ['gold', 'Gold digger', 2], ['falls', 'Frequent flyer', 2], ['hops', 'Bounciest bird', 4], ['hurt', 'Crash-test bird', 4], ['got', 'Crystal magnet', 10]]) {
      const p = ranked.filter((q) => !out.has(q.id) && q.stats[k] >= min).sort((a, b) => b.stats[k] - a.stats[k])[0];
      if (p) out.set(p.id, title);
    }
    for (const p of ranked) if (!out.has(p.id)) out.set(p.id, p.stats.knocks ? 'Good sport' : 'Peace keeper');
    return out;
  }

  // --- crystals -----------------------------------------------------------
  addCrystal(x, z, v, { from, raw = false, not = 0 } = {}) {
    if (this.crystals.size >= RULES.MAX_CRYSTALS) { // extreme settings: the oldest makes room
      const old = [...this.crystals.values()].find((c) => !c.raw) || this.crystals.values().next().value;
      this.crystals.delete(old.id); this.emit('c-', { c: old.id, id: 0, v: 0 });
    }
    const c = { id: this.nextCrystal++, x: r2(x), z: r2(z), v, raw, readyAt: this.time + (from ? 0.45 : 0), not, notUntil: this.time + 0.9 };
    this.crystals.set(c.id, c);
    this.emit('c+', { c: [c.id, c.x, c.z, c.v], from });
    return c;
  }
  openSpot(p, pad = 0.9) {
    for (let i = 0; i < 30; i++) {
      const a = this.random() * Math.PI * 2, r = Math.sqrt(this.random()) * (p.r - pad), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if ([...this.arena.obstacles, ...this.arena.pads].every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.7)) return { x, z };
    }
    return { x: p.x, z: p.z };
  }
  spawnOnMain(opts) {
    const s = this.openSpot(this.arena.platforms[0]), lump = this.twist === 'gold' ? this.random() : 1;
    return this.addCrystal(s.x, s.z, lump < 0.12 ? 5 : lump < 0.4 ? 3 : 1, opts);
  }
  /** Scatter `points` worth of dropped crystals; on the ground around (x,z) or raining on the main island. */
  scatter(points, x, z, not, rain) {
    let left = points;
    while (left > 0) {
      const v = left >= 150 ? 25 : left >= 50 ? 10 : left >= 15 ? 5 : left >= 8 ? 3 : 1;
      left -= v;
      let spot = null;
      for (let i = 0; i < 12 && !rain && !spot; i++) {
        const a = this.random() * Math.PI * 2, r = 1.8 + this.random() * 2.2, sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
        if (platformAt(this.arena, sx, sz, -0.5) && this.arena.obstacles.every((o) => Math.hypot(o.x - sx, o.z - sz) > o.r + 0.5)) spot = { x: sx, z: sz };
      }
      spot ||= this.openSpot(this.arena.platforms[0]);
      this.addCrystal(spot.x, spot.z, v, { from: rain ? [r2(spot.x), 9, r2(spot.z)] : [r2(x), 1, r2(z)], raw: true, not });
    }
  }

  // --- tick ---------------------------------------------------------------
  step(dt) {
    this.time += dt; this.phaseT += dt;
    for (const p of [...this.players.values()]) {
      if (!p.online && (p.offT += dt) > (this.phase === 'play' ? RULES.AWAY_PLAY : RULES.AWAY_IDLE)) this.remove(p.id);
    }
    if (this.phase === 'countdown' && this.phaseT >= this.cdLen) this.setPhase('play');
    if (this.phase === 'results') this.stepSetup(dt);
    if (this.phase !== 'play') return;

    for (const p of this.players.values()) this.stepPlayer(p, dt);
    this.collide();
    this.pickups();
    this.updateCrown(dt);
    this.updateLucky(dt);
    this.spawnLoop(dt);
    if (this.frenzy && !this.wasFrenzy) { this.wasFrenzy = true; this.emit('frenzy'); }
    if (this.phaseT >= this.round) this.finish();
  }
  stepPlayer(p, dt) {
    const b = p.body;
    if (b.dead) { if ((p.deadT -= dt) <= 0) { this.spawn(p); this.emit('respawn', { id: p.id }); } return; }
    p.safeT = Math.max(0, p.safeT - dt);
    if (p.bot) botThink(this, p, dt);
    else if (!p.online) p.input = { x: 0, z: 0, dash: false };
    p.dashBuf = Math.max(0, (p.dashBuf || 0) - dt); // a tap that arrives a tick early still counts
    // Dash the way the thumb pointed when it tapped, even if a later stick update arrived first.
    const can = b.grounded && b.dashCd <= dt && b.stunT <= dt && b.launchT <= dt;
    const input = p.dashBuf > 0 && can ? { ...p.dashDir, dash: true } : p.input;
    for (const h of stepBody(b, input, dt, this.arena, this.tune)) {
      if (h === 'dash') p.dashBuf = 0;
      if (h === 'pad' || h === 'bounce') p.stats.hops++;
      if (h !== 'land') this.emit(h, { id: p.id });
    }
    p.input.dash = false;
    if (b.y < C.KILL_Y) {
      b.dead = true; p.deadT = this.cfg.fallWait; p.stats.falls++;
      const lost = Math.ceil(p.score * RULES.FALL_LOSS);
      p.score -= lost;
      const by = this.time - p.lastHitAt < 3 ? p.lastHitBy : 0;
      this.emit('fall', { id: p.id, by, lost, wait: p.deadT });
      if (lost) this.scatter(lost, 0, 0, 0, true);
    }
  }
  collide() {
    const list = [...this.players.values()].filter((p) => !p.body.dead && p.body.launchT <= 0);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const p = list[i], q = list[j], a = p.body, b = q.body;
      if (Math.abs(a.y - b.y) > 1.2) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-4, ux = dx / d, uz = dz / d;
      const pd = a.dashT > 0, qd = b.dashT > 0;
      if (d < RULES.HIT_RANGE && pd && qd) { this.knock(a, -ux, -uz, 0.7); this.knock(b, ux, uz, 0.7); this.emit('clash', { a: p.id, b: q.id }); continue; }
      if (d < RULES.HIT_RANGE && pd && (a.vx * ux + a.vz * uz) > 4) { this.hit(p, q); continue; }
      if (d < RULES.HIT_RANGE && qd && (b.vx * ux + b.vz * uz) < -4) { this.hit(q, p); continue; }
      const min = C.RADIUS * 2;
      if (d < min) { // gentle shove apart, but never over the edge
        const push = (min - d) / 2;
        if (platformAt(this.arena, a.x - ux * push, a.z - uz * push)) { a.x -= ux * push; a.z -= uz * push; }
        if (platformAt(this.arena, b.x + ux * push, b.z + uz * push)) { b.x += ux * push; b.z += uz * push; }
      }
    }
  }
  knock(b, ux, uz, f = 1) {
    b.vx = ux * C.KNOCK * f; b.vz = uz * C.KNOCK * f; b.stunT = C.STUN * f; b.dashT = 0; b.grounded = b.grounded && b.y >= 0;
  }
  hit(p, q) {
    const s = Math.hypot(p.body.vx, p.body.vz) || 1, ux = p.body.vx / s, uz = p.body.vz / s;
    if (q.safeT > 0) { // bounce off the bubble, and say so
      p.body.dashT = 0; p.body.vx = -ux * 5; p.body.vz = -uz * 5;
      this.emit('clink', { by: p.id, id: q.id });
      return;
    }
    this.knock(q.body, ux, uz, this.twist === 'mega' ? 1.45 : 1);
    p.body.dashT = 0; p.body.vx *= 0.15; p.body.vz *= 0.15;
    q.safeT = this.rankOf(q) > this.players.size / 2 ? RULES.SAFE_LOW : RULES.SAFE; q.lastHitBy = p.id; q.lastHitAt = this.time;
    p.stats.knocks++; q.stats.hurt++;
    q.stats.by.set(p.id, (q.stats.by.get(p.id) || 0) + 1);
    const revenge = p.grudge === q.id;
    if (revenge) { p.grudge = 0; p.stats.revenge++; }
    q.grudge = p.id;
    p.combo = this.time - p.comboAt < 4 ? p.combo + 1 : 1; p.comboAt = this.time;
    const crowned = this.crown === q.id;
    const share = Math.min(1, (this.cfg.knock / 100) * (crowned ? RULES.CROWN_EXTRA : 1));
    const cap = this.cfg.knock === NORMAL.knock && this.cfg.crystals === NORMAL.crystals ? RULES.HIT_CAP : Infinity; // a chosen percentage is meant literally
    const lost = Math.min(cap, Math.ceil(q.score * share - 1e-9));
    q.score -= lost;
    if (lost) this.scatter(lost, q.body.x, q.body.z, q.id, false);
    this.emit('hit', { by: p.id, id: q.id, lost, crowned, revenge, combo: p.combo });
  }
  rankOf(p) { let r = 1; for (const q of this.players.values()) if (q.score > p.score) r++; return r; }
  pickups() {
    for (const c of [...this.crystals.values()]) {
      if (this.time < c.readyAt) continue;
      let who = null, bd = 1.15;
      for (const p of this.players.values()) {
        const b = p.body;
        if (b.dead || b.y > 1.2 || b.y < -0.5 || b.stunT > 0 || (c.not === p.id && this.time < c.notUntil)) continue;
        const d = Math.hypot(b.x - c.x, b.z - c.z);
        if (d < bd) { bd = d; who = p; }
      }
      if (!who) continue;
      const v = c.v * (this.frenzy && !c.raw ? 2 : 1) * (this.lucky === who.id && !c.raw ? 2 : 1);
      who.score += v; who.stats.got += v; if (c.v >= 5 && !c.raw) who.stats.gold++;
      this.crystals.delete(c.id);
      this.emit('c-', { c: c.id, id: who.id, v });
    }
  }
  updateCrown(dt) {
    const king = this.players.get(this.crown);
    let top = null;
    for (const p of this.players.values()) if (!top || p.score > top.score) top = p;
    if (king) king.stats.crownT += dt;
    // A clear lead is needed, so the crown does not flicker between two birds.
    if (!top || top === king || top.score < (king ? king.score + RULES.CROWN_LEAD : RULES.CROWN_MIN)) return;
    this.crown = top.id; this.emit('crown', { id: top.id });
  }
  /** Whoever is alone in last place finds double value in fresh crystals. */
  updateLucky(dt) {
    if (this.phaseT < RULES.LUCKY_AFTER || (this.luckyT -= dt) > 0) return;
    this.luckyT = 1;
    const n = this.players.size, last = n > 2 && [...this.players.values()].find((p) => p.online && this.rankOf(p) === n), id = last ? last.id : 0;
    if (id !== this.lucky) { this.lucky = id; if (id) this.emit('lucky', { id }); }
  }
  spawnLoop(dt) {
    const main = [...this.crystals.values()].filter((c) => Math.hypot(c.x, c.z) <= 11).length;
    this.trickleT -= dt;
    for (let n = main, full = Math.max(3, (8 + this.players.size * 2) * this.cfg.crystals); this.trickleT <= 0; n++) {
      if (n >= full) { this.trickleT = 0; break; }
      this.spawnOnMain(); this.trickleT += (this.frenzy ? 0.25 : 0.5) / this.cfg.crystals;
    }
    this.arena.platforms.slice(1).forEach((p, i) => {
      const on = (o) => Math.hypot(o.x - p.x, o.z - p.z) < p.r + 0.5, rich = this.twist === 'isles';
      if ([...this.crystals.values()].some(on)) { this.isletT[i] = rich ? 12 : RULES.ISLET_REFILL; return; }
      if ([...this.players.values()].some((q) => on(q.body))) return; // never refills under a camper
      if ((this.isletT[i] -= dt) <= 0) for (const v of split(this.cfg.islandValue * (rich ? 3 : 1))) { const s = this.openSpot(p); this.addCrystal(s.x, s.z, v); }
    });
    if (!this.geyserWarned && this.phaseT >= this.nextGeyser - this.warnTime) { this.geyserWarned = true; this.emit('geyserWarn', { for: this.warnTime }); }
    if (this.phaseT >= this.nextGeyser) {
      this.nextGeyser += this.geyserEvery; this.geyserWarned = false;
      this.emit('geyser');
      for (const p of this.players.values()) {
        const b = p.body, d = Math.hypot(b.x, b.z);
        if (!b.dead && b.y < 1 && d < 2.4 && this.cfg.blast > 0) {
          const f = 0.8 * this.cfg.blast;
          this.knock(b, d > 0.1 ? b.x / d : 1, d > 0.1 ? b.z / d : 0, f);
          b.stunT = Math.min(b.stunT, 0.8);
          this.emit('blast', { id: p.id });
        }
      }
      const N = this.cfg.ventSize, reach = Math.min(8, 2.2 * Math.sqrt(N / NORMAL.ventSize)); // more crystals fly further
      for (let i = 0; i < N; i++) {
        let x, z, tries = 0;
        do { const a = (i / N) * Math.PI * 2 + this.random() * (tries ? 6.3 : 0.3), r = 2.2 + this.random() * reach; x = Math.cos(a) * r; z = Math.sin(a) * r; }
        while (this.arena.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.5) && ++tries < 12);
        this.addCrystal(x, z, i % 7 === 0 ? 3 : 1, { from: [0, 1, 0] });
      }
    }
  }

  // --- wire format ----------------------------------------------------------
  roster() { return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, online: p.online, wins: p.wins })); }
  crystalList() { return [...this.crystals.values()].map((c) => [c.id, c.x, c.z, c.v]); }
  snapshot() {
    return {
      t: 's', time: r2(this.time), phase: this.phase, left: r2(this.phase === 'countdown' ? this.cdLen - this.phaseT : this.phase === 'results' ? (this.setup === 'open' ? this.setupT : 0) : this.timeLeft), crown: this.crown, lucky: this.lucky,
      ps: [...this.players.values()].map((p) => {
        const b = p.body;
        const flags = (b.dead ? 1 : 0) | (b.dashT > 0 ? 2 : 0) | (b.stunT > 0 ? 4 : 0) | (p.safeT > 0 ? 8 : 0) | (b.grounded ? 16 : 0);
        return [p.id, r2(b.x), r2(b.y), r2(b.z), r2(b.h), flags, p.score];
      }),
    };
  }
  selfState(p) {
    const b = p.body;
    return { ack: p.ack, b: [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.h, b.grounded ? 1 : 0, b.dashT, b.dashCd, b.stunT, b.launchT, b.dead ? 1 : 0].map((n) => Math.round(n * 1000) / 1000) };
  }
}
