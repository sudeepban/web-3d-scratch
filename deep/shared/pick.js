// The mama whale picks up everybody who passed out, from left to right, before she comes for the submarine.
// `picks`: [[id, x, y], ...]. The server only needs to know how long it takes, the screens draw it.
const between = (v, a, b) => Math.min(b, Math.max(a, v));
/** When she reaches each diver, and when she has swum away. Seconds. */
export function pickTimes(picks) {
  const at = []; let t = 3;
  picks.forEach(([, x, y], i) => { if (i) t += between(Math.hypot(x - picks[i - 1][1], y - picks[i - 1][2]) / 20, 1.5, 3.6); at.push(t); });
  return { at, end: picks.length ? t + 2.6 : 0 };
}
/** How long the mama whale takes to carry the submarine up through all the layers above `layer`. Seconds. */
export const riseTime = (layer) => (layer > 1 ? 1 + 0.8 * (layer - 1) : 0);
/** The place of passenger `i` on her back, from her middle. */
export function seat(i) { const x = 4 - (i % 8) * 1.45, thin = x < 0 ? 1 - 0.8 * Math.pow(-x / 12, 1.3) : 1; return [x, 4.1 * thin * Math.sqrt(1 - (x / 12) ** 2) + (x < 0 ? (x / 12) ** 2 * 1.6 : 0) + 0.35]; }
/** Where she is at `t`: x, y and how much she leans. */
export function mamaAt(picks, t) {
  const { at } = pickTimes(picks), stop = picks.map(([, x, y], i) => { const [sx, sy] = seat(i); return [x - sx, y - sy]; }), go = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], soft = (k) => { k = between(k, 0, 1); return k * k * (3 - 2 * k); };
  const way = (u) => {
    const i = at.findIndex((a) => u < a); // she comes up from below, and leaves towards the light
    if (i === 0) { const k = soft(u / at[0]), from = [stop[0][0] - 42, stop[0][1] - 9]; return [from[0] + 42 * k, from[1] + 9 * k * k]; }
    if (i > 0) return go(stop[i - 1], stop[i], soft((u - at[i - 1] - 0.3) / (at[i] - at[i - 1] - 0.3)));
    const k = Math.max(0, (u - at.at(-1) - 0.5) / 2.1), e = stop.at(-1); return [e[0] + 34 * k * k, e[1] + 27 * k * k];
  };
  const a = way(t), b = way(t + 0.12), vx = (b[0] - a[0]) / 0.12, vy = (b[1] - a[1]) / 0.12; return [a[0], a[1], between(Math.atan2(vy, Math.abs(vx) + 7), -0.6, 0.6)];
}
