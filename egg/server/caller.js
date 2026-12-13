// The Bird calls the Egg Run too. Same voice and manners as in Flock & Knock, new lines.
import { Commentator } from '../../server/commentator.js';
import { ENEMIES, PERKS, EGG_POWERS, HATCHLINGS, LAST } from '../shared/data.js';

const LINES = {
  hello: ['Welcome to the flock, {a}!', '{a} is here! Can you hold an egg, {a}? Gently?', 'Ah, {a}! We need somebody with strong wings.'],
  start: ["One egg. Eight islands. What could possibly go wrong?", "I'm The Bird, and that egg is not insured!", 'Carry it, throw it, do NOT drop it! Off we go!'],
  trail: ['Island {n}! Get that egg to the nest!', 'Island {n}. The nest is at the far end. It always is.', 'Onwards! Mind the gaps!'],
  guard: ['Last stand! Keep the egg in the nest!', 'Everybody round the nest! They are coming from everywhere!'],
  danger: ['Danger trail! Something big lives here!', 'I would not go there. But I am not the one going!'],
  spring: ['Ahh, a warm spring. Take your shoes off.', 'No enemies here. Just steam, and me.'],
  market: ['A market! I hope somebody saved up.', 'Open for business! No refunds on soup!'],
  throw: ['{a} lets it fly!', "It's in the air! Don't look down!", 'A big throw from {a}!'],
  catch: ['{a} catches it!', 'Safe! What wings on {a}!', 'From {b} to {a}! Beautiful!', '{a} plucks it out of the sky!'],
  steal: ['Thief! That bandit has our egg!', 'Stop that raccoon! Any hit will do!', 'The egg has been stolen! After it!'],
  saved: ['{a} gets the egg back!', 'That will teach that bandit! Well done, {a}!'],
  fallEgg: ['The egg went over the edge! Thank you, little cloud!', 'Oh no, oh no, oh no! Phew. Nice cloud.'],
  low: ['That egg is nearly cracked! Be careful!', 'I can see yolk! Somebody heal that egg!', 'One more bump and it is breakfast!'],
  down: ['{a} is a ghost chick! Stay near the egg to come back!', 'Boo! {a} is now slightly see-through!', '{a} is down! Keep the egg close, {a} needs it!'],
  revive: ['{a} is back! With feathers and everything!', 'Welcome back to the living, {a}!'],
  fall: ['{a} found the edge.', 'There goes {a}! Wrong way!', '{a} forgot about gravity again.'],
  edge: ['{a} sends a {e} over the edge!', 'Bye bye, {e}! Lovely work, {a}!'],
  many: ["That's {n} beaten for {a}! Unstoppable!", '{a} has had enough of these critters! {n} down!'],
  champion: ['Look at the SIZE of that thing!', 'A champion! The nest stays shut until it is beaten!'],
  open: ['The nest is open! Run!', 'Champion down! Bring the egg home!'],
  clear: ['Egg delivered! Island {n} is done!', 'Safe in the nest! I can breathe again!', 'They did it! {left} to go!'],
  bossBeaten: ['Down goes the Baron! Somebody take that hat!', 'The Baron is beaten! Four more islands!'], held: ['You held the nest! I can breathe again!'],
  half: ['Halfway there! Hold on!', 'Keep it up! Half the time is gone!'],
  baron: ['It is Baron Von Bandit! Hide your eggs!'], stormclaw: ['Stormclaw! The top of the world! This is it, everybody!'],
  tired: ['The boss is tired! Get in there!', 'Now! Now! Hit it now!'],
  bossTheft: ['The Baron has the egg! Hit him till he drops it!'],
  hatch: ["It's hatching! It's a {h}!", 'I do not believe it! A {h}!'],
  eggpower: ['{p}! That egg just got interesting.', 'One {p}, coming up!'],
  rare: ['{a} takes {p}. Show-off.', 'Ooh, {p} for {a}!'],
  won: ['THEY DID IT! The egg is home! I am not crying, you are crying!', 'Victory! What a flock! What an egg!'],
  lostEgg: ['Oh no. The egg. It is... scrambled.', 'And that is an omelette. So close. Well, close-ish.'],
  lostFlock: ['Everybody is a ghost! The chick waves goodbye.'],
  stop: ['Calling it a day? Fair enough. The egg needed a nap.'],
  opened: ['Something new is unlocked! Look, look!'],
  hold: ['{a} has the egg. Everybody protect {a}!', 'Guard {a}! {a} has the egg!', 'Come on, {a}, little legs, big egg!'],
  nobody: ['Who has the egg? Somebody pick up the egg!', 'The egg is just sitting there! Hello?'],
  tipThrow: ['Remember, you cannot jump with the egg. Throw it!', 'Enemies close? Throw the egg to a friend!'],
  hearts: ['{a} is down to one heart. Careful now!'],
  random: ['Fun fact: I hatched at a very young age.', 'Is it rude to eat an omelette during this? Asking for me.', 'I once sat on an egg for three weeks. It was a potato.', 'These islands float, you know. Nobody has ever explained it.', 'My mum says hi. She also says be careful with that egg.', 'I would help, but somebody has to talk.', 'What do you call a bird with an egg? Busy.', 'If it hatches early, I am NOT babysitting.'],
};

export class Caller extends Commentator {
  constructor(run, random) { super(run, random, LINES); this.koAt = 0; }
  get wanted() { return this.g.bird; }
  urgent() { return null; }
  react(e) {
    const g = this.g, a = this.name(e.id), by = this.name(e.by), line = (p, kind, v) => ({ p, text: this.text(kind, { a, ...v }) }), some = (n) => this.random() < n;
    switch (e.k) {
      case 'phase': return this.phase(e.phase);
      case 'joined': return g.phase === 'lobby' ? line(1, 'hello') : null;
      case 'throw': return some(0.2) ? line(1, 'throw') : null;
      case 'catch': return e.from && some(0.45) ? line(2, 'catch', { b: this.name(e.from) }) : null;
      case 'steal': this.stolen = true; return g.boss?.id === e.id ? line(5, 'bossTheft') : line(4, 'steal');
      case 'pop': if (this.stolen) { this.stolen = false; return line(3, 'saved', { a: this.hitter || 'The flock' }); } return null;
      case 'hit': if (e.by) this.hitter = by; return null;
      case 'cloud': return line(4, 'fallEgg');
      case 'crack': return e.low ? line(5, 'low') : null;
      case 'down': return line(4, 'down');
      case 'revive': return line(3, 'revive');
      case 'fall': return g.players.get(e.id)?.bot || some(0.5) ? null : line(2, 'fall');
      case 'ko': {
        const p = g.players.get(e.by), what = ENEMIES[e.type]?.name;
        if (p && p.stats.kos % 10 === 0) return { p: 3, text: this.text('many', { a: p.name, n: p.stats.kos }) };
        return p && e.edge && what && some(0.3) ? { p: 2, text: this.text('edge', { a: p.name, e: what }) } : null;
      }
      case 'champion': return line(4, 'champion');
      case 'open': return line(4, 'open');
      case 'hatch': return line(5, 'hatch', { h: HATCHLINGS[e.kind].name });
      case 'eggpower': return line(3, 'eggpower', { p: EGG_POWERS[e.id].name });
      case 'picked': return PERKS[e.v].rare && some(0.6) ? line(2, 'rare', { p: PERKS[e.v].name }) : null;
      default: return null;
    }
  }
  phase(phase) {
    const g = this.g;
    this.later = null; this.stolen = false;
    if (phase === 'intro') { this.queue.length = 0; this.level = 0; this.told = {}; return { p: 5, text: this.text(g.boss ? g.boss.type : g.stage === 1 ? 'start' : g.type, { n: g.stage }) }; }
    if (phase === 'clear') return { p: 5, text: this.text(g.type === 'boss' ? 'bossBeaten' : g.type === 'guard' ? 'held' : 'clear', { n: g.stage, left: LAST - g.stage }) };
    if (phase === 'over') {
      this.queue.length = 0;
      if (g.over.opened.length) this.queue.push({ p: 3, text: this.text('opened') });
      return { p: 5, text: this.text(g.over.won ? 'won' : g.over.why === 'egg' ? 'lostEgg' : g.over.why === 'quit' ? 'stop' : 'lostFlock') };
    }
    return null;
  }
  chat() {
    const g = this.g, e = g.egg, once = (k) => !this.told?.[k] && (this.told ??= {}, (this.told[k] = true));
    if (g.phase === 'vote') { this.wait = 8; return { p: 1, text: this.text('random') }; }
    if (g.phase !== 'play') return null;
    if (g.boss?.tired && once('tired')) return { p: 3, text: this.text('tired') };
    if (g.type === 'guard' && g.hold > 20 && once('half')) return { p: 3, text: this.text('half') };
    if (!e.holder && !e.thief && !e.hatched && e.idle > 5 && g.type !== 'guard') return { p: 2, text: this.text('nobody') };
    const weak = g.humans.find((p) => !p.ghost && p.hearts <= 1);
    if (weak && this.random() < 0.4) return { p: 2, text: this.text('hearts', { a: weak.name }) };
    const roll = this.random(), holder = g.players.get(e.holder);
    if (holder && roll < 0.45) return { p: 1, text: this.text('hold', { a: holder.name }) };
    if (g.stage <= 2 && roll < 0.65) return { p: 1, text: this.text('tipThrow') };
    return { p: 1, text: this.text('random') };
  }
}
