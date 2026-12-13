import './style.css';
import { buildArena } from '../shared/arena.js';
import { makeBody, stepBody } from '../shared/sim.js';
import { NORMAL, changes, tuneFor } from '../shared/settings.js';
import { TWISTS } from '../shared/twists.js';
import { Net, SEAT } from './net.js';
import { Controls } from './controls.js';
import { View } from './view.js';
import { COLORS, COLOR_NAMES } from './palette.js';
import { sfx, unlock, toggleMute, isMuted, playMusic, buzz } from './audio.js';
import { say, setVoice, canTalk, hush, hideBird } from './bird.js';
import { Setup } from './setup.js';

const $ = (id) => document.getElementById(id);
const STEP = 1 / 30, DELAY = 0.1; // sim step; how far in the past other birds are drawn
const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;

// G: what the server says. L: our own bird, predicted locally so the stick feels instant.
const G = { phase: 'lobby', roster: [], me: 0, tv: params.has('tv'), snaps: [], off: null, crown: 0, lucky: 0, results: null, frenzy: false, twist: null, tune: tuneFor(null, NORMAL), champions: [], ending: false, youT: 0, leader: 0, setup: 'done', settings: { ...NORMAL, bird: true }, arena: buildArena(), backAt: 0 };
const PREVIEW = -1; // the bird shown while choosing a colour
const L = { body: makeBody(), prev: { x: 0, y: 0, z: 0 }, acc: 0, seq: 0, hist: new Map(), adopt: true, score: 0, safe: false, ex: 0, ez: 0 };
/** Where birds pose: the islet nearest the front right, or else the clearest spot at the front of the main island. */
function stageIn(a) {
  const isles = a.platforms.slice(1).filter((p) => p.z > 5);
  if (isles.length) return isles.reduce((m, p) => (p.x + p.z > m.x + m.z ? p : m));
  const open = (s) => Math.min(9, ...[...a.obstacles, ...a.pads].map((o) => Math.hypot(o.x - s.x, o.z - s.z - 1.3) - o.r));
  return [50, 90, 70, 110, 35, 130].map((d) => ({ x: Math.cos((d * Math.PI) / 180) * 7.4, z: Math.sin((d * Math.PI) / 180) * 7.4 })).reduce((m, s) => (open(s) > open(m) ? s : m));
}
let STAGE = stageIn(G.arena);
let ready = false, pending = null;

const view = new View($('view'));
const ctl = new Controls({ stickZone: $('stickZone'), dashZone: $('dashZone'), stick: $('stick'), dash: $('dash') });
const setup = new Setup((s) => net.send({ t: 'set', s }));
const who = (id) => G.roster.find((p) => p.id === id);
const el = (tag, cls = '', text) => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const badge = (id) => (id && id === G.leader ? [el('em', 'badge', '⭐ Leader')] : []);
const dot = (c) => { const d = el('i', 'dot'); d.style.setProperty('--c', COLORS[c]); return d; };

// ------------------------------------------------------------------ screens
let color = Number(localStorage.getItem('color' + SEAT) ?? Math.floor(Math.random() * 8));
$('name').value = localStorage.getItem('name' + SEAT) || '';
let pickedAt = 0;
COLORS.forEach((c, i) => {
  const b = el('button');
  b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', COLOR_NAMES[i]);
  b.onclick = () => { color = i; pickedAt = performance.now(); drawColors(); sfx.pick(1); };
  $('colors').append(b);
});
function drawColors() {
  const taken = new Set(G.roster.filter((p) => !p.bot && p.online && p.id !== G.me).map((p) => p.color));
  if (taken.has(color)) color = [...COLORS.keys()].find((i) => !taken.has(i)) ?? color;
  [...$('colors').children].forEach((b, i) => { b.setAttribute('aria-checked', i === color); b.disabled = taken.has(i); b.classList.toggle('taken', taken.has(i)); });
  $('colorName').textContent = COLOR_NAMES[color];
  syncBirds();
}
function syncBirds() {
  if (ready) view.setRoster(G.me || G.tv ? G.roster : [...G.roster, { id: PREVIEW, name: '', color }]);
}
function screens() {
  const inGame = !!G.me || G.tv, live = G.phase === 'play' || G.phase === 'countdown' || G.ending;
  $('join').hidden = inGame;
  $('lobby').hidden = !inGame || G.phase !== 'lobby';
  const choosing = G.phase === 'results' && !G.ending && G.setup === 'open' && !!G.me && G.me === G.leader;
  if (choosing && $('setup').hidden) { setup.open(G.settings); sfx.crown(); buzz([30, 40, 30]); }
  $('setup').hidden = !choosing;
  $('results').hidden = !inGame || G.phase !== 'results' || G.ending || choosing;
  $('hud').hidden = !inGame || !live;
  document.body.classList.toggle('tv', G.tv && !G.me);
  document.body.classList.toggle('counting', G.phase === 'countdown');
  $('flash').classList.toggle('gold', inGame && G.phase === 'play' && G.frenzy);
  $('twist').hidden = !G.twist; $('twist').textContent = TWISTS[G.twist]?.name ?? '';
  $('tvOff').hidden = !G.tv;
  $('level').textContent = G.level === 'easy' ? 'Easy' : 'Normal';
  ctl.setEnabled(!!G.me && live && !G.ending);
  playMusic(inGame && live && !G.ending, G.frenzy);
  drawColors();
  $('roster').replaceChildren(...G.roster.map((p) => {
    const li = el('li', `${p.bot ? 'bot' : ''} ${p.id === G.me ? 'me' : ''} ${p.online ? '' : 'off'}`);
    li.append(dot(p.color), el('span', '', p.name), ...badge(p.id));
    if (p.wins) li.append(el('em', '', `🏆 ${p.wins}`));
    return li;
  }));
  $('botsN').textContent = G.roster.filter((p) => p.bot).length;
  $('start').disabled = !G.roster.length;
  if (G.phase === 'results' && G.results) drawResults();
  drawRules(); drawAgain();
}
function drawRules() {
  const list = changes(G.settings);
  for (const e of document.querySelectorAll('.rules')) e.replaceChildren(...list.map((t) => el('span', '', t)));
  $('birdBtn').textContent = G.settings.bird ? 'On' : 'Off'; $('birdBtn').setAttribute('aria-checked', G.settings.bird);
  if (!G.settings.bird) hideBird();
}
/** The results button: waits for the Leader's turn, or opens it. */
function drawAgain(left = 0) {
  const b = $('again'), mine = !!G.me && G.leader === G.me, wait = G.phase === 'results' && G.setup !== 'done';
  const text = !wait ? (G.champions.length ? 'New night' : 'Play again') : mine ? 'Choose the rules' : `${who(G.leader)?.name ?? 'The Leader'} is choosing the rules${left ? ` · ${left}` : '…'}`;
  if (b.textContent !== text) b.textContent = text;
  b.disabled = wait && !mine; b.classList.toggle('waiting', b.disabled); $('toLobby').hidden = wait;
}
let drawn = '';
function drawResults() {
  const key = JSON.stringify([G.roundNo, G.results, G.champions, G.leader, G.me]);
  if (key === drawn) return; // drawing it again would replay the entrance
  drawn = key;
  const win = G.results.filter((r) => r.rank === 1), champs = G.results.filter((r) => G.champions.includes(r.id)), mine = G.results.find((r) => r.id === G.me);
  const cups = (n) => '🏆'.repeat(Math.min(n, 3));
  $('winner').textContent = champs.length ? `${champs.map((r) => (r.id === G.me ? 'You' : r.name)).join(' & ')} ${champs.length > 1 || champs[0].id === G.me ? 'win' : 'wins'} the night!` : !win[0]?.score ? 'Nobody wins!' : win.length > 1 ? "It's a tie!" : win[0].id === G.me ? 'You win!' : `${win[0].name} wins!`;
  const cup = G.results.find((r) => r.trophy && r.rank > 1);
  $('night').textContent = champs.length ? 'Three trophies! A new night starts next round.' : mine?.nemesis ? `Your nemesis: ${mine.nemesis.name}, who hit you ${mine.nemesis.n} times` : cup ? `${cup.id === G.me ? 'You take' : `${cup.name} takes`} the trophy. Computer birds can't win those!` : 'First to 3 trophies wins the night';
  $('ranks').replaceChildren(...G.results.map((r, i) => {
    const li = el('li', r.id === G.me ? 'me' : '');
    li.style.animationDelay = `${i * 0.08}s`;
    li.append(el('span', '', r.rank), dot(r.color), nameCell(r, cups), el('small', '', [r.award, `${r.knocks} knock${r.knocks === 1 ? '' : 's'}`].filter(Boolean).join(' · ')), el('span', 's', r.score));
    return li;
  }));
}
const nameCell = (r, cups) => { const n = el('span', 'n', `${r.name} ${r.bot ? '' : cups(r.wins)}`); n.append(...badge(r.id)); return n; };
let bannerT;
function banner(text, ms = 1000) {
  const s = el('span', '', text);
  s.style.animationDuration = `${ms}ms`;
  $('banner').replaceChildren(s);
  clearTimeout(bannerT); bannerT = setTimeout(() => $('banner').replaceChildren(), ms);
}
let toastT;
function toast(text, ms = 1900) {
  $('toast').replaceChildren(el('span', '', text));
  clearTimeout(toastT); toastT = setTimeout(() => $('toast').replaceChildren(), ms);
}
/** Words and numbers that pop out of a bird. */
function float(id, text, cls = '', up = 1.9) {
  const b = view.birds.get(id);
  if (!b || (!G.me && !G.tv)) return;
  const at = view.project(b.x, Math.max(0, b.y) + up, b.z), f = el('b', cls, text);
  f.style.left = `${at.x}px`; f.style.top = `${at.y}px`;
  $('floats').append(f);
  setTimeout(() => f.remove(), 1300);
}
function feed(text) {
  const li = el('li', '', text);
  $('feed').append(li);
  while ($('feed').children.length > 3) $('feed').firstChild.remove();
  setTimeout(() => li.remove(), 2600);
}
async function goFull() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch { /* a nicety: the game also works windowed and in portrait */ }
}

$('joinForm').onsubmit = (e) => {
  e.preventDefault();
  $('name').blur(); unlock();
  if (touch && !document.fullscreenElement) goFull();
  const name = $('name').value.trim() || 'Birdie';
  localStorage.setItem('name' + SEAT, name); localStorage.setItem('color' + SEAT, color); sessionStorage.setItem('joined' + SEAT, '1');
  net.join({ name, color });
};
$('tvBtn').onclick = () => { G.tv = true; screens(); tellDevice(); };
$('tvOff').onclick = () => { G.tv = false; screens(); tellDevice(); };
$('birdBtn').onclick = () => net.send({ t: 'bird', v: !G.settings.bird });
$('setupGo').onclick = () => { setup.flush(); net.send({ t: 'start' }); };
$('setupDone').onclick = () => { setup.flush(); net.send({ t: 'done' }); };
/** Lets the server pick which single device speaks for The Bird. */
let told = '';
function tellDevice(again) {
  const m = { t: 'dev', tv: G.tv && !G.me, talk: canTalk() }, key = JSON.stringify(m);
  if (key === told && !again) return;
  told = key; net.send(m);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); else if (!G.me && !G.tv && net.profile) net.join(net.profile); tellDevice(); });
window.speechSynthesis?.addEventListener?.('voiceschanged', () => tellDevice());
addEventListener('pointerup', () => setTimeout(tellDevice, 50));
$('level').onclick = () => net.send({ t: 'level', v: G.level === 'easy' ? 'normal' : 'easy' });
$('start').onclick = $('again').onclick = () => { if (G.phase === 'results' && G.setup !== 'done') return net.send({ t: 'setup' }); if (touch && !document.fullscreenElement) goFull(); net.send({ t: 'start' }); };
$('toLobby').onclick = () => net.send({ t: 'lobby' });
const bots = (d) => net.send({ t: 'bots', n: G.roster.filter((p) => p.bot).length + d });
$('botsUp').onclick = () => bots(1);
$('botsDown').onclick = () => bots(-1);
$('mute').onclick = () => { $('mute').classList.toggle('off', toggleMute()); if (isMuted()) hush(); tellDevice(); };
$('mute').classList.toggle('off', isMuted());
$('fs').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : goFull());
document.body.classList.toggle('keys', !touch);
addEventListener('pointerdown', unlock, { capture: true });
addEventListener('click', () => playMusic(!$('hud').hidden, G.frenzy));
fetch('/api/info').then((r) => r.json()).then((i) => { $('url').textContent = i.url.replace('http://', ''); }).catch(() => {});

// Android's edge-swipe "back" gesture must not throw a player out of the match.
history.pushState(null, '');
addEventListener('popstate', () => history.pushState(null, ''));
// Only available over https/localhost; on the phones, constant touching keeps the screen on.
const keepAwake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', keepAwake); keepAwake();

// ------------------------------------------------------------------ network
const net = new Net(onMessage, (ok, why = 'Reconnecting…') => { $('net').hidden = ok; $('net').textContent = why; $('net').classList.toggle('tap', why !== 'Reconnecting…'); if (!ok) { L.adopt = true; G.off = null; setVoice(false); } else tellDevice(true); });
// The world has stopped arriving: stop our own bird too, and say why, instead of letting it run through a frozen picture.
net.onSlow = (slow) => { if (slow) { $('net').textContent = 'Waiting for the Wi-Fi…'; L.adopt = true; } $('net').hidden = !slow; };
$('net').onclick = () => { if ($('net').classList.contains('tap')) location.reload(); };
if (sessionStorage.getItem('joined' + SEAT) && !G.tv) net.join({ name: localStorage.getItem('name' + SEAT) || 'Birdie', color });

function onMessage(m) {
  if (m.t === 's') onSnap(m);
  else if (m.t === 'ev') { if (ready) m.e.forEach(onEvent); }
  else if (m.t === 'full') {
    Object.assign(G, { roster: m.roster, results: m.results, level: m.level, champions: m.champions, leader: m.leader, setup: m.setup, settings: m.settings, roundNo: m.roundNo });
    setRound(m.phase === 'lobby' ? null : m.twist, m.cfg);
    if (ready) setPhase(m.phase); else G.phase = m.phase;
    if (G.me && !who(G.me)) { G.me = 0; if (net.profile && !document.hidden) net.join(net.profile); } // dropped while asleep: hop back in
    if (ready) { syncBirds(); syncCrystals(G.phase === 'results' && !G.ending ? [] : m.crystals); } else pending = m;
    screens();
  } else if (m.t === 'you') { G.me = m.id; G.tv = false; L.adopt = true; L.hist.clear(); screens(); tellDevice(true); }
  else if (m.t === 'voice') setVoice(m.on);
  else if (m.t === 'full-house') { net.profile = null; sessionStorage.removeItem('joined' + SEAT); banner('The flock is full', 2500); }
}
/** This round's surprise, layout and movement constants. */
let roundKey = '';
function setRound(twist, cfg) {
  const key = JSON.stringify([twist, cfg]);
  if (key === roundKey) return;
  roundKey = key;
  G.twist = twist; G.tune = tuneFor(twist, cfg); G.arena = buildArena(cfg); STAGE = stageIn(G.arena);
  view.setTwist(twist); view.setArena(G.arena); view.blastOn = cfg.blast > 0;
}
let endT;
function setPhase(phase) {
  if (phase === G.phase) return;
  const was = G.phase, loud = !!G.me || G.tv;
  G.phase = phase; G.frenzy = false; G.ending = false; L.adopt = true; clearTimeout(endT);
  if (phase === 'countdown') { crownToasts = 0; G.youT = 1e9; $('toast').replaceChildren(); }
  if (phase === 'play') {
    G.youT = performance.now() + 1500;
    if (loud) { banner('Go!', 700); sfx.beep(true); buzz(60); }
  }
  if (phase === 'results' && was === 'play') { // let the last moment sink in before the scoreboard
    G.ending = true;
    if (loud) { banner("Time's up!", 1300); sfx.beep(true); buzz([60, 60, 60]); }
    endT = setTimeout(() => {
      G.ending = false;
      view.clearCrystals(); view.confetti(STAGE);
      if (loud) sfx.win();
      screens();
    }, 1300);
  }
  screens();
}
function syncCrystals(list) { // keep ones already on screen so they don't pop again
  const ids = new Set(list.map((c) => c[0]));
  for (const id of view.crystals.keys()) if (!ids.has(id)) view.crystals.delete(id);
  for (const c of list) if (!view.crystals.has(c[0])) view.addCrystal(c);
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
  if (G.off === null || Math.abs(d - G.off) > 0.4) G.off = d;
  else G.off += (d - G.off) * (d > G.off ? 0.2 : 0.02); // lean towards the fastest packets, ignore Wi-Fi hiccups
  m.map = new Map(m.ps.map((p) => [p[0], p]));
  G.snaps.push(m);
  if (G.snaps.length > 30) G.snaps.shift();
  G.crown = m.crown; G.lucky = m.lucky;
  const mine = m.map.get(G.me);
  if (mine) { L.score = mine[6]; L.safe = !!(mine[5] & 8); }
  if (m.me) reconcile(m.me);
  tickClock(m);
}
/** Compare the server's position for an input with what we predicted for that same input. */
function reconcile({ ack, b }) {
  const oldX = L.body.x + L.ex, oldZ = L.body.z + L.ez;
  const s = L.body, h = L.hist.get(ack);
  const snap = () => {
    const [x, y, z, vx, vy, vz, hd, gr, dashT, dashCd, stunT, launchT, dead] = b;
    Object.assign(s, { x, y, z, vx, vy, vz, h: hd, grounded: !!gr, dashT, dashCd, stunT, launchT, dead: !!dead });
    // That state is a round trip old: replay what the thumbs have done since, or lag would yank the bird backwards.
    for (const [seq, q] of L.hist) {
      if (seq <= ack) { L.hist.delete(seq); continue; }
      stepBody(s, q.input, STEP, G.arena, G.tune);
      Object.assign(q, { x: s.x, y: s.y, z: s.z });
    }
    Object.assign(L.prev, { x: s.x, y: s.y, z: s.z });
    const dx = oldX - s.x, dz = oldZ - s.z, near = Math.hypot(dx, dz) < 4;
    L.ex = near ? dx : 0; L.ez = near ? dz : 0; // glide there visually rather than jump
    L.adopt = false;
  };
  if (L.adopt || !!b[12] !== s.dead) return snap();
  if (!h) return;
  const ex = b[0] - h.x, ez = b[2] - h.z, e = Math.hypot(ex, ez);
  if (e > 2.5 || Math.abs(b[1] - h.y) > 3) return snap();
  const k = e > 0.6 ? 0.25 : 0.1, dx = ex * k, dz = ez * k;
  s.x += dx; s.z += dz; L.prev.x += dx; L.prev.z += dz; L.ex -= dx; L.ez -= dz;
  for (const q of L.hist.values()) { q.x += dx; q.z += dz; }
}
function onEvent(e) {
  const mine = !!G.me && e.id === G.me, b = view.birds.get(e.id), loud = !!G.me || G.tv;
  const name = (id) => (id === G.me ? 'You' : who(id)?.name ?? 'Someone'), obj = (id) => (id === G.me ? 'you' : name(id));
  switch (e.k) {
    case 'phase':
      setPhase(e.phase); break;
    case 'c+': view.addCrystal(e.c, e.from); break;
    case 'c-': view.takeCrystal(e.c, e.id); if (mine) { sfx.pick(e.v); buzz(e.v >= 3 ? 25 : 8); if (e.v >= 3) float(e.id, `+${e.v}`, 'good'); } break;
    case 'dash':
      if (mine || !b) break; // our own was played the moment the thumb came down
      view.dash(e.id, false);
      if (loud) { const me = view.birds.get(G.me), far = me ? Math.hypot(b.x - me.x, b.z - me.z) : 6; if (far < 14) sfx.dash(0.4 * (1 - far / 14)); }
      break;
    case 'rules': G.settings = e.s; drawRules(); break;
    case 'say': if (loud && G.settings.bird) say(e); break;
    case 'hit': {
      const byMe = !!G.me && e.by === G.me;
      const a = view.birds.get(e.by), close = mine || byMe || G.tv;
      if (a && b) view.impact(a, b, COLORS[b.color], close);
      if (e.lost && close) float(e.id, `−${e.lost}`, mine ? 'bad huge' : 'good huge');
      const cheer = e.revenge ? 'Revenge!' : e.combo > 3 ? 'Unstoppable!' : e.combo === 3 ? 'Triple knock!' : e.combo === 2 ? 'Double knock!' : '';
      if (cheer && (byMe || G.tv)) { float(e.by, cheer, 'good', 3); if (byMe) sfx.revenge(); }
      view.squash(e.id, -9);
      if (loud) sfx.bonk(mine || byMe);
      if (mine) { L.adopt = true; view.shake = 0.9; buzz([40, 30, 70]); $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on'); }
      if (byMe) { L.adopt = true; view.shake = 0.5; buzz(35); }
      if (mine || byMe || G.tv || e.crowned) feed(`${name(e.by)} ${e.revenge ? 'got revenge on' : 'bonked'} ${obj(e.id)}${e.lost ? ` (−${e.lost})` : ''}`);
      break;
    }
    case 'clash': {
      if (G.me && (e.a === G.me || e.b === G.me)) { L.adopt = true; view.shake = 0.6; buzz(40); sfx.bonk(true); }
      const a = view.birds.get(e.a);
      if (a) view.burst(a.x, 1, a.z, '#ffe27a', 12, 6);
      break;
    }
    case 'clink': view.squash(e.id, -3); if (e.by === G.me) { L.adopt = true; sfx.clink(); buzz(12); float(e.id, 'Blocked!', '', 1.6); } break;
    case 'lucky': if (mine) { toast('Lucky you! Fresh crystals count double', 2600); sfx.lucky(); } break;
    case 'blast': if (mine) { L.adopt = true; view.shake = 1; buzz(120); } break;
    case 'bounce': if (b) view.burst(b.x, 1, b.z, '#c9a6ff', 6, 4); view.squash(e.id, -6); if (G.tv) sfx.bounce(); break;
    case 'pad': if (b) view.burst(b.x, 0.3, b.z, '#ffd45c', 10, 3, 6); view.squash(e.id, 5); if (G.tv) sfx.pad(); break;
    case 'fall':
      if (b) view.burst(b.x, -3, b.z, '#ffffff', 22, 6, 9, 2.4);
      if (mine) { if (e.wait >= 2.5) G.backAt = performance.now() + e.wait * 1000; toast(e.lost ? `Whoops! You dropped ${e.lost}` : 'Whoops! Back in a moment'); L.adopt = true; sfx.fall(); buzz([20, 40, 20, 40, 90]); } else if (G.tv) sfx.fall();
      if (e.by) feed(`${name(e.by)} knocked ${obj(e.id)} off!`); else if (mine || G.tv) feed(`${name(e.id)} took a tumble`);
      break;
    case 'respawn': if (mine) { L.adopt = true; G.backAt = 0; $('toast').replaceChildren(); G.youT = performance.now() + 1300; } break;
    case 'crown': if (mine) { sfx.crown(); if (!crownToasts++) toast('You have the crown. Everyone is after you!', 2600); else float(e.id, '👑', 'huge'); } break;
    case 'geyserWarn': view.geyserWarn(e.for); if (loud) sfx.rumble(); break;
    case 'geyser': view.geyser(); view.shake = Math.max(view.shake, 0.45); if (loud) sfx.geyser(); break;
    case 'frenzy': G.frenzy = true; screens(); if (loud) { banner('Double crystals!', 1500); sfx.crown(); buzz([30, 30, 30]); } break;
  }
}
let crownToasts = 0;
let lastCount = null, lastRows = '', backN = 0;
function tickClock(m) {
  if (!G.me && !G.tv) return;
  const s = Math.ceil(m.left);
  if (m.phase === 'results') {
    if (s !== lastCount) {
      $('setupT').textContent = s; $('setupT').classList.toggle('hot', s <= 5);
      if (s > 0 && s <= 5 && !$('setup').hidden) sfx.beep(false);
      drawAgain(s);
    }
    lastCount = s;
    return;
  }
  if (G.backAt && m.phase === 'play') { // a long wait after falling: say how long
    const n = Math.ceil((G.backAt - performance.now()) / 1000);
    if (n > 0 && n !== backN && performance.now() > G.backAt - n * 1000 - 1) toast(`Back in ${n}…`, 1200);
    backN = n;
  }
  if (m.phase === 'countdown') {
    $('clock').textContent = 'Ready'; $('clock').className = '';
    if (s !== lastCount && s > 0) {
      const t = TWISTS[G.twist];
      if (t && s > 3) { if (lastCount === null || lastCount <= 3) sfx.crown(); }
      if (s <= 3) sfx.beep(false);
      if (s <= 3 || t) {
        banner(s <= 3 ? String(s) : 'Surprise!', 1050);
        if (t) $('banner').firstChild.append(el('small', '', t.name), el('small', '', t.text));
      }
      if (s === 3 && document.body.classList.contains('keys') && G.me) toast('WASD or arrows to move, Space to dash', 3200);
    }
  } else if (m.phase === 'play') {
    $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('clock').className = s <= 20 ? 'hot' : '';
    if (s < 20 && !G.frenzy) { G.frenzy = true; screens(); } // joined or reconnected mid-frenzy
    if (s !== lastCount && s <= 5 && s > 0) sfx.beep(false);
  }
  lastCount = s;
  const list = [...m.ps].sort((a, b) => b[6] - a[6] || a[0] - b[0]), key = list.map((p) => `${p[0]}:${p[6]}`).join() + m.crown + m.lucky + G.roster.length;
  if (key === lastRows) return;
  lastRows = key;
  $('scores').replaceChildren(...list.filter((p) => who(p[0])).map((p) => {
    const w = who(p[0]), li = el('li', p[0] === G.me ? 'me' : '');
    li.append(dot(w.color), el('b', '', p[6]), el('span', '', w.name + (p[0] === m.crown ? ' 👑' : p[0] === m.lucky ? ' ×2' : '')));
    return li;
  }));
}

// ------------------------------------------------------------------ loop
const states = new Map();
/** Other birds: blend between the two snapshots around "now minus DELAY". */
function sample(now) {
  states.clear();
  const s = G.snaps;
  if (!s.length) return;
  const t = now + G.off - buffer;
  let i = s.length - 1;
  while (i > 0 && s[i - 1].time > t) i--;
  const b = s[i], a = s[i - 1] || b, k = a === b ? 1 : Math.max(0, Math.min(1, (t - a.time) / (b.time - a.time || 1)));
  for (const q of s.at(-1).ps) {
    const B = b.map.get(q[0]) || q, A = a.map.get(q[0]) || B, f = Math.hypot(A[1] - B[1], A[3] - B[3]) > 3 ? 1 : k;
    states.set(q[0], { x: A[1] + (B[1] - A[1]) * f, y: A[2] + (B[2] - A[2]) * f, z: A[3] + (B[3] - A[3]) * f, h: B[4], flags: B[5], score: q[6] });
  }
}
let moved = 0;
/** Our bird: run the same physics as the server, right now. */
function predict(dt) {
  const b = L.body;
  L.acc = Math.min(L.acc + dt, 0.2);
  while (L.acc >= STEP) {
    L.acc -= STEP;
    if (net.slow) { net.send({ t: 'i', s: ++L.seq, x: 0, z: 0 }); L.adopt = true; Object.assign(L.prev, { x: b.x, y: b.y, z: b.z }); continue; }
    ctl.dashBuf = Math.max(0, ctl.dashBuf - STEP);
    const x = Math.round(ctl.x * 100) / 100, z = Math.round(ctl.z * 100) / 100;
    const dash = G.phase === 'play' && ctl.dashBuf > 0 && b.dashCd <= 0 && b.grounded && b.stunT <= 0 && b.launchT <= 0 && !b.dead;
    if (dash) { ctl.dashBuf = 0; document.body.classList.add('dashed'); }
    if (G.phase === 'play' && Math.hypot(x, z) > 0.5 && ++moved > 15) document.body.classList.add('moved');
    net.send({ t: 'i', s: ++L.seq, x, z, ...(dash && { d: 1 }) });
    Object.assign(L.prev, { x: b.x, y: b.y, z: b.z });
    if (G.phase !== 'play') continue;
    for (const h of stepBody(b, { x, z, dash }, STEP, G.arena, G.tune)) {
      if (h === 'dash') { sfx.dash(); buzz([22, 12, 14]); view.dash(G.me, true); }
      if (h === 'bounce') { sfx.bounce(); buzz(30); view.shake = 0.35; }
      if (h === 'pad') { sfx.pad(); buzz(30); }
      if (h === 'land') view.squash(G.me, -5);
    }
    if (b.dashT > 0) for (const [id, q] of states) { // stop on contact now; the server will confirm the hit a moment later
      const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz);
      if (id === G.me || q.flags & 1 || Math.abs(q.y - b.y) > 1.2 || d > 1.5 || (b.vx * dx + b.vz * dz) / (d || 1) < 4) continue;
      const k = q.flags & 8 ? -0.28 : 0.15;
      b.dashT = 0; b.vx *= k; b.vz *= k;
      break;
    }
    L.hist.set(L.seq, { x: b.x, y: b.y, z: b.z, input: { x, z, dash } }); L.hist.delete(L.seq - 60);
  }
  const decay = Math.exp(-12 * dt);
  L.ex *= decay; L.ez *= decay;
  $('dash').style.setProperty('--p', 1 - b.dashCd / G.tune.DASH_CD);
  const waiting = b.dashCd > 0, btn = $('dash').classList;
  if (btn.contains('wait') && !waiting && G.phase === 'play') { sfx.ready(); btn.remove('ready'); void $('dash').offsetWidth; btn.add('ready'); }
  btn.toggle('wait', waiting);
}
// ?debug runs on a timer, because browsers pause animation frames in background windows.
const nextFrame = params.has('debug') ? (f) => setTimeout(() => f(performance.now()), 15) : (f) => requestAnimationFrame(f);
/** Victory scene: the winner up front, everybody else in an arc behind. */
function stage(star) {
  const rest = [...states.keys()].filter((id) => id !== star);
  for (const [id, s] of states) {
    const i = rest.indexOf(id), a = Math.PI + (rest.length > 1 ? (i / (rest.length - 1) - 0.5) * 3.4 : 0.5);
    Object.assign(s, { x: STAGE.x + (i < 0 ? 0 : Math.sin(a) * 2.9), y: 0, z: STAGE.z + (i < 0 ? 1.3 : Math.cos(a) * 2.9 + 0.5), h: 0, flags: 16 });
  }
}
/** A little arrow at the edge of the screen towards the crown, so there is always someone to chase. */
function pointAtKing(live) {
  const k = live && G.me && G.crown !== G.me && view.birds.get(G.crown), el = $('chase');
  const p = k && k.g.visible && view.project(k.x, k.y + 0.6, k.z), w = innerWidth, h = innerHeight;
  el.hidden = !p || (p.x > 10 && p.x < w - 10 && p.y > 10 && p.y < h - 10);
  if (el.hidden) return;
  const dx = p.x - w / 2, dy = p.y - h / 2, s = Math.min((w / 2 - 44) / Math.abs(dx || 1), (h / 2 - 44) / Math.abs(dy || 1));
  el.style.transform = `translate(${w / 2 + dx * s}px, ${h / 2 + dy * s}px)`;
  el.style.setProperty('--a', `${Math.atan2(dy, dx)}rad`);
}
let last = performance.now();
function frame(ms) {
  nextFrame(frame);
  const dt = Math.min(0.1, Math.max(0.001, (ms - last) / 1000));
  last = ms;
  if (!ready) return;
  const play = G.phase === 'play', live = play || G.phase === 'countdown' || G.ending, res = G.phase === 'results' && !G.ending;
  sample(performance.now() / 1000);
  const picking = !G.me && !G.tv, star = picking ? PREVIEW : res ? G.champions[0] || G.crown : 0;
  if (picking) states.set(PREVIEW, { x: STAGE.x, y: 0, z: STAGE.z + 1.3, h: 0, flags: 16, score: 0 });
  else if (star) stage(star);
  if (G.me && live && !G.ending) predict(dt);
  if (G.me && (play || G.ending) && states.has(G.me)) {
    const b = L.body, p = L.prev, k = L.acc / STEP, mix = (a, c) => a + (c - a) * k;
    states.set(G.me, {
      x: mix(p.x, b.x) + L.ex, y: mix(p.y, b.y), z: mix(p.z, b.z) + L.ez, h: b.h, score: L.score,
      flags: (b.dead ? 1 : 0) | (b.dashT > 0 ? 2 : 0) | (b.stunT > 0 ? 4 : 0) | (L.safe ? 8 : 0) | (b.grounded ? 16 : 0),
    });
  }
  view.frame(dt, states, G.me, {
    follow: !!G.me && live, tv: G.tv && !G.me && live, scores: play || G.ending, frenzy: G.frenzy, crown: picking ? (live ? G.crown : 0) : star || (live ? G.crown : 0), star, leader: G.leader,
    lucky: play ? G.lucky : 0, you: !!G.me && live && ms < G.youT,
    dance: picking ? new Set(ms - pickedAt < 1400 ? [PREVIEW] : []) : res ? new Set([star, ...(G.results || []).filter((r) => r.rank === 1 && r.score).map((r) => r.id)]) : null,
  });
  if (res && G.champions.length && Math.random() < dt * 1.5) view.confetti(STAGE);
  pointAtKing(live);
}
view.load().then(() => {
  ready = true;
  if (pending) onMessage(pending);
  syncBirds();
}).catch((e) => { console.error(e); banner('Could not load the game', 1e6); });
if (params.has('debug')) window.__fk = { G, L, view, ctl, net };
screens();
nextFrame(frame);
