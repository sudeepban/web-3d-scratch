// Egg Run's server: one process, one port, like Flock & Knock next door.
//   node egg/server/index.js         family mode: built client, reachable on the home Wi-Fi
//   node egg/server/index.js --dev   this PC only, live-reloading client
import path from 'node:path';
import { Run } from './run.js';
import { Caller } from './caller.js';
import { loadSave, writeSave } from './save.js';
import { ROOT, serve, send, num, cleanName, chorus, ticker } from '../../server/web.js';

const TICK = 1 / 30, EGG = path.join(ROOT, 'egg');
const FILE = process.env.EGG_SAVE || path.join(EGG, 'progress.json');
const save = loadSave(FILE);
// For trying things out: ISLAND=10 starts a run at the first hatching, ISLAND=23:boss:huge at a huge boss island.
const run = new Run({ feathers: save.feathers, records: save.records, onFeathers: (n) => { save.feathers = n; writeSave(FILE, save); }, first: process.env.ISLAND });
if (!save.eggs) run.setLevel('chick'); // gentle until the flock has hatched its first egg
const bird = new Caller(run);
const clients = new Set(), tokens = new Map(); // reconnect token -> player id
const full = () => ({ ...run.full(), found: save.found });
const chooseVoice = chorus(clients, { plays: (c) => run.players.get(c.player)?.online });

function onMessage(c, m) {
  const p = c.player && run.players.get(c.player), lobby = run.phase === 'lobby';
  c.heard = Date.now();
  if (p && !p.online) { p.online = true; p.offT = 0; run.emit('roster'); }
  switch (m.t) {
    case 'join': {
      if (p) break;
      const token = String(m.token || '').slice(0, 64);
      let q = run.players.get(tokens.get(token));
      if (q) {
        for (const o of clients) if (o !== c && o.player === q.id) { o.player = 0; o.ws.close(4001, 'replaced'); }
        q.online = true; q.offT = 0; q.name = cleanName(m.name);
        if (m.color !== q.color && !run.all.some((o) => o.color === m.color)) q.color = run.freeColor(m.color);
        run.emit('roster');
      } else { q = run.add({ name: cleanName(m.name), color: m.color, role: String(m.role) }); if (q) run.emit('joined', { id: q.id }); }
      if (!q) { send(c, { t: 'full-house' }); break; }
      if (tokens.size > 200) for (const [k, id] of tokens) if (!run.players.has(id)) tokens.delete(k);
      if (token) tokens.set(token, q.id);
      c.player = q.id; q.ack = 0;
      send(c, { t: 'you', id: q.id });
      send(c, full());
      break;
    }
    case 'i':
      if (!p) break;
      p.input.x = num(m.x); p.input.z = num(m.z);
      if (m.d === 1) { p.actBuf = 0.25; p.actDir = { x: p.input.x, z: p.input.z }; p.actPow = m.w === undefined ? 0.5 : Math.max(0, num(m.w)); }
      if (m.o === 1) p.oops = true; // held on too long
      if (m.k === 1) p.skillBuf = 0.25;
      if (Number.isSafeInteger(m.s)) p.ack = m.s;
      break;
    case 'role': if (p && lobby && run.roleOk(m.v)) { p.role = m.v; run.emit('roster'); } break;
    case 'start': if (p && lobby) run.start(); break;
    case 'pick': if (p) run.pick(p, String(m.v)); break;
    case 'helpers': if (lobby) run.setHelpers(Number(m.n)); break;
    case 'level': if (lobby) run.setLevel(m.v); break;
    case 'bird': run.bird = !!m.v; run.emit('roster'); break;
    case 'dev': c.tv = !!m.tv; c.talk = !!m.talk; chooseVoice(); break;
    case 'lobby': run.toLobby(); break;
    case 'giveup': if (p) run.giveUp(p); break;
    case 'leave': if (p) { c.player = 0; run.remove(p.id); chooseVoice(); } break;
  }
}
function onConnection(ws) {
  const c = { ws, player: 0, alive: true, heard: Date.now() };
  clients.add(c);
  ws.on('message', (raw) => { let m; try { m = JSON.parse(raw); } catch { return; } if (m && typeof m === 'object') onMessage(c, m); });
  ws.on('pong', () => { c.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => {
    clients.delete(c); chooseVoice();
    const p = run.players.get(c.player);
    if (p) { p.online = false; p.offT = 0; run.emit('roster'); }
  });
  send(c, full());
}
// A sleeping phone keeps its socket open but goes quiet: show that player as away.
setInterval(() => {
  for (const c of clients) {
    const p = run.players.get(c.player);
    if (p?.online && Date.now() - c.heard > 6000) { p.online = false; p.offT = 0; run.emit('roster'); }
  }
  chooseVoice();
}, 1000);

const FRESH = ['roster', 'phase', 'picked', 'vote', 'bought', 'eggpower', 'super', 'hatch']; // after these, everybody gets the whole picture again
ticker(TICK, (n) => {
  for (const c of clients) if (c.player && Date.now() - c.heard > 500) { const p = run.players.get(c.player); if (p) p.input = { x: 0, z: 0 }; } // stuck Wi-Fi: stand still, don't walk off
  run.step(TICK);
  if (run.phase !== 'lobby' && !run.humans.length) run.abandon(); // everybody went home
  const ev = run.events.splice(0), line = bird.tick(TICK, ev);
  if (line) ev.push(line);
  if (ev.some((e) => e.k === 'phase' && e.phase === 'over')) {
    save.runs++; save.records = run.records; writeSave(FILE, save);
  }
  if (ev.some((e) => e.k === 'phase' && e.phase === 'intro') && run.stage > run.record) { // in the file at once, in case this PC goes to sleep or the game is restarted
    save.records = { ...run.records, [run.level]: run.stage }; writeSave(FILE, save);
  }
  for (const e of ev) if (e.k === 'hatch') { save.eggs++; if (!save.found.includes(e.kind)) save.found.push(e.kind); writeSave(FILE, save); }
  if (ev.some((e) => FRESH.includes(e.k))) { const f = JSON.stringify(full()); for (const c of clients) send(c, f); }
  const evs = ev.filter((e) => !['roster', 'joined', 'vote'].includes(e.k));
  if (evs.length) { const s = JSON.stringify({ t: 'ev', e: evs }); for (const c of clients) send(c, s); }
  if (n % 3 !== 0 || run.phase === 'play') {
    const snap = JSON.stringify(run.snapshot()).slice(0, -1);
    for (const c of clients) {
      if (c.ws.bufferedAmount > 20000) continue; // slow link: skip frames rather than lag behind
      const p = run.players.get(c.player);
      send(c, p ? `${snap},"me":${JSON.stringify(run.selfState(p))}}` : snap + '}');
    }
  }
});

serve({
  name: 'Egg Run', port: 8081, dist: 'dist-egg', command: 'egg', clients, onConnection,
  vite: { root: EGG, configFile: path.join(EGG, 'vite.config.js'), server: { fs: { allow: [ROOT] } } },
});
