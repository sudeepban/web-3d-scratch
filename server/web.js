// What both games need from a server: static files (or Vite while developing), the join QR code, a
// WebSocket that only this game's own pages may open, and who speaks for The Bird.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEV = process.argv.includes('--dev');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function lanUrl(port) {
  const all = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, ip: a.address })));
  const rank = ({ name, ip }) => (/vethernet|virtual|wsl|docker|vpn|tailscale/i.test(name) ? 10 : 0) + (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('169.254.') ? 5 : 2);
  all.sort((a, b) => rank(a) - rank(b));
  return `http://${all[0]?.ip || 'localhost'}:${port}`;
}

function serveFile(res, pathname, dist, command) {
  let file = path.normalize(path.join(dist, decodeURIComponent(pathname)));
  if (file !== dist && !file.startsWith(dist + path.sep)) { res.writeHead(403).end(); return; }
  if (file === dist || pathname.endsWith('/')) file = path.join(dist, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }).end(`Not found. Run "npm run ${command}" to build and start the game.`); return; }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'cache-control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    }).end(data);
  });
}

/** The names of the script and the style sheet of the build that is being served. */
function version(out) {
  try { const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8'); return ['js', 'css'].map((x) => html.match(new RegExp(`assets/([^"/]+\\.${x})"`))?.[1]).filter(Boolean).join('+'); } catch { return ''; }
}

/** Starts listening and calls `onConnection(ws)` for every device. `vite` is the Vite config used with --dev. */
export async function serve({ name, port: usual, dist, command, vite: config, clients, onConnection }) {
  const port = Number(process.env.PORT) || usual, host = process.env.HOST || (DEV ? '127.0.0.1' : '0.0.0.0'), out = path.join(ROOT, dist);
  let vite = null;
  const server = http.createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://x');
      if (pathname === '/api/info') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ url: lanUrl(port) })); return; }
      if (pathname === '/api/qr.svg') { res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' }).end(await QRCode.toString(lanUrl(port), { type: 'svg', margin: 1 })); return; }
      if (vite) vite.middlewares(req, res); else serveFile(res, pathname, out, command);
    } catch { if (!res.headersSent) res.writeHead(400); res.end(); }
  });
  if (DEV) {
    const { createServer } = await import('vite');
    vite = await createServer({ root: ROOT, appType: 'spa', ...config, server: { middlewareMode: true, hmr: { server }, ...config?.server } });
  }
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  wss.on('connection', (ws, req) => {
    // A page from before an update: tell it to reload. Pages that are too old to understand show "Tap to play here" for
    // code 4001, and a tap reloads them. Programs without a browser (the tests) may say nothing.
    const v = new URL(req.url, 'http://x').searchParams.get('v'), now = DEV ? '' : version(out);
    if (now && (v === null ? req.headers['user-agent'] : v !== now)) { ws.on('error', () => {}); ws.send('{"t":"old"}'); ws.close(4001, 'updated'); return; }
    onConnection(ws);
  });
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/ws') { if (!DEV) socket.destroy(); return; }
    // Only pages served by this game may connect, not other websites open in the browser.
    let ok = true;
    try { if (req.headers.origin) ok = new URL(req.headers.origin).host === req.headers.host; } catch { ok = false; }
    if (!ok || clients.size >= 24) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  setInterval(() => { for (const c of clients) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 8000);
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Is the game already running? Try another with PORT=8090.` : e); process.exit(1); });
  server.listen(port, host, async () => {
    console.log(`\n  ${name} is running${DEV ? ' (dev, this PC only)' : ''}\n\n  This PC / TV:   http://localhost:${port}/?tv`);
    if (!DEV) console.log(`  Phones/tablets: ${lanUrl(port)}  (same Wi-Fi)\n\n${await QRCode.toString(lanUrl(port), { type: 'terminal', small: true })}`);
  });
}

export const send = (c, m) => { if (c.ws.readyState === 1) c.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
export const num = (v) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
// Count what people see as characters, so an emoji is never cut in half. (Joined emoji need U+200D.)
export const cleanName = (s, max = 12) => {
  const text = String(s ?? '').slice(0, 200).replace(/(?!‍)\p{C}/gu, '').trim();
  return [...new Intl.Segmenter().segment(text)].slice(0, max).map((g) => g.segment).join('').slice(0, 48) || 'Birdie';
};

/**
 * One device speaks for The Bird; several phones talking at once would be a mess. The big screen if there
 * is one, else whoever `prefers`, else whoever joined first. Muting that device hands the voice to another.
 */
export function speaker(clients, { plays, prefers = () => false }) {
  let voice = null;
  return () => {
    const able = [...clients].filter((c) => c.talk && (c.tv || plays(c)));
    const best = able.find((c) => c.tv) || able.find(prefers) || able.sort((a, b) => a.player - b.player)[0] || null;
    if (best === voice) return;
    if (voice) send(voice, { t: 'voice', on: false });
    voice = best;
    if (voice) send(voice, { t: 'voice', on: true });
  };
}

/** Every device that plays speaks for The Bird, and the big screen too, unless it is muted. */
export function chorus(clients, { plays }) {
  return () => { for (const c of clients) { const on = !!(c.talk && (c.tv || plays(c))); if (on !== !!c.voice) { c.voice = on; send(c, { t: 'voice', on }); } } };
}

/** Calls `step(n)` 30 times a second, catching up after a hiccup. */
export function ticker(dt, step) {
  let last = performance.now(), acc = 0, n = 0;
  setInterval(() => {
    const now = performance.now();
    acc = Math.min(acc + (now - last) / 1000, 0.25); last = now;
    while (acc >= dt) { acc -= dt; step(++n); }
  }, 10);
}
