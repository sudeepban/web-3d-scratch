// Starts the real Egg Run server and plays over real WebSockets, with a save file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';

const PORT = 8124, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function client(name, token, color, role) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { origin: `http://127.0.0.1:${PORT}` });
  const c = { ws, got: [], ev: [], send: (m) => ws.send(JSON.stringify(m)) };
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 's') c.snap = m; else if (m.t === 'ev') c.ev.push(...m.e); else { c.got.push(m); if (m.t === 'full') c.full = m; if (m.t === 'you') c.id = m.id; } });
  await once(ws, 'open');
  if (name) c.send({ t: 'join', name, token, color, role });
  await sleep(150);
  return c;
}

test('egg: lobby, run, rubbish messages, reconnect, giving up and the save file over the network', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'egg-net-')), file = path.join(dir, 'p.json');
  const srv = spawn(process.execPath, ['egg/server/index.js'], { env: { ...process.env, PORT, HOST: '127.0.0.1', EGG_SAVE: file, ISLAND: '' } });
  let crash = ''; srv.stderr.on('data', (d) => { crash += d; });
  t.after(async () => { if (srv.exitCode === null) { srv.kill(); await once(srv, 'exit'); } fs.rmSync(dir, { recursive: true, force: true }); });
  await Promise.race([once(srv.stdout, 'data'), once(srv, 'exit').then(() => { throw new Error('server died: ' + crash); })]);

  const a = await client('Ada', 'ta', 2, 'mender'), b = await client('Bob', 'tb', 2, 'singer'), tv = await client();
  const who = (c, id) => c.full.roster.find((p) => p.id === id);
  assert.ok(a.id && b.id && a.id !== b.id);
  assert.notEqual(who(a, a.id).color, who(a, b.id).color, 'colour clash resolved');
  assert.equal(who(a, a.id).role, 'mender'); assert.notEqual(who(a, b.id).role, 'singer', 'Singer is still locked');

  for (const junk of ['not json', 'null', '[1]', '7', '{}', '{"t":"i","x":"NaN","z":null,"d":1}', '{"t":"pick"}', '{"t":"pick","v":{"a":1}}', '{"t":"helpers","n":"x"}', '{"t":"level","v":"__proto__"}', '{"t":"role","v":"constructor"}', '{"t":"role"}']) { a.ws.send(junk); tv.ws.send(junk); }
  await sleep(150);
  assert.equal(srv.exitCode, null, crash); assert.equal(who(a, a.id).role, 'mender'); assert.equal(a.full.level, 'chick', 'a new family starts gently');

  // The Bird speaks on every device that plays and on the big screen, but not where it is muted or only watching
  const speaks = (c) => c.got.filter((m) => m.t === 'voice').at(-1)?.on === true, watcher = await client();
  for (const c of [a, b, watcher]) c.send({ t: 'dev', talk: true }); tv.send({ t: 'dev', tv: true, talk: true }); await sleep(150);
  assert.deepEqual([a, b, tv, watcher].map(speaks), [true, true, true, false]);
  b.send({ t: 'dev', talk: false }); await sleep(150); assert.deepEqual([a, b, tv].map(speaks), [true, false, true]); watcher.ws.close();

  a.send({ t: 'start' }); await sleep(300);
  assert.notEqual(a.full.phase, 'lobby'); assert.equal(a.full.stage, 1);
  tv.send({ t: 'lobby' }); tv.send({ t: 'giveup' }); a.send({ t: 'giveup' }); await sleep(200);
  assert.ok(['intro', 'play'].includes(a.full.phase), 'one person cannot end the run for everyone');
  for (let i = 0; i < 80 && a.snap?.phase !== 'play' && a.full.phase !== 'play'; i++) await sleep(100);
  let s = 0; const drive = setInterval(() => { if (a.ws.readyState === 1) a.send({ t: 'i', s: ++s, x: 0, z: -1 }); }, 33);
  await sleep(600);
  assert.ok(a.snap.me.ack > 5, 'input is acknowledged'); assert.equal(tv.snap.me, undefined, 'spectators get no private state');

  b.ws.terminate(); await sleep(200); assert.equal(who(a, b.id).online, false);
  const b2 = await client('Bob', 'tb', 5); assert.equal(b2.id, b.id, 'reconnecting reclaims the same bird'); assert.equal(who(a, b.id).online, true);
  const late = await client('Late', 'tc', 6, 'guardian'); assert.ok(late.id && who(a, late.id), 'joining in the middle works');
  clearInterval(drive);

  for (const c of [b2, late]) c.send({ t: 'giveup' }); // Ada already said yes
  for (let i = 0; i < 40 && a.full.phase !== 'over'; i++) await sleep(100);
  assert.equal(a.full.phase, 'over'); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).runs, 1);
  await sleep(3200); a.send({ t: 'lobby' }); await sleep(200); assert.equal(a.full.phase, 'lobby');

  // everybody closes the game in the middle of a run: it goes back to the lobby, with the record saved, and keeps running
  a.send({ t: 'start' }); await sleep(400); assert.notEqual(a.full.phase, 'lobby');
  for (const c of [a, b2, late]) { c.send({ t: 'leave' }); c.ws.close(); }
  for (let i = 0; i < 30 && tv.full.phase !== 'lobby'; i++) await sleep(100);
  await sleep(300); assert.equal(srv.exitCode, null, crash); assert.equal(tv.full.phase, 'lobby'); assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).runs, 2);
  const back = await client('Ada', 'ta', 2, 'mender'); assert.ok(back.id, 'and somebody can join again');
  assert.equal(crash, '');
  for (const c of [tv, back]) c.ws.close();
});
