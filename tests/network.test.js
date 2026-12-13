// Starts the real server and plays a short round over real WebSockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';

const PORT = 8123, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function client(name, token, color) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { origin: `http://127.0.0.1:${PORT}` });
  const c = { ws, got: [], snaps: 0, ev: [], send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.t === 's') { c.snaps++; c.snap = m; } else if (m.t === 'ev') c.ev.push(...m.e); else { c.got.push(m); if (m.t === 'full') c.full = m; if (m.t === 'you') c.id = m.id; }
  });
  await once(ws, 'open');
  if (name) c.send({ t: 'join', name, token, color });
  await sleep(150);
  return c;
}

test('lobby, round, reconnect and results over the network', async (t) => {
  const srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, HOST: '127.0.0.1', ROUND: '6' } });
  t.after(() => srv.kill());
  await Promise.race([once(srv.stdout, 'data'), once(srv, 'exit').then(() => { throw new Error('server died'); })]);

  const a = await client('Ada', 'ta', 2), b = await client('<b>Bob</b> long name', 'tb', 2), tv = await client();
  assert.ok(a.id && b.id && a.id !== b.id);
  const bob = b.full.roster.find((p) => p.id === b.id);
  assert.equal(bob.name.length, 12);
  assert.notEqual(bob.color, 2, 'colour clash resolved');

  a.ws.send('not json'); a.ws.send('null'); a.ws.send('[1]'); a.send({ t: 'i', x: 'NaN', z: null, s: 'x' }); // must not crash
  a.send({ t: 'set', s: { islands: 8 } }); await sleep(100);
  assert.equal(a.full.settings.islands, 4, 'nobody is Leader yet, so nobody can change the rules');
  a.send({ t: 'dev', talk: true }); b.send({ t: 'dev', talk: true }); tv.send({ t: 'dev', tv: true, talk: true }); await sleep(100);
  const speaks = (c) => c.got.filter((m) => m.t === 'voice').at(-1)?.on === true;
  assert.deepEqual([a, b, tv].map(speaks), [false, false, true], 'only the big screen speaks');
  a.send({ t: 'bots', n: 2 }); a.send({ t: 'start' });
  await sleep(3900);
  assert.equal(a.snap.phase, 'play');
  a.send({ t: 'ping' }); b.send({ t: 'ping' });
  const z0 = a.snap.ps.find((p) => p[0] === a.id)[3];
  let s = 0;
  const drive = setInterval(() => { if (a.ws.readyState === 1) a.send({ t: 'i', s: ++s, x: 0, z: 1 }); }, 33);
  await sleep(500);
  assert.notEqual(a.snap.ps.find((p) => p[0] === a.id)[3], z0, 'input moves the bird');
  assert.ok(a.snap.me.ack > 5);
  assert.equal(tv.snap.me, undefined, 'spectators get no private state');

  b.ws.terminate(); await sleep(150);
  assert.equal(a.full.roster.find((p) => p.id === b.id).online, false);
  const b2 = await client('Bobby👨‍👩‍👧 the 1st of his name', 'tb', 7);
  assert.equal(b2.id, b.id, 'reconnecting reclaims the same bird');
  const again = b2.full.roster.find((p) => p.id === b.id);
  assert.equal(again.color, 7, 'a new colour choice is honoured');
  assert.equal(again.name, 'Bobby👨‍👩‍👧 the 1', 'names are cut between visible characters, never through an emoji');

  await sleep(6200); clearInterval(drive);
  assert.equal(a.full.phase, 'results');
  assert.equal(a.full.results.length, 4);
  assert.ok(a.ev.some((e) => e.k === 'say'), 'The Bird says something');
  const [lead, other] = a.full.leader === a.id ? [a, b2] : [b2, a];
  assert.equal(a.full.leader, lead.id);
  await sleep(1200); lead.send({ t: 'setup' }); await sleep(150);
  assert.equal(other.full.setup, 'open');
  other.send({ t: 'set', s: { islands: 1 } }); other.send({ t: 'done' }); other.send({ t: 'start' }); await sleep(150);
  assert.equal(other.full.setup, 'open', 'only the Leader can end the turn');
  lead.send({ t: 'set', s: { islands: 7, knock: 999 } }); await sleep(150);
  const rules = other.ev.filter((e) => e.k === 'rules').at(-1).s;
  assert.equal(rules.islands, 7); assert.equal(rules.knock, 100);
  await sleep(2200); lead.send({ t: 'start' }); await sleep(200);
  assert.equal(a.full.phase, 'countdown'); assert.equal(a.full.cfg.islands, 7);
  assert.ok(a.snaps > 150);

  const evil = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { origin: 'http://evil.example' });
  await once(evil, 'error'); // other websites cannot connect
  const r = await fetch(`http://127.0.0.1:${PORT}/..%2fpackage.json`);
  assert.ok(r.status >= 400, 'no path traversal');
  for (const c of [a, b2, tv]) c.ws.close();
});
