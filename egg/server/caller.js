// The Bird calls the Egg Run too. Same voice and manners as in Flock & Knock, new lines.
import { Commentator } from '../../server/commentator.js';
import { LINES } from './lines.js';
import { ENEMIES, PERKS, EGG_POWERS, SUPERS, HATCHLINGS, BIOMES, TEN, biomeOf } from '../shared/data.js';

export class Caller extends Commentator {
  constructor(run, random) { super(run, random, LINES); this.koAt = 0; }
  get wanted() { return this.g.bird; }
  urgent() { return null; }
  react(e) {
    const g = this.g, a = this.name(e.id), by = this.name(e.by), line = (p, kind, v) => ({ p, text: this.text(kind, { a, ...v }) }), some = (n) => this.random() < n;
    switch (e.k) {
      case 'phase': return this.phase(e.phase);
      case 'joined': return g.phase === 'lobby' ? line(1, 'hello') : null;
      case 'secret': return line(5, 'secret');
      case 'throw': return some(0.2) ? line(1, 'throw') : null;
      case 'catch': return e.from && some(0.45) ? line(2, 'catch', { b: this.name(e.from) }) : null;
      case 'steal': this.stolen = true; return g.boss?.id === e.id ? line(5, 'bossTheft') : line(4, 'steal');
      case 'pop': if (this.stolen) { this.stolen = false; return line(3, 'saved', { a: this.hitter || 'The flock' }); } return null;
      case 'hit': if (e.by) this.hitter = by; return null;
      case 'cloud': return line(4, 'fallEgg');
      case 'crack': return e.low ? line(5, 'low') : null;
      case 'dodge': return some(0.35) ? line(3, 'dodge') : null;
      case 'feint': return some(0.4) ? line(3, 'feint') : null;
      case 'down': return line(4, 'down');
      case 'revive': return line(3, 'revive');
      case 'fall': return g.players.get(e.id)?.bot || some(0.5) ? null : line(2, 'fall');
      case 'ko': {
        const p = g.players.get(e.by), what = ENEMIES[e.type]?.name;
        if (p && p.stats.kos % 10 === 0) return { p: 3, text: this.text('many', { a: p.name, n: p.stats.kos }) };
        return p && e.edge && what && some(0.3) ? { p: 2, text: this.text('edge', { a: p.name, e: what }) } : null;
      }
      case 'champion': return line(4, g.type === 'hatch' ? 'bigOne' : 'champion');
      case 'record': return line(5, 'record', { n: e.n });
      case 'nested': return line(4, 'nested');
      case 'fling': return some(0.4) ? line(3, 'fling') : null;
      case 'got': return line(4, 'got');
      case 'goal': return some(0.6) ? line(4, 'moved') : null;
      case 'quake': return some(0.4) ? line(4, 'quake') : null;
      case 'count': return e.n === Math.ceil(g.need / 2) ? line(3, 'half') : null;
      case 'rebirth': return line(5, 'rebirth');
      case 'super': return line(5, 'super', { p: SUPERS[e.id].name });
      case 'open': return line(4, 'open');
      case 'hatch': return line(5, 'born', { h: HATCHLINGS[e.kind].name });
      case 'eggpower': return line(3, 'eggpower', { p: EGG_POWERS[e.id].name });
      case 'picked': return PERKS[e.v].rare && some(0.6) ? line(2, 'rare', { p: PERKS[e.v].name }) : null;
      default: return null;
    }
  }
  phase(phase) {
    const g = this.g;
    this.later = null; this.stolen = false;
    if (phase === 'intro') { this.queue.length = 0; this.level = 0; this.told = {}; return { p: 5, text: this.text(g.stage > 1 && g.stage % TEN === 1 ? 'biome' : g.bosses.length > 1 ? 'twoBosses' : g.boss ? g.boss.type : g.stage === 1 ? 'start' : g.type, { n: g.stage, w: BIOMES[biomeOf(g.stage)].name }) }; }
    if (phase === 'clear') return g.type === 'hatch' ? null : { p: 5, text: this.text(g.type === 'boss' ? 'bossBeaten' : g.type === 'guard' ? 'held' : ['trail', 'danger', 'crumble', 'hop'].includes(g.type) && this.random() < 0.5 ? 'delivered' : 'clear', { n: g.stage, left: TEN - (g.stage % TEN) }) };
    if (phase === 'over') {
      if (!g.over) return null; // everybody closed the game, and it is back in the lobby already
      this.queue.length = 0;
      if (g.over.opened.length) this.queue.push({ p: 3, text: this.text('opened') });
      return { p: 5, text: this.text(g.over.record && g.over.was ? 'newRecord' : g.over.why === 'egg' ? 'lostEgg' : 'stop', { n: g.over.stage }) };
    }
    return null;
  }
  chat() {
    const g = this.g, e = g.egg, once = (k) => !this.told?.[k] && (this.told ??= {}, (this.told[k] = true));
    if (g.phase === 'vote') { this.wait = 8; return { p: 1, text: this.text(this.random() < 0.6 ? 'choose' : 'random') }; }
    if (g.phase !== 'play') return null;
    if (g.boss?.tired && once('tired')) return { p: 3, text: this.text('tired') };
    if (['guard', 'hatch', 'harvest', 'stampede', 'hunt', 'sunbeam'].includes(g.type) && g.have > g.need / 2 && once('half')) return { p: 3, text: this.text('half') };
    if (!e.holder && !e.thief && e.idle > 5 && !g.inNest) return { p: 2, text: this.text('nobody') };
    const weak = g.humans.find((p) => !p.ghost && p.hearts <= 1);
    if (weak && this.random() < 0.4) return { p: 2, text: this.text('hearts', { a: weak.name }) };
    const roll = this.random(), holder = g.players.get(e.holder);
    if (holder && roll < 0.45) return { p: 1, text: this.text('hold', { a: holder.name }) };
    if (g.boss && roll < 0.75) return { p: 1, text: this.text('bossChat') };
    if (g.chicks.length && roll < 0.6) return { p: 1, text: this.text('family', { h: HATCHLINGS[g.chicks[0].kind].name }) };
    if (g.stage <= 2 && roll < 0.65) return { p: 1, text: this.text('tipThrow') };
    return { p: 1, text: this.text('random') };
  }
}
