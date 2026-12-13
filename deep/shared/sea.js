// The Deep, swimming test: the shape of the sea. One function says how far any point is from the nearest rock;
// both the swimming and the drawing use it, so what you see is exactly what you bump into.
export const SEA = { w: 84, h: 36, start: { x: 25, y: -11 }, sub: { x: 15, y: -11, half: 3.4, r: 1.9 }, glow: { x: 70, y: -25 } };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pill = (x, y, [ax, ay, bx, by, r]) => { // distance to a thick line
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t) - r;
};
const nearest = (x, y, list) => { let d = Infinity; for (const p of list) d = Math.min(d, pill(x, y, p)); return d; };

// boulders, and an arch to swim through
const ROCKS = [[5, -33, 6, -30, 3.4], [23, -32, 24, -30, 3], [28, -33, 29, -32, 2.4], [35, -34, 35.5, -23, 1.5], [35.5, -23, 43, -21.5, 1.4], [43, -21.5, 44, -34, 1.6]];
// the cave: the way in on the left, a big room, a chimney out at the top, and one narrow dead end
const CAVE = [[45, -22, 56, -23, 2.5], [56, -23, 63, -26.5, 2.1], [63, -26.5, 70, -25.5, 2.4], [69, -25.5, 72, -25, 4.3], [72, -25, 75, -18, 1.9], [75, -18, 73, -9, 2], [60, -25, 59.5, -18, 1.35], [59.5, -18, 62, -17.5, 1.9]];

export const floorAt = (x) => -31 + 1.6 * Math.sin(x * 0.13 + 1) + 0.8 * Math.sin(x * 0.31);
/** Below 0 inside the big rock that holds the cave (whether in stone or in a tunnel). */
export const cliff = (x, y) => {
  const r = 4, qx = Math.abs(x - 71) - 20 + r, qy = Math.abs(y + 28) - 14.5 + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r + 0.5 * Math.sin(x * 0.5) + 0.35 * Math.sin(y * 0.6 + 2);
};
/** True in the cave, its doorways included. */
export const inCave = (x, y) => cliff(x, y) < 1.4 && nearest(x, y, CAVE) < -0.2;
/** Room to the nearest rock: above 0 in the water, below 0 inside stone. */
export const room = (x, y) => Math.min(x - 1, SEA.w - 1 - x, (y - floorAt(x)) * 0.92, nearest(x, y, ROCKS), Math.max(cliff(x, y), -nearest(x, y, CAVE)))
  + 0.16 * Math.sin(x * 1.3 + y * 0.8) + 0.12 * Math.sin(y * 1.9 - x * 0.6);
const { x: sx, y: sy, half, r: sr } = SEA.sub, HULL = [sx - half, sy, sx + half, sy, sr], TOWER = [sx + 0.4, sy + 1.6, sx + 0.4, sy + 2.5, 0.8];
/** The same, with the submarine in the way too. */
export const space = (x, y) => Math.min(room(x, y), pill(x, y, HULL), pill(x, y, TOWER));
