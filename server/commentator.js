// "The Bird": calls the match like a sports commentator. It runs on the server, so every screen shows
// the same words. It watches the game's events and returns at most one line at a time.
import { SETTINGS } from '../shared/settings.js';
import { TWISTS } from '../shared/twists.js';

const LINES = {
  hello: ['Welcome to the flock, {a}!', '{a} has landed! Looking sharp.', 'Oh, {a} is here. Now it gets interesting.', 'A big hello to {a}!'],
  intro: ["Welcome to Flock and Knock! I'm The Bird, and I can't sit still!", "The Bird here, live from the best perch in the house!", "Feathers fluffed, beaks polished. It's nearly time!", "Round {n}, folks! Grab your worms and find a seat!", "It's a beautiful day to knock somebody off an island!"],
  go: ["And they're off!", 'Here we go! Look at those little legs!', 'Go, go, go! Crystals everywhere!', "We're underway! Try not to blink!"],
  hit: ['{a} bonks {b}!', 'Ooh! {a} clobbers {b}!', '{b} never saw {a} coming!', 'Right in the feathers! {a} gets {b}!', '{a} says excuse me to {b}. Loudly.', "That's a solid knock from {a}!", 'Bonk! {b} is seeing stars!', '{a} dives in, and {b} goes flying!'],
  bigHit: ["WOW! {a} knocks {lost} crystals out of {b}!", "It's raining crystals! {b} drops {lost}!", 'Disaster for {b}! {lost} crystals gone in one bonk!', 'Huge! {a} empties the pockets of {b}! {lost} crystals!'],
  crownHit: ['{a} takes a swing at the crown! {b} drops {lost}!', 'Down goes the front-runner! {a} bonks {b}!', 'The crown wobbles! {b} loses {lost}!', 'Nobody is safe at the top! {a} catches {b}!'],
  revenge: ['Revenge! {a} gets {b} right back!', '{a} never forgets! Payback for {b}!', 'What goes around comes around, {b}!', 'And THAT is for last time, says {a}!'],
  combo2: ['Double knock for {a}!', 'Two in a row! {a} is on a roll!'],
  combo3: ["Somebody stop {a}! That's {combo} in a row!", '{a} is a bowling ball with wings! {combo} knocks!', 'Unbelievable! {combo} quick knocks from {a}!'],
  push: ['{a} knocks {b} clean off the island!', 'Bye bye, {b}! Sent packing by {a}!', '{b} has left the building, courtesy of {a}!', 'Off you go, {b}! What a shove from {a}!'],
  fall: ["{a} has gone over the edge!", 'Mind the gap, {a}! Oh. Too late.', 'A bold choice from {a}. There is no island there.', '{a} forgot that birds like these cannot fly!', "And {a} takes the scenic route down!"],
  fallBig: ['Oh no, {a}! Over the edge, and {lost} crystals gone!', '{a} falls, and {lost} crystals rain down!'],
  clash: ['Beak to beak! {a} and {b} bounce off each other!', 'Head-on! {a} and {b} had the same idea!', "That's going to leave a mark! {a} meets {b}!"],
  clink: ["Boing! {b}'s bubble holds!", 'No good, {a}! {b} is bubble-wrapped!', 'Patience, {a}! Wait for the bubble to pop!'],
  crown: ['{a} takes the crown!', 'New front-runner! {a} is on top!', 'Make way for {a}, wearing the crown!', 'The crown goes to {a}. Everybody, after that bird!'],
  crownBack: ['{a} steals the crown from {b}!', 'All change at the top! {a} passes {b}!', '{b} had it. Now {a} has it!'],
  lucky: ['{a} is in last place, but every new crystal counts double! Watch this space!', "Don't count {a} out! Double crystals for the underdog!"],
  warn: ['The vent is rumbling! Back away!', 'I can feel it in my tail feathers! The vent is about to blow!', 'Rumble, rumble! Stand clear of the pink ring!'],
  blow: ['There she blows!', 'Kaboom! Fresh crystals, get them while they are hot!', 'Eruption! Everybody into the middle!'],
  blast: ['{a} was standing on the vent! Why, {a}, why?', '{a} gets a free flight from the vent!', 'Toasty tail feathers for {a}!'],
  frenzy: ['Twenty seconds left, and new crystals count double!', "Final twenty seconds! Double crystals! Everybody panic!"],
  ten: ['Ten seconds! {a} leads!', 'Ten seconds left! Can anyone catch {a}?'],
  tenClose: ['Ten seconds, and only {gap} between {a} and {b}!', "It's {a} or {b}! Ten seconds to settle it!"],
  win: ["It's all over! {a} wins with {score}!", '{a} takes it! {score} crystals! What a bird!', 'Your winner is {a}! I may cry.', 'Ring the bell! {a} wins the round!'],
  winClose: ['By a feather! {a} beats {b} by just {gap}!', 'What a finish! {a} edges out {b} by {gap}!'],
  tie: ["It's a tie! {a} and {b}, dead level!"], nobody: ['Nobody scored a thing! I have never seen anything like it.'],
  champ: ['Three trophies! {a} wins the whole night! Confetti, please!', "It's official! {a} is the champion of the night!"],
  called: ['And who called it? The Bird called it!', 'I said {a}, and {a} it is! I am a genius.', 'My prediction was spot on. Please hold your applause.'],
  wrong: ['I did say {t} would win. We will not speak of it.', 'So my money was on {t}. Never listen to a bird.', 'My prediction was {t}. In my defence, I have a very small brain.'],
  leader: ['{a} is the Leader, and gets twenty seconds to change the rules! Be afraid.', 'The Leader badge goes to {a}! What will it be this time?', 'Over to our Leader, {a}. Power does funny things to a bird.'],
  predict: ["I'm calling it now. {a} wins this one.", 'My tail feathers are tingling. That means {a} wins!', 'If I had a worm to bet, it would be on {a}.', 'Prediction time! I say {a} takes it.', 'The stars, the wind and my lunch all point to {a}.'],
  dark: ['Bold prediction! {a} comes from behind and wins it!', 'Everyone is ignoring {a}. Big mistake. I predict a comeback!'],
  lead: ['{a} leads with {score}. {b} is {gap} behind.', '{a} out in front, with {b} chasing!', "It's {a}, then {b}. {gap} in it."],
  close: ['You could not fit a feather between {a} and {b}!', "It's neck and neck between {a} and {b}! Well, what neck they have."],
  runaway: ['{a} is running away with this! Somebody do something!', '{a} has {score}! Please, will somebody bonk that bird?'],
  stat: ['{a} has made {knocks} knocks so far. No manners at all.', '{knocks} knocks for {a}! Somebody woke up grumpy.'],
  faller: ['{a} has fallen {falls} times. I think {a} likes it down there.', "That's {falls} falls for {a}. Frequent flyer points!"],
  random: ['Fun fact: I once ate a sandwich bigger than my head.', 'I asked for a bigger microphone. They gave me a smaller bird.', 'Does anybody else smell toast?', 'Reminder: the mushrooms are not food. I checked.', 'My mum is watching. Hi, Mum!', 'These clouds look like other clouds.', 'I could do this for hours. I have nowhere to be. I am a bird.', 'If you are just joining us: birds, crystals, chaos.', 'Somebody left a rock there. Very inconsiderate.', 'I have been practising my eagle noise. Squeak! Still practising.', 'They say the early bird gets the worm. I slept in, and had pancakes.', 'A quick message from our sponsor: seeds. Eat some.'],
};
const TWIST_LINES = {
  eruption: "It's an eruption round! That vent is in a terrible mood!", gold: 'Gold rush! The big crystals are out today!', turbo: 'Turbo dash! Twice the dashing, twice the bonking!',
  mega: "Mega knock! One bonk and you're in next week!", isles: 'Treasure isles! Hop on a gold pad and get rich!', ice: 'Slippery ice! Nobody can stop! Including me!',
};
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
      return { p: 5, text: g.twist && TWISTS[g.twist] ? TWIST_LINES[g.twist] : k ? RULE_LINES[k](g.cfg[k]) : this.text('intro', { n: g.roundNo }) };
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
