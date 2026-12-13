// Starts the real server of The Deep and plays over real WebSockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';

const PORT = 8126, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function client(name, token, color) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { origin: `http://127.0.0.1:${PORT}` }), c = { ws, ev: [], send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 's') c.snap = m; else if (m.t === 'ev') c.ev.push(...m.e); else if (m.t === 'full') c.full = m; else if (m.t === 'you') c.id = m.id; });
  Object.defineProperty(c, 'me', { get: () => c.snap?.d.find((d) => d.i === c.id) });
  await once(ws, 'open'); if (name) c.send({ t: 'join', name, token, color }); await sleep(200); return c;
}

test('The Deep: joining, swimming together, pearls, rubbish messages and coming back over the network', async (t) => {
  const srv = spawn(process.execPath, ['deep/server/index.js'], { env: { ...process.env, PORT, HOST: '127.0.0.1' } });
  let crash = ''; srv.stderr.on('data', (d) => { crash += d; });
  t.after(async () => { if (srv.exitCode === null) { srv.kill(); await once(srv, 'exit'); } });
  await Promise.race([once(srv.stdout, 'data'), once(srv, 'exit').then(() => { throw new Error('server died: ' + crash); })]);
  const a = await client('Ada', 'ta', 2), b = await client('Bob', 'tb', 2), tv = await client();
  assert.ok(a.id && b.id && a.id !== b.id); assert.notEqual(a.full.divers[0].color, a.full.divers[1].color);
  tv.send({ t: 'start' }); await sleep(100); assert.equal(a.snap.ph, 'free', 'somebody who only watches cannot start'); a.send({ t: 'start' }); await sleep(200); assert.equal(b.snap.ph, 'dive');
  const [, x, y] = a.snap.p[0]; a.send({ t: 'i', n: a.me.n, x, y, vx: 0, vy: 0, a: 0, g: 0, w: 0 }); await sleep(250);
  assert.equal(b.snap.d.find((d) => d.i === a.id).p, a.snap.p[0][0], 'Bob sees Ada with the pearl'); assert.ok(b.ev.some((e) => e.k === 'pearl' && e.id === a.id));
  for (const junk of ['nope', 'null', '[]', '{}', '{"t":"i"}', '{"t":"i","n":{},"x":1}', '{"t":"join"}', '{"t":"grab","x":1}', '{"t":"mark"}', '{"t":"constructor"}']) { a.ws.send(junk); tv.ws.send(junk); }
  await sleep(150); assert.equal(srv.exitCode, null, crash);
  b.ws.terminate(); await sleep(200); assert.equal(a.full.divers.find((d) => d.id === b.id).online, false);
  const b2 = await client('Bob', 'tb', 5); assert.equal(b2.id, b.id, 'coming back gives you the same diver'); assert.equal(a.full.divers.find((d) => d.id === b.id).online, true);
  b2.send({ t: 'leave' }); await sleep(150); assert.ok(!a.full.divers.some((d) => d.id === b.id), 'left for good');
  for (const c of [a, b2, tv]) c.ws.close();
});
