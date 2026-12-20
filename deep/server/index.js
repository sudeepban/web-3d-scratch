// The Deep's server: one process, one port, like the other two games.
//   node deep/server/index.js         family mode: built client, reachable on the home Wi-Fi
//   node deep/server/index.js --dev   this PC only, live-reloading client
import path from 'node:path';
import { Dive } from './dive.js';
import { loadNotes, writeNote, onNotes } from './notes.js';
import { ROOT, serve, send, cleanName, ticker } from '../../server/web.js';

const diverName = (s) => { const n = cleanName(s, 16); return n === 'Birdie' ? 'Diver' : n; };
const TICK = 1 / 30, DEEP = path.join(ROOT, 'deep');
const dive = new Dive(), clients = new Set(), tokens = new Map(); // reconnect token -> diver
const notes = () => { const all = loadNotes(); return JSON.stringify({ t: 'notes', news: all.reduce((a, n) => a + (n.read ? 1 : 0) + (n.added ? 1 : 0), 0), list: all.slice(-12).reverse() }); };
onNotes(() => { const s = notes(); for (const c of clients) send(c, s); });
// "We are in a game": while that is ticked, a new version of the game (from live.js) has to wait. Without it the game
// restarts after a short warning. Nobody here for ten minutes: the tick was forgotten.
const WARN = Number(process.env.DEEP_WARN) || 12000, hold = { t: 'hold', on: false, by: '', ready: false, soon: 0 };
let stopAt = 0, seenAt = Date.now();
const tellHold = () => { const s = JSON.stringify({ ...hold, soon: stopAt ? Math.max(0, stopAt - Date.now()) : 0 }); for (const c of clients) send(c, s); };
function setHold(on, by) { if (on === hold.on) return; hold.on = on; hold.by = on ? by : ''; if (on) stopAt = 0; tellHold(); }
process.on('message', (m) => { if (m === 'ready' && !hold.ready) { hold.ready = true; tellHold(); } });
process.on('disconnect', () => process.exit());
setInterval(() => {
  const t = Date.now(); if (clients.size) seenAt = t; else if (t - seenAt > 600000) setHold(false);
  if (!hold.ready || hold.on) return;
  if (!clients.size || (stopAt && t >= stopAt)) process.exit();
  if (!stopAt) { stopAt = t + WARN; tellHold(); }
}, 250);
const back = (p) => { if (!p.online) { p.online = true; p.offT = 0; dive.emit('roster'); } };

function onMessage(c, m) {
  const p = dive.players.get(c.player);
  c.heard = Date.now();
  if (p) back(p);
  switch (m.t) {
    case 'join': {
      if (p) break;
      const token = String(m.token || '').slice(0, 64), name = diverName(m.name);
      let q = dive.players.get(tokens.get(token));
      if (q) {
        for (const o of clients) if (o !== c && o.player === q.id) { o.player = 0; o.ws.close(4001, 'replaced'); }
        q.online = true; q.offT = 0; dive.dress(q, { ...m, name });
      } else q = dive.add({ ...m, name });
      if (!q) { send(c, { t: 'full-house' }); break; }
      if (tokens.size > 200) for (const [k, id] of tokens) if (!dive.players.has(id)) tokens.delete(k);
      if (token) tokens.set(token, q.id);
      c.player = q.id; send(c, { t: 'you', id: q.id }); send(c, dive.full());
      break;
    }
    case 'look': if (p) dive.dress(p, { ...m, name: diverName(m.name) }); break;
    case 'i': if (p) dive.hear(p, m); break;
    case 'grab': if (p) dive.grab(p); break;
    case 'buy': if (p) dive.gear.buy(p, String(m.k)); break;
    case 'bell': if (p) dive.gear.take(p); break;
    case 'deeper': if (p) dive.call(p); break;
    case 'vote': if (p) dive.say(p, m.v); break;
    case 'hatch': if (p) dive.hatch(p); break;
    case 'helm': if (p) dive.helm(p); break;
    case 'med': if (p) dive.gear.cure(p); break;
    case 'horn': if (p) dive.gear.toot(p); break;
    case 'mark': if (p) dive.mark(p, m); break;
    case 'start': if (p) dive.start(); break;
    case 'lobby': if (p) dive.lobby(); break;
    case 'note':
      if (Date.now() - (c.noted || 0) > 2000 && writeNote(p?.name || 'Watcher', `layer ${dive.layer}, ${dive.phase}`, m.text)) { c.noted = Date.now(); const s = notes(); for (const o of clients) send(o, s); }
      break;
    case 'hold': setHold(!!m.on, p?.name || 'The big screen'); break;
    case 'leave': if (p) { c.player = 0; dive.remove(p.id); } break;
  }
}
/** One mistake must not end a dive: write it down and go on. */
let slips = 0; const careful = (f) => { try { f(); } catch (e) { if (slips++ < 20) console.error(e); } };
function onConnection(ws) {
  const c = { ws, player: 0, alive: true, heard: Date.now() };
  clients.add(c);
  ws.on('message', (raw) => { let m; try { m = JSON.parse(raw); } catch { return; } if (m && typeof m === 'object') careful(() => onMessage(c, m)); });
  ws.on('pong', () => { c.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { clients.delete(c); const p = dive.players.get(c.player); if (p) { p.online = false; p.offT = 0; dive.emit('roster'); } });
  send(c, dive.full()); send(c, notes()); send(c, JSON.stringify({ ...hold, soon: stopAt ? Math.max(0, stopAt - Date.now()) : 0 }));
}
// A sleeping phone keeps its socket open but goes quiet: show that diver as away.
setInterval(() => { for (const c of clients) { const p = dive.players.get(c.player); if (p?.online && Date.now() - c.heard > 6000) { p.online = false; p.offT = 0; dive.emit('roster'); } } }, 1000);

ticker(TICK, (n) => {
  careful(() => dive.step(TICK));
  const ev = dive.ev.splice(0);
  if (ev.some((e) => ['roster', 'phase', 'layer'].includes(e.k))) { const f = JSON.stringify(dive.full()); for (const c of clients) send(c, f); }
  const evs = ev.filter((e) => e.k !== 'roster');
  if (evs.length) { const s = JSON.stringify({ t: 'ev', e: evs }); for (const c of clients) send(c, s); }
  if (n % 3) { const s = JSON.stringify(dive.snap()); for (const c of clients) if (c.ws.bufferedAmount < 20000) send(c, s); } // slow link: skip pictures rather than lag behind
});

serve({
  name: 'The Deep', port: 8082, dist: 'dist-deep', command: 'deep', clients, onConnection,
  vite: { root: DEEP, configFile: path.join(DEEP, 'vite.config.js'), server: { fs: { allow: [ROOT] } } },
});
