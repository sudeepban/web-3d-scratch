// What `npm run deep` starts: the newest saved (committed) version of the game, which replaces itself when a newer one
// is saved. Every version is copied to live-deep/<commit> and built there, so unfinished work never reaches the players.
// The game itself decides when it may stop: not while the players say "We are in a game" (see index.js).
import fs from 'node:fs';
import path from 'node:path';
import { execFile, fork } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), LIVE = path.join(REPO, 'live-deep');
const PARTS = ['deep', 'src', 'server', 'shared', 'package.json']; // a new version of these is a new version of the game
const LOOK = Number(process.env.DEEP_LOOK) || 4000, run = promisify(execFile), say = (s) => console.log(`[${new Date().toLocaleTimeString()}] ${s}`);
const git = async (args, env) => (await run('git', args, { cwd: REPO, env: { ...process.env, ...env }, windowsHide: true })).stdout.trim();
const newest = () => git(['log', '-1', '--format=%H', '--', ...PARTS]);

async function prepare(sha) {
  const dir = path.join(LIVE, sha.slice(0, 10)), done = path.join(dir, 'ready');
  if (fs.existsSync(done)) return dir;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const env = { GIT_INDEX_FILE: path.join(dir, '.index') }; // its own index, so the real one is left alone
  await git(['read-tree', sha], env); await git(['checkout-index', '-a', `--prefix=${dir.replaceAll('\\', '/')}/`], env);
  await run(process.execPath, [path.join(REPO, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--config', 'deep/vite.config.js'], { cwd: dir, windowsHide: true });
  fs.writeFileSync(done, ''); return dir;
}

let now = null, next = null, before = null, child = null, tries = 0, busy = false; const bad = new Set();
function start() {
  const born = Date.now();
  child = fork(path.join(now.dir, 'deep', 'server', 'index.js'), process.argv.slice(2), { cwd: now.dir, env: { DEEP_NOTES: path.join(REPO, 'deep', 'notes.txt'), ...process.env } });
  if (next) child.send('ready');
  child.on('error', (e) => say(e.message));
  child.on('exit', () => {
    if (next) { before = now; now = next; next = null; tries = 0; say(`Starting the new version ${now.sha.slice(0, 7)}`); tidy(); return start(); }
    if (Date.now() - born > 10000) tries = 0;
    else if (++tries >= 3) {
      if (!before) { say('The game does not start.'); process.exit(1); }
      say(`Version ${now.sha.slice(0, 7)} does not start, so back to ${before.sha.slice(0, 7)}`); bad.add(now.sha); now = before; before = null; tries = 0;
    }
    setTimeout(start, 1000);
  });
}
/** Only this version and the one before it are worth keeping. */
function tidy() {
  for (const d of fs.readdirSync(LIVE)) if (/^[0-9a-f]{10}$/.test(d) && ![now, before].some((v) => v && path.basename(v.dir) === d)) fs.rm(path.join(LIVE, d), { recursive: true, force: true }, () => {});
}
async function look() {
  if (busy) return;
  busy = true; let sha = '';
  try {
    sha = await newest();
    if (sha !== now.sha && sha !== next?.sha && !bad.has(sha)) { next = { sha, dir: await prepare(sha) }; say(`New version ${sha.slice(0, 7)} is ready`); if (child.connected) child.send('ready'); }
  } catch (e) { if (sha) bad.add(sha); say(`Could not prepare the new version: ${e.stderr || e.message}`); }
  busy = false;
}

const sha = await newest();
now = { sha, dir: await prepare(sha) }; tidy(); start(); setInterval(look, LOOK);
