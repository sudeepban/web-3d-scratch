import './egg.css';
import { makeBody, stepBody, nodeAt, sink, TUNE, BAR, TOSS_FAR, barAt, aimThrow, throwFar, dashPath, groundAt } from '../shared/sim.js';
import { route, wayTo } from '../shared/world.js';
import { ROLES, PERKS, RARITY, EGG_POWERS, SUPERS, HATCHLINGS, ISLANDS, SIZES, BIOMES, GIFTS, GOODS, LEVELS, BOSSES, ENEMIES, UNLOCKS, TEN, biomeOf, thing, isOpen } from '../shared/data.js';
import { TABLES } from '../shared/tables.js';
import { Net, SEAT, renew } from '../../src/net.js';
import { Controls } from '../../src/controls.js';
import { COLORS, COLOR_NAMES } from '../../src/palette.js';
import { unlock, toggleMute, isMuted, playMusic, buzz } from '../../src/audio.js';
import { say, setVoice, wakeVoice, canTalk, hush, hideBird } from '../../src/bird.js';
import { EggView } from './view.js';
import { sfx, SKILL_SOUND } from './sounds.js';

const $ = (id) => document.getElementById(id);
const STEP = 1 / 30, DELAY = 0.1, REVIVE_R = 3.2; // sim step; how far in the past everything else is drawn
const params = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches;

// G: what the server says. L: our own bird, predicted locally so the stick feels instant.
const G = { phase: 'lobby', roster: [], me: 0, tv: params.has('tv'), snaps: [], off: null, stage: 0, type: 'trail', size: 'medium', plan: [], supers: {}, foes: [], record: 0, world: null, level: 'bird', bird: true, feathers: 0, powers: {}, vote: null, over: null, seeds: 0, egg: null, youT: 0, found: [] };
const L = { body: makeBody(), prev: { x: 0, y: 0, z: 0 }, acc: 0, seq: 0, hist: new Map(), adopt: true, tune: { ...TUNE }, ex: 0, ez: 0, cd: 0, hot: 0, skillBuf: 0, bar: null, want: false, tap: 0, range: 9, hearts: 0, ghost: false, safe: false };
const PREVIEW = -1, STAGE = { x: 3.4, z: 4.6 }; // the bird shown while choosing a colour
let ready = false, pending = null;

const view = new EggView($('view'));
const ctl = new Controls({ stickZone: $('stickZone'), dashZone: $('dashZone'), stick: $('stick'), dash: $('dash'), hold: true });
const who = (id) => G.roster.find((p) => p.id === id), me = () => who(G.me);
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); e.className = cls; e.append(...kids.map(String)); return e; };
const box = (tag, cls, ...kids) => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };
const dot = (c) => { const d = el('i', 'dot'); d.style.setProperty('--c', COLORS[c]); return d; };
const holding = () => !!G.egg && G.egg.holder === G.me && !!G.me;

// ------------------------------------------------------------------ joining and the lobby
let color = Number(localStorage.getItem('color' + SEAT) ?? Math.floor(Math.random() * 8)), pickedAt = 0;
$('name').value = localStorage.getItem('name' + SEAT) || '';
COLORS.forEach((c, i) => {
  const b = el('button');
  b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', COLOR_NAMES[i]);
  b.onclick = () => { color = i; pickedAt = performance.now(); drawColors(); syncBirds(); sfx.pick(); };
  $('colors').append(b);
});
function drawColors() {
  const taken = new Set(G.roster.filter((p) => !p.bot && p.online && p.id !== G.me).map((p) => p.color));
  if (taken.has(color)) color = [...COLORS.keys()].find((i) => !taken.has(i)) ?? color;
  [...$('colors').children].forEach((b, i) => { b.setAttribute('aria-checked', i === color); b.disabled = taken.has(i); b.classList.toggle('taken', taken.has(i)); });
  $('colorName').textContent = COLOR_NAMES[color];
}
for (const [k, r] of Object.entries(ROLES)) {
  const b = box('button', '', r.icon, el('small', '', r.name));
  b.dataset.k = k; b.setAttribute('role', 'radio');
  b.onclick = () => { net.send({ t: 'role', v: k }); localStorage.setItem('role' + SEAT, k); sfx.pick(); };
  $('roles').append(b);
}
for (const [k, l] of Object.entries(LEVELS).filter(([, l]) => !l.secret)) { const b = el('button', '', `${l.icon} ${l.name}`); b.dataset.k = k; b.setAttribute('role', 'radio'); b.onclick = () => { net.send({ t: 'level', v: k }); sfx.pick(); }; $('levels').append(b); }
$('far').onclick = () => net.send({ t: 'level', v: G.level === 'hawk' ? 'bird' : 'hawk' }); // the secret level is just a bird in the distance

function drawLobby() {
  const role = me()?.role;
  for (const b of $('roles').children) { const open = isOpen('role', b.dataset.k, G.feathers); b.disabled = !open || !G.me; b.setAttribute('aria-checked', b.dataset.k === role); b.lastChild.textContent = open ? ROLES[b.dataset.k].name : `🔒 ${UNLOCKS.find((u) => u.id === b.dataset.k).at}`; }
  $('roleText').replaceChildren(...(role ? [el('b', '', `${ROLES[role].skill}: `), ROLES[role].text] : ['Join on your phone or tablet, then pick a role there.']));
  $('roster').replaceChildren(...G.roster.map((p) => { const li = el('li', `${p.bot ? 'bot' : ''} ${p.id === G.me ? 'me' : ''} ${p.online ? '' : 'off'}`); li.append(dot(p.color), el('span', '', p.name), el('em', '', ROLES[p.role].icon)); return li; }));
  for (const b of $('levels').children) b.setAttribute('aria-checked', b.dataset.k === G.level);
  const secret = LEVELS[G.level].secret; $('lobby').classList.toggle('hawk', !!secret);
  $('levelText').replaceChildren(...(secret ? [el('b', '', `${LEVELS[G.level].icon} ${LEVELS[G.level].name}. `)] : []), LEVELS[G.level].text);
  $('helpersN').textContent = G.roster.filter((p) => p.bot).length;
  $('start').disabled = !G.me;
  const next = UNLOCKS.find((u) => u.at > G.feathers);
  $('unlock').textContent = `🪶 ${G.feathers} golden feather${G.feathers === 1 ? '' : 's'}${next ? ` · ${thing(next).icon} ${thing(next).name} at ${next.at}` : ' · everything is unlocked!'}`;
  $('levelText').append(el('b', '', G.record ? ` 🏆 Your record: island ${G.record}` : ' 🏆 No record yet'));
}
function syncBirds() { if (ready) view.setRoster(G.me || G.tv ? G.roster : [{ id: PREVIEW, name: '', color }]); }

// ------------------------------------------------------------------ screens
let guide = false, more = false;
$('moreBtn').onclick = () => { more = true; screens(); };
function screens() {
  const inGame = !!G.me || G.tv, play = ['play', 'intro', 'clear'].includes(G.phase);
  $('join').hidden = inGame;
  $('lobby').hidden = !inGame || G.phase !== 'lobby';
  $('vote').hidden = !inGame || G.phase !== 'vote' || !G.vote;
  $('over').hidden = !inGame || G.phase !== 'over' || G.ending;
  $('hud').hidden = !inGame || !(play || G.ending);
  $('guide').hidden = !guide; $('giveup').hidden = !G.me || G.phase === 'lobby' || G.phase === 'over';
  document.body.classList.toggle('tv', G.tv && !G.me); document.body.classList.toggle('waiting', G.phase !== 'play');
  document.body.classList.toggle('simple', G.feathers < 3 && !more); $('moreBtn').hidden = G.feathers >= 3 || more;
  $('tvOff').hidden = !G.tv;
  $('birdBtn').textContent = G.bird ? 'On' : 'Off'; $('birdBtn').setAttribute('aria-checked', G.bird);
  if (!G.bird) hideBird();
  ctl.setEnabled(!!G.me && play && !guide);
  playMusic(inGame && (play || G.phase === 'vote'), G.type === 'boss' && G.phase === 'play');
  drawColors(); syncBirds();
  if (G.phase === 'lobby') drawLobby();
  if (G.vote) try { drawVote(); } catch (e) { // never leave the cards of an earlier vote on the screen: nobody could choose
    console.error(e); lastVote = ''; $('choices').replaceChildren(); renew(60000);
  }
  if (G.phase === 'over' && G.over) drawOver();
  drawSkill(); noteScreen();
}
const TITLES = { perk: 'Choose a power for your bird', egg: 'Vote: a power for the egg', super: 'A new egg! Vote for its SUPER POWER', star: 'A fallen star! Vote for a SUPER POWER', gift: 'A warm spring! Vote for one gift', market: 'Market! Tick what the flock should buy' };
let lastVote = '';
/** Puts `kids` into `parent`, but keeps the buttons that are there already: a button that is swapped under your finger loses the tap. */
function fill(parent, kids) {
  const old = [...parent.children];
  if (old.length !== kids.length || old.some((o, i) => o.tagName !== kids[i].tagName)) return parent.replaceChildren(...kids);
  old.forEach((o, i) => { const k = kids[i]; o.replaceChildren(...k.childNodes); if (o.className !== k.className) o.className = k.className; o.disabled = k.disabled; o.onclick = k.onclick; if (k.ariaPressed !== null) o.ariaPressed = k.ariaPressed; });
}
// Whoever is still hammering DASH, or tapped twice, must not choose something on the menu that just popped up.
let shown = '', shownAt = 0;
function noteScreen() {
  const s = [...document.querySelectorAll('.screen')].find((x) => !x.hidden), now = `${s?.id} ${s?.id === 'vote' ? JSON.stringify([G.stage, G.vote.kind, G.vote.options, G.vote.offers?.[G.me]]) : ''}`;
  if (now !== shown) { shown = now; shownAt = performance.now(); }
}
addEventListener('click', (e) => { if (e.isTrusted && performance.now() - shownAt < 500 && e.target.closest?.('.screen')) { e.preventDefault(); e.stopPropagation(); } }, { capture: true });
function drawVote() {
  const v = G.vote, mine = v.picks.find(([id]) => id === G.me)?.[1], perk = v.kind === 'perk', market = v.kind === 'market', watch = !G.me;
  const key = JSON.stringify([v, G.me, G.seeds, G.roster.length]);
  if (key === lastVote) return;
  const fresh = !lastVote || JSON.parse(lastVote)[0].id !== v.id || JSON.stringify(JSON.parse(lastVote)[0].offers) !== JSON.stringify(v.offers); lastVote = key;
  if (fresh) $('choices').replaceChildren();
  $('voteT').textContent = TITLES[v.kind === 'super' && G.type === 'market' ? 'star' : v.kind];
  const at = (G.stage - 1) % TEN, great = v.kind === 'super'; // how far up these ten islands we are; what comes next stays a surprise
  $('climb').replaceChildren(...Array.from({ length: TEN }, (_, i) => el('li', i <= at ? 'done' : i === at + 1 ? 'next' : '', i <= at ? ISLANDS[G.plan[i]]?.icon ?? '✓' : i === TEN - 1 ? '🐣' : i === at + 1 ? '❓' : G.stage - at + i)));
  $('vote').classList.toggle('great', great); $('vote').classList.toggle('market', market);
  const options = perk ? (watch ? [] : v.offers?.[G.me] || []) : v.options;
  const of = { perk: PERKS, egg: EGG_POWERS, super: SUPERS, gift: GIFTS, market: GOODS }[v.kind];
  const cards = options.map((k, i) => {
    const d = of[k], b = el('button', perk ? `rare${d.rare}` : d.grand ? 'rare2 grand' : ''), has = market ? (mine || []).includes(k) : mine === k, now = perk ? me()?.perks[k] : great ? G.supers[k] : G.powers[k], two = perk && v.twice?.[G.me] === k;
    const picked = perk && mine === k, had = (now || 0) - (picked ? (two ? 2 : 1) : 0), then = had + (two ? 2 : 1); // once picked, it is already in our list
    b.type = 'button'; b.setAttribute('aria-pressed', has); b.style.animationDelay = `${i * 0.07}s`;
    b.append(el('span', 'ic', d.icon), el('strong', '', d.name), el('p', '', d.text));
    if (two) b.append(el('small', 'two', '✨ Two levels at once!'));
    if (perk && d.role) { b.classList.add('own'); b.append(el('small', 'gain', `${ROLES[d.role].icon} Makes your ${ROLES[d.role].skill} better`)); }
    if (perk) b.append(el('small', '', `${RARITY[d.rare]} · ${d.max === 1 ? 'one level' : had > 0 ? `level ${had} → ${then}` : d.max > 20 ? `level ${then}` : `level ${then} of ${d.max}`}`));
    if (perk && d.top) b.append(el('small', `top ${then >= d.max ? 'now' : ''}`, `${then >= d.max ? '🌟 Now:' : '🌟 Last level:'} ${d.top}`));
    if (v.kind === 'egg') b.append(el('small', '', d.element ? `Hatches into: ${HATCHLINGS[k].name}` : now ? `Level ${now} → ${now + 1}` : ' '));
    if (great) b.append(el('small', 'gain', `🐣 Later birds: ${d.bird}`), ...(now ? [el('small', '', `Level ${now} → ${now + 1}`)] : []));
    if (market) { b.append(el('small', 'gain', v.bought.includes(k) ? '✅ Bought!' : `🌻 ${d.price} seeds`)); b.classList.toggle('poor', G.seeds < d.price && !v.bought.includes(k)); }
    if (!perk) b.append(box('span', 'who', ...v.picks.filter(([, p]) => (market ? p.includes(k) : p === k)).map(([id]) => dot(who(id)?.color ?? 7))));
    b.disabled = watch || v.done || (perk && !!mine) || v.bought.includes(k);
    if (v.winner || (perk && mine)) b.classList.add((v.winner || mine) === k ? 'won' : 'lost');
    b.onclick = () => { sfx.pick(); buzz(12); net.send({ t: 'pick', v: k }); };
    return b;
  });
  if (fresh) $('choices').replaceChildren(...cards); else fill($('choices'), cards);
  $('choices').hidden = !cards.length;
  const people = G.roster.filter((p) => !p.bot && p.online), waiting = people.filter((p) => { const x = v.picks.find(([id]) => id === p.id)?.[1]; return market ? !x?.includes('done') : !x; });
  const foot = [];
  if (market) { foot.push(el('span', '', `🌻 ${G.seeds} seeds. ${G.roster.filter((p) => !p.bot && p.online).length > 1 ? 'More than half of you must agree.' : ''}`)); if (!watch) { const b = el('button', 'big', (mine || []).includes('done') ? 'Waiting…' : 'Done'); b.onclick = () => net.send({ t: 'pick', v: 'done' }); foot.push(b); } }
  else if (perk && !watch) { const own = Object.entries(me()?.perks || {}); foot.push(el('span', '', own.length ? `Your powers: ${own.map(([k, n]) => PERKS[k].icon + (n > 1 ? `×${n}` : '')).join('  ')}` : 'Your first power!')); }
  if (v.tie && v.winner) foot.push(el('span', '', '🪙 A tie! The Bird tossed a coin.'));
  if (perk && watch) for (const p of G.roster) { const k = v.picks.find(([id]) => id === p.id)?.[1]; foot.push(box('span', 'chose', dot(p.color), ` ${p.name} ${PERKS[k] ? `${PERKS[k].icon} ${PERKS[k].name}` : k ? '✅' : '…'}`)); }
  if (!v.done && waiting.length && (watch || mine)) foot.push(box('span', '', 'Waiting for ', ...waiting.flatMap((p, i) => [i ? ', ' : '', p.name])));
  fill($('voteFoot'), foot);
}
function drawOver() {
  const o = G.over, n = o.chicks.length;
  $('overT').textContent = o.record && o.was ? '🏆 New record!' : o.why === 'egg' ? '🍳 The egg broke!' : 'Run over';
  $('reached').replaceChildren(el('b', '', `Island ${o.stage}`), el('span', '', `${BIOMES[biomeOf(o.stage)].icon} ${o.record ? (o.was ? `Your old record was ${o.was}` : `Your first record on ${LEVELS[o.level].name}!`) : `Record: island ${o.was}`}`));
  $('overText').textContent = `${Math.floor(o.time / 60)} min ${o.time % 60} s · 🪶 +${o.earned} golden feather${o.earned === 1 ? '' : 's'} (${o.feathers} in all)${n ? `\nHatched ${o.chicks.map((k) => HATCHLINGS[k].icon).join('')}` : ''}${Object.keys(o.supers).length ? ` · Super powers ${Object.entries(o.supers).map(([k, x]) => SUPERS[k].icon.repeat(x)).join('')}` : ''}`;
  $('birds').replaceChildren(...o.birds.map((b) => { const li = el('li', b.id === G.me ? 'me' : ''); li.append(dot(b.color), el('span', '', b.name), el('small', '', b.title ? `${b.title}: ${b.text}` : `${b.kos} ${b.kos === 1 ? 'enemy' : 'enemies'} beaten`)); return li; }));
  const next = UNLOCKS.find((u) => u.at > o.feathers);
  $('opened').replaceChildren(...o.opened.map((u) => el('div', '', `🔓 New ${{ role: 'role', perk: 'bird power', egg: 'egg power' }[u.kind]}: ${thing(u).icon} ${thing(u).name}`)), ...(next ? [el('p', '', `Next: ${thing(next).icon} ${thing(next).name}, ${next.at - o.feathers} more feather${next.at - o.feathers === 1 ? '' : 's'}`)] : []));
}

// the guide: the same tables as docs/EGG_RUN.md
let tab = 'roles';
for (const t of TABLES) { const b = el('button', '', t.tab); b.setAttribute('role', 'tab'); b.dataset.k = t.id; b.onclick = () => { tab = t.id; drawGuide(); $('pages').scrollTop = 0; }; $('tabs').append(b); }
function drawGuide() {
  const t = TABLES.find((x) => x.id === tab);
  for (const b of $('tabs').children) { b.setAttribute('aria-selected', b.dataset.k === tab); if (b.dataset.k === tab) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
  const rows = t.rows.map(([icon, name, rest, at]) => { const tr = el('tr', at > G.feathers ? 'shut' : ''), td = box('td', '', el('i', '', icon), name); if (at > G.feathers) td.append(el('em', '', `🔒 opens at ${at} feathers`)); tr.append(td, ...rest.map((x, i) => { const c = el('td', '', x); c.dataset.h = t.head[i + 1]; return c; })); return tr; });
  const head = el('thead'), tr = el('tr'); tr.append(...t.head.map((h) => el('th', '', h))); head.append(tr);
  const body = el('tbody'); body.append(...rows);
  $('pages').replaceChildren(...(t.note ? [el('p', '', t.note)] : []), box('table', '', head, body));
}
const openGuide = (v) => { guide = v; if (v) drawGuide(); screens(); };
for (const b of document.querySelectorAll('.guideBtn')) b.onclick = () => openGuide(true);
$('guideX').onclick = () => openGuide(false);
let sure = 0;
$('giveup').onclick = () => { if (performance.now() > sure) { sure = performance.now() + 4000; $('giveup').textContent = 'Really? Tap again to give up'; setTimeout(() => { $('giveup').textContent = 'Give up this run'; }, 4000); return; } sure = 0; net.send({ t: 'giveup' }); openGuide(false); };

let bannerT, toastT;
function banner(text, ms = 1000, small, more) {
  const s = el('span', ms > 4000 && small ? 'read' : '', text);
  if (small) s.append(el('small', '', small));
  if (more) s.append(el('small', '', more));
  s.style.animationDuration = `${ms}ms`;
  $('banner').replaceChildren(s); document.body.classList.toggle('bannered', !!small); clearTimeout(bannerT); bannerT = setTimeout(() => { $('banner').replaceChildren(); document.body.classList.remove('bannered'); }, ms);
}
function toast(text, ms = 2200) { $('toast').replaceChildren(el('span', '', text)); clearTimeout(toastT); toastT = setTimeout(() => $('toast').replaceChildren(), ms); }
/** Words and numbers that pop out of something. */
function float(at, text, cls = '') {
  if (!at || (!G.me && !G.tv) || $('hud').hidden || $('floats').children.length > 14) return;
  const p = view.project(at.x, Math.max(0, at.y || 0) + 1.9, at.z), f = el('b', cls, text);
  f.style.left = `${p.x}px`; f.style.top = `${p.y}px`; $('floats').append(f); setTimeout(() => f.remove(), 1300);
}
async function goFull() {
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* a nicety: the game also works windowed and in portrait */ }
}
$('joinForm').onsubmit = (e) => {
  e.preventDefault(); $('name').blur(); unlock();
  if (touch && !document.fullscreenElement) goFull();
  const name = $('name').value.trim() || 'Birdie';
  localStorage.setItem('name' + SEAT, name); localStorage.setItem('color' + SEAT, color); sessionStorage.setItem('joined' + SEAT, '1');
  net.join({ name, color, role: localStorage.getItem('role' + SEAT) || '' });
};
$('tvBtn').onclick = () => { G.tv = true; screens(); tellDevice(); };
$('tvOff').onclick = () => { G.tv = false; screens(); tellDevice(); };
$('start').onclick = () => { if (touch && !document.fullscreenElement) goFull(); net.send({ t: 'start' }); };
$('again').onclick = () => net.send({ t: 'lobby' });
$('birdBtn').onclick = () => net.send({ t: 'bird', v: !G.bird });
const helpers = (d) => net.send({ t: 'helpers', n: G.roster.filter((p) => p.bot).length + d });
$('more').onclick = () => helpers(1); $('less').onclick = () => helpers(-1);
$('mute').onclick = () => { $('mute').classList.toggle('off', toggleMute()); if (isMuted()) hush(); tellDevice(); };
$('mute').classList.toggle('off', isMuted());
$('fs').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : goFull());
$('skill').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); skill(); });
addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' && !e.repeat && ['KeyE', 'KeyQ', 'Enter'].includes(e.code)) skill(); if (e.code === 'Escape' && guide) openGuide(false); });
function skill() { if (!ctl.enabled || L.ghost) return; L.skillBuf = 0.3; $('skill').classList.add('hit'); setTimeout(() => $('skill').classList.remove('hit'), 90); if (L.cd > 0.3 && G.phase === 'play') buzz(6); }

/** Tells the server whether this device can speak for The Bird. All that play do, unless they are muted. */
let told = '';
function tellDevice(again) { const m = { t: 'dev', tv: G.tv && !G.me, talk: canTalk() }, key = JSON.stringify(m); if (key === told && !again) return; told = key; net.send(m); }
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); else if (!G.me && !G.tv && net.profile) net.join(net.profile); tellDevice(); });
window.speechSynthesis?.addEventListener?.('voiceschanged', () => tellDevice());
addEventListener('pointerup', () => { wakeVoice(); setTimeout(tellDevice, 50); });
document.body.classList.toggle('keys', !touch);
addEventListener('pointerdown', unlock, { capture: true });
addEventListener('click', () => { if (!$('hud').hidden) playMusic(true, G.type === 'boss' && G.phase === 'play'); });
fetch('/api/info').then((r) => r.json()).then((i) => { $('url').textContent = i.url.replace('http://', ''); }).catch(() => {});
history.pushState(null, ''); addEventListener('popstate', () => history.pushState(null, '')); // Android's "back" swipe must not leave the game
const keepAwake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', keepAwake); keepAwake();

// ------------------------------------------------------------------ network
const net = new Net(onMessage, (ok, why = 'Reconnecting…') => { $('net').hidden = ok; $('net').textContent = why; $('net').classList.toggle('tap', why !== 'Reconnecting…'); if (!ok) { L.adopt = true; G.off = null; setVoice(false); } else tellDevice(true); });
// The world has stopped arriving: stop our own bird too, and say why, instead of letting it run through a frozen picture.
net.onSlow = (slow) => { if (slow) { $('net').textContent = 'Waiting for the Wi-Fi…'; L.adopt = true; } $('net').hidden = !slow; };
$('net').onclick = () => { if ($('net').classList.contains('tap')) location.reload(); };
if (sessionStorage.getItem('joined' + SEAT) && !G.tv) net.join({ name: localStorage.getItem('name' + SEAT) || 'Birdie', color, role: localStorage.getItem('role' + SEAT) || '' });

function onMessage(m) {
  if (m.t === 's') onSnap(m);
  else if (m.t === 'ev') { if (ready) m.e.forEach(onEvent); }
  else if (m.t === 'full') {
    if (!ready) { pending = m; G.roster = m.roster; G.feathers = m.feathers; G.phase = m.phase; screens(); return; }
    const was = G.phase, changed = JSON.stringify(m.world) !== JSON.stringify(G.world), newWorld = changed && (m.world.id !== G.world?.id || !m.world.id);
    Object.assign(G, { roster: m.roster, stage: m.stage, type: m.type, size: m.size, plan: m.plan, supers: m.supers, foes: m.foes, record: m.record, level: m.level, bird: m.bird, feathers: m.feathers, seeds: m.seeds, spare: m.spare, powers: m.powers, vote: m.vote, over: m.over, found: m.found });
    if (newWorld) { G.world = m.world; G.snaps = G.snaps.slice(-1); view.setWorld(m.world, m.stage); L.adopt = true; L.hist.clear(); } else if (changed) { G.world = m.world; view.setWorld(m.world, m.stage, true); }
    const there = new Set(m.loot.map((c) => c[0]));
    for (const id of [...view.loot.keys()]) if (!there.has(id)) view.loot.delete(id);
    for (const c of m.loot) if (!view.loot.has(c[0])) view.addLoot(c);
    G.world.goalOpen = m.world.goalOpen;
    view.setPowers(m.powers, element(m.powers)); view.setSupers(m.supers);
    $('supers').replaceChildren(...Object.entries(m.supers).map(([k, n]) => el('span', '', SUPERS[k].icon, n > 1 ? `×${n}` : '')));
    $('where').textContent = m.stage ? `${BIOMES[biomeOf(m.stage)].icon} ${m.stage}${m.record ? `  🏆 ${Math.max(m.record, m.stage)}` : ''}` : '';
    if (was !== m.phase) setPhase(m.phase, was); else G.phase = m.phase;
    if (G.me && !me()) { G.me = 0; if (net.profile && !document.hidden) net.join(net.profile); } // dropped while asleep: hop back in
    if (!G.vote) lastVote = '';
    screens();
  } else if (m.t === 'you') { G.me = m.id; G.tv = false; L.adopt = true; if (ready) for (const z of [...view.zones]) view.dropZone(z.id); L.hist.clear(); screens(); tellDevice(true); }
  else if (m.t === 'voice') setVoice(m.on);
  else if (m.t === 'full-house') { net.profile = null; sessionStorage.removeItem('joined' + SEAT); banner('The flock is full', 2500); }
}
const element = (p) => Object.keys(p).filter((k) => EGG_POWERS[k].element).sort((a, b) => p[b] - p[a])[0] || 'none';
const bossName = () => (G.foes.length > 1 ? `${BOSSES[G.foes[0]].name.split(' ')[0]} & ${BOSSES[G.foes[1]].name}` : BOSSES[G.foes[0] || 'baron'].name);
let overT;
function setPhase(phase, was) {
  const loud = !!G.me || G.tv;
  G.phase = phase; L.adopt = true; G.ending = false; clearTimeout(overT);
  if (phase === 'intro') {
    G.egg = null; $('floats').replaceChildren(); G.youT = performance.now() + 5700; view.egg.visible = true; view.fried.visible = false;
    const d = ISLANDS[G.type], w = BIOMES[biomeOf(G.stage)], fresh = G.stage > 1 && G.stage % TEN === 1, b = G.type === 'boss' && BOSSES[G.foes[0]];
    if (loud) {
      if (fresh) banner(`${w.icon} ${w.name}`, 7000, `A lot harder now! ${w.text}`, `${d.icon} ${d.name}: ${d.text}`);
      else banner(b ? `${G.foes.map((k) => BOSSES[k].icon).join('')} ${bossName()}` : `${d.icon} ${d.name}`, 6000, `Island ${G.stage} · ${SIZES[G.size]} · ${b ? (G.foes.length > 1 ? 'Both at once!' : b.does) : d.text}`);
      if (fresh) sfx.hatch(); else sfx.crown();
    }
  }
  if (phase === 'play' && loud) { sfx.beep(true); buzz(50); if (G.stage === 1 && document.body.classList.contains('keys') && G.me) toast('WASD or arrows to move, E for your skill. Hold Space and let go to dash or throw', 5500); else if (G.stage === 1 && G.me) toast('Slide your left thumb to move. Walk into the egg!', 4000); }
  if (phase === 'vote' || phase === 'lobby') { $('banner').replaceChildren(); document.body.classList.remove('bannered'); } // the text about the island may still be up
  if (phase === 'clear') view.loot.clear(); // it all went into the purse
  if (phase === 'clear' && loud) {
    if (G.type !== 'hatch') banner({ boss: G.foes.length > 1 ? 'Both are beaten!' : `${bossName()} is beaten!`, guard: 'You held the nest!', hunt: 'All beaten!', heist: 'The egg is home again!', sunbeam: 'Nice and warm!', stones: '✨ They all glow!', toss: 'What a team!', harvest: `🌻 ${G.seeds} seeds!`, stampede: 'You dodged them all!', crumble: 'Just in time!' }[G.type] || 'Egg delivered!', 2400, `Island ${G.stage} done · everybody hits 8% harder`);
    sfx.win(); buzz([40, 40, 80]); view.confetti(G.egg || { x: 0, z: 0 });
  }
  if (phase === 'over' && was !== 'lobby') {
    G.ending = true;
    const o = G.over;
    if (o.why === 'egg') { view.breakEgg(G.egg || { x: 0, z: 0 }); if (loud) { sfx.smash(); buzz([200, 80, 200]); } }
    if (loud) banner(o.why === 'egg' ? 'Oh no, the egg!' : 'Run over', 2200);
    overT = setTimeout(() => { G.ending = false; screens(); if (o.record) { view.confetti(G.egg || { x: 0, z: 0 }); if (loud) sfx.win(); } else if (loud && o.opened.length) sfx.lucky(); }, 2300);
  }
}
let buffer = DELAY; const arrivals = [];
/** Phones that save Wi-Fi power deliver in bunches. Draw further in the past on such a link, so the world never waits for the next bunch. */
function measureGaps(now) {
  const before = arrivals.at(-1)?.at ?? now;
  arrivals.push({ at: now, gap: now - before }); while (now - arrivals[0].at > 4) arrivals.shift();
  const longest = Math.max(0, ...arrivals.map((a) => (a.gap > 1 ? 0 : a.gap))), want = Math.max(DELAY, Math.min(0.35, longest + 0.03));
  buffer += (want - buffer) * (want > buffer ? 0.2 : 0.01);
}
function onSnap(m) {
  measureGaps(performance.now() / 1000);
  const d = m.time - performance.now() / 1000;
  if (m.time < (G.snaps.at(-1)?.time ?? 0)) { G.snaps = []; G.off = null; } // the game was restarted
  if (G.off === null || Math.abs(d - G.off) > 0.4) G.off = d; else G.off += (d - G.off) * (d > G.off ? 0.2 : 0.02); // lean towards the fastest packets, ignore Wi-Fi hiccups
  m.pm = new Map(m.ps.map((p) => [p[0], p])); m.em = new Map(m.es.map((e) => [e[0], e]));
  G.snaps.push(m); if (G.snaps.length > 30) G.snaps.shift();
  const e = m.egg;
  G.seeds = m.seeds;
  if (m.me) reconcile(m.me);
  const mine = m.pm.get(G.me);
  if (mine) { L.safe = !!(mine[5] & 8); L.ghost = !!(mine[5] & 32); L.hearts = mine[6]; }
  drawHud(m, e);
}
/** Compare the server's position for an input with what we predicted for that same input. */
function reconcile({ ack, b, tn, cd, hot, angry, rg }) {
  [L.tune.SPEED, L.tune.ACCEL, L.tune.DASH_SPEED, L.tune.DASH_CD, L.tune.charges] = tn; L.tune.carry = !!tn[5]; L.tune.guard = !!tn[6]; L.tune.wx = tn[7]; L.tune.wz = tn[8]; L.tune.start = tn[9]; L.tune.grace = tn[10]; L.tune.sure = !!tn[11]; L.range = rg;
  if (L.cd > 0 && cd <= 0 && G.phase === 'play' && !L.ghost) { sfx.ready(); $('skill').classList.remove('ready'); void $('skill').offsetWidth; $('skill').classList.add('ready'); }
  L.cd = cd; L.hot = hot; L.angry = angry;
  const oldX = L.body.x + L.ex, oldZ = L.body.z + L.ez, s = L.body, h = L.hist.get(ack);
  const snap = () => {
    const [x, y, z, vx, vy, vz, hd, gr, dashT, ch, stunT, launchT, dead] = b;
    Object.assign(s, { x, y, z, vx, vy, vz, h: hd, grounded: !!gr, dashT, ch, stunT, launchT, dead: !!dead });
    for (const [seq, q] of L.hist) { // that state is a round trip old: replay what the thumbs have done since
      if (seq <= ack) { L.hist.delete(seq); continue; }
      if (G.phase === 'play') stepBody(s, q.input, STEP, G.world, L.tune);
      Object.assign(q, { x: s.x, y: s.y, z: s.z });
    }
    Object.assign(L.prev, { x: s.x, y: s.y, z: s.z });
    const dx = oldX - s.x, dz = oldZ - s.z, near = Math.hypot(dx, dz) < 4;
    L.ex = near ? dx : 0; L.ez = near ? dz : 0; // glide there visually rather than jump
    L.adopt = false;
  };
  if (!G.world) return;
  if (L.adopt || !!b[12] !== s.dead) return snap();
  if (!h) return;
  const ex = b[0] - h.x, ez = b[2] - h.z, e = Math.hypot(ex, ez);
  if (e > 2 || Math.abs(b[1] - h.y) > 2.5) return snap();
  const k = e > 0.6 ? 0.25 : 0.1, dx = ex * k, dz = ez * k;
  s.x += dx; s.z += dz; L.prev.x += dx; L.prev.z += dz; L.ex -= dx; L.ez -= dz;
  for (const q of L.hist.values()) { q.x += dx; q.z += dz; }
}

// ------------------------------------------------------------------ heads-up display
let hudKey = '', lastLeft = null;
/** The way from the egg to the nest: its next crossing, and how many are left. */
const wayOf = (e) => route(G.world, nodeAt(G.world, e[1], e[3]), G.world.end);
/** One short line: what should I do right now? */
function job(e) {
  const { link: l, ahead, hops: left } = wayOf(e), gap = l?.gap, holder = who(e[0]), b = L.body, hops = left === 1 ? '1 hop' : `${left} hops`, here = gap && (ahead ? l.a : l.b), there = gap && (ahead ? l.to : l.from);
  if (!G.me) return left ? `${hops} to the nest` : 'Into the nest!';
  if (L.ghost) return '👻 Float to the egg to come back';
  if (!holder) return e[6] === 'a' ? (gap && nodeAt(G.world, b.x, b.z) === there ? 'Catch it!' : 'The egg is flying!') : '🥚 Pick up the egg!';
  if (e[0] === G.me) return gap ? (Math.hypot(b.x - here.x, b.z - here.z) < 4 ? '🥚 Face the gap, hold THROW, let go!' : '🥚 Go to the gap with the gold pad') : left ? `🥚 Take the egg to the nest: ${hops}` : '🪺 Into the nest!';
  if (gap && Math.hypot(e[1] - here.x, e[3] - here.z) < 7) return nodeAt(G.world, b.x, b.z) === there ? `Stand here and catch!` : 'Hop on the gold pad, then catch the egg!';
  return `Keep the enemies off ${holder.name}!`;
}
/** The line at the top: what this island wants, with how far along it is. */
function goalLine(m, e) {
  const t = G.type, left = Math.max(0, m.need - m.have);
  if (m.phase === 'intro') return ISLANDS[t].goal;
  if (m.phase !== 'play') return '';
  if (m.paused) return '💤 Everybody is away. The game waits.';
  if (e[6] === 't') return '🚨 Stolen! Bonk the thief!';
  if (L.ghost && G.me) return '👻 Float to the egg to come back';
  if (t === 'guard') return m.nest ? `🪺 Hold on: ${left} s` : 'Put the egg back in the nest!';
  if (t === 'hatch' && (m.nest || m.have > 0)) return m.nest ? `🐣 Hatching in ${left} s. Defend it!` : 'Put the egg back in the nest!';
  if (t === 'hunt') return `🥊 ${left} to go`;
  if (t === 'toss') return `🤾 ${m.have} of ${m.need} long throws. ${e[0] === G.me && G.me ? 'Quick, throw it to a friend!' : 'Spread out!'}`;
  if (t === 'sunbeam') return m.sp[0]?.[4] ? `☀️ Nice and warm: ${left} s` : '☀️ Bring the egg into the sunbeam!';
  if (t === 'stones') { const n = m.sp.length || 1; return `🗿 ${m.have % n} of ${n} stones glow · round ${Math.min(m.need / n, Math.floor(m.have / n) + 1)} of ${m.need / n}`; }
  if (t === 'harvest') return `🌻 Catch them! ${left} s`;
  if (t === 'stampede') return `🐏 Dodge! ${left} s`;
  if (t === 'boss') return ISLANDS.boss.goal;
  if (t === 'danger' && !G.world.goalOpen && !wayOf(e).link?.gap) return wayOf(e).hops ? '💀 Beat the champion to open the nest' : '🔒 The nest is shut! Beat the champion 💀';
  return (t === 'hop' ? `${m.have} of ${m.need} · ` : t === 'crumble' ? '🏃 Hurry! ' : '') + job(e);
}
let padT = 0;
function drawHud(m, e) {
  if (!G.me && !G.tv) return;
  if (m.phase === 'vote') {
    const s = Math.ceil(m.left); if (s !== lastLeft) { $('voteLeft').textContent = s; $('voteLeft').classList.toggle('hot', s <= 5); if (s > 0 && s <= 5 && !G.vote?.done) sfx.beep(false); } lastLeft = s;
    return;
  }
  if ($('hud').hidden || !G.world) return;
  const k = e[4] / e[5];
  $('eggbar').querySelector('u').style.width = `${Math.max(0, k * 100)}%`; $('eggbar').lastChild.textContent = Math.max(0, Math.ceil(e[4]));
  $('eggbar').classList.toggle('low', k <= 0.3); $('eggbar').classList.toggle('mirror', e[7] === 1);
  const bb = $('bossbar'); bb.hidden = !m.boss;
  if (m.boss) { bb.firstChild.textContent = bossName(); bb.querySelector('u').style.width = `${m.boss * 100}%`; }
  const text = goalLine(m, e);
  if ($('goal').textContent !== text) $('goal').textContent = text;
  $('goal').hidden = !text; $('seeds').textContent = `🌻 ${m.seeds}${G.spare ? ' 🧺' : ''}`;
  const key = JSON.stringify([m.ps.map((p) => [p[0], p[5] & 32, p[6], p[7]]), e[0], G.roster.length, G.me]);
  if (key === hudKey) return;
  hudKey = key;
  $('flock').replaceChildren(...[...m.ps].sort((a, b) => (b[0] === G.me) - (a[0] === G.me)).filter((p) => who(p[0])).map((p) => {
    const w = who(p[0]), ghost = p[5] & 32, li = el('li', `${p[0] === G.me ? 'me' : ''} ${ghost ? 'ghost' : ''} ${e[0] === p[0] ? 'holds' : ''}`), hp = el('span', 'hp');
    if (ghost) hp.textContent = `👻 ${Math.round(p[7] * 100)}%`;
    else if (w.max > (innerWidth < 620 ? 5 : 7) || (p[0] !== G.me && (innerWidth < 620 || m.ps.length > 4))) hp.textContent = `❤️${Math.ceil(p[6])}`;
    else { hp.textContent = '❤️'.repeat(Math.max(0, Math.ceil(p[6]))); hp.append(el('i', '', '❤️'.repeat(Math.max(0, w.max - Math.ceil(p[6]))))); }
    li.append(dot(w.color), el('span', '', (w.online ? '' : '💤 ') + w.name + (e[0] === p[0] ? ' 🥚' : '')), hp);
    return li;
  }));
}
function drawSkill() { const r = ROLES[me()?.role]; if (!r) return; $('skill').firstChild.textContent = r.icon; $('skill').lastChild.textContent = r.skill; $('skill').setAttribute('aria-label', r.skill); }
function drawButtons() {
  const hold = holding(), btn = $('dash').classList, b = L.body, label = L.ghost ? 'BOO' : hold ? 'THROW' : 'DASH', waiting = !hold && b.ch < 0.999;
  const t = $('dash').firstChild; if (t.textContent !== label) { t.textContent = label; $('dash').lastChild.textContent = 'Hold, then let go'; if (hold) document.body.classList.remove('dashed'); }
  btn.toggle('throw', hold); btn.toggle('hot', hold && L.hot > 0.35); btn.toggle('triple', !!L.angry && !hold && !L.ghost); if (L.angry) $('dash').dataset.mul = `×${L.angry}`; $('dash').style.setProperty('--hot-p', Math.min(1, L.hot));
  $('dash').style.setProperty('--p', hold ? 1 : Math.min(1, b.ch));
  if (btn.contains('wait') && !waiting && G.phase === 'play' && !hold) { sfx.ready(); btn.remove('ready'); void $('dash').offsetWidth; btn.add('ready'); }
  btn.toggle('wait', waiting);
  const cd = ROLES[me()?.role]?.cd * 0.8 ** (me()?.perks.skill || 0) || 1;
  $('skill').style.setProperty('--p', 1 - Math.min(1, L.cd / cd)); $('skill').classList.toggle('wait', L.cd > 0);
  document.body.classList.toggle('ghosted', L.ghost && !!G.me);
}

// ------------------------------------------------------------------ events
const flash = () => { $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on'); };
let hurtSum = 0, hurtT = 0;
function onEvent(e) {
  const mine = !!G.me && e.id === G.me, byMe = !!G.me && e.by === G.me, loud = !!G.me || G.tv, b = view.birds.get(e.id), f = view.foes.get(e.id), name = (id) => (id === G.me ? 'You' : who(id)?.name ?? 'Someone');
  const egg = view.egg.position, own = view.birds.get(G.me), near = (x, z, r = 16) => loud && (G.tv || !own || Math.hypot(x - own.x, z - own.z) < r);
  switch (e.k) {
    case 'say': if (loud && G.bird) say(e); break;
    case 'dash': if (!mine && b) { view.dash(e.id, false); if (near(b.x, b.z, 12)) sfx.dash(0.2); } break;
    case 'bounce': if (b) view.burst(b.x, 1, b.z, '#c9a6ff', 6, 4); view.squash(e.id, -6); break;
    case 'pad': if (b) view.burst(b.x, 0.3, b.z, '#ffd45c', 10, 3, 6); view.squash(e.id, 5); break;
    case 'throw': view.squash(e.id, 4); if (near(egg.x, egg.z)) sfx.throw(); if (mine) { buzz(18); document.body.classList.add('dashed'); } if (e.to === G.me && G.me) toast('Catch!', 900); break;
    case 'catch':
      view.squish = 0.78; view.squash(e.id, -6);
      if (near(egg.x, egg.z)) sfx.catch(mine);
      if (e.from && b) { float(b, mine ? 'Caught it!' : 'Catch!', 'good'); view.burst(b.x, 2, b.z, '#ffd02e', 10, 4, 4); }
      if (mine) { buzz([20, 20, 30]); L.adopt = true; if (!G.knows) { G.knows = true; toast(G.type === 'guard' ? 'Take it to the nest in the middle' : G.type === 'toss' ? 'You have it! Throw it to a friend' : 'You have the egg! Carry it, or throw it to a friend', 3500); } }
      break;
    case 'pop': view.squish = 0.8; break;
    case 'land': view.squish = 0.72; view.burst(egg.x, 0.2, egg.z, '#ffffff', 8, 3, 2); break;
    case 'boing': view.squish = 0.55; view.ringAt(e.x, e.z, '#ff8fd0', 2.2); if (near(e.x, e.z)) sfx.boing(); break;
    case 'crack': {
      view.squish = 0.85; view.burst(egg.x, egg.y + 1, egg.z, '#ffffff', 5, 4, 3);
      const t = performance.now(); hurtSum = t - hurtT < 500 ? hurtSum + e.n : e.n; if (t - hurtT > 260) { float(egg, `−${hurtSum}`, 'bad'); hurtT = t; hurtSum = 0; }
      $('eggbar').classList.remove('hit'); void $('eggbar').offsetWidth; $('eggbar').classList.add('hit');
      if (loud) sfx.crack(e.n > 3); if (holding()) buzz(40); if (e.low && loud) toast('The egg is nearly broken!', 2400);
      break;
    }
    case 'heal': if (loud && e.n >= 4) { sfx.heal(); float(egg, `+${e.n}`, 'good'); view.burst(egg.x, 1, egg.z, '#8fe36b', 14, 3, 5); } break;
    case 'mirror': view.ringAt(egg.x, egg.z, '#d9e6ff', 2); float(egg, 'Blocked!'); if (loud) sfx.clink(); break;
    case 'blocked': view.burst(e.x, 1, e.z, '#bff4ff', 6, 4); if (near(e.x, e.z)) sfx.clink(); break;
    case 'cloud': if (loud) { sfx.fall(); toast(G.powers.bouncy ? 'Boing! The cloud brings it back' : 'A cloud saved the egg, but that hurt', 2600); } break;
    case 'secret': if (loud) { sfx.rumble(); buzz([80, 60, 80, 60, 300]); banner('🔱 SUPREME HAWK', 2600, 'You were warned'); } break;
    case 'steal': view.thief = e.id; if (loud) { sfx.steal(); banner('Stop, thief!', 1300); buzz([30, 30, 30, 30, 30]); } break;
    case 'hit': {
      if (!f) break;
      const col = e.crit ? '#ff4f7b' : e.n >= 4 ? '#ff8a1f' : '#ffe27a'; view.burst(f.x, f.y + 0.9, f.z, '#ffffff', byMe ? 8 : 4, 7, 5, 1.2); view.burst(f.x, f.y + 0.9, f.z, col, byMe ? 9 : 4, 6, 5, 1.2);
      if (byMe && own && e.dash) { view.impact(own, f, '#ffe27a', e.n >= 3); buzz(22); sfx.bonk(true); float({ x: f.x, y: f.y + f.tall * 0.4, z: f.z }, `${e.crit ? '🍀 ' : ''}${Math.round(e.n)}`, e.crit || e.n >= 8 ? 'good huge' : 'good'); } else if (near(f.x, f.z, 12)) sfx.bonk(false);
      break;
    }
    case 'feint': if (f) { float(f, 'Fake!', 'bad'); view.ringAt(f.x, f.z, '#ffffff', 2.4); if (near(f.x, f.z, 20)) sfx.squawk(); } break;
    case 'dodge': if (b) { view.ringAt(b.x, b.z, '#ffd02e', 2.2); view.burst(b.x, 1, b.z, '#ffd02e', mine ? 18 : 8, 5, 5); float(b, mine ? `Perfect dodge! ×${e.n}` : 'Dodge!', mine ? 'good huge' : 'small'); } if (mine) { sfx.back(); buzz([20, 20, 50]); } break;
    case 'oops': if (b) { view.burst(b.x, 2, b.z, '#ffe27a', 12, 3, 4); float(b, mine ? 'Bonk! Too long!' : 'Bonk!', 'bad'); } if (mine) L.adopt = true; break;
    case 'fling': if (b) { view.ringAt(b.x, b.z, '#ff8fd0', 2.4); view.burst(b.x, 0.5, b.z, '#ff8fd0', 14, 5, 7); float(b, 'BOING!', 'good huge'); } if (near(e.x ?? b?.x, e.z ?? b?.z)) sfx.boing(); if (mine) { L.adopt = true; view.shake = 0.4; buzz([30, 20, 60]); } break;
    case 'got': if (loud) { banner('🥚 You have the egg!', 2200, 'Now bring it home to the first island'); sfx.crown(); } break;
    case 'glow': view.ringAt(e.x, e.z, '#ffd02e', 2.2); view.burst(e.x, 0.6, e.z, '#ffe27a', 14, 3, 6); if (loud) sfx.pick(); break;
    case 'round': if (loud) { sfx.lucky(); banner(`✨ ${e.n} of ${e.of}`, 1400, 'They moved! Again!'); } break;
    case 'lost': if (loud) { float(egg, e.slow ? 'Too slow!' : 'Dropped!', 'bad'); sfx.clink(); } break;
    case 'short': float(egg, 'Too close!', 'bad'); break;
    case 'thud': if (mine) L.adopt = true; break;
    case 'clink': if (f && near(f.x, f.z)) sfx.clink(); if (e.by === G.me) { float(f, 'Spiky!', 'bad'); L.adopt = true; } break;
    case 'spook': if (f) { view.burst(f.x, 1, f.z, '#cfe6ff', 8, 4); float(f, 'Boo!'); } break;
    case 'ko': {
      const big = !!BOSSES[e.type]; view.burst(e.x, 0.8, e.z, '#ffffff', big ? 50 : 14, big ? 9 : 5, 6, 1.6); view.burst(e.x, 0.8, e.z, '#ffd02e', big ? 40 : 6, 5, 7);
      if (big) { view.shake = 0.7; if (loud) sfx.geyser(); } if (near(e.x, e.z)) sfx.ko(big); if (e.edge && e.by && loud) float({ x: e.x, z: e.z }, 'Whee!', 'good'); if (view.thief === e.id) view.thief = 0;
      break;
    }
    case 'ouch': view.squash(e.id, -9); if (b) { view.burst(b.x, 1, b.z, '#ff6f7f', 12, 5, 5); if (mine) { L.adopt = true; view.shake = 0.55; flash(); buzz([40, 30, 70]); sfx.bonk(true); float(b, '−1 ❤️', 'bad'); } } break;
    case 'hot': if (b) { view.burst(b.x, 1.5, b.z, '#ff6a3c', 16, 4, 6); float(b, 'Hot hot hot!', 'bad'); } if (mine) { flash(); buzz(90); toast('Too hot! Throw it to somebody', 2200); } break;
    case 'down': if (b) view.burst(b.x, 1, b.z, '#dff1ff', 26, 4, 7, 1.6); if (loud) { sfx.down(); if (mine || !G.bird) toast(mine ? 'You are a ghost chick! Float to the egg to come back. Tap BOO to scare enemies' : `${name(e.id)} is a ghost chick: keep the egg near`, 4200); } if (mine) { buzz([80, 50, 160]); L.adopt = true; } break;
    case 'revive': case 'phoenix': if (b) { view.ringAt(b.x, b.z, e.k === 'phoenix' ? '#ff8a1f' : '#8fe36b', 3); float(b, e.k === 'phoenix' ? 'Phoenix!' : 'Back!', 'good huge'); } if (loud) sfx.back(); if (mine) { $('toast').replaceChildren(); buzz([20, 30, 60]); L.adopt = true; } break;
    case 'fall': if (mine) { sfx.fall(); buzz([20, 40, 90]); L.adopt = true; toast('Whoops!', 900); } break;
    case 'back': if (mine) { L.adopt = true; G.youT = performance.now() + 1200; } break;
    case 'skill': {
      const r = ROLES[e.role]; view.ringAt(e.x, e.z, { guardian: '#bff4ff', mender: '#8fe36b', stomper: '#ff8a1f', scout: '#ffffff', catcher: '#ffd02e', singer: '#c9b3ff' }[e.role], e.r || 2.4);
      if (e.role === 'stomper') view.jolt(e.x, e.z, 0.5); if (near(e.x, e.z, 20)) sfx[SKILL_SOUND[e.role]](); float(b, `${r.icon} ${r.skill}`, mine ? 'good' : 'small'); if (mine) buzz(45);
      break;
    }
    case 'zone': view.addZone(e); break;
    case 'unzone': view.dropZone(e.n); break;
    case 'shy': float(f, 'Dropped it!', 'good'); break;
    case 'lob': view.lob(e); break;
    case 'bolt': view.bolt(e.x, e.z); if (near(e.x, e.z, 20)) sfx.bolt(); break;
    case 'zap': view.bolt(e.x, e.z, e.x2, e.z2); break;
    case 'boom': view.boom(e.x, e.z, e.r); if (near(e.x, e.z, 20)) sfx.boom(); break;
    case 'thump': view.ringAt(e.x, e.z, '#a8704a', 2); view.jolt(e.x, e.z, 0.4); if (near(e.x, e.z)) sfx.stomp(); break;
    case 'feather': view.burst(e.x, 0.3, e.z, '#ffffff', 8, 4, 4); break;
    case 'gust': if (loud) { sfx.gust(); toast('Hold on, the wind is pushing!', 2200); } break;
    case 'whistle': if (loud) sfx.squawk(); break;
    case 'champion': if (loud) { banner(G.type === 'hatch' || G.type === 'hunt' ? 'A big one is coming!' : 'A champion!', 1700, { hatch: 'Keep it away from the nest', hunt: 'Half way! Now they are angry' }[G.type] || 'Beat it to open the nest'); sfx.rumble(); } break;
    case 'open': G.world.goalOpen = true; if (loud) { banner('The nest is open!', 1600); sfx.crown(); } break;
    case 'hatch': view.hatching = true; view.burst(e.x, 1.2, e.z, '#ffffff', 50, 7, 8, 2); view.burst(e.x, 1.2, e.z, '#ffd02e', 30, 5, 9, 1.6); view.confetti(e); view.shake = 0.6; if (loud) { sfx.hatch(); banner(`${HATCHLINGS[e.kind].icon} It's a ${HATCHLINGS[e.kind].name}!`, 3000, HATCHLINGS[e.kind].text); setTimeout(() => { if (G.phase === 'clear') { banner('🥚 ...and it laid a new egg!', 2600, 'It needs a super power'); sfx.lucky(); view.squish = 0.6; } }, 3100); buzz([60, 40, 60, 40, 120]); } break;
    case 'super': view.boom(egg.x, egg.z, 5, SUPERS[e.id].color); if (loud) { sfx.hatch(); buzz([60, 40, 120]); } break;
    case 'spare': view.boom(e.x, e.z, 7, '#ffd02e'); view.burst(e.x, 1, e.z, '#ffffff', 50, 8, 10, 2); if (loud) { banner('🧺 The spare egg!', 2400, 'That was close. You do not have another one!'); sfx.hatch(); buzz([80, 40, 160]); } break;
    case 'mystery': view.confetti(egg); if (loud) { sfx.hatch(); toast(`${HATCHLINGS[e.kind].icon} It is a ${HATCHLINGS[e.kind].name}! ${HATCHLINGS[e.kind].text}`, 4000); } break;
    case 'rebirth': view.boom(e.x, e.z, 7, '#ff7a3c'); view.burst(e.x, 1, e.z, '#ffd02e', 50, 8, 10, 2); if (loud) { banner('🐦‍🔥 Born again!', 2200, 'The Phoenix egg came back. Only once per island!'); sfx.hatch(); buzz([80, 40, 160]); } break;
    case 'sun': view.boom(e.x, e.z, e.r, '#ffe27a'); if (near(e.x, e.z)) sfx.boom(); break;
    case 'loud': view.ringAt(e.x, e.z, '#ffd9a0', 4.5); float(egg, 'HEY!', 'good huge'); if (near(e.x, e.z)) sfx.squawk(); break;
    case 'comet': view.bolt(e.x, e.z); view.boom(e.x, e.z, 2.8, '#ff8a1f'); if (near(e.x, e.z)) sfx.boom(); break;
    case 'fluff': if (b) { view.ringAt(b.x, b.z, '#ffffff', 1.6); float(b, 'Boing!', 'good'); } break;
    case 'kiss': if (b) { float(b, '+1 💗', 'good'); view.burst(e.x, 1.4, e.z, '#ff8fb8', 8, 2, 4); } break;
    case 'chain': view.bolt(e.x, e.z, e.x2, e.z2); break;
    case 'nested': if (loud) { banner('🐣 It is about to hatch!', 2000, 'Keep them all away from the nest'); sfx.rumble(); buzz([30, 30, 60]); } break;
    case 'goal': G.world.goal = { x: e.x, z: e.z }; G.world.end = e.end; view.setWorld(G.world, G.stage, true); view.burst(e.x, 0.5, e.z, '#ffd02e', 24, 5, 7); if (loud) { toast('The nest hopped away! Follow it', 2400); sfx.lucky(); } break;
    case 'count': if (loud) { sfx.seed(); float(egg, String(e.n), 'good huge'); } break;
    case 'quake': { const p = G.world.platforms[e.i]; view.quake(e.i, e.t); view.addZone({ n: `q${e.i}`, x: p.x, z: p.z, r: p.r, t: e.t }); const at = own && nodeAt(G.world, own.x, own.z) === e.i; if (loud && (at || near(p.x, p.z, 14))) { sfx.rumble(); if (at) { buzz([40, 40, 40]); toast('This island is falling! Run!', 2200); } } break; }
    case 'sink': sink(G.world, e.i); view.setWorld(G.world, G.stage, true); view.sinkIsle(e.i); if (loud) sfx.boom(); break;
    case 'record': if (loud) setTimeout(() => { if (G.phase === 'intro' || G.phase === 'play') { toast(`🏆 New record: island ${e.n}!`, 3500); sfx.win(); view.confetti(G.egg || { x: 0, z: 0 }); } }, 2900); break;
    case 'peck': view.ringAt(e.x, e.z, { ember: '#ff6a3c', frost: '#9fe6ff', thunder: '#ffe14d', bouncy: '#ff8fd0', golden: '#ffc928', mossy: '#8fd45f' }[e.kind] || '#ffffff', 2.4); if (e.kind === 'thunder') view.bolt(e.x, e.z); if (near(e.x, e.z)) sfx.ko(false); break;
    case 'bloom': for (const q of view.birds.values()) view.burst(q.x, 1, q.z, '#8fe36b', 6, 2, 4); if (loud) sfx.heal(); break;
    case 'c+': view.addLoot(e.c); break;
    case 'c-': view.takeLoot(e.c, e.id); if (mine) { if (e.v) sfx.seed(); else { sfx.berry(); float(b, '+1 ❤️', 'good'); } buzz(8); } break;
    case 'bought': if (loud) { sfx.crown(); } break;
    case 'eggpower': if (loud) sfx.lucky(); break;
    case 'quit': toast(`Give up? ${e.n} of ${e.of} say yes`, 3000); break;
  }
}

// ------------------------------------------------------------------ loop
const states = new Map(), foes = new Map(), orbits = new Map();
/** Everything that is not our own bird: blend between the two snapshots around "now minus DELAY". */
function sample(now) {
  states.clear(); foes.clear(); orbits.clear();
  const s = G.snaps;
  if (!s.length) return null;
  const t = now + G.off - buffer, last = s.at(-1);
  let i = s.length - 1;
  while (i > 0 && s[i - 1].time > t) i--;
  const b = s[i], a = s[i - 1] || b, k = a === b ? 1 : Math.max(0, Math.min(1, (t - a.time) / (b.time - a.time || 1)));
  const mix = (A, B, o) => { const f = Math.hypot(A[o] - B[o], A[o + 2] - B[o + 2]) > 3.5 ? 1 : k; return { x: A[o] + (B[o] - A[o]) * f, y: A[o + 1] + (B[o + 1] - A[o + 1]) * f, z: A[o + 2] + (B[o + 2] - A[o + 2]) * f }; };
  for (const q of last.ps) { const B = b.pm.get(q[0]) || q, A = a.pm.get(q[0]) || B; states.set(q[0], { ...mix(A, B, 1), h: B[4], flags: G.phase === 'play' ? B[5] : B[5] & ~8, score: 0 }); const n = who(q[0])?.perks.orbit; if (n && !(B[5] & 33)) orbits.set(q[0], { n, a: A[8] + (B[8] - A[8]) * k }); }
  for (const B of b.es) { const A = a.em.get(B[0]) || B; foes.set(B[0], { type: B[1], ...mix(A, B, 2), h: B[5], flags: B[6], hp: B[7], affix: B[8] || null }); }
  const A = a.egg, B = b.egg, e = { ...mix(A, B, 1), holder: last.egg[0], hp: last.egg[4], max: B[5], state: B[6] };
  const chicks = b.ch.map((B2, n) => { const A2 = a.ch[n] || B2, f = Math.hypot(A2[1] - B2[1], A2[3] - B2[3]) > 3.5 ? 1 : k, c = [...B2]; for (const o of [1, 2, 3]) c[o] = A2[o] + (B2[o] - A2[o]) * f; return c; });
  return { egg: e, foes, orbits, chicks, ghosts: last.ps.some((p) => p[5] & 32), reviveR: REVIVE_R + ((G.powers.cosy || 0) + (G.supers.gold || 0)) * 1.5, goalOpen: G.phase === 'play' && G.world?.goalOpen && G.type !== 'guard' && !last.nest, spots: last.sp.map((s, n) => { const A2 = a.sp?.[n], B2 = b.sp?.[n]; return A2 && B2 && Math.hypot(A2[0] - B2[0], A2[1] - B2[1]) < 2 ? [A2[0] + (B2[0] - A2[0]) * k, A2[1] + (B2[1] - A2[1]) * k, ...s.slice(2)] : s; }), sunny: G.type === 'sunbeam', shields: last.bs, wind: last.wind || null };
}
let moved = 0, oopsT = 0;
const stopBar = () => { L.bar = null; L.want = false; };
/** One step of holding the button: the bar fills, letting go acts, and waiting too long hurts. `can`: we could dash or throw right now. */
function charge(can, hold, play) {
  const t = L.tune, fire = (pow) => { stopBar(); L.tap = 0; return { act: true, pow }; };
  if (ctl.dropped) { ctl.dropped = false; stopBar(); L.tap = 0; }
  if (ctl.fresh) { ctl.fresh = false; L.want = true; }
  if (L.bar && (!can || !play || L.bar.hold !== hold)) { stopBar(); return {}; } // hit, or the egg changed wings
  if (L.want && !L.bar) {
    if (!ctl.held) { L.want = false; L.tap = 0.28; } // a quick tap, maybe a little early
    else if (can) L.bar = { t: 0, hold };
  }
  if (L.tap > 0 && can) return fire(t.start);
  if (!L.bar) return {};
  if (!ctl.held) return fire(barAt(Math.min(1, L.bar.t / BAR.TIME), t.start));
  if ((L.bar.t += STEP) <= BAR.TIME + t.grace) return {};
  if (t.sure) return fire(1);
  stopBar(); oopsT = performance.now() + 600;
  return { oops: true };
}
/** The bird on the bar runs faster and faster, and shows how far a dash or a throw will go. */
function drawBar(play) {
  const bar = L.bar, oops = performance.now() < oopsT && play, box = $('power'), show = (!!bar || oops) && !!G.me;
  box.hidden = !show; view.aim = null; document.body.classList.toggle('charging', show);
  if (!show) return;
  const k = oops && !bar ? 1 : Math.min(1, (bar.t + L.acc) / BAR.TIME), p = oops && !bar ? 1 : barAt(k, L.tune.start);
  box.style.setProperty('--p', p); box.style.setProperty('--c', COLORS[me()?.color ?? 0]); box.style.setProperty('--leg', Math.sin(k * k * 45 + k * 14) * 48);
  box.classList.toggle('gold', p >= BAR.GOLD && !oops); box.classList.toggle('oops', oops && !bar);
  if (!bar) return;
  const b = L.body;
  if (!bar.hold) { const way = dashPath(b, { x: ctl.x, z: ctl.z, pow: p }, G.world, L.tune); if (way) view.aim = { ...way, dash: true, bad: way.fall }; return; }
  const h = Math.hypot(ctl.x, ctl.z) > 0.15 ? Math.atan2(ctl.x, ctl.z) : b.h;
  const friends = [...states].filter(([id, s]) => id !== G.me && s.flags & 16 && !(s.flags & 33)).map(([id, s]) => ({ x: s.x, z: s.z, id }));
  view.aim = aimThrow(G.world, b.x, b.z, h, throwFar(L.range, p), friends, !!G.powers.homing, L.tune.guard);
  Object.assign(view.aim, { from: { x: b.x, z: b.z }, bad: !groundAt(G.world, view.aim.x, view.aim.z), near: G.type === 'toss' && Math.hypot(view.aim.x - b.x, view.aim.z - b.z) < TOSS_FAR });
}
/** Our bird: run the same physics as the server, right now. */
function predict(dt) {
  const b = L.body;
  L.acc = Math.min(L.acc + dt, 0.2);
  while (L.acc >= STEP) {
    L.acc -= STEP;
    if (net.slow) { stopBar(); net.send({ t: 'i', s: ++L.seq, x: 0, z: 0 }); L.adopt = true; Object.assign(L.prev, { x: b.x, y: b.y, z: b.z }); continue; }
    L.tap = Math.max(0, L.tap - STEP); L.skillBuf = Math.max(0, L.skillBuf - STEP);
    const x = Math.round(ctl.x * 100) / 100, z = Math.round(ctl.z * 100) / 100, play = G.phase === 'play', hold = holding() || L.tune.carry;
    const free = play && b.grounded && b.stunT <= 0 && b.launchT <= 0 && !b.dead, { act, pow, oops } = charge(free && (hold || (b.ch >= 0.999 && b.dashT <= 0)), hold, play), dash = act && !hold, use = L.skillBuf > 0 && L.cd <= 0.05 && play;
    if (play && hold && b.grounded && G.world?.pads.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < p.r) && performance.now() > padT) { padT = performance.now() + 6000; toast('The egg is too heavy to hop. Throw it!', 2600); }
    if (act) document.body.classList.add('dashed');
    if (use) L.skillBuf = 0;
    if (play && Math.hypot(x, z) > 0.5 && ++moved > 15) document.body.classList.add('moved');
    net.send({ t: 'i', s: ++L.seq, x, z, ...(act && { d: 1, w: Math.round(pow * 1000) / 1000 }), ...(oops && { o: 1 }), ...(use && { k: 1 }) });
    Object.assign(L.prev, { x: b.x, y: b.y, z: b.z });
    if (!play || !G.world) continue;
    for (const h of stepBody(b, { x, z, dash, pow, oops }, STEP, G.world, L.tune)) {
      if (h === 'oops') { sfx.clink(); buzz([60, 40, 60]); }
      if (h === 'dash') { sfx.dash(0.5 + 0.6 * pow); buzz([22, 12, 14]); view.dash(G.me, true); }
      if (h === 'bounce') { sfx.bounce(); buzz(30); }
      if (h === 'pad') { sfx.pad(); buzz(30); }
      if (h === 'land') view.squash(G.me, -5);
    }
    if (b.dashT > 0 && !L.ghost) for (const q of foes.values()) { // stop on contact with the big ones now; the server confirms a moment later
      const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz);
      if (!(BOSSES[q.type] || q.affix === 'giant' || q.type === 'ram') || q.y > 1.9 || d > (BOSSES[q.type]?.r ?? ENEMIES[q.type].r * (q.affix === 'giant' ? 1.8 : 1)) + 1.07 || b.vx * dx + b.vz * dz < 0) continue;
      b.dashT = 0; b.vx *= -0.33; b.vz *= -0.33; break;
    }
    L.hist.set(L.seq, { x: b.x, y: b.y, z: b.z, input: { x, z, dash, pow, oops } }); L.hist.delete(L.seq - 60);
  }
  const decay = Math.exp(-12 * dt); L.ex *= decay; L.ez *= decay;
}
/** An arrow at the edge of the screen towards the egg, or towards the nest when you are carrying it. */
function pointTheWay(W, live) {
  const c = $('chase'), hold = holding(), goal = G.world?.goal, shut = G.type === 'danger' && goal && !G.world.goalOpen && W && nodeAt(G.world, W.egg.x, W.egg.z) === G.world.end, champ = shut ? [...view.foes.values()].find((f) => f.tag) : null;
  const sun = G.type === 'sunbeam' && W?.spots[0];
  const to = !live || !W || !G.me ? null : champ ? champ : hold ? (sun ? { x: sun[0], z: sun[1] } : goal ? nextStop(W.egg) : null) : W.egg;
  const p = to && view.project(to.x, 0.8, to.z), w = innerWidth, h = innerHeight;
  c.hidden = !p || (p.x > 10 && p.x < w - 10 && p.y > 10 && p.y < h - 10);
  if (c.hidden) return;
  if (performance.now() > pointTheWay.t) { pointTheWay.t = performance.now() + 500; pointTheWay.top = Math.min(h / 3, $('top').getBoundingClientRect().bottom + 36); } // never over the egg's health or the goal
  const dx = p.x - w / 2, dy = p.y - h / 2, s = Math.min((w / 2 - 44) / Math.abs(dx || 1), (h / 2 - (dy < 0 ? pointTheWay.top : 44)) / Math.abs(dy || 1));
  c.lastChild.textContent = champ ? '💀' : hold ? (sun ? '☀️' : '🪺') : '🥚'; c.style.transform = `translate(${w / 2 + dx * s}px, ${h / 2 + dy * s}px)`; c.style.setProperty('--a', `${Math.atan2(dy, dx)}rad`);
}
pointTheWay.t = 0; pointTheWay.top = 44;
const nextStop = (e) => wayTo(G.world, (x, z) => nodeAt(G.world, x, z), e.x, e.z, G.world.goal.x, G.world.goal.z);
const nextFrame = params.has('debug') ? (f) => setTimeout(() => f(performance.now()), 15) : (f) => requestAnimationFrame(f);
let last = performance.now();
function frame(ms) {
  nextFrame(frame);
  const dt = Math.min(0.1, Math.max(0.001, (ms - last) / 1000)); last = ms;
  if (!ready || !G.world) return;
  const play = G.phase === 'play', live = play || G.phase === 'intro', W = sample(performance.now() / 1000);
  const picking = !G.me && !G.tv;
  if (picking) { states.clear(); states.set(PREVIEW, { x: STAGE.x, y: 0, z: STAGE.z, h: 0, flags: 16, score: 0 }); }
  if (G.me && live) predict(dt); else stopBar();
  if (G.me && play && states.has(G.me)) {
    const b = L.body, p = L.prev, k = L.acc / STEP, mix = (a, c) => a + (c - a) * k;
    states.set(G.me, { x: mix(p.x, b.x) + L.ex, y: mix(p.y, b.y), z: mix(p.z, b.z) + L.ez, h: b.h, score: 0, flags: (b.dead ? 1 : 0) | (b.dashT > 0 ? 2 : 0) | (b.stunT > 0 ? 4 : 0) | (L.safe ? 8 : 0) | (b.grounded ? 16 : 0) | (L.ghost ? 32 : 0) });
  }
  if (W) { G.egg = W.egg; if (W.egg.state !== 't') view.thief = 0; }
  const end = G.phase === 'over' && !G.ending && W && !picking ? (G.lastSpot ||= view.clearAround({ x: W.egg.x, z: W.egg.z })) : null;
  if (!end) G.lastSpot = null;
  else { // an arc behind what is left of the egg
    const n = states.size; let i = 0;
    for (const s of states.values()) { const a = Math.PI + (n > 1 ? (i++ / (n - 1) - 0.5) * 4 : 0.9); Object.assign(s, { x: end.x + Math.sin(a) * 2.7, y: 0, z: end.z + Math.cos(a) * 2.4, h: 0, flags: 16 }); }
    W.chicks.forEach((c, i) => { const a = (i % 2 ? -1 : 1) * (0.55 + (i >> 1) * 0.42); c[1] = end.x + Math.sin(a) * 4.4; c[2] = 0; c[3] = end.z - Math.cos(a) * 4; c[4] = 0; }); // and the hatched birds behind them
  }
  for (const [id, b] of view.birds) b.holds = !!W && W.egg.holder === id && !end;
  view.now = W && !picking ? W : W && { ...W, foes: new Map(), goalOpen: false, ghosts: false };
  view.frame(dt, states, G.me, { follow: !!G.me && live, tv: G.tv && !G.me && live, boss: G.type === 'boss', over: end, star: picking ? PREVIEW : 0, you: !!G.me && live && ms < G.youT, dance: picking ? new Set(ms - pickedAt < 1400 ? [PREVIEW] : []) : G.phase === 'clear' || (G.phase === 'over' && G.over?.record && G.over.was) ? new Set(states.keys()) : null });
  if (G.me) drawButtons();
  drawBar(play);
  if (G.phase === 'over' && G.over?.record && G.over.was && Math.random() < dt * 1.5) view.confetti(G.egg);
  pointTheWay(W, live);
}
view.load().then(() => { ready = true; if (pending) onMessage(pending); syncBirds(); }).catch((e) => { console.error(e); banner('Could not load the game', 1e6); });
if (params.has('debug')) window.__egg = { G, L, view, ctl, net, skill };
screens();
nextFrame(frame);
