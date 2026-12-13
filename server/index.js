// One process, one port: serves the game page and runs the match over WebSocket.
//   node server/index.js         family mode: built client, reachable on the home Wi-Fi
//   node server/index.js --dev   this PC only, live-reloading client
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import { Game, RULES } from './game.js';
import { Commentator } from './commentator.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || (DEV ? '127.0.0.1' : '0.0.0.0');
const TICK = 1 / 30;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function lanUrl() {
  const all = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, ip: a.address })));
  const rank = ({ name, ip }) => (/vethernet|virtual|wsl|docker|vpn|tailscale/i.test(name) ? 10 : 0) + (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('169.254.') ? 5 : 2);
  all.sort((a, b) => rank(a) - rank(b));
  return `http://${all[0]?.ip || 'localhost'}:${PORT}`;
}

function serveFile(req, res, pathname) {
  let file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
  if (file !== DIST && !file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
  if (file === DIST || pathname.endsWith('/')) file = path.join(DIST, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found. Run "npm run play" to build and start the game.'); return; }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    }).end(data);
  });
}

let vite = null;
const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/api/info') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ url: lanUrl() })); return; }
    if (pathname === '/api/qr.svg') { res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' }).end(await QRCode.toString(lanUrl(), { type: 'svg', margin: 1 })); return; }
    if (vite) vite.middlewares(req, res); else serveFile(req, res, pathname);
  } catch { if (!res.headersSent) res.writeHead(400); res.end(); }
});
if (DEV) {
  const { createServer } = await import('vite');
  vite = await createServer({ root: ROOT, appType: 'spa', server: { middlewareMode: true, hmr: { server } } });
}

// --- match -----------------------------------------------------------------
const game = new Game({ round: Number(process.env.ROUND) || undefined });
const bird = new Commentator(game);
const clients = new Set();
const tokens = new Map(); // reconnect token -> player id
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws') { if (!DEV) socket.destroy(); return; }
  // Only pages served by this game may connect, not other websites open in the browser.
  let ok = true;
  try { if (req.headers.origin) ok = new URL(req.headers.origin).host === req.headers.host; } catch { ok = false; }
  if (!ok || clients.size >= 24) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
});

const send = (c, m) => { if (c.ws.readyState === 1) c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const full = () => ({ t: 'full', phase: game.phase, roster: game.roster(), crystals: game.crystalList(), results: game.results, level: game.botLevel, roundNo: game.roundNo, twist: game.twist, champions: game.champions, leader: game.leader, setup: game.setup, settings: game.settings, cfg: game.cfg });
const num = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
// Count what people see as characters, so an emoji is never cut in half. (Joined emoji need U+200D.)
const cleanName = (s) => {
  const text = String(s ?? '').slice(0, 200).replace(/(?!\u200d)\p{C}/gu, '').trim();
  return [...new Intl.Segmenter().segment(text)].slice(0, 12).map((g) => g.segment).join('').slice(0, 48) || 'Birdie';
};

// One device speaks for The Bird; several phones talking at once would be a mess. The big screen if there
// is one, else the Leader's, else whoever joined first. Muting that device hands the voice to another.
let voice = null;
function chooseVoice() {
  const able = [...clients].filter((c) => c.talk && (c.tv || game.players.get(c.player)?.online));
  const best = able.find((c) => c.tv) || able.find((c) => c.player === game.leader) || able.sort((a, b) => a.player - b.player)[0] || null;
  if (best === voice) return;
  if (voice) send(voice, { t: 'voice', on: false });
  voice = best;
  if (voice) send(voice, { t: 'voice', on: true });
}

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
wss.on('connection', (ws) => {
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
});
setInterval(() => { for (const c of clients) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 8000);

// A sleeping phone keeps its socket open but goes quiet: show that player as away.
setInterval(() => {
  for (const c of clients) {
    const p = game.players.get(c.player);
    if (p?.online && Date.now() - c.heard > 6000) { p.online = false; p.offT = 0; game.emit('roster'); }
  }
  chooseVoice();
}, 1000);

let last = performance.now(), acc = 0, n = 0;
setInterval(() => {
  const now = performance.now();
  acc = Math.min(acc + (now - last) / 1000, 0.25); last = now;
  while (acc >= TICK) {
    acc -= TICK; n++;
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
  }
}, 10);

server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Is the game already running? Try another with PORT=8090.` : e); process.exit(1); });
server.listen(PORT, HOST, async () => {
  console.log(`\n  Flock & Knock is running${DEV ? ' (dev, this PC only)' : ''}\n\n  This PC / TV:   http://localhost:${PORT}/?tv`);
  if (!DEV) console.log(`  Phones/tablets: ${lanUrl()}  (same Wi-Fi)\n\n${await QRCode.toString(lanUrl(), { type: 'terminal', small: true })}`);
});
