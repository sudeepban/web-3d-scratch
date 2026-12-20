// The Deep in the browser: join, swim (our own diver moves at once, on this device), and show what the server says
// about everybody's air, the pearls, who is asleep and the end.
import { Controls } from '../../src/controls.js';
import { unlock, tone, hiss, arp, buzz, toggleMute, isMuted, audio } from '../../src/audio.js';
import { setMusic } from './music.js';
import { COLORS, COLOR_NAMES } from '../../src/palette.js';
import { Net, SEAT } from '../../src/net.js';
import { SEA, CABIN, DOWN, BUBBLERS, KINDS, HOLE, currentAt, hull, LAYERS, lightAt, setSea, map } from '../shared/sea.js';
import { FEEL, SWIM, arms, diver, swim, settle } from '../shared/swim.js';
import { mamaAt, pickTimes, riseTime, seat } from '../shared/pick.js';
import { FINS, GRAB, MATS, SHOP, USES, bagSize, enough, next, price } from '../shared/shop.js';
import { Awake } from '../shared/awake.js';
import { SKINS } from '../shared/looks.js';
import { SeaView } from './view.js';

const $ = (id) => document.getElementById(id), el = (tag, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const keep = { get: (k) => { try { return localStorage.getItem(k + SEAT); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k + SEAT, v); } catch { /* private window */ } } };
const TV = new URLSearchParams(location.search).has('tv'), FAR = 2.8;
const G = { id: 0, full: null, snap: null, at: 0, air: 1 }, others = new Map();
let me = diver(SEA.sub.x + 9, SEA.sub.y), turnNo = -1, st = 'swim', giving = 0, sinceWhoosh = false, awake = null, mark = null;
const view = new SeaView($('view'));
const controls = new Controls({ stickZone: $('stickZone'), dashZone: $('dashZone'), stick: $('stick'), dash: $('dash'), hold: true });
for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, unlock);
document.body.classList.toggle('tv', TV);
const stayOn = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); }; document.addEventListener('visibilitychange', stayOn); stayOn();

// ---------------------------------------------------------------- messages on the screen
const who = (id) => G.full?.divers.find((d) => d.id === id)?.name || 'Somebody';
function toast(text, cls = '') { const p = el('p', cls, text); $('toasts').append(p); while ($('toasts').children.length > 2) $('toasts').firstChild.remove(); setTimeout(() => p.remove(), 3800); }
let bannerT; function banner(text, small = '', secs = 2.6, low = false) { $('banner').classList.toggle('low', low); $('banner').replaceChildren(text, small ? el('small', '', small) : ''); $('banner').classList.add('on'); clearTimeout(bannerT); bannerT = setTimeout(() => $('banner').classList.remove('on'), secs * 1000); }
const sfx = {
  whoosh(p, v = 1) { hiss(0.35, 300, 1500 + 900 * p, 1.3 * v); tone(160, 420 + 260 * p, 0.22, 'sine', 0.22 * v); },
  pearl() { arp(660, [0, 4, 7, 12], 0.07, 0.25); }, home() { arp(523, [0, 4, 7, 12, 16], 0.08, 0.3); },
  asleep() { tone(420, 110, 0.9, 'sine', 0.35); tone(300, 80, 1.1, 'triangle', 0.2, 0.15); }, saved() { arp(392, [0, 4, 7, 12, 16, 19], 0.07, 0.3); },
  growl() { tone(90, 48, 1.3, 'sawtooth', 0.22); tone(96, 40, 1.5, 'sawtooth', 0.18, 0.1); hiss(0.9, 60, 220, 0.8); }, grab() { tone(70, 160, 0.25, 'sawtooth', 0.3); hiss(0.5, 200, 80, 1.6); },
  alarm() { for (let i = 0; i < 3; i++) tone(700, 480, 0.28, 'square', 0.12, i * 0.36); }, pop() { tone(500 + Math.random() * 300, 1200, 0.07, 'sine', 0.2); },
  heart() { tone(62, 42, 0.16, 'sine', 0.6); tone(58, 40, 0.16, 'sine', 0.45, 0.24); }, air() { tone(700 + Math.random() * 500, 1300, 0.06, 'sine', 0.06); },
  mark() { tone(880, 880, 0.1, 'triangle', 0.25); tone(1320, 1320, 0.2, 'triangle', 0.25, 0.1); }, rumble() { hiss(1.6, 80, 200, 1.6); },
  cry() { for (const [f, g, d, at, v] of [[150, 340, 1.3, 0, 0.5], [340, 120, 2.6, 1.2, 0.45], [95, 220, 1.6, 3.6, 0.35], [220, 70, 3, 5, 0.4]]) { tone(f, g, d, 'sine', v, at); tone(f * 1.5, g * 1.5, d, 'triangle', v * 0.12, at); tone(f * 2.02, g * 2, d, 'sine', v * 0.15, at + 0.03); } hiss(2.5, 300, 80, 0.15); }, // the big whale cry
  song() { for (const [f, g, d, at] of [[110, 175, 1.6, 0], [175, 98, 2, 1.7], [130, 262, 1.8, 4], [262, 147, 2.2, 5.9]]) { tone(f, g, d, 'sine', 0.42, at); tone(f * 2.01, g * 2, d, 'sine', 0.1, at + 0.05); } },
};
/** The baby whale sings. `v`: how loud, from 0 to 1. */
function sing(v) { for (const [f, g, d, at] of [[330, 494, 0.7, 0], [494, 415, 0.6, 0.7], [415, 622, 1.1, 1.3]]) { tone(f, g, d, 'sine', 0.3 * v, at); tone(f * 2.01, g * 2, d, 'sine', 0.06 * v, at + 0.04); } }
const met = new Set(); // the materials this player has seen
const MODES = ['roam', 'hunt', 'grip', 'flee', 'zoom'];
function onEvent(e) {
  const mine = e.id === G.id, n = who(e.id);
  if (e.k === 'bit') {
    tone(1250, 1180, 0.14, 'triangle', mine ? 0.22 : 0.08); tone(1880, 1800, 0.2, 'triangle', mine ? 0.16 : 0.05, 0.07); const m = MATS[e.m];
    if (mine && !met.has(e.m)) { met.add(e.m); toast(`${m.icon} You found ${m.name}! Bring it to the submarine.`, 'good'); }
  }
  if (e.k === 'full-bag' && mine) toast(`You can carry ${bagSize(G.snap?.up)} things. Bring them home first!`);
  if (e.k === 'stored') { for (let i = 0; i < e.bag.length; i++) tone(700 + i * 160, 690 + i * 160, 0.16, 'triangle', 0.2, i * 0.09); $('metal').classList.remove('got'); void $('metal').offsetWidth; $('metal').classList.add('got'); toast(`${mine ? 'You' : n} brought ${[...e.bag].map((k) => MATS[k].icon).join('')}`, 'good'); }
  if (e.k === 'built') { const w = SHOP[e.what], s = w.steps[Math.min(e.n, w.steps.length) - 1]; for (let i = 0; i < 4; i++) tone(300 + i * 60, 180, 0.09, 'square', 0.12, i * 0.14); sfx.home(); banner(`${w.icon} ${s.name}!`, s.text, 2.6); }
  if (e.k === 'horn') { for (const f of [220, 277, 330]) tone(f, f * 0.98, 0.9, 'sawtooth', 0.13); tone(110, 108, 1, 'sawtooth', 0.2); toast(`📣 ${mine ? 'You' : n} scared the octopus away!`, 'good'); }
  if (e.k === 'rumble') { hiss(2.6, 50, 130, 1.4); tone(48, 70, 2.6, 'sawtooth', 0.12); toast('🌋 A volcano rumbles…'); }
  if (e.k === 'erupt') { hiss(2.4, 120, 500, 1.6); tone(90, 40, 1.2, 'sawtooth', 0.2); toast('🌋 It erupts! Fresh air!', 'good'); }
  if (e.k === 'dormant') toast('🌋 A volcano fell asleep.');
  if (e.k === 'full') { sfx.pearl(); if (mine) banner('The bell is full!', 'Bring the air to the submarine', 3); else toast('The bell is full of air!', 'good'); }
  if (e.k === 'poured') { sfx.home(); hiss(1.2, 900, 300, 0.7); toast(`The submarine got ${e.n.toFixed(1)} tanks of air!`, 'good'); if (e.left) toast(`You can use the bell ${e.left === 1 ? 'one more time' : `${e.left} more times`}`); else { [2600, 3400, 2100, 4200].forEach((f, i) => tone(f, f * 0.6, 0.18, 'triangle', 0.14, 0.25 + i * 0.05)); toast('🔔 The bell broke! You can build a new one.', 'bad'); } }
  if (e.k === 'no-room' && mine) toast('The submarine is full. The bell keeps its air for later!');
  if (e.k === 'hunt') { sfx.growl(); if (mine) { banner('The octopus!', 'Swim! It is too big for narrow caves, and afraid of the submarine', 3); buzz([60, 60, 60, 60, 200]); } else toast(`The octopus is after ${n}!`, 'bad'); }
  if (e.k === 'aim') { tone(70, 210, 0.55, 'sawtooth', mine ? 0.26 : 0.08); if (mine) { buzz(90); if (!met.has('aim')) { met.add('aim'); toast('It is going to jump. WHOOSH away!', 'bad'); } } }
  if (e.k === 'grip') { sfx.grab(); if (mine) { banner('It has you!', 'Tap WRIGGLE, again and again!', 2.2, true); buzz(400); } else { banner(`The octopus has ${n}!`, 'WHOOSH right into it!', 2.4, true); buzz(150); } }
  if (e.k === 'free') { sfx.saved(); $('banner').classList.remove('on'); toast(mine ? (e.by ? `${who(e.by)} saved you!` : 'You got away!') : e.by === G.id ? `You saved ${n} from the octopus!` : e.by ? `${who(e.by)} saved ${n}!` : `${n} got away!`, 'good'); }
  if (e.k === 'zoom') { hiss(0.9, 1800, 120, mine ? 1.6 : 0.5); tone(150, 36, 1.1, 'sawtooth', mine ? 0.3 : 0.1); if (mine) { buzz([60, 30, 200]); setTimeout(() => banner('What was THAT?', 'Something big shot down into the deep…', 2.6, true), 1100); } else toast(`Something big shot past ${n}…`); }
  if (e.k === 'shoo') toast(mine ? 'You scared the octopus away!' : `${n} scared the octopus away!`, 'good');
  if (e.k === 'sting') { tone(900, 200, 0.18, 'square', mine ? 0.18 : 0.05); if (mine) { toast('Ouch! A jellyfish.', 'bad'); buzz(90); const a = Math.atan2(me.y - e.y, me.x - e.x); me.vx = Math.cos(a) * 9; me.vy = Math.sin(a) * 9; } }
  if (e.k === 'eel' && mine) { tone(1400, 2100, 0.1, 'square', 0.07); tone(1400, 2100, 0.1, 'square', 0.07, 0.14); buzz(40); if (!met.has('eel')) { met.add('eel'); toast('👀 Something looks out of that hole…', 'bad'); } }
  if (e.k === 'bite' && e.safe) { if (mine) { tone(180, 320, 0.2, 'triangle', 0.3); toast('🛡️ The eel can\'t bite through your suit!', 'good'); } }
  else if (e.k === 'bite') { hiss(0.16, 2400, 500, mine ? 1.6 : 0.3); tone(260, 90, 0.16, 'sawtooth', mine ? 0.3 : 0.06); if (mine) { toast('Snap! A moray eel bit you.', 'bad'); buzz([120, 40, 80]); const a = Math.atan2(me.y - e.y, me.x - e.x); me.vx = Math.cos(a) * 10; me.vy = Math.sin(a) * 10; } else toast(`A moray eel bit ${n}!`); }
  if (e.k === 'lure') { tone(880, 120, 0.4, 'sine', mine ? 0.25 : 0.06); tone(60, 45, 0.5, 'sawtooth', mine ? 0.3 : 0.05); if (mine) buzz(60); }
  if (e.k === 'chomp') { hiss(0.2, 1800, 300, mine ? 1.6 : 0.3); tone(190, 60, 0.22, 'sawtooth', mine ? 0.34 : 0.07); if (mine) { banner('CHOMP!', 'That was no pearl! It was an anglerfish', 2.6, true); buzz([150, 40, 100]); const a = Math.atan2(me.y - e.y, me.x - e.x); me.vx = Math.cos(a) * 11; me.vy = Math.sin(a) * 11; } else toast(`An anglerfish bit ${n}!`, 'bad'); }
  if (e.k === 'pinch') { tone(1300, 700, 0.06, 'square', 0.14); tone(1500, 800, 0.06, 'square', 0.12, 0.09); if (mine) { toast('🦀 Ouch! The thief crab pinched you. WHOOSH into it!', 'bad'); buzz([50, 40, 50]); const a = Math.atan2(me.y - e.y, me.x - e.x); me.vx = Math.cos(a) * 7; me.vy = Math.abs(Math.sin(a)) * 7 + 2; } }
  if (e.k === 'steal' && Math.hypot(e.x - me.x, e.y - me.y) < 16) { tone(500, 900, 0.08, 'triangle', 0.16); if (!met.has('crab')) { met.add('crab'); toast(`🦀 A crab steals your ${MATS[e.m].name}! WHOOSH into it!`, 'bad'); } }
  if (e.k === 'crab') { for (let i = 0; i < 4; i++) tone(700 - i * 110, 420 - i * 60, 0.09, 'square', 0.13, i * 0.07); if (e.n) toast(mine ? '🦀 Bonk! The crab drops everything' : `🦀 ${n} got your things back from the crab!`, 'good'); else if (mine) toast('🦀 Bonk!', 'good'); }
  if (e.k === 'asleep') { sfx.asleep(); if (mine) buzz([200, 80, 200]); else { toast(`${n} passed out! Hurry!`, 'bad'); buzz(150); } }
  if (e.k === 'awake') { sfx.saved(); toast(mine ? (e.in ? (e.by && e.by !== G.id ? `${who(e.by)} brought air! You are awake again.` : 'Air! You are awake again.') : e.by ? `${who(e.by)} woke you up! You are dizzy: go to the submarine.` : 'Phew! The bubbles woke you up.') : e.by === G.id ? `You saved ${n}!` : e.by ? `${who(e.by)} saved ${n}!` : `${n} is awake again!`, 'good'); }
  if (e.k === 'captain') { sfx.mark(); if (mine) banner('You steer the buoy!', 'Light the way for your friends. Tap SHOW to point at something.', 3.4); else toast(`Captain ${n} steers the buoy`); }
  if (e.k === 'aboard') { sfx.home(); if (mine) banner('You are safe inside!', 'You are dizzy: in the water you only last 30 seconds. Medicine helps!', 5); else toast(e.by === G.id ? `You brought ${n} home!` : `${n} is safe on board`, 'good'); }
  if (e.k === 'in' || e.k === 'go') { hiss(0.5, e.k === 'in' ? 900 : 300, e.k === 'in' ? 250 : 1100, mine ? 0.9 : 0.25); tone(150, 95, 0.16, 'square', mine ? 0.14 : 0.04, 0.12); }
  if (e.k === 'dizzy' && mine) { buzz([80, 60, 80]); sfx.alarm(); toast('You feel dizzy! Go inside, or take medicine.', 'bad'); }
  if (e.k === 'cured') { sfx.saved(); toast(mine ? '💊 You feel fine again!' : `💊 ${n} feels fine again!`, 'good'); }
  if (e.k === 'faint') { if (mine) banner('No air left in here!', 'Pop the bubbles! A friend can bring air to the submarine', 3); else { toast(`${n} passed out in the submarine! Bring air!`, 'bad'); buzz(150); } }
  if (e.k === 'snap') { tone(900, 140, 0.09, 'square', 0.22); tone(1500, 300, 0.07, 'square', 0.14, 0.04); hiss(0.14, 3000, 600, 0.9); const o = others.get(e.id); if (o) view.snap(o.sx, o.sy); if (mine) { banner('🪢 SNAP!', 'The rope broke. You can build a new one', 2.6); buzz([30, 40, 90]); } else toast('🪢 SNAP! The rescue rope broke', 'bad'); }
  if (e.k === 'grab' && e.rope) { hiss(0.25, 700, 2600, 0.8); tone(240, 620, 0.2, 'triangle', 0.16); }
  if (e.k === 'grab') toast(mine ? `${e.rope ? 'Caught! ' : ''}You are carrying ${who(e.to)}. Swim to the submarine!` : e.to === G.id ? `${n} is carrying you. Keep tapping!` : `${n} is carrying ${who(e.to)}`);
  if (e.k === 'pearl') { if (e.home) sfx.home(); else sfx.pearl(); toast(e.home ? (HOLE ? 'Pearl on board! ⚡ A thruster has power' : 'Pearl on board!') : mine ? 'You found a pearl! Bring it to the submarine.' : `${n} found a pearl!`, e.home ? 'good' : ''); }
  if (e.k === 'empty') { sfx.alarm(); toast('The submarine is out of air!', 'bad'); buzz([80, 60, 80]); }
  if (e.k === 'layer') { mark = null; const k = KINDS[G.full?.map[0]] || KINDS.reef; banner(k.name, `Layer ${e.n} of ${LAYERS}. ${k.hint}`, 4.2); sfx.home(); }
  if (e.k === 'baby') { sfx.saved(); sing(0.5); banner(mine ? 'You found the baby whale!' : `${n} found the baby whale!`, mine ? 'It follows you. Bring it to the submarine!' : 'Everybody back to the submarine!', 4); }
  if (e.k === 'mark') { mark = { x: e.x, y: e.y, t: performance.now() }; sfx.mark(); if (!mine) toast(`Captain ${n}: look here!`); }
  if (e.k === 'vote') { sfx.mark(); buzz(60); if (!e.id) toast('All the pearls are on board!', 'good'); else if (!mine) toast(`${n} wants to go deeper`); }
  if (e.k === 'voted') { if (e.go) { sfx.home(); banner('We go deeper!', 'Everybody into the submarine', 3); } else { tone(500, 380, 0.3, 'triangle', 0.25); banner('We stay a little longer', e.yes && e.yes === e.no ? 'It is a tie. Vote again at the submarine' : 'Ready? Press Go deeper at the submarine', 3.4); } }
  if (e.k === 'phase' && e.phase === 'down') { banner('Going down!', HOLE ? 'All thrusters on: into the hole we go!' : 'The pearls light up the engine', 4, true); sfx.rumble(); }
  if (e.k === 'phase' && e.phase === 'whale') { if (G.full?.won) { sfx.saved(); banner('The baby is home!', 'Listen, somebody is coming…', 3.4); } else if (G.full?.picks.length) banner('Listen…', 'Somebody heard you', 2.4); else banner('Everything goes dark…', '', 2); if (G.full?.won) sfx.song(); else sfx.cry(); if (!G.full?.picks.length) setTimeout(() => banner('The mama whale!', '', 3), 4200); }
}

// ---------------------------------------------------------------- the sea of this layer
let shown = 'reef:0', songAt = 0, humAt = 0;
function showSea(kind, seed) { const k = `${kind}:${seed}`; if (k === shown || !KINDS[kind]) return; shown = k; setSea(kind, seed); view.build(); }

// ---------------------------------------------------------------- network
function onMessage(m) {
  if (m.t === 'you') { G.id = m.id; turnNo = -1; keep.set('deepIn', '1'); }
  else if (m.t === 'full-house') $('join').querySelector('h1').textContent = 'The sea is full';
  else if (m.t === 'full') { G.full = m; if (!['whale', 'over'].includes(m.phase)) showSea(...m.map); }
  else if (m.t === 'notes') showNotes(m.list, m.news);
  else if (m.t === 'hold') showHold(m);
  else if (m.t === 'ev') m.e.forEach(onEvent);
  else if (m.t === 's') {
    G.snap = m; G.at = performance.now();
    for (const d of m.d) {
      const o = others.get(d.i); if (!o) { others.set(d.i, { ...d, sx: d.x, sy: d.y }); continue; }
      const { sx, sy } = o; if (d.w !== o.w && d.i !== G.id) { view.whoosh(d.i, { x: sx, y: sy, a: d.a }, 0.6); if (Math.hypot(sx - me.x, sy - me.y) < 18) sfx.whoosh(0.5, 0.35); }
      Object.assign(o, { rp: 0 }, d, Math.hypot(d.x - sx, d.y - sy) > 9 ? { sx: d.x, sy: d.y } : { sx, sy });
    }
    for (const id of others.keys()) if (!m.d.some((d) => d.i === id)) others.delete(id);
    const d = others.get(G.id);
    if (d && d.n !== turnNo) { // the server moved us: a new dive, asleep, awake again or on board
      const was = st, a = me.a; turnNo = d.n; st = d.s; if (!(was === 'swim' && st === 'out')) { me = diver(d.x, d.y); me.a = a; }
      giving = 0; awake = st === 'out' || d.ft ? new Awake() : null; $('awake').querySelector('span').textContent = d.ft ? 'Tap the bubbles until a friend brings air to the submarine' : 'Tap the bubbles'; $('awake').querySelectorAll('i').forEach((b) => b.remove()); controls.release();
    }
  }
}
let soonAt = 0; // when the game restarts for a new feature
const net = new Net(onMessage, (ok, why = 'Reconnecting…') => { if (!ok) { soonAt = 0; $('update').hidden = true; } $('net').hidden = ok; $('net').textContent = why; $('net').onclick = () => { if (why !== 'Reconnecting…') location.reload(); }; });
let color = Number(keep.get('deepColor') ?? Math.floor(Math.random() * 8)) || 0;
const paintColors = () => [...$('colors').children].forEach((b, i) => b.setAttribute('aria-checked', i === color));
COLORS.forEach((c, i) => { const b = el('button'); b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', COLOR_NAMES[i].split(',')[0]); b.onclick = () => { color = i; paintColors(); dressed(); }; $('colors').append(b); }); paintColors();
$('name').value = keep.get('name') || '';
// hats and patterns, with a picture of your diver
let hat = Number(keep.get('deepHat')) || 0, suit = Number(keep.get('deepSuit')) || 0, skin = Number(keep.get('deepSkin') ?? 1), editing = false;
const picks = (id, list, get, set) => { const paint = () => [...$(id).children].forEach((b, i) => b.setAttribute('aria-checked', i === get())); list.forEach(([label, name], i) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name); b.onclick = () => { set(i); paint(); dressed(); }; $(id).append(b); }); paint(); };
const dressed = () => view.portrait({ color, hat, suit, skin }, $('me'));
picks('skins', SKINS.map((c, i) => ['', `Skin tone ${i + 1} of ${SKINS.length}`]), () => skin, (v) => { skin = v; }); SKINS.forEach((c, i) => $('skins').children[i].style.setProperty('--c', c));
picks('suits', [['Plain', 'Plain suit'], ['Stripes', 'Striped suit'], ['Orca', 'Suit like an orca'], ['Dots', 'Suit with dots'], ['Star', 'Suit with a star']], () => suit, (v) => { suit = v; });
picks('hats', [['🚫', 'No hat'], ['👑', 'Crown'], ['🎩', 'Top hat'], ['🥳', 'Party hat'], ['🐰', 'Bunny ears'], ['🌼', 'Flower'], ['🪓', 'Viking helmet'], ['🚁', 'Propeller cap'], ['🏴‍☠️', 'Pirate hat'], ['🦈', 'Shark fin']], () => hat, (v) => { hat = v; }); dressed();
const profile = () => ({ name: $('name').value.trim() || 'Diver', color, hat, suit, skin }), join = () => net.join(profile());
$('lookBtn').onclick = () => { editing = true; const d = G.full?.divers.find((o) => o.id === G.id); if (d) { color = d.color; paintColors(); dressed(); } $('in').textContent = 'Ready'; }; $('join').addEventListener('keydown', (e) => e.stopPropagation()); $('join').addEventListener('keyup', (e) => e.stopPropagation());
$('join').querySelector('form').onsubmit = (e) => { e.preventDefault(); keep.set('name', $('name').value.trim()); keep.set('deepColor', color); keep.set('deepHat', hat); keep.set('deepSuit', suit); keep.set('deepSkin', skin); $('name').blur(); if (editing) { editing = false; net.profile = profile(); net.send({ t: 'look', ...net.profile }); } else join(); if (touch) goFull(); };
if (!TV && keep.get('deepIn')) join(); // the page was closed for a moment
// full screen: the button, and by itself on a phone when you jump in. Not every phone can do it (an iPhone can't)
const touch = matchMedia('(pointer: coarse)').matches, isFull = () => !!document.fullscreenElement;
async function goFull() { if (!document.fullscreenEnabled || isFull()) return; try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* the game works without it too */ } }
$('fs').hidden = !document.fullscreenEnabled; $('fs').onclick = () => (isFull() ? document.exitFullscreen() : goFull());
document.addEventListener('fullscreenchange', () => $('fs').setAttribute('aria-label', isFull() ? 'Leave full screen' : 'Full screen'));
$('start').onclick = $('again').onclick = () => { if (touch) goFull(); net.send({ t: 'start' }); };
$('toLobby').onclick = () => net.send({ t: 'lobby' }); // back to swimming about, to wait for friends or change your looks
// "We are in a game": a new version of the game waits until this is not ticked any more
const holds = [...document.querySelectorAll('.hold input')]; 
for (const b of holds) b.onchange = () => net.send({ t: 'hold', on: b.checked });
$('update').querySelector('button').onclick = () => net.send({ t: 'hold', on: true });
function countdown() { $('update').hidden = !soonAt; if (soonAt) $('update').querySelector('b').textContent = `A new feature is ready! Restarting in ${Math.max(0, Math.ceil((soonAt - performance.now()) / 1000))}…`; }
setInterval(countdown, 250);
function showHold(m) {
  for (const b of holds) b.checked = m.on;
  document.querySelector('.holdSay').textContent = m.on ? `Ticked by ${m.by}. ${m.ready ? 'A new feature is waiting: take the tick away to get it!' : 'New features will wait until you take the tick away.'}` : 'Not ticked: the game restarts when a new feature is ready.';
  soonAt = m.soon ? performance.now() + m.soon : 0; countdown();
}
const sound = () => { $('mute').textContent = isMuted() ? '🔇 Sound is off' : '🔊 Sound is on'; }; $('mute').onclick = () => { toggleMute(); sound(); }; sound();
// a note about the game, for whoever is building it
let seen = Number(keep.get('deepRead')) || 0, readNow = 0;
function showNotes(list, news) {
  readNow = news; const fresh = readNow > seen; $('noteBtn').classList.toggle('news', fresh && $('note').hidden);
  $('notes').replaceChildren(...list.map((o) => { const li = el('li', o.added ? 'added' : o.read ? 'read' : ''), head = el('b', '', ''); head.append(el('span', '', o.name), el('em', '', o.added ? '✅ Added' : o.read ? '👀 Read' : 'Sent')); li.append(head, el('p', '', o.text)); if (o.answer) li.append(el('p', '', `Claude: ${o.answer}`)); return li; }));
}
$('noteBtn').onclick = () => { $('note').hidden = false; seen = readNow; keep.set('deepRead', seen); $('noteBtn').classList.remove('news'); $('noteText').focus(); }; $('noteNo').onclick = $('noteX').onclick = () => { $('noteText').blur(); $('note').hidden = true; }; $('note').onclick = (e) => { if (e.target === $('note')) $('noteNo').click(); };
for (const n of ['keydown', 'keyup']) $('note').addEventListener(n, (e) => { e.stopPropagation(); if (e.key === 'Escape') $('noteNo').click(); }); // typing must not steer the diver
$('note').querySelector('form').onsubmit = (e) => { e.preventDefault(); const text = $('noteText').value.trim(); if (text) { net.send({ t: 'note', text }); toast('Thank you! Your note is saved.', 'good'); } $('noteText').value = ''; $('noteText').blur(); $('note').hidden = true; };
fetch('/api/info').then((r) => r.json()).then((i) => { $('qr').lastElementChild.textContent = i.url.replace('http://', ''); }).catch(() => {});

// ---------------------------------------------------------------- helping a friend: give air (hold) and carry (tap)
const near = (ok, bd = FAR) => { let best = null; for (const o of others.values()) if (o.i !== G.id && ok(o)) { const d = Math.hypot(o.sx - me.x, o.sy - me.y); if (d < bd) { bd = d; best = o; } } return best; };
let filling = false; $('airBtn').onclick = () => { filling = !filling; }; // air from the submarine
let holding = false; const hold = (v) => { holding = v; $('give').classList.toggle('on', v); };
$('give').addEventListener('pointerdown', (e) => { e.preventDefault(); hold(true); try { $('give').setPointerCapture(e.pointerId); } catch { /* gone */ } });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('give').addEventListener(n, () => hold(false));
$('grab').addEventListener('pointerdown', (e) => { e.preventDefault(); net.send({ t: 'grab' }); });
addEventListener('keydown', (e) => { if (e.repeat || e.target.tagName === 'INPUT') return; if (e.code === 'KeyE') hold(true); if (e.code === 'KeyR' && !$('airBtn').hidden) filling = !filling; if (e.code === 'KeyQ') net.send({ t: 'grab' }); if (e.code === 'KeyY' || e.code === 'KeyN') net.send({ t: 'vote', v: e.code === 'KeyY' }); if (e.code === 'KeyF') net.send({ t: 'hatch' }); });
addEventListener('keyup', (e) => { if (e.code === 'KeyE') hold(false); }); addEventListener('blur', () => hold(false));

// ---------------------------------------------------------------- the workshop
let wares = '';
const count = (bag) => Object.keys(MATS).filter((k) => bag[k]).map((k) => `${bag[k]}\u00a0${MATS[k].icon}`).join('  ');
function drawShop(s) {
  const key = JSON.stringify([s.m, s.up]); if (key === wares) return; wares = key; $('have').textContent = count(s.m) || 'nothing yet';
  $('wares').replaceChildren(...Object.entries(SHOP).map(([k, w]) => {
    const go = next(k, s.up), show = go || w.steps.at(-1), b = el('button'), mid = el('div'), end = el('em', go ? '' : 'done', go ? '' : '✓ Built'); b.type = 'button'; b.disabled = !go || !enough(go.cost, s.m);
    mid.append(el('b', '', show.name), el('span', '', show.text)); if (go) for (const m in go.cost) end.append(el('i', (s.m[m] || 0) >= go.cost[m] ? 'ok' : '', `${go.cost[m]} ${MATS[m].icon}`));
    const gone = go && Object.keys(go.cost).find((m) => (s.m[m] || 0) < go.cost[m] && MATS[m].where); if (gone) mid.append(el('small', '', `${MATS[gone].icon} ${MATS[gone].name}: ${KINDS[MATS[gone].where].name}`));
    b.append(el('i', '', w.icon), mid, end); b.onclick = () => net.send({ t: 'buy', k }); return b;
  }));
}
$('shopBtn').onclick = () => { wares = ''; $('shop').hidden = false; }; $('shopNo').onclick = $('shopX').onclick = () => { $('shop').hidden = true; }; $('shop').onclick = (e) => { if (e.target === $('shop')) $('shop').hidden = true; };
$('yes').onclick = () => net.send({ t: 'vote', v: true }); $('no').onclick = () => net.send({ t: 'vote', v: false }); $('deepBtn').onclick = () => net.send({ t: 'deeper' });
$('inBtn').onclick = () => net.send({ t: 'hatch' }); $('helmBtn').onclick = () => net.send({ t: 'helm' }); $('medBtn').onclick = () => net.send({ t: 'med' });
$('hornBtn').onclick = () => net.send({ t: 'horn' });
$('bellBtn').onclick = () => { net.send({ t: 'bell' }); tone(620, 600, 0.5, 'sine', 0.2); tone(1240, 1200, 0.4, 'sine', 0.1); };

// ---------------------------------------------------------------- stay awake: tap the bubbles
/** A bubble cut like a gem, in the style of the rest of the sea. */
function gemPicture(from, to) {
  const at = (n, r, o = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + o; return [50 + Math.cos(a) * r * (1 - (i % 3) * 0.025), 50 + Math.sin(a) * r * (1 - ((i + 1) % 3) * 0.025)]; }), out = at(10, 50), mid = at(5, 27, 0.3), c = [47, 46], tri = [];
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; tri.push([mid[i], out[2 * i], out[2 * i + 1]], [mid[i], out[2 * i + 1], mid[j]], [mid[j], out[2 * i + 1], out[(2 * i + 2) % 10]], [c, mid[i], mid[j]]); }
  const mix = (k) => `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * k)).join()})`;
  const paths = tri.map((t, i) => { const x = (t[0][0] + t[1][0] + t[2][0]) / 150 - 1, y = (t[0][1] + t[1][1] + t[2][1]) / 150 - 1, k = Math.min(1, Math.max(0, 0.36 - x * 0.45 - y * 0.6 + (i % 4) * 0.05)), f = mix(k); return `<path d="M${t.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}Z" fill="${f}" stroke="${f}" stroke-width=".6"/>`; }).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>${paths}<path d='M${out[0].join(' ')}L${out[1].join(' ')}L${out[2].join(' ')}L${out[3].join(' ')}L64 88L80 75L90 58Z' fill='${mix(1)}' opacity='.55'/><path d='M18 42L22 27L35 16L49 13L37 23L27 33Z' fill='#fff' opacity='.8'/><path d='M27 33L37 23L41 34L31 43Z' fill='#fff' opacity='.28'/><path d='M19 50L23 47L24 53L20 55Z' fill='#fff' opacity='.7'/><path d='M68 24L70 30L76 32L70 34L68 40L66 34L60 32L66 30Z' fill='#fff' opacity='.9'/></svg>`)}")`;
}
$('awake').style.setProperty('--gem', gemPicture([9, 14, 46], [112, 138, 224])); $('awake').style.setProperty('--tough', gemPicture([44, 8, 46], [236, 130, 220]));
$('awake').addEventListener('pointerdown', (e) => {
  e.preventDefault(); const b = e.target.closest('i'); if (!b || !awake) return;
  if (awake.tap(Number(b.dataset.id))) { b.classList.add('pop'); delete b.dataset.id; setTimeout(() => b.remove(), 170); }
  sfx.pop(); buzz(12);
});
function drawAwake() {
  const W = innerWidth, H = innerHeight, box = $('awake');
  for (const b of awake.list) {
    let e = box.querySelector(`[data-id="${b.id}"]`); if (!e) { e = el('i'); e.dataset.id = b.id; box.append(e); }
    e.classList.toggle('tough', b.hp > 1); e.style.transform = `translate(${b.u * W}px, ${b.v * H}px) scale(${Math.max(0.54, (2 * Math.sqrt((b.s * W * H) / Math.PI)) / 100)})`;
  }
}

// ---------------------------------------------------------------- names, and arrows to what is out of the picture
const tags = new Map(); let placed = [];
function tag(key, { x, y, up = 0, text, ring = -1, help = false, always = false }) {
  let [px, py] = view.spot(x, y); const W = innerWidth, H = innerHeight, m = 30, off = px < m || px > W - m || py < 60 || py > H - 20; py -= up;
  if (off ? !always : py < 84 && !help) return; // in the picture, but its name would cover the numbers at the top
  let t = tags.get(key); if (!t) { t = { e: el('div'), arrow: el('span', 'arrow', '➤'), ring: el('span', 'ring'), text: el('span') }; t.e.append(t.arrow, t.ring, t.text); $('tags').append(t.e); tags.set(key, t); }
  t.seen = true; if (t.text.textContent !== text) t.text.textContent = text; t.ring.style.display = ring < 0 ? 'none' : ''; t.ring.style.setProperty('--v', ring); t.e.className = `${help ? 'help' : ''} ${off ? 'off' : ''}`;
  if (off) { t.arrow.style.transform = `rotate(${Math.atan2(py - H / 2, px - W / 2)}rad)`; const w = t.e.offsetWidth / 2 + 8; px = Math.min(W - w, Math.max(w, px));
    const side = !TV && (px - w < 220 || px + w > W - 220), mid = Math.abs(px - W / 2) < w + Math.min(200, W * 0.4); // at the very edge, but not under the numbers, the stick or the buttons
    py = Math.min(H - (side ? 190 : 12), Math.max(mid || (W < H) ? 122 : px > W / 2 ? 172 : 46, py)); while (placed.some((o) => Math.abs(o[0] - px) < o[2] + w && Math.abs(o[1] - py) < 32)) py += 33; placed.push([px, py, w]); } else py = Math.max(py, 122);
  t.e.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
}

// ---------------------------------------------------------------- every picture
const input = { x: 0, y: 0, kick: null }; let last = performance.now(), left = 0, held = 0, was = false, kick = null, px = me.x, py = me.y, sent = 0, beat = 0, told = false, told2 = 0, showAt = 0, heartAt = 0;
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, now - last) / 1000), t = now / 1000; last = now;
  const s = G.snap, mine = others.get(G.id), playing = !!mine, phase = s?.ph || 'free', ends = phase === 'whale' ? s.pt + (now - G.at) / 1000 : phase === 'over' ? 99 : -1;
  // first the mama whale picks up everybody who passed out (`saving`: how far she is), then she comes for the submarine
  const picks = (ends >= 0 && G.full?.picks) || [], plan = pickTimes(picks), saving = ends >= 0 && ends < plan.end ? ends : -1, after = ends >= plan.end ? ends - plan.end : -1;
  // then she carries the submarine up through every layer we came down (`rise`: from 0 to 1), and after that into the sun
  const rt = riseTime(s?.l || 1), rise = rt && after >= 5 && after < 5 + rt ? (after - 5) / rt : -1, whale = rise >= 0 ? 5 : after >= 5 + rt ? after - rt : after, deepest = s?.l || 1, passing = rise >= 0 ? deepest - rise * (deepest - 1) : 0;
  if (rise >= 0 && Math.ceil(passing - 0.05) !== G.passed) { G.passed = Math.ceil(passing - 0.05); const k = G.full?.trail?.[G.passed - 1]; if (G.passed < deepest) banner(`Layer ${G.passed}`, KINDS[k]?.name || '', 0.9, true); } else if (rise < 0) G.passed = 0;
  const fainted = !!mine?.ft, free = playing && ends < 0 && phase !== 'down', grip = !!mine?.k, swimming = free && st === 'swim' && !grip, diving = phase === 'dive'; controls.setEnabled(free && st !== 'out' && !fainted);
  if (ends >= 0) awake = null; else told2 = 0;

  // the button: hold and let go to whoosh; the Captain taps it to show a place
  if (controls.dropped) { controls.dropped = false; held = 0; was = false; }
  if (controls.fresh) { controls.fresh = false; if (grip) { sinceWhoosh = true; sfx.pop(); buzz(15); was = false; } else if (st === 'sub') { if (now > showAt) { showAt = now + 5200; net.send({ t: 'mark', x: me.x, y: me.y }); } was = false; } else { if (!controls.held) kick = 0; was = controls.held; } held = 0; }
  if (controls.held && swimming && !mine.h) held += dt; else if (was) { was = false; if (!controls.held) kick = Math.min(1, held / SWIM.CHARGE); held = 0; }
  if (mine?.h || !swimming) kick = null;

  const feel = { ...FEEL, speed: FEEL.speed * FINS[s?.up?.fins || 0] * (mine?.h ? (mine.rp ? 1.1 : 0.72) : s?.bl?.[2] === G.id && G.id ? 0.88 : 1) * (mine && mine.o < 0.12 && diving ? 0.82 : 1) };
  input.x = controls.x; input.y = -controls.z; left += dt;
  while (left >= SWIM.STEP) {
    left -= SWIM.STEP; px = me.x; py = me.y;
    if (!free) { me.vx *= 0.95; me.vy *= 0.95; } else if (st === 'in') { // walking about in the submarine
      me.vx += (input.x * 3 - me.vx) * 0.2; const to = me.x + me.vx * SWIM.STEP; me.x = Math.min(SEA.sub.x + CABIN[1], Math.max(SEA.sub.x + CABIN[0], to)); if (me.x !== to) me.vx = 0; me.y = SEA.sub.y; me.vy = 0;
    } else if (st === 'sub') { // the Captain's lamp: a little faster than a diver, but it has to go round the rocks too
      me.vx += (input.x * 9 - me.vx) * 0.06; me.vy += (input.y * 9 - me.vy) * 0.06; me.x += me.vx * SWIM.STEP; me.y += me.vy * SWIM.STEP; settle(me, 0.45);
    } else if (st === 'out' || grip) { me.x += (mine.x - me.x) * 0.12; me.y += (mine.y - me.y) * 0.12; me.vx = mine.vx; me.vy = mine.vy; } else {
      if (kick !== null && !me.rest) { input.kick = kick; view.whoosh(G.id, me, kick); sfx.whoosh(kick); sinceWhoosh = true; document.body.classList.add('whooshed'); kick = null; }
      swim(me, input, SWIM.STEP, feel); input.kick = null; { const [ax, ay] = currentAt(me.x, me.y); me.vx += ax * SWIM.STEP; me.vy += ay * SWIM.STEP; } // the current out of the hole
      for (const o of others.values()) if (o.i !== G.id && (o.s === 'swim' || o.s === 'out') && !o.b && !o.h && !mine.h && !o.k) { // divers are soft, but nobody swims through a friend
        const dx = me.x - o.sx, dy = me.y - o.sy, d = Math.hypot(dx, dy) || 0.01, deep = 1.3 - d; if (deep <= 0) continue;
        const ux = d < 0.05 ? (G.id > o.i ? 1 : -1) : dx / d, uy = d < 0.05 ? 0 : dy / d, into = me.vx * ux + me.vy * uy; me.x += ux * deep * 0.2; me.y += uy * deep * 0.2; if (into < 0) { me.vx -= ux * into * 1.15; me.vy -= uy * into * 1.15; if (into < -5) tone(170, 90, 0.12, 'sine', 0.25); } settle(me);
      }
      if (me.bump > 6) tone(110, 60, 0.12, 'sine', 0.25);
    }
  }
  const k = left / SWIM.STEP, x = px + (me.x - px) * k, y = py + (me.y - py) * k, effort = Math.min(1, Math.hypot(controls.x, controls.z)), charge = Math.min(1, held / SWIM.CHARGE); if (effort > 0.5) document.body.classList.add('moved');

  // everybody else glides towards where they are by now
  const age = Math.min(0.25, (now - G.at) / 1000), list = [], angleOf = (id) => (id === G.id ? me.a : others.get(id)?.a ?? 0);
  for (const o of others.values()) {
    const f = G.full?.divers.find((d) => d.id === o.i); if (!f) continue;
    if (o.i === G.id) { o.sx = x; o.sy = y; list.push({ id: o.i, color: f.color, hat: f.hat, suit: f.suit, skin: f.skin, st, x, y, vx: me.vx, vy: me.vy, a: me.a, effort: st === 'swim' ? effort : 0, charge, asleep: st === 'out', held: grip, dizzy: st === 'swim' && !!mine?.t, hug: !!mine?.h, tow: st === 'out' && o.b ? angleOf(o.b) : undefined }); continue; }
    const c = o.b && others.get(o.b), ca = c && (c.i === G.id ? me.a : c.a), [gx, gy] = c ? arms(c.sx, c.sy, ca) : [o.x + o.vx * age, o.y + o.vy * age], q = 1 - Math.exp(-(c ? (Math.hypot(c.sx - o.sx, c.sy - o.sy) > 2 ? 6 : 18) : 13) * dt);
    o.sx += (gx - o.sx) * q; o.sy += (gy - o.sy) * q;
    list.push({ id: o.i, color: f.color, hat: f.hat, suit: f.suit, skin: f.skin, st: o.s, x: o.sx, y: o.sy, vx: o.vx, vy: o.vy, a: o.a, effort: Math.min(1, Math.hypot(o.vx, o.vy) / 5), charge: o.q, asleep: o.s === 'out', held: !!o.k, dizzy: o.s === 'swim' && !!o.t, hug: !!o.h, tow: c ? ca : undefined });
  }
  for (const d of list) { const g = d.id === G.id ? giving : others.get(d.id).g; d.giveTo = g ? list.find((o) => o.id === g) : null; }
  if (whale >= 0) list.forEach((d, i) => { const up = Math.min(1, Math.max(0, (whale - 5.4) / 4.2)); Object.assign(d, { st: whale < 3 ? 'sub' : 'swim', asleep: whale < 7.5, x: SEA.sub.x - 9 + i * 1.1 + (i > 2 ? 13.5 : 0), y: SEA.sub.y - (i > 2 ? 2.2 : 3.8) + up * up * 15, vx: 0, vy: 0, effort: 0 }); });
  const mama = saving >= 0 ? mamaAt(picks, saving) : null;
  if (mama || (whale >= 0 && whale < 5.2)) picks.forEach(([id], i) => { // on her back they ride along
    const d = list.find((o) => o.id === id), k = mama ? Math.min(1, Math.max(0, (saving - plan.at[i]) / 0.5)) : 1; if (!d) return; const [mx, my, lean] = mama || [view.mama.position.x, view.mama.position.y, view.mama.rotation.z], [sx, sy] = seat(i), c = Math.cos(lean), n = Math.sin(lean);
    if (mama && !k) return; const q = mama ? k : 1 - Math.min(1, Math.max(0, (whale - 4.2) / 0.7)); d.st = 'swim'; d.asleep = true; d.x += (mx + sx * c - sy * n - d.x) * q; d.y += (my + sx * n + sy * c - d.y) * q; d.z = mama ? 6.5 * k : 0;
  });
  if (saving >= 0 && told2 < picks.length && saving > plan.at[told2]) { const id = picks[told2][0]; banner(id === G.id ? 'The mama whale found you!' : `She found ${who(id)}!`, told2 ? '' : 'She never leaves anybody behind', told2 ? 1.5 : 2.2, true); sfx.saved(); if (id === G.id) buzz([60, 40, 60]); told2++; }
  const swimmers = list.filter((d) => d.st !== 'sub' && d.st !== 'in'), mean = (f) => swimmers.reduce((a, d) => a + f(d), 0) / swimmers.length;
  const focus = playing ? { x, y, vx: me.vx, vy: me.vy } : swimmers.length ? { x: mean((d) => d.x), y: mean((d) => d.y), vx: 0, vy: 0 } : { x: SEA.sub.x + 14 + Math.sin(t * 0.1) * 10, y: SEA.sub.y - 4, vx: 0, vy: 0 };
  if (saving >= 0) { // look at the next diver, and then at her
    const n = picks[Math.max(0, plan.at.findLastIndex((a) => saving > a - 1.4))], k = Math.min(1, saving / 2); focus.x += (n[1] - focus.x) * k; focus.y += (n[2] - focus.y) * k; focus.vx = focus.vy = 0;
  }
  if (mark && now - mark.t > 7000) mark = null;
  const pearls = (s?.p || []).map((o) => { const c = o[3] === 1 && list.find((d) => others.get(d.id)?.p === o[0]); return c ? [o[0], c.x, c.y, 1] : o; });
  // the way up: in the dark moment before the whale lifts us, the deep changes into the sunny sea
  const ended = ['whale', 'over'].includes(G.full?.phase); if (whale >= 5 && ended) showSea('reef', 0); else if (G.full && !ended) showSea(...G.full.map); // always back to the real sea: the news of a new dive can come before the end scene is over here
  if (phase === 'down') { const est = s.pt + age; G.downT = G.downT == null ? est : Math.max(G.downT, G.downT + dt + (est - G.downT - dt) * Math.min(1, dt * 1.5)); } else G.downT = null; // its own steady clock: news from the server comes unevenly
  const sink = phase === 'down' ? Math.min(1, G.downT / DOWN) : 0, l = s?.l || 1; view.light = rise >= 0 ? lightAt(Math.floor(passing)) + (lightAt(Math.ceil(passing)) - lightAt(Math.floor(passing))) * (passing % 1) : whale >= 5 || phase === 'free' ? 1 : lightAt(l) + (lightAt(l + 1) - lightAt(l)) * sink; document.body.classList.toggle('down', phase === 'down'); $('fade').style.opacity = rise >= 0 ? Math.max(0, 1 - Math.min(rise, 1 - rise) * rt / 0.5) : phase === 'down' ? Math.min(1, Math.max(0, (s.pt + age - DOWN + 0.55) / 0.45)) : diving && s.pt < 0.6 && l > 1 ? 1 - s.pt / 0.6 : plan.end && Math.abs(ends - plan.end) < 0.9 ? Math.min(1, (0.9 - Math.abs(ends - plan.end)) / 0.55) : whale < 0 || whale > 6.4 || s?.l === 1 ? 0 : Math.min(1, Math.max(0, whale < 5.1 ? (whale - 4.2) / 0.6 : (6.2 - whale) / 1));
  const y0 = s?.y, baby = y0 ? (G.baby ||= { x: y0[0], y: y0[1] }) : (G.baby = null), leader = y0 && list.find((d) => d.id === y0[4]);
  if (baby) { const q = 1 - Math.exp(-10 * dt); baby.x += (y0[0] + y0[2] * age - baby.x) * q; baby.y += (y0[1] + y0[3] * age - baby.y) * q; baby.vx = y0[2]; baby.vy = y0[3]; }
  if (diving && baby && now > songAt) { songAt = now + 5200; sing(leader ? 0.12 : Math.max(0.08, 1 - Math.hypot(baby.x - x, baby.y - y) / 75)); }
  if (diving && swimming && view.light < 0.55 && now > humAt) { // in the dark you can hear a pearl hum
    const d = Math.min(99, ...pearls.filter((o) => !o[3]).map((o) => Math.hypot(o[1] - x, o[2] - y))), c = Math.max(0, 1 - d / 26); humAt = now + 1500 - 900 * c; if (c) tone(520 + 360 * c, 540 + 360 * c, 0.3, 'sine', 0.03 + 0.12 * c);
  }
  // the octopus glides between what the server tells us; the nearer it is, the faster your heart beats
  const oc = s?.o, octo = oc ? (G.octo ||= { x: oc[0], y: oc[1] }) : (G.octo = null);
  if (octo) { const q = 1 - Math.exp(-10 * dt), far = Math.hypot(oc[0] - octo.x, oc[1] - octo.y) > 9; octo.x += (oc[0] + oc[2] * age - octo.x) * (far ? 1 : q); octo.y += (oc[1] + oc[3] * age - octo.y) * (far ? 1 : q); octo.vx = oc[2]; octo.vy = oc[3]; octo.mode = MODES[oc[4]]; octo.leap = oc[6] || 0; octo.prey = list.find((d) => d.id === oc[5]); }
  if (octo && swimming && diving && now > heartAt) { const d = Math.hypot(octo.x - x, octo.y - y), c = octo.prey?.id === G.id ? 1 : Math.max(0, 1 - d / 22); heartAt = now + 1300 - 800 * c; if (c > 0.05) { tone(58, 40, 0.15, 'sine', 0.25 + 0.4 * c); tone(54, 38, 0.15, 'sine', 0.2 + 0.3 * c, 0.2); } }
  setMusic({ mood: ends >= 0 || phase === 'free' ? 'reef' : map.kind, chase: diving && !!octo && (octo.mode === 'hunt' || octo.mode === 'grip') && (TV || octo.prey?.id === G.id || Math.hypot(octo.x - focus.x, octo.y - focus.y) < 24), asleep: st === 'out' && free });
  // the bell hangs above whoever carries it
  const bl = s?.bl, holder = bl?.[2] ? list.find((d) => d.id === bl[2]) : null, bell = bl ? (G.bell ||= { x: bl[0], y: bl[1] }) : (G.bell = null); if (bell) { const gx = holder ? holder.x : bl[0], gy = holder ? holder.y + 1.25 : bl[1], q = 1 - Math.exp(-(holder ? 22 : 9) * dt); bell.x += (gx - bell.x) * q; bell.y += (gy - bell.y) * q; bell.fill = bl[3]; bell.uses = bl[4]; bell.in = !!bl[5]; if (bell.in) { bell.x = bl[0]; bell.y = bl[1]; } }
  view.lampK = 1 + 0.5 * (s?.up?.lamp || 0);
  const bits = [...(s?.mt || [])]; for (const d of list) { const o = others.get(d.id); if (o?.bg && d.st === 'swim' && diving) [...o.bg].forEach((k, i) => bits.push([d.x - Math.cos(d.a) * (1.35 + i * 0.5), d.y - Math.sin(d.a) * (1.35 + i * 0.5) - 0.2, k, 0.6])); } // what you carry floats behind you
  const crab = diving && s.cb; if (crab) [...crab[3]].forEach((k, i) => bits.push([crab[0] - Math.sin(crab[5]) * 0.95 + (i - 1) * 0.45, crab[1] + Math.cos(crab[5]) * 0.95 + (i % 2) * 0.2, k, 0.6]));
  view.draw({ gear: s && phase !== 'free' ? { bits, rope: s ? list.filter((d) => others.get(d.id)?.rp).map((d) => [d, list.find((o) => o.id === others.get(d.id).h)]).filter((o) => o[1] && Math.hypot(o[0].x - o[1].x, o[0].y - o[1].y) > 1.5) : [], bell, fire: diving ? s.f : null } : null, down: phase === 'down', sink, inside: st === 'in' && free, air: s ? s.sub / (2 * Math.max(1, list.length)) : 0, focus, octo, eels: diving && s.e, fish: diving && s.af, crab, time: (s?.pt || 0) + (diving ? age : 0), baby, won: G.full?.won, rise: rise >= 0 ? { k: rise, f: passing, kinds: G.full?.trail || [] } : null, mama, saving, divers: list, pearls, lamp: !playing || st === 'swim', face: me.a, mark, whale }, dt, t);

  // helping
  const can = swimming && diving, asleepNear = can && near((o) => o.s === 'out' && !o.b, GRAB[s.up.rope ? 1 : 0]), friend = can && ((mine.h && others.get(mine.h)) || near((o) => o.s === 'out') || near((o) => o.s === 'swim' && o.o < 0.7));
  $('give').hidden = !friend; if (friend) { const txt = `Give ${who(friend.i)} air`; if ($('give').dataset.t !== txt) { $('give').dataset.t = txt; $('give').replaceChildren(txt, el('small', '', 'Hold')); } }
  giving = holding && friend && mine.o > 0.05 ? friend.i : 0; if (giving && Math.random() < dt * 14) sfx.air(); if (!friend && holding) hold(false);
  $('grab').hidden = !(can && (mine.h || asleepNear)); if (!$('grab').hidden) { const txt = mine.h ? 'Let go' : Math.hypot(asleepNear.sx - x, asleepNear.sy - y) < GRAB[0] ? `Carry ${who(asleepNear.i)}` : `🪢 Rope to ${who(asleepNear.i)}`; if ($('grab').textContent !== txt) $('grab').textContent = txt; }

  const door = can && Math.max(Math.abs(x - SEA.sub.x) - SEA.sub.half, 0) + Math.abs(y - SEA.sub.y) < 6.2 || ((st === 'sub' || st === 'in') && diving), mineBell = holder?.id === G.id, offer = door && Object.keys(SHOP).some((k) => enough(price(k, s.up), s.m));
  $('shopBtn').hidden = !door || st === 'sub'; $('stick').lastElementChild.textContent = st === 'in' ? 'Slide to walk' : 'Slide to swim'; $('shopBtn').classList.toggle('new', !!offer); if (!door) $('shop').hidden = true; if (!$('shop').hidden) drawShop(s);
  const tap = !!mine && s?.sub > 0 && ((st === 'in' || st === 'sub') && diving && free || can && hull(x, y) < 3); if (!tap || mine.o > 0.995) filling = false; $('airBtn').hidden = !tap || (mine.o > 0.97 && !filling);
  if (!$('airBtn').hidden) { const txt = filling ? '✋ Stop' : '🫧 Take air'; if ($('airBtn').textContent !== txt) $('airBtn').textContent = txt; $('airBtn').classList.toggle('low', !filling && mine.o < 0.45); if (filling && Math.random() < dt * 14) sfx.air(); }
  { const dz = st === 'swim' && diving && mine?.t ? `💫 Dizzy: ${mine.t}s` : ''; $('dizzy').hidden = !dz; if (dz && $('dizzy').textContent !== dz) $('dizzy').textContent = dz; }
  $('bellBtn').hidden = !((bell?.in && diving && free && st === 'in') || (can && bell && !mine.h && (mineBell || (!holder && (bell.in ? door : Math.hypot(bell.x - x, bell.y - y) < 2.6))))); if (!$('bellBtn').hidden) { const txt = mineBell ? (door ? 'Put the bell inside' : 'Put the bell down') : st === 'in' ? '🔔 Take the bell out' : '🔔 Take the bell'; if ($('bellBtn').textContent !== txt) $('bellBtn').textContent = txt; }
  $('metal').hidden = !(s && (diving || phase === 'down')); if (s) { const a = count(s.m) || '0 🔩', c = [...(mine?.bg || '')].map((k) => MATS[k].icon).join(''); if ($('store').textContent !== a) $('store').textContent = a; if ($('bag').textContent !== c) $('bag').textContent = c; }
  const within = diving && free && (st === 'in' || st === 'sub'), say = (id, hide, txt) => { $(id).hidden = hide; if (!hide && $(id).textContent !== txt) $(id).textContent = txt; };
  say('inBtn', !((within && st === 'in') || (door && can && !mine.h)), within ? 'Go out' : 'Go inside'); say('helmBtn', !(st === 'sub' && diving) && !(within && ![...others.values()].some((o) => o.s === 'sub')), st === 'sub' ? 'Leave the buoy' : 'Steer the buoy'); say('medBtn', !(s?.md && mine?.t && (within || door)), '💊 Take medicine');
  const all = diving && !s.y && s.p.length > 0 && s.p.every((o) => o[3] === 2); $('deepBtn').hidden = !(all && !s.vo && !s.go && door && st !== 'sub');
  $('vote').hidden = !(diving && s.vo && st !== 'out'); if (!$('vote').hidden) { // who wants what
    const names = (v) => s.vo[1].filter((o) => o[1] === v).map((o) => who(o[0])), my = s.vo[1].find((o) => o[0] === G.id)?.[1], put = (id, v, txt) => { const b = $(id), key = txt + names(v); b.classList.toggle('my', my === v); if (b.dataset.k !== key) { b.dataset.k = key; b.replaceChildren(txt, el('small', '', names(v).join(', ') || '…')); } };
    $('vote').firstElementChild.textContent = `Go deeper? ${s.vo[0]}`; put('yes', true, '⬇ Deeper'); put('no', false, '🔍 Stay');
  }
  $('hornBtn').hidden = !(s?.hn && diving && playing && st !== 'out' && oc && [1, 2].includes(oc[4])); if (s?.hn) $('hornBtn').textContent = s.hn > 1 ? `📣 Blow the horn (${s.hn})` : '📣 Blow the horn';

  // asleep
  $('awake').hidden = !(awake && free); if (awake && free) { awake.step(dt); drawAwake(); }

  // numbers
  const cl = document.body.classList; cl.toggle('out', (st === 'out' || fainted) && free); cl.toggle('captain', st === 'sub'); cl.toggle('inside', st === 'in' && free); cl.toggle('carrying', !!mine?.h);
  $('hud').hidden = !(playing || TV) || ends >= 0; $('dash').style.setProperty('--p', st === 'sub' ? Math.min(1, Math.max(0, 1 - (showAt - now) / 5200)).toFixed(3) : charge.toFixed(3)); $('dash').firstElementChild.textContent = grip ? 'WRIGGLE' : st === 'sub' ? 'SHOW' : 'WHOOSH'; cl.toggle('grip', grip);
  if (s) {
    const dive = diving || phase === 'down', n = Math.max(1, G.full?.divers.filter((d) => d.online).length || 1), home = s.p.filter((o) => o[3] === 2).length;
    $('row').style.visibility = dive ? '' : 'hidden'; $('air').style.visibility = dive ? '' : 'hidden';
    if (mine) { G.air += (mine.o - G.air) * Math.min(1, dt * 12); $('air').style.setProperty('--v', G.air.toFixed(3)); $('air').classList.toggle('low', mine.o < 0.28); }
    $('sub').style.setProperty('--v', Math.min(1, s.sub / (n * 2)).toFixed(3)); $('sub').classList.toggle('low', s.sub < 0.5 * n); $('sub').lastElementChild.textContent = s.sub.toFixed(1); $('layer').textContent = `Layer ${s.l}/${LAYERS}`;
    while ($('pearls').children.length < s.p.length) $('pearls').append(el('i')); const sorted = [...s.p].sort((a, b) => b[3] - a[3]); [...$('pearls').children].forEach((e, i) => { e.className = ['', 'held', 'on'][sorted[i]?.[3] ?? 0]; });
    const goal = phase === 'free' ? (TV ? 'Waiting for divers' : 'Try out swimming. Start when everybody is here!') : !diving || st === 'out' ? '' : grip ? 'Tap WRIGGLE! Your air goes fast' : oc?.[4] === 2 ? `The octopus has ${who(oc[5])}! WHOOSH into it!` : s.y ? (s.y[4] === G.id ? 'Bring the baby whale to the submarine!' : s.y[4] ? `${who(s.y[4])} has the baby whale. Back to the submarine!` : 'Follow the song to the baby whale') : mineBell ? (bell.fill >= 1 ? 'Bring the air to the submarine!' : s.f.includes(2) ? 'Hold the bell in the bubbles of the volcano' : 'Wait until a volcano erupts') : s.go ? st === 'in' || st === 'sub' ? `Going down! Waiting for ${[...others.values()].filter((o) => o.s !== 'in' && o.s !== 'sub').map((o) => who(o.i)).join(' and ')}` : 'We go deeper! Everybody INTO the submarine!' : s.vo ? '' : tap && mine.o < 0.45 && !filling ? 'Press TAKE AIR to fill your tank' : st === 'sub' ? 'You are the Captain: look for pearls and friends' : st === 'in' ? (mine?.t ? 'You are dizzy: medicine helps! Or steer the buoy' : home || s.y ? '' : 'Ready? Press Go out!') : all && (st === 'swim' || TV) && !mine?.t ? 'Look for more, or press Go deeper at the submarine' : mine?.p ? 'Bring the pearl to the submarine' : mine?.t ? `Dizzy! ${mine.t} seconds left. Go inside!` : s.sub <= 0 ? 'Last chance! Find the pearls before your air is gone' : '';
    if ($('goal').textContent !== goal) $('goal').textContent = goal;
    const low = grip ? 0.75 : swimming && diving ? Math.max(0, 1 - mine.o / 0.28) : 0; $('edge').style.opacity = (st === 'out' || fainted) && free ? 0.55 : low * 0.95; $('edge').classList.toggle('beat', low > 0);
    if (low > 0 && now > beat) { beat = now + 1050 - 400 * low; sfx.heart(); }
    $('start').hidden = document.querySelector('.lobby').hidden = !(phase === 'free' && playing); $('over').hidden = !(phase === 'over' && (playing || TV)); $('again').hidden = $('toLobby').hidden = !playing;
    if (phase === 'over' && !told && G.full) { told = true; $('end').textContent = G.full.won ? 'You did it! The baby whale is home' : 'The mama whale saved you all'; $('why').textContent = G.full.won ? 'You swam through all ten layers and brought it back to its mama.' : G.full.why ? `${G.full.why === G.id ? 'You' : who(G.full.why)} couldn't stay awake any longer.` : 'Nobody was left awake.'; $('stats').textContent = `${G.full.won ? 'What a dive!' : `You reached layer ${G.full.layer} of ${LAYERS}`}${G.full.saves ? ` ${G.full.won ? 'You' : 'and'} saved a friend ${G.full.saves === 1 ? 'once' : `${G.full.saves} times`}.` : G.full.won ? '' : '.'}`; } if (phase !== 'over') told = false;
    const calm = phase === 'free' || phase === 'over'; if (!calm) editing = false; $('lookBtn').hidden = !(playing && calm); $('join').hidden = (playing && !editing) || TV; if (editing) $('over').hidden = true; $('qr').hidden = !(phase === 'free' && (TV || (playing && innerWidth > 1000)));

    for (const g of tags.values()) g.seen = false; placed = [];
    if (ends < 0 && phase !== 'down') {
      for (const o of others.values()) if (o.i !== G.id) { if (o.s === 'in') { if (Math.hypot(x - SEA.sub.x, y - SEA.sub.y) < 9) tag(`d${o.i}`, { x: o.sx, y: SEA.sub.y + 1, up: 24, text: who(o.i) }); } else if (o.s === 'sub') tag(`d${o.i}`, { x: o.sx, y: o.sy, up: 30, text: `Captain ${who(o.i)}` }); else tag(`d${o.i}`, { x: o.sx, y: o.sy, up: 40, text: o.s === 'out' ? `${who(o.i)}: help!` : who(o.i), ring: o.s === 'out' ? Math.max(0.03, o.c) : diving ? o.o : -1, help: o.s === 'out', always: diving }); }
      if (playing && st !== 'out' && st !== 'in') tag('sub', { x: SEA.sub.x, y: SEA.sub.y, up: 90, text: 'Submarine', always: true });
      if (baby && !leader && songAt - now > 3000) tag('song', { x: baby.x, y: baby.y, up: 60, text: '♪ ♫', always: true });
      (s.f || []).forEach((f, i) => { if (f === 1 || f === 2) tag(`v${i}`, { x: BUBBLERS[i].x, y: BUBBLERS[i].y + 3, up: 20, text: f === 1 ? '🌋 rumbles' : '🌋 air!', always: playing && st !== 'out' }); });
      if (bell && !bell.in && !holder && diving) tag('bell', { x: bell.x, y: bell.y, up: 46, text: `${bell.fill >= 1 ? 'Full bell' : 'Bell'} ${'●'.repeat(bell.uses)}${'○'.repeat(USES - bell.uses)}`, always: Math.hypot(bell.x - SEA.sub.x, bell.y - SEA.sub.y) > 10 });
      if (crab?.[3] && Math.hypot(crab[0] - x, crab[1] - y) < 12) tag('crab', { x: crab[0], y: crab[1], up: 62, text: '🦀 Thief!' });
      if (s.up.compass && diving && playing && st !== 'out' && !mine?.p) { const o = pearls.filter((q) => !q[3]).sort((a, b) => Math.hypot(a[1] - x, a[2] - y) - Math.hypot(b[1] - x, b[2] - y))[0]; if (o) tag('pearl', { x: o[1], y: o[2], up: 34, text: '🧭 Pearl', always: true }); }
      if (mark) tag('mark', { x: mark.x, y: mark.y, up: 30, text: 'Look here!', always: true });
    }
    for (const [key, g] of tags) if (!g.seen) { g.e.remove(); tags.delete(key); }
  }

  // tell the server about our own diver, 20 times a second
  if (free && now - sent > 48) {
    sent = now; const r = (v) => Math.round(v * 100) / 100;
    net.send(st === 'out' || fainted ? { t: 'i', n: turnNo, c: awake ? (awake.cover >= 1 ? 1 : Math.min(0.99, r(awake.cover))) : 0 } : { t: 'i', n: turnNo, ...(filling && { f: 1 }), x: r(me.x), y: r(me.y), vx: r(me.vx), vy: r(me.vy), a: r(me.a), g: giving, h: r(charge), w: sinceWhoosh ? 1 : 0 }); sinceWhoosh = false;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (import.meta.env.DEV) window.deep = { audio, setMusic, map: () => map, G, view, controls, others, net, get me() { return me; }, get st() { return st; }, get awake() { return awake; } };
