// The Deep: the shape of the sea. One function says how far any point is from the nearest rock; the swimming, the
// server and the drawing all use it, so what you see is exactly what you bump into.
export const SEA = { w: 140, h: 54, sub: { x: 62, y: -12, half: 3.4, r: 1.9 } };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pill = (x, y, [ax, ay, bx, by, r]) => { // distance to a thick line
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t) - r;
};
const nearest = (x, y, list) => { let d = Infinity; for (const p of list) d = Math.min(d, pill(x, y, p)); return d; };

// boulders, a pillar, and a hook of stone to swim under (from the side, an arch with two legs would be a wall)
const ROCKS = [[40, -51, 41, -48, 3.2], [47, -52, 47.5, -36, 2], [55, -52, 57, -50.5, 2.8], [64, -52, 64.5, -41, 1.5], [64.5, -41, 73, -39.5, 1.4], [73, -39.5, 74.5, -42.5, 1.6], [84, -52, 86, -49, 3.4], [80, -27, 84, -26.5, 1.7], [42, -25, 45, -25.5, 1.5]];
// two great rocks with caves in them: middle x and y, half width and half height
const CLIFFS = [[121, -36, 25, 22], [12, -38, 21, 17]];
const CAVE = [ // the right one: way in, big room, chimney, and a deep room below
  [88, -27, 102, -28, 2.5], [102, -28, 111, -33, 2.1], [111, -33, 118, -32, 2.4], [117, -32, 120, -31.5, 4.4], [120, -31.5, 125, -23, 1.9], [125, -23, 122, -8, 2], [111, -33, 106, -41, 1.8], [106, -41, 114, -46, 1.9], [114, -46, 124, -45, 3.5],
  // the left one: way in, room, chimney, and a narrow dead end
  [40, -40, 26, -38, 2.4], [26, -38, 17, -35, 2.1], [17, -35, 13, -34.5, 4.2], [13, -34.5, 9, -28, 1.9], [9, -28, 12, -15, 2], [26, -38, 23, -46, 1.5], [23, -46, 14, -47, 2.2]];
/** Crystals that light the way: x, y, size. */
export const GLOWS = [[98, -29.8, 1.2], [104, -30.2, 1], [110, -34, 1], [116, -35.6, 1.5], [121, -35.2, 1.7], [124.6, -25.5, 1], [121.6, -16, 1.1], [107.4, -42.6, 1], [118, -48.4, 1.4], [125.5, -47.7, 1.5], [31, -40.6, 1.2], [22, -38.4, 1], [15, -38.2, 1.6], [11.6, -38, 1.2], [9.2, -30, 1], [11.4, -21, 1], [24, -43, 0.9], [16, -48.6, 1.2]];
/** Little springs of air bubbles on the sea floor, for anybody who can't make it home. */
export const BUBBLERS = [52, 94].map((x) => ({ x, y: -0, h: 8, r: 1.5 }));
/** Where pearls can lie. Three are hidden on every layer, never two close together. */
export const PEARLS = [[120, -32], [124, -45], [109.5, -37.5], [123, -16], [13, -35], [15, -47], [10, -23], [69, -45.5], [36, -47.5], [78.5, -46], [101, -11.5], [4, -18], [134, -10]];

export const floorAt = (x) => -49 + 1.7 * Math.sin(x * 0.09 + 1) + 0.8 * Math.sin(x * 0.31);
for (const b of BUBBLERS) b.y = floorAt(b.x);
/** Below 0 inside one of the great rocks (whether in stone or in a tunnel). */
export const cliff = (x, y) => {
  let d = Infinity; const r = 4;
  for (const [cx, cy, w, h] of CLIFFS) { const qx = Math.abs(x - cx) - w + r, qy = Math.abs(y - cy) - h + r; d = Math.min(d, Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r); }
  return d + 0.5 * Math.sin(x * 0.5) + 0.35 * Math.sin(y * 0.6 + 2);
};
/** True in a cave, its doorways included. */
export const inCave = (x, y) => cliff(x, y) < 1.4 && nearest(x, y, CAVE) < -0.2;
/** Room to the nearest rock: above 0 in the water, below 0 inside stone. */
export const room = (x, y) => Math.min(x - 1, SEA.w - 1 - x, (y - floorAt(x)) * 0.92, nearest(x, y, ROCKS), Math.max(cliff(x, y), -nearest(x, y, CAVE)))
  + 0.16 * Math.sin(x * 1.3 + y * 0.8) + 0.12 * Math.sin(y * 1.9 - x * 0.6);
const { x: sx, y: sy, half, r: sr } = SEA.sub, HULL = [sx - half, sy, sx + half, sy, sr], TOWER = [sx + 0.4, sy + 1.6, sx + 0.4, sy + 2.5, 0.8];
/** How far away the submarine is. */
export const hull = (x, y) => Math.min(pill(x, y, HULL), pill(x, y, TOWER));
/** The same as room, with the submarine in the way too. */
export const space = (x, y) => Math.min(room(x, y), hull(x, y));
