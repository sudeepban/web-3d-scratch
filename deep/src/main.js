// The Deep, swimming test: one diver, no game yet. Thumb to swim, hold and let go to whoosh.
import { Controls } from '../../src/controls.js';
import { unlock, tone } from '../../src/audio.js';
import { SEA, cliff } from '../shared/sea.js';
import { SWIM, diver, swim } from '../shared/swim.js';
import { SeaView } from './view.js';

const $ = (id) => document.getElementById(id);
const view = new SeaView($('view')), me = diver(SEA.start.x, SEA.start.y);
const controls = new Controls({ stickZone: $('stickZone'), dashZone: $('dashZone'), stick: $('stick'), dash: $('dash'), hold: true });
controls.setEnabled(true);
for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, unlock);

let last = performance.now(), left = 0, held = 0, was = false, kick = null, px = me.x, py = me.y;
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (controls.dropped) { controls.dropped = false; held = 0; was = false; }
  if (controls.fresh) { controls.fresh = false; if (!controls.held) kick = 0; was = controls.held; held = 0; } // a very quick tap counts too
  if (controls.held) held += dt;
  else if (was) { was = false; kick = Math.min(1, held / SWIM.CHARGE); held = 0; }
  $('dash').style.setProperty('--p', Math.min(1, held / SWIM.CHARGE).toFixed(3));

  const input = { x: controls.x, y: -controls.z, kick: null };
  left += dt;
  while (left >= SWIM.STEP) {
    left -= SWIM.STEP; px = me.x; py = me.y;
    if (kick !== null && !me.rest) { input.kick = kick; view.whoosh(me, kick); tone(160, 520 + 300 * kick, 0.22, 'sine', 0.25); tone(900, 300, 0.12, 'triangle', 0.05, 0.03); document.body.classList.add('whooshed'); kick = null; }
    swim(me, input, SWIM.STEP); input.kick = null;
    if (me.bump > 6) tone(110, 60, 0.12, 'sine', 0.25);
  }
  const k = left / SWIM.STEP, effort = Math.min(1, Math.hypot(controls.x, controls.z));
  if (effort > 0.5) document.body.classList.add('moved');
  if (cliff(me.x, me.y) < -1) $('hint').classList.add('off');
  view.draw({ x: px + (me.x - px) * k, y: py + (me.y - py) * k, vx: me.vx, vy: me.vy, a: me.a, effort, charge: Math.min(1, held / SWIM.CHARGE) }, dt, t / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (import.meta.env.DEV) window.deep = { me, view, controls };
