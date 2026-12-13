// "The Bird": calls the match like a sports commentator. It runs on the server, so every screen shows
// the same words. It watches the game's events and returns at most one line at a time.
import { SETTINGS } from '../shared/settings.js';
import { LINES } from './lines.js';
import { TWISTS } from '../shared/twists.js';

const RULE_LINES = {
  crystals: (v) => (v > 1 ? 'Somebody has been generous with the crystals today!' : 'Crystals are rare today! Every single one matters!'),
  ventEvery: (v) => (v < 20 ? `The vent blows every ${v} seconds! Who thought of that?` : 'The vent is feeling sleepy this round.'),
  ventSize: (v) => `${v} crystals in every eruption!`,
  blast: (v) => (v === 0 ? 'The vent has no blast at all. Cuddle up to it!' : v > 1 ? 'The vent has been supercharged! Do not stand on it!' : 'Just a gentle puff from the vent today.'),
  islands: (v) => (v === 0 ? 'No outer islands! There is nowhere to hide!' : `${v} outer ${v === 1 ? 'island' : 'islands'} today!`),
  islandValue: (v) => `There are ${v} points waiting on every outer island!`,
  mushrooms: (v) => (v === 0 ? 'Where did all the mushrooms go?' : `${v} bouncy ${v === 1 ? 'mushroom' : 'mushrooms'} out there!`),
  push: (v) => (v > 1 ? 'Those mushrooms are extra bouncy. Good luck!' : 'The mushrooms are a bit floppy today.'),
  rocks: (v) => (v === 0 ? 'Not a rock in sight!' : `${v} ${v === 1 ? 'rock' : 'rocks'} in the way today. Watch your toes!`),
  knock: (v) => (v > 30 ? `Get hit, and you drop ${v} percent of your crystals! Ouch!` : 'Knocks barely hurt today. Cuddly!'),
  fallWait: (v) => (v > 1.5 ? `Fall off, and you sit out for ${v} seconds!` : 'Fall off, and you bounce straight back!'),
};
const TALK = (s) => 0.9 + s.split(' ').length / 2.6; // seconds it takes to say

export class Commentator {
  constructor(game, random = Math.random, lines = LINES) {
    Object.assign(this, { g: game, random, lines, bags: {}, busy: 0, level: 0, quiet: 0, wait: 4, queue: [], later: null, tip: 0, tipAt: -99, t: 0, ten: false, calls: 0 });
  }
  name(id) { return this.g.players.get(id)?.name ?? 'somebody'; }
  /** Every line of a kind is used once before any is repeated. */
  text(kind, v = {}) {
    const bag = this.bags[kind]?.length ? this.bags[kind] : (this.bags[kind] = this.lines[kind].map((s) => [this.random(), s]).sort((a, b) => a[0] - b[0]).map((e) => e[1]));
    return bag.pop().replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  }
  get wanted() { return this.g.settings.bird; }
  /** Something that has to be said right now, whatever else happens. */
  urgent() {
    if (this.g.phase !== 'play' || this.ten || this.g.timeLeft > 10.5 || this.g.round <= 30) return null;
    this.ten = true;
    return this.countdown();
  }
  /** Feed it what just happened; returns a `say` event or null. */
  tick(dt, events) {
    if (!this.wanted) { this.queue.length = 0; this.later = null; this.busy = 0; this.tip = 0; return null; }
    this.t += dt; this.busy = Math.max(0, this.busy - dt); this.quiet = this.busy ? 0 : this.quiet + dt;
    let best = null;
    for (const e of events) {
      const c = this.react(e);
      if (c && (!best || c.p > best.p)) best = c;
    }
    best = this.urgent() || best;
    if (best?.p <= 3 && !this.busy && !this.queue.length && this.calls >= 3) best = this.chat() || best; // even in a busy match, leave room for opinions
    if (best) {
      if (!this.busy && !this.queue.length) return this.say(best);
      if (best.p === 5 ? this.level < 5 : best.p === 4 && this.level < 3) { this.later = null; if (best.p === 5) this.queue.length = 0; return this.say(best, true); } // too good to wait for
      if (!this.later || best.p >= this.later.p) this.later = { ...best, until: this.t + 2.2 };
    }
    if (this.busy) return null;
    if (this.queue.length) return this.say(this.queue.shift());
    if (this.later) { const l = this.later; this.later = null; if (this.t < l.until) return this.say((l.p <= 3 && this.calls >= 3 && this.chat()) || l); }
    if (this.quiet > this.wait) { const c = this.chat(); if (c) return this.say(c); this.quiet = 0; }
    return null;
  }
  say({ text, p, hype = p >= 4 }, cut = false) {
    this.calls = p === 1 ? 0 : this.calls + 1;
    this.busy = TALK(text) + 0.6; this.level = p; this.quiet = 0; this.wait = 2 + this.random() * 3;
    return { k: 'say', text, hype, cut, ms: Math.round(this.busy * 1000) };
  }
  standings() { return [...this.g.players.values()].sort((a, b) => b.score - a.score); }
  countdown() {
    const [a, b] = this.standings(), gap = b ? a.score - b.score : 99, v = { a: a?.name, b: b?.name, gap };
    return a?.score ? { p: 5, text: this.text(gap > 0 && gap < 8 ? 'tenClose' : 'ten', v) } : null;
  }
  react(e) {
    const g = this.g, a = this.name(e.by || e.id || e.a), b = this.name(e.by ? e.id : e.b), line = (p, kind, v) => ({ p, text: this.text(kind, { a, b, ...e, ...v }) });
    const some = (chance) => this.random() < chance;
    switch (e.k) {
      case 'phase': return this.phase(e.phase);
      case 'joined': return g.phase === 'lobby' ? line(1, 'hello') : null;
      case 'hit':
        if (e.lost >= 10 && !e.crowned) return line(4, 'bigHit');
        if (e.crowned && e.lost) return line(e.lost >= 5 ? 4 : 3, 'crownHit');
        if (e.combo > 2) return line(4, 'combo3');
        if (e.combo === 2) return line(3, 'combo2');
        if (e.revenge) return line(3, 'revenge');
        return some(0.7) ? line(2, 'hit') : null;
      case 'fall': return e.by ? line(4, 'push') : line(3, e.lost >= 5 ? 'fallBig' : 'fall');
      case 'clash': return line(2, 'clash');
      case 'clink': return some(0.4) ? line(1, 'clink') : null;
      case 'crown': { const old = this.king; this.king = e.id; return old && old !== e.id && g.players.has(old) ? line(3, 'crownBack', { b: this.name(old) }) : line(3, 'crown'); }
      case 'lucky': return some(0.5) ? line(2, 'lucky') : null;
      case 'geyserWarn': return g.cfg.ventEvery >= 12 ? line(3, 'warn') : null;
      case 'geyser': return g.cfg.ventEvery >= 12 && some(0.6) ? line(2, 'blow') : null;
      case 'blast': return line(3, 'blast');
      case 'frenzy': return g.round > 30 ? line(5, 'frenzy') : null;
      case 'setup': this.queue.push(line(3, 'leader')); return null;
      default: return null;
    }
  }
  phase(phase) {
    const g = this.g;
    this.later = null;
    if (phase === 'countdown') {
      this.queue.length = 0; this.level = 0; // whatever was being said is old news
      this.tip = 0; this.tipAt = this.t; this.king = 0; this.ten = false;
      const odd = Object.entries(SETTINGS).filter(([k, d]) => g.cfg[k] !== d.normal).map(([k]) => k), k = odd[Math.floor(this.random() * odd.length)];
      // The countdown is short: one line, about whatever is special this round.
      return { p: 5, text: g.twist && TWISTS[g.twist] ? this.text(g.twist) : k ? RULE_LINES[k](g.cfg[k]) : this.text('intro', { n: g.roundNo }) };
    }
    if (phase === 'play') return { p: 3, text: this.text('go') };
    if (phase !== 'results') return null;
    const [a, b] = g.results, v = { a: a.name, b: b?.name, score: a.score, gap: b ? a.score - b.score : 99, t: this.name(this.tip) };
    const champ = g.champions.map((id) => this.name(id)).join(' and ');
    this.queue.length = 0;
    if (champ) this.queue.push({ p: 4, text: this.text('champ', { a: champ }) });
    if (this.tip && a.score && v.gap) this.queue.push({ p: 2, text: this.text(this.tip === a.id ? 'called' : 'wrong', v) });
    return { p: 5, text: this.text(!a.score ? 'nobody' : !v.gap ? 'tie' : v.gap < 6 ? 'winClose' : 'win', v) };
  }
  /** Nothing much happening: standings, predictions, or whatever is on a bird's mind. */
  chat() {
    const g = this.g;
    if (g.phase !== 'play') { if (g.phase === 'results' && g.phaseT < 60) this.wait = 9; else return null; return { p: 1, text: this.text('random') }; }
    const list = this.standings(), [a, b] = list, left = g.timeLeft;
    if (!b || left < 6) return null;
    const v = { a: a.name, b: b.name, score: a.score, gap: a.score - b.score }, roll = this.random();
    if (this.t - this.tipAt > 24 && left > 25 && a.score > 4) {
      const dark = roll < 0.3 && list.length > 2, p = dark ? list[1 + Math.floor(this.random() * (list.length - 1))] : a;
      this.tip = p.id; this.tipAt = this.t + 15;
      return { p: 1, text: this.text(dark ? 'dark' : 'predict', { a: p.name }) };
    }
    if (roll < 0.4) return { p: 1, text: this.text('random') };
    const bully = [...list].sort((x, y) => y.stats.knocks - x.stats.knocks)[0], diver = [...list].sort((x, y) => y.stats.falls - x.stats.falls)[0];
    if (roll < 0.55 && bully.stats.knocks > 3) return { p: 1, text: this.text('stat', { a: bully.name, knocks: bully.stats.knocks }) };
    if (roll < 0.65 && diver.stats.falls > 1) return { p: 1, text: this.text('faller', { a: diver.name, falls: diver.stats.falls }) };
    if (!a.score) return { p: 1, text: this.text('random') };
    return { p: 1, text: this.text(v.gap < 4 ? 'close' : a.score > b.score * 2 && a.score > 15 ? 'runaway' : 'lead', v) };
  }
}
