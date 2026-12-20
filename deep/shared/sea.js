// The Deep: the shape of the sea. One function says how far any point is from the nearest rock; the swimming, the
// server and the drawing all use it, so what you see is exactly what you bump into.
/** How long the submarine needs to sink to the next layer. Seconds. */
export const DOWN = 6.5;
/** How far you can walk to the left and to the right inside the submarine. */
export const CABIN = [-2.5, 3.2];
export const SEA = { w: 140, h: 54, sub: { x: 62, y: -12, half: 3.4, r: 1.9 } };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pill = (x, y, [ax, ay, bx, by, r]) => { // distance to a thick line
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t) - r;
};
const nearest = (x, y, list) => { let d = Infinity; for (const p of list) d = Math.min(d, pill(x, y, p)); return d; };

// ---------------------------------------------------------------- the kinds of layers
/** What can come after what: `from` and `to` are the layers where a kind appears. The first is always the reef, the last always the den. */
export const KINDS = {
  reef: { name: 'Sunny Reef', hint: 'Find 3 pearls and bring them to the submarine', from: 1, to: 3 },
  kelp: { name: 'Kelp Forest', hint: 'The pearls hide between the tall plants', from: 2, to: 6 },
  wreck: { name: 'Sunken Ships', hint: 'Look inside! The way in is at the side or on the deck', from: 2, to: 8 },
  open: { name: 'Open Water', hint: 'Nothing to hide behind out here. Stay together!', from: 2, to: 9 },
  vents: { name: 'Volcano Field', hint: 'The bubbles above a volcano give you air', from: 3, to: 9 },
  crystal: { name: 'Crystal Caves', hint: 'Follow the light of the crystals', from: 4, to: 9 },
  dark: { name: 'The Dark', hint: 'Stay together: your lamps shine further', from: 6, to: 9 },
  den: { name: 'The Deepest Place', hint: 'Listen! Follow the song to the baby whale', from: 10, to: 10 },
};
export const LAYERS = 10;
/** The order of the layers for one dive: shuffled like cards, so it is a surprise. Every kind comes at least once (each has
 *  its own material), never twice in a row, and the dark ones stay deep. */
export function shuffled(rnd) {
  const all = Object.keys(KINDS).filter((k) => k !== 'reef' && k !== 'den');
  for (;;) {
    const deck = [...all]; while (deck.length < LAYERS - 2) { const k = ['reef', ...all][Math.floor(rnd() * (all.length + 1))]; if (deck.filter((o) => o === k).length < (k === 'open' ? 1 : 2)) deck.push(k); }
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const order = ['reef', ...deck, 'den']; if (order.every((k, i) => i + 1 >= KINDS[k].from && i + 1 <= KINDS[k].to && k !== order[i - 1])) return order;
  }
}
/** How much light is left on a layer, from 1 to almost nothing. */
export const lightAt = (layer) => [1, 0.95, 0.86, 0.74, 0.62, 0.5, 0.38, 0.27, 0.17, 0.1][Math.min(LAYERS, Math.max(1, layer)) - 1];

// The reef of the first layer is made by hand: boulders, a pillar, and a hook of stone to swim under (from the side, an
// arch with two legs would be a wall), and two great rocks with caves in them (middle x and y, half width, half height).
const REEF = {
  rocks: [[40, -51, 41, -48, 3.2], [47, -52, 47.5, -36, 2], [55, -52, 57, -50.5, 2.8], [64, -52, 64.5, -41, 1.5], [64.5, -41, 73, -39.5, 1.4], [73, -39.5, 74.5, -42.5, 1.6], [84, -52, 86, -49, 3.4], [80, -27, 84, -26.5, 1.7], [42, -25, 45, -25.5, 1.5]],
  cliffs: [[121, -36, 25, 22, 4], [12, -38, 21, 17, 4]], rough: 1, roof: false, wave: [1, 0],
  cave: [ // the right one: way in, big room, chimney, and a deep room below
    [88, -27, 102, -28, 2.5], [102, -28, 111, -33, 2.1], [111, -33, 118, -32, 2.4], [117, -32, 120, -31.5, 4.4], [120, -31.5, 125, -23, 1.9], [125, -23, 122, -8, 2], [111, -33, 106, -41, 1.8], [106, -41, 114, -46, 1.9], [114, -46, 124, -45, 3.5],
    // the left one: way in, room, chimney, and a narrow dead end
    [40, -40, 26, -38, 2.4], [26, -38, 17, -35, 2.1], [17, -35, 13, -34.5, 4.2], [13, -34.5, 9, -28, 1.9], [9, -28, 12, -15, 2], [26, -38, 23, -46, 1.5], [23, -46, 14, -47, 2.2]],
  // crystals that light the way: x, y, size
  glows: [[98, -29.8, 1.2], [104, -30.2, 1], [110, -34, 1], [116, -35.6, 1.5], [121, -35.2, 1.7], [124.6, -25.5, 1], [121.6, -16, 1.1], [107.4, -42.6, 1], [118, -48.4, 1.4], [125.5, -47.7, 1.5], [31, -40.6, 1.2], [22, -38.4, 1], [15, -38.2, 1.6], [11.6, -38, 1.2], [9.2, -30, 1], [11.4, -21, 1], [24, -43, 0.9], [16, -48.6, 1.2]],
  springs: [[52], [94]],
  pearls: [[120, -32], [124, -45], [109.5, -37.5], [123, -16], [13, -35], [15, -47], [10, -23], [69, -45.5], [36, -47.5], [78.5, -46], [101, -11.5], [4, -18], [134, -10]],
};

/** Every other layer is thrown together from a number, so it is different each time but the same on every device. */
function make(kind, seed) {
  if (kind === 'reef' && !seed) return REEF;
  let n = (seed % 2147483646) + 1; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 4; i++) rnd();
  const to = (a, b) => a + (b - a) * rnd(), m = { rocks: [], cliffs: [], rough: 1, roof: false, wave: [to(0.6, 1.2), to(0, 6)], ships: [], masts: [], cave: [], glows: [], springs: [], pearls: [] };
  const shine = ([ax, ay, bx, by], size) => { for (let t = 0.2; t < 1; t += Math.max(0.3, 7 / (Math.hypot(bx - ax, by - ay) || 1))) m.glows.push([ax + (bx - ax) * t, ay + (by - ay) * t, size * to(0.9, 1.4)]); };
  const tunnel = (a, b, r, glow = 1) => { const x = (a[0] + b[0]) / 2 + to(-2, 2), y = (a[1] + b[1]) / 2 + to(-2, 2), p = [[a[0], a[1], x, y, r], [x, y, b[0], b[1], r]]; m.cave.push(...p); if (glow) p.forEach((q) => shine(q, glow)); };
  /** A great rock with rooms inside: a way in on the side of the submarine, and one through the top. */
  const caves = (cx, cy, w, h, rooms, side) => {
    m.cliffs.push([cx, cy, w, h, 4]); const at = [], low = Math.max(cy - h + 5, -44.5), high = cy + h - 8;
    for (let i = 0; i < rooms; i++) { const x = cx - w + 7 + ((i + to(0.3, 0.7)) / rooms) * (2 * w - 14); at.push([x, (i + (seed & 1)) % 2 ? to(low, (low + high) / 2) : to((low + high) / 2, high)]); }
    at.forEach(([x, y], i) => { const q = [x - 1.5, y, x + 1.5, y, to(2.9, 4)]; m.cave.push(q); m.glows.push([x - 2, y, 1.4], [x + 2, y, 1.6]); m.pearls.push([x, y]); if (i) tunnel(at[i - 1], at[i], to(1.9, 2.3)); });
    const first = side < 0 ? at[0] : at.at(-1), top = at[Math.floor(rnd() * rooms)]; tunnel([cx + side * (w + 3), Math.max(-45, first[1] + to(-3, 5))], first, 2.4); tunnel([top[0] + to(-4, 4), cy + h + 3], top, 2);
  };
  const boulder = (x, r) => m.rocks.push([x, -52, x + to(-1, 1), -50 + to(0, r), r]), pillar = (x, top, r) => m.rocks.push([x, -52, x + to(-1.5, 1.5), top, r]), shelf = (x, y) => m.rocks.push([x, y, x + to(3, 6), y + to(-1, 1), to(1.3, 1.9)]);

  /** Things that make every layer of a kind different: rocks floating in the water and arches, never in the way of the submarine. */
  const extras = () => {
    for (let i = 0, n = Math.floor(to(1, 4.99)); i < n; i++) { const x = to(24, 116), y = to(-34, -19), r = to(1.4, 2.4); if (Math.abs(x - SEA.sub.x) > 14 + r || y < -27) m.rocks.push([x - to(1, 3.5), y, x + to(1, 3.5), y + to(-1.2, 1.2), r]); }
    if (rnd() < 0.55) { const x = to(28, 98), w = to(4.5, 8), top = to(-37, -29); if (x + w < SEA.sub.x - 12 || x > SEA.sub.x + 12) m.rocks.push([x, -52, x + to(-0.6, 0.6), top, to(1.2, 1.7)], [x + w, -52, x + w + to(-0.6, 0.6), top + to(-1, 1), to(1.2, 1.7)], [x - 0.6, top, x + w + 0.6, top + to(-0.6, 0.6), to(1.3, 1.8)]); }
  };
  if (kind === 'reef') { // three ways a reef can look, and which side is which is up to chance
    const v = Math.floor(rnd() * 3), flip = rnd() < 0.5, X = (x) => (flip ? SEA.w - x : x), d = flip ? -1 : 1;
    if (v === 0) { caves(to(114, 120), -36, to(20, 24), to(16, 21), 3, -1); caves(to(12, 16), -39, to(17, 21), to(12, 17), 2, 1); for (const x of [44, 56, 68, 82]) rnd() < 0.5 ? boulder(x + to(-3, 3), to(2, 3.4)) : pillar(x + to(-3, 3), to(-42, -30), to(1.4, 2)); shelf(to(80, 84), to(-30, -24)); shelf(to(40, 44), to(-30, -22)); }
    else if (v === 1) { caves(X(to(112, 118)), -36, to(24, 28), to(16, 20), 4, -d); for (const x of [16, 27, 38, 49]) rnd() < 0.6 ? pillar(X(x + to(-3, 3)), to(-38, -22), to(1.5, 2.3)) : boulder(X(x + to(-3, 3)), to(2, 3.4)); shelf(X(to(20, 26)), to(-28, -22)); boulder(X(to(76, 84)), to(2, 3)); }
    else { caves(X(to(28, 34)), -42, to(16, 19), to(8, 10), 2, d); caves(X(to(116, 121)), -34, to(17, 20), to(15, 18), 3, -d); for (const x of [8, 82, 96]) rnd() < 0.5 ? boulder(X(x + to(-2, 2)), to(2, 3.2)) : pillar(X(x + to(-2, 2)), to(-38, -26), to(1.4, 2)); shelf(X(to(84, 90)), to(-30, -24)); }
    extras();
  } else if (kind === 'kelp') {
    const v = Math.floor(rnd() * 3); // one cave on the right, one on the left, or two little ones
    if (v === 0) caves(to(116, 121), -38, to(17, 20), to(13, 16), 2, -1); else if (v === 1) caves(to(12, 16), -38, to(16, 20), to(12, 16), 2, 1);
    else { caves(to(118, 122), -40, to(12, 15), to(10, 12), 2, -1); caves(to(14, 18), -40, to(12, 15), to(10, 12), 2, 1); }
    for (const x of [30, 46, 60, 74, 88, 104, 124]) { const k = rnd(); if (k < 0.45) boulder(x + to(-4, 4), to(1.8, 3.2)); else if (k < 0.75) pillar(x + to(-4, 4), to(-40, -28), to(1.2, 1.8)); }
    extras();
  } else if (kind === 'open') { // wide open water, nearly nothing in it: nowhere to hide
    m.rough = 0.6; m.wave = [to(0.2, 0.5), to(0, 6)]; for (const x of [to(18, 40), to(96, 124)]) if (rnd() < 0.7) boulder(x, to(1.6, 2.6));
  } else if (kind === 'wreck') {
    m.rough = 0.25;
    const ship = (cx, w, y, decks, side) => { // rooms one above the other, with ladders between them
      const h = decks * 3 + 1.4, s = { cx, y, w, h, side, decks, masts: [] }; m.ships.push(s);
      for (let d = 0; d < decks; d++) { const fy = y + 3.2 + d * 6, q = [cx - w + 4.4, fy, cx + w - 4.4, fy, 2.1]; m.cave.push(q); shine(q, 0.9); m.pearls.push([cx + to(0.3, 0.85) * (w - 5), fy - 0.6], [cx - to(0.3, 0.85) * (w - 5), fy - 0.6]); const lx = cx + to(-0.7, 0.7) * (w - 6); m.cave.push([lx, fy, lx, fy + (d < decks - 1 ? 6 : 7), 1.9]); }
      m.cave.push([cx + side * (w + 2), y + 4, cx + side * (w - 5), y + 3.2, 2.2]); // a hole in its side
      for (const k of [-0.5, 0.25]) { const mx = cx + k * w + to(-2, 2), top = Math.min(-9, y + 2 * h + to(9, 15)), lean = to(-3, 3); m.masts.push([mx, y + 2 * h - 1, mx + lean, top, 0.55], [mx + lean * 0.7 - 3.4, top - 4, mx + lean * 0.7 + 3.4, top - 4 + lean * 0.4, 0.4]); s.masts.push(m.masts.slice(-2)); }
    };
    const f = rnd() < 0.5, X = (x) => (f ? SEA.w - x : x); // the big ship on the right, or on the left
    ship(X(to(106, 112)), to(20, 24), -48.5, rnd() < 0.5 ? 3 : 2, f ? 1 : -1); ship(X(to(20, 24)), to(14, 17), -48.5, 2, f ? -1 : 1); extras(); for (const x of [50, 62, 76]) boulder(x + to(-3, 3), to(1.6, 2.8)); shelf(to(76, 82), to(-28, -22)); shelf(to(38, 43), to(-24, -18));
  } else if (kind === 'vents') {
    const n = 2 + Math.floor(rnd() * 3); // two to four volcanoes, anywhere in the middle
    for (let i = 0; i < n; i++) { const x = 34 + ((i + 0.5) * 62) / n + to(-3, 3), top = to(-43, -37); m.rocks.push([x, -52, x, top - 4, 4.2], [x, top - 4, x, top - 1.4, 2.3]); m.springs.push([x, top + 0.6]); }
    if (seed % 2) { caves(to(116, 120), -37, to(19, 22), to(14, 19), 3, -1); for (const x of [10, 24]) pillar(x + to(-3, 3), to(-34, -22), to(2, 3)); } else { caves(to(13, 16), -37, to(18, 21), to(14, 18), 3, 1); for (const x of [108, 124]) pillar(x + to(-3, 3), to(-34, -22), to(2, 3)); }
    shelf(to(50, 54), to(-32, -27)); shelf(to(74, 78), to(-32, -26)); extras();
  } else { // the deep ones have a roof of stone
    m.roof = true;
    const f = rnd() < 0.5, X = (x) => (f ? SEA.w - x : x), d = f ? -1 : 1; // which side is which is up to chance
    if (kind === 'crystal') {
      const v = Math.floor(rnd() * 3); // two big caves, one huge cave and a field of stones, or three smaller caves
      if (v === 0) { caves(X(to(105, 109)), -38, 34, 15.5, 5, -d); caves(X(to(27, 30)), -38, 31, 15.5, 5, d); }
      else if (v === 1) { caves(X(to(105, 110)), -37, 36, 17, 6, -d); for (const x of [12, 24, 36, 48]) rnd() < 0.55 ? pillar(X(x + to(-3, 3)), to(-36, -22), to(1.6, 2.4)) : boulder(X(x + to(-3, 3)), to(2.2, 3.6)); m.rocks.push([X(to(18, 30)), 3, X(to(18, 30)), to(-16, -10), to(1.8, 2.6)]); }
      else { caves(X(to(118, 122)), -38, to(18, 21), 15, 3, -d); caves(X(to(18, 22)), -38, to(18, 21), 15, 3, d); caves(X(to(88, 92)), -42, to(11, 13), to(9, 11), 2, -d); }
      extras();
    } else {
      caves(X(to(116, 120)), to(-36, -33), to(18, 22), to(15, 18), 3, -d); caves(X(to(13, 17)), to(-38, -35), to(17, 20), to(14, 17), 3, d);
      for (const x of [46, 58, 72, 88]) rnd() < 0.6 ? pillar(X(x + to(-3, 3)), to(-40, -24), to(1.4, 2.4)) : boulder(X(x + to(-3, 3)), to(2, 3.6)); for (const x of [44, 84]) m.rocks.push([X(x + to(-3, 3)), 3, X(x + to(-3, 3)), to(-13, -8), to(1.6, 2.6)]);
      if (kind === 'dark') { extras(); if (rnd() < 0.5) for (const x of [30, 100]) m.rocks.push([X(x + to(-4, 4)), 3, X(x + to(-4, 4)), to(-18, -12), to(1.4, 2.2)]); } // more stone hanging from the roof
      m.glows = m.glows.filter((g, i) => i % (kind === 'den' ? 5 : 3) === 0);
    }
  }
  if (kind === 'crystal') m.springs.push([to(62, 66)]); else if (kind !== 'vents') for (const x of [to(48, 54), to(74, 80)]) m.springs.push([x]);
  for (let x = 6; x < SEA.w - 4; x += 7) m.pearls.push([x + to(-2, 2), null]); // and anywhere on the sea floor
  for (let x = 12; x < SEA.w - 8; x += 15) m.pearls.push([x + to(-3, 3), to(-38, -14), true]); // and some floating in open water
  return m;
}

let M = REEF;
/** The sea as it is now: its kind and its number. */
export let map = { kind: 'reef', seed: 0, roof: false };
/** Crystals that light the way: x, y, size. */
export let GLOWS = [];
/** Little springs of air bubbles on the sea floor, for anybody who can't make it home. */
export let BUBBLERS = [];
/** Jellyfish: place, how far they go up and down, and when. */
export let JELLIES = [];
/** Holes where a moray eel lives: the place in the rock, and which way is out. */
export let EELS = [];
const EEL = { crystal: 4, wreck: 3, dark: 4, vents: 3, den: 3 };
const JELLY = { reef: 5, kelp: 7, crystal: 5, dark: 8, wreck: 3, open: 10 };
/** The hole in the sea floor to the next layer, with a current blowing out of it so nobody can swim in: {x, y}. Only the submarine goes through. */
export let HOLE = null;
/** How the current out of the hole pushes you: [ax, ay]. */
export function currentAt(x, y) {
  if (!HOLE) return [0, 0];
  const dx = x - HOLE.x, up = y - HOLE.y, top = Math.max(15, SEA.sub.y - HOLE.y); if (Math.abs(dx) > 6 || up > top) return [0, 0]; // all the way up the hole
  const k = Math.min(1, 1.4 - Math.abs(dx) / 5) * (1 - Math.max(0, up) / top) ** 0.7; return [Math.sign(dx || 1) * 9 * k, 32 * k];
}
/** A place for the hole, where the least stone is in the way: the sea makes room for the submarine to drive over at its own depth and sink straight down. Never in a ship or on a spring. */
function findHole(seed) {
  const { x: sx, y: sy, half, r } = SEA.sub, wide = half + r + 0.6; let best = null;
  for (let x = 16; x <= 124; x += 2) {
    if (Math.abs(x - sx) < 13 || M.ships.some((o) => Math.abs(o.cx - x) < o.w + 6)) continue;
    let n = 0; for (let u = Math.min(sx, x) - wide; u <= Math.max(sx, x) + wide; u += 1.5) if (room(u, sy) < r + 0.4) n++;
    for (let y = floorAt(x) + 4; y < sy; y += 1.5) for (const d of [-half, half]) if (room(x + d, y) < r + 0.4) n++;
    const score = n + (x < sx ? 3 : 0) + ((seed + x) % 7) * 0.4; if (!best || score < best.score) best = { x, score };
  }
  return best && { x: best.x, y: floorAt(best.x) };
}
/** The water the hole makes: above 0 inside the shaft and the way over to it. */
function carve(x, y) {
  const { x: sx, y: sy, half, r } = SEA.sub, w = half + r + 1.2, shaft = Math.min(6 - Math.abs(x - HOLE.x), sy + 2.5 - y, y + SEA.h + 8), mid = (sx + HOLE.x) / 2;
  return Math.max(shaft, Math.min(Math.abs(HOLE.x - sx) / 2 + w - Math.abs(x - mid), r + 1.6 - Math.abs(y - sy)));
}
/** Where pearls can lie. Three are hidden on every layer, never two close together. */
export let PEARLS = [];

export const floorAt = (x) => -49 + 1.7 * M.wave[0] * Math.sin(x * 0.09 + 1 + M.wave[1]) + 0.8 * Math.sin(x * 0.31 + M.wave[1]);
/** The stone above your head, on the deep layers. */
export const roofAt = (x) => (M.roof ? -2.6 + 1.1 * Math.sin(x * 0.17 + M.wave[1]) + 0.5 * Math.sin(x * 0.5) : 99);
/** How high the deck of a wreck is: it rises to both ends. */
export const deckAt = (s, x) => s.y + 2 * s.h + 1.5 * Math.min(1.6, ((x - s.cx) / s.w) ** 2);
/** A sunken ship from the side: a hull whose bow (`side`) leans out, and a cabin on its stern. */
function wreck(s, x, y) {
  const u = (x - s.cx) * s.side, wide = s.w + (u > 0 ? clamp((y - s.y - 4) * 0.34, 0, 5) : clamp((y - s.y - 4) * 0.08, 0, 1)), top = deckAt(s, x), mid = (top + s.y) / 2;
  const box = (qx, qy, r) => Math.hypot(Math.max(qx + r, 0), Math.max(qy + r, 0)) + Math.min(Math.max(qx + r, qy + r), 0) - r;
  return Math.min(box(Math.abs(x - s.cx) - wide, Math.abs(y - mid) - (top - s.y) / 2, y < mid ? 2.6 : 0.5), box(Math.abs(u + s.w * 0.82) - s.w * 0.2, Math.abs(y - top - 0.8) - 2.4, 0.4));
}
/** The wrecks of this layer, for drawing them. */
export const ships = () => M.ships || [];
/** Below 0 inside one of the great rocks or ships (whether in stone or in a tunnel). */
export const cliff = (x, y) => {
  let d = Infinity;
  for (const [cx, cy, w, h, r] of M.cliffs) { const qx = Math.abs(x - cx) - w + r, qy = Math.abs(y - cy) - h + r; d = Math.min(d, Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r); }
  for (const s of M.ships || []) d = Math.min(d, wreck(s, x, y));
  return d + (M.ships?.length ? 0.06 : M.rough) * (0.5 * Math.sin(x * 0.5) + 0.35 * Math.sin(y * 0.6 + 2));
};
/** True in a cave, its doorways included. */
export const inCave = (x, y) => cliff(x, y) < 1.4 && nearest(x, y, M.cave) < -0.2;
/** Room to the nearest stone (or hull): above 0 in the water, below 0 inside. */
export const stone = (x, y) => Math.min(dug(x, y), nearest(x, y, RIM));
/** The same without the stones round the hole. */
export const dug = (x, y) => Math.max(HOLE ? carve(x, y) : -99, plain(x, y));
/** The stones on each side of the hole: you bump into them. */
let RIM = [];
/** The same, as if the hole had never been dug: to draw the rock in front of the shaft. */
export const plain = (x, y) => (Math.min(x - 1, SEA.w - 1 - x, (y - floorAt(x)) * 0.92, (roofAt(x) - y) * 0.92, nearest(x, y, M.rocks), Math.max(cliff(x, y), -nearest(x, y, M.cave)))
  + M.rough * (0.16 * Math.sin(x * 1.3 + y * 0.8) + 0.12 * Math.sin(y * 1.9 - x * 0.6)));
/** The same, with the masts of the wrecks. */
export const room = (x, y) => (M.masts?.length ? Math.min(stone(x, y), nearest(x, y, M.masts)) : stone(x, y));
const { x: sx, y: sy, half, r: sr } = SEA.sub, HULL = [sx - half, sy, sx + half, sy, sr], TOWER = [sx + 0.4, sy + 1.6, sx + 0.4, sy + 2.5, 0.8];
/** How far away the submarine is. */
export const hull = (x, y) => Math.min(pill(x, y, HULL), pill(x, y, TOWER));
/** The same as room, with the submarine in the way too. */
export const space = (x, y) => Math.min(room(x, y), hull(x, y));

/** Make the sea another one. Everything above follows. */
export function setSea(kind, seed = 0) {
  M = make(kind, seed); map = { kind, seed, roof: M.roof }; HOLE = null; RIM = []; HOLE = seed && kind !== 'den' ? findHole(seed) : null; if (HOLE) RIM = [-1, 1].map((k) => [HOLE.x + k * 6.3, HOLE.y + 0.3, HOLE.x + k * 7.5, HOLE.y + 0.3, 0.9]);
  if (HOLE) M.springs = M.springs.map(([x, y]) => (Math.abs(x - HOLE.x) < 9 ? [HOLE.x + (x < HOLE.x ? -9.5 : 9.5), y] : [x, y])); // no spring in the hole
  BUBBLERS = M.springs.map(([x, y]) => ({ x, y: y ?? floorAt(x), h: 12, r: 2.2 })); // as wide and high as its bubbles go
  const free = ([x, y]) => { for (let i = 0; i < 16 && space(x, y) < 1.8; i++) { const e = 0.1, gx = space(x + e, y) - space(x - e, y), gy = space(x, y + e) - space(x, y - e), g = Math.hypot(gx, gy) || 1; x += (gx / g) * 0.15; y += (gy / g) * 0.15; } return [x, y]; }; // a little away from the walls, floating
  PEARLS = M.pearls.filter(([x, y, float]) => !float || space(x, y) > 3).map(([x, y]) => { if (y === null) { y = -44; while (y < -14 && space(x, y) < 1) y += 0.5; while (space(x, y - 0.2) > 1) y -= 0.2; } return free([x, y]); });
  GLOWS = M.glows;
  JELLIES = []; const n = JELLY[kind] && seed ? JELLY[kind] : 0;
  for (let i = 0, k = seed % 9973; i < 400 && JELLIES.length < n; i++) { // in open water, and not at the door of the submarine
    k = (k * 7919 + 31) % 99991; const x = 6 + ((k % 1000) / 1000) * (SEA.w - 12), y = -5 - (((k >> 3) % 400) / 400) * 38; // out in the open where you can see them: not in a cave, or in the way the hole cuts through stone
    if (hull(x, y) > 12 && room(x, y) > 3.2 && plain(x, y) > 3.2 && !inCave(x, y) && currentAt(x, y)[1] < 1 && JELLIES.every((o) => Math.hypot(o.x - x, o.y - y) > 8)) JELLIES.push({ x, y, up: Math.min(3, room(x, y) - 1.4), t: i });
  }
  EELS = []; const m = EEL[kind] && seed ? EEL[kind] : 0;
  for (let i = 0, k = (seed % 7919) + 3; i < 1500 && EELS.length < m; i++) { // in the side of a cave: from somewhere in the water straight on to the rock
    k = (k * 7919 + 31) % 99991; let x = 6 + ((k % 1000) / 1000) * (SEA.w - 12), y = -6 - (((k >> 3) % 400) / 400) * 40; const a = i * 2.4, dx = Math.cos(a), dy = Math.sin(a) * 0.5;
    if (hull(x, y) < 20 || !inCave(x, y) || room(x, y) < 1.3) continue;
    for (let j = 0; j < 40 && room(x, y) > 0.1; j++) { x += dx * 0.2; y += dy * 0.2; }
    const e = 0.1, nx = room(x + e, y) - room(x - e, y), ny = room(x, y + e) - room(x, y - e), n = Math.hypot(nx, ny); if (n < 0.02 || room(x, y) > 0.1 || !inCave(x + (nx / n) * 1.2, y + (ny / n) * 1.2)) continue;
    if (PEARLS.every((p) => Math.hypot(p[0] - x, p[1] - y) > 3.5) && EELS.every((o) => Math.hypot(o.x - x, o.y - y) > 11)) EELS.push({ x, y, nx: nx / n, ny: ny / n });
  }
}
/** Where a jellyfish is after `t` seconds on this layer: the same on every device. */
export const jellyAt = (j, t) => [j.x + Math.sin(t * 0.23 + j.t) * 1.2, j.y + Math.sin(t * 0.45 + j.t * 1.7) * j.up];
/** Nothing but water between two places. */
export const clear = (ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 1.2); for (let i = 1; i < n; i++) if (room(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n) < 0.15) return false; return true; };
setSea('reef');

/** Which pearls and springs a diver can swim to from the submarine. */
export function reachable() {
  const st = 0.5, W = Math.ceil(SEA.w / st) + 2, seen = new Uint8Array(W * (SEA.h / st + 2)), todo = [[(SEA.sub.x + 8) / st, -SEA.sub.y / st]];
  while (todo.length) {
    const [i, j] = todo.pop(), x = i * st, y = -j * st, k = j * W + i;
    if (i < 0 || j < 0 || i >= W || y < -SEA.h || seen[k] || y > -0.6 || space(x, y) < 0.75 || currentAt(x, y)[1] > 0.5) continue; // nobody gets into the current
    seen[k] = 1; todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  const near = (x, y) => { const i = Math.round(x / st), j = Math.round(-y / st); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (seen[(j + b) * W + i + a]) return true; return false; };
  return { pearls: PEARLS.filter(([x, y]) => space(x, y) > 0.6 && near(x, y) && currentAt(x, y)[1] < 4), springs: BUBBLERS.filter((b) => near(b.x, b.y + 2.5)), near };
}
/** Picks a number that gives a good sea: pearls in many places, and no spring behind stone. */
export function goodSea(kind, rnd) {
  for (let i = 0; i < 40; i++) {
    const seed = 1 + Math.floor(rnd() * 1e9); setSea(kind, seed); const r = reachable(), away = r.pearls.filter(([x, y]) => hull(x, y) > 20);
    if (away.length >= 8 && away.some((p) => p[0] < 45) && away.some((p) => p[0] > 85) && r.springs.length === BUBBLERS.length && space(SEA.sub.x + 14, SEA.sub.y) > 2 && space(SEA.sub.x - 8, SEA.sub.y) > 1.5) return { seed, pearls: away, near: r.near };
  }
  setSea('reef'); return { seed: 0, pearls: PEARLS, near: reachable().near };
}
