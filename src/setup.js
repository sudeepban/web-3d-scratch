/** The Leader's screen: every setting grouped in cards, with 20 seconds on the clock. */
import { SETTINGS, ICONS, SURPRISES, NORMAL, applySettings } from '../shared/settings.js';
import { TWISTS } from '../shared/twists.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls = '', text) => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; return e; };
// How many crystals runs from 0.1x to 10x, so its slider is logarithmic with normal in the middle.
const toSlider = (s, v) => (s.log ? Math.log10(v) : v);
const fromSlider = (s, p) => {
  if (!s.log) return p;
  const v = 10 ** p, q = v < 1 ? 0.05 : v < 3 ? 0.1 : 0.5;
  return +(Math.round(v / q) * q).toFixed(2);
};
const FACES = { random: ['🎲', 'Random'], eruption: ['🌋'], gold: ['💰'], turbo: ['⚡'], mega: ['🔨'], isles: ['🏝️'], ice: ['🧊'], none: ['🚫', 'No surprise'] };

export class Setup {
  /** `send` gets the complete settings whenever something changed. */
  constructor(send) {
    this.draft = { ...NORMAL, bird: true }; this.rows = {}; this.timer = null; this.send = send;
    const cards = {};
    for (const [key, s] of Object.entries(SETTINGS)) {
      const card = (cards[s.group] ||= this.card(`${ICONS[s.group]} ${s.group}`)), row = el('label', 'set'), out = el('output'), input = el('input');
      Object.assign(input, { type: 'range', min: toSlider(s, s.min), max: toSlider(s, s.max), step: s.log ? 0.01 : s.step });
      input.oninput = () => this.change({ [key]: fromSlider(s, Number(input.value)) });
      row.append(el('span', '', s.label), out, input);
      card.append(row);
      this.rows[key] = { input, out, s };
    }
    const surprise = this.card('🎁 Surprise');
    this.picks = el('div', 'picks');
    this.picks.setAttribute('role', 'radiogroup'); this.picks.setAttribute('aria-label', 'Surprise');
    for (const id of SURPRISES) {
      const b = el('button', '', `${FACES[id][0]} ${FACES[id][1] || TWISTS[id].name.replace('!', '')}`);
      b.type = 'button'; b.dataset.id = id; b.setAttribute('role', 'radio');
      b.onclick = () => this.change({ surprise: id });
      this.picks.append(b);
    }
    surprise.append(this.picks);
    const talk = this.card('🎙️ Commentator');
    this.bird = el('button', 'switch');
    this.bird.type = 'button'; this.bird.setAttribute('role', 'switch');
    this.bird.onclick = () => this.change({ bird: !this.draft.bird });
    talk.append(this.bird);
    $('toNormal').onclick = () => this.change(NORMAL);
  }
  card(title) { const c = el('fieldset'); c.append(el('legend', '', title)); $('cards').append(c); return c; }
  open(settings) { this.draft = { ...settings }; this.draw(); $('cards').scrollTop = 0; }
  change(wish) {
    this.draft = applySettings(this.draft, wish);
    this.draw();
    this.timer ||= setTimeout(() => this.flush(), 80);
  }
  flush() { if (!this.timer) return; clearTimeout(this.timer); this.timer = null; this.send(this.draft); }
  draw() {
    for (const [k, { input, out, s }] of Object.entries(this.rows)) {
      const v = this.draft[k], p = toSlider(s, v), lo = Number(input.min), hi = Number(input.max), at = (n) => `${((n - lo) / (hi - lo)) * 100}%`;
      if (fromSlider(s, Number(input.value)) !== v) input.value = p; // leave the thumb alone while it is being dragged
      out.textContent = s.show(v); out.classList.toggle('odd', v !== s.normal);
      input.setAttribute('aria-valuetext', s.show(v));
      input.style.setProperty('--f', at(p)); input.style.setProperty('--n', at(toSlider(s, s.normal)));
    }
    for (const b of this.picks.children) {
      b.setAttribute('aria-checked', b.dataset.id === this.draft.surprise);
      b.disabled = b.dataset.id === 'isles' && !this.draft.islands;
    }
    this.bird.setAttribute('aria-checked', this.draft.bird);
    this.bird.textContent = `The Bird is ${this.draft.bird ? 'on' : 'off'}`;
  }
}
