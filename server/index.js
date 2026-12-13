// One process, one port: serves the game page and runs the match over WebSocket.
//   node server/index.js         family mode: built client, reachable on the home Wi-Fi
//   node server/index.js --dev   this PC only, live-reloading client
import { Game, RULES } from './game.js';
import { Commentator } from './commentator.js';
import { serve, send, num, cleanName, speaker, ticker } from './web.js';

const TICK = 1 / 30;

// --- match -----------------------------------------------------------------
const game = new Game({ round: Number(process.env.ROUND) || undefined });
const bird = new Commentator(game);
const clients = new Set();
const tokens = new Map(); // reconnect token -> player id
const full = () => ({ t: 'full', phase: game.phase, roster: game.roster(), crystals: game.crystalList(), results: game.results, level: game.botLevel, roundNo: game.roundNo, twist: game.twist, champions: game.champions, leader: game.leader, setup: game.setup, settings: game.settings, cfg: game.cfg });
const chooseVoice = speaker(clients, { plays: (c) => game.players.get(c.player)?.online, prefers: (c) => c.player === game.leader });

function onMessage(c, m) {
  const p = c.player && game.players.get(c.player);
  c.heard = Date.now();
  if (p && !p.online) { p.online = true; p.offT = 0; game.emit('roster'); }
  const leads = p && p.id === game.leader && game.phase === 'results';
  switch (m.t) {
    case 'join': {
      if (p) break;
      const token = String(m.token || '').slice(0, 64);
      let q = game.players.get(tokens.get(token));
      if (q) {
        for (const o of clients) if (o !== c && o.player === q.id) { o.player = 0; o.ws.close(4001, 'replaced'); }
        q.online = true; q.offT = 0; q.name = cleanName(m.name); game.recolor(q, m.color); game.emit('roster');
      } else { q = game.add({ name: cleanName(m.name), color: m.color }); if (q) game.emit('joined', { id: q.id }); }
      if (!q) { send(c, { t: 'full-house' }); break; }
      if (tokens.size > 200) for (const [k, id] of tokens) if (!game.players.has(id)) tokens.delete(k);
      if (token) tokens.set(token, q.id);
      c.player = q.id; q.ack = 0;
      send(c, { t: 'you', id: q.id });
      send(c, full());
      break;
    }
    case 'i':
      if (!p) break;
      p.input.x = num(m.x); p.input.z = num(m.z);
      if (m.d === 1) { p.dashBuf = 0.25; p.dashDir = { x: p.input.x, z: p.input.z }; }
      if (Number.isSafeInteger(m.s)) p.ack = m.s;
      break;
    case 'start': if (leads && game.phaseT >= RULES.RESULTS_MIN) game.closeSetup(); game.start(); break;
    // Only the Leader may change the rules, and only during their turn.
    case 'setup': if (leads && game.phaseT > 1) game.openSetup(); break;
    case 'set': if (leads && game.setup === 'open') game.change(m.s); break;
    case 'done': if (leads && game.setup === 'open') game.closeSetup(); break;
    case 'bird': if (game.phase === 'lobby') game.change({ bird: !!m.v }); break;
    case 'dev': c.tv = !!m.tv; c.talk = !!m.talk; chooseVoice(); break;
    case 'lobby': game.toLobby(); break;
    case 'bots': if (game.phase === 'lobby' || game.phase === 'results') game.setBots(Number(m.n)); break;
    case 'level': if (game.phase === 'lobby' || game.phase === 'results') game.setLevel(m.v); break;
    case 'leave': if (p) { c.player = 0; game.remove(p.id); } break;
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
    const p = game.players.get(c.player);
    if (p) { p.online = false; p.offT = 0; game.emit('roster'); }
  });
  send(c, full());
}

// A sleeping phone keeps its socket open but goes quiet: show that player as away.
setInterval(() => {
  for (const c of clients) {
    const p = game.players.get(c.player);
    if (p?.online && Date.now() - c.heard > 6000) { p.online = false; p.offT = 0; game.emit('roster'); }
  }
  chooseVoice();
}, 1000);

ticker(TICK, (n) => {
  for (const c of clients) if (c.player && Date.now() - c.heard > 500) { const p = game.players.get(c.player); if (p) { p.input.x = 0; p.input.z = 0; } } // stuck Wi-Fi: stand still
  game.step(TICK);
  const ev = game.events.splice(0), line = bird.tick(TICK, ev);
  if (line) ev.push(line);
  if (ev.some((e) => e.k === 'roster' || e.k === 'phase' || e.k === 'sync')) { const f = JSON.stringify(full()); for (const c of clients) send(c, f); }
  const evs = ev.filter((e) => !['roster', 'sync', 'joined', 'setup'].includes(e.k));
  if (evs.length) { const s = JSON.stringify({ t: 'ev', e: evs }); for (const c of clients) send(c, s); }
  if (n % 3 !== 0 || game.phase === 'play' || game.phase === 'countdown') {
    const snap = JSON.stringify(game.snapshot()).slice(0, -1);
    for (const c of clients) {
      if (c.ws.bufferedAmount > 20000) continue; // slow link: skip frames rather than lag behind
      const p = game.players.get(c.player);
      send(c, p ? `${snap},"me":${JSON.stringify(game.selfState(p))}}` : snap + '}');
    }
  }
});

serve({ name: 'Flock & Knock', port: 8080, dist: 'dist', command: 'play', clients, onConnection });
