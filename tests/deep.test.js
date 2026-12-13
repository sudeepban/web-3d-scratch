import test from 'node:test';
import assert from 'node:assert/strict';
import { SEA, space, cliff } from '../deep/shared/sea.js';
import { FEEL, SWIM, diver, swim } from '../deep/shared/swim.js';

const go = (s, input, secs) => { for (let t = 0; t < secs; t += SWIM.STEP) swim(s, input, SWIM.STEP); return s; };

test('The Deep: a diver reaches top speed, glides on and then stops', () => {
  const s = go(diver(28, -10), { x: 0, y: -1, kick: null }, 1);
  assert.ok(Math.abs(s.vy + FEEL.speed) < 0.01);
  const y = s.y; go(s, { x: 0, y: 0, kick: null }, 0.3); assert.ok(s.y < y - 0.5, 'glides');
  go(s, { x: 0, y: 0, kick: null }, 8); assert.ok(Math.hypot(s.vx, s.vy) < 0.05, 'stops');
});

test('The Deep: a whoosh goes further when it was held longer, and needs a short rest', () => {
  const dist = (kick) => { const s = diver(28, -10); swim(s, { x: 1, y: 0, kick }, SWIM.STEP); go(s, { x: 1, y: 0, kick: null }, 0.5); return s.x - 28; };
  assert.ok(dist(1) > dist(0) + 1); assert.ok(dist(0) > dist(null) + 1);
  const s = diver(28, -10); swim(s, { x: 1, y: 0, kick: 1 }, SWIM.STEP); const v = s.vx; swim(s, { x: 1, y: 0, kick: 1 }, SWIM.STEP); assert.ok(s.vx <= v);
});

test('The Deep: nobody gets into the rock or out of the sea, however wildly they swim', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 24; k++) {
    const s = k % 2 ? diver(SEA.glow.x, SEA.glow.y) : diver(SEA.start.x, SEA.start.y); let a = 0;
    for (let i = 0; i < 2400; i++) {
      if (i % 30 === 0) a = rnd() * 7;
      swim(s, { x: Math.cos(a), y: Math.sin(a), kick: i % 45 === 0 ? rnd() : null }, SWIM.STEP);
      assert.ok(space(s.x, s.y) > SWIM.R - 0.15 && s.y <= SWIM.TOP && s.x > 0 && s.x < SEA.w, `at ${s.x.toFixed(2)}, ${s.y.toFixed(2)}`);
    }
  }
});

test('The Deep: the cave room can be reached by the way in and by the chimney', () => {
  const reach = (blocked) => { // flood fill with room for a diver
    const st = 0.25, key = (i, j) => i * 1000 + j, seen = new Set(), todo = [[Math.round(SEA.start.x / st), Math.round(-SEA.start.y / st)]];
    while (todo.length) {
      const [i, j] = todo.pop(), x = i * st, y = -j * st;
      if (seen.has(key(i, j)) || y > SWIM.TOP || space(x, y) < SWIM.R + 0.1 || blocked(x, y)) continue;
      if (Math.hypot(x - SEA.glow.x, y - SEA.glow.y) < 1) return true;
      seen.add(key(i, j)); todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    return false;
  };
  const inside = (x, y) => cliff(x, y) < 0;
  assert.ok(reach((x, y) => inside(x, y) && x > 72 && y > -21), 'the way in');
  assert.ok(reach((x, y) => inside(x, y) && x < 64), 'the chimney');
});
