// Stay awake! The game a sleeping diver plays: dark bubbles pop up and grow, and you tap them away. It keeps getting
// faster; somebody who plays well lasts about a minute. Sizes are parts of the screen, so it is equally hard on
// every device: `u` and `v` go from 0 to 1, and `s` is how much of the screen a bubble hides.
const ramp = (t, points) => { for (let i = 1; i < points.length; i++) if (t < points[i][0]) { const [a, p] = points[i - 1], [b, q] = points[i]; return p + ((q - p) * (t - a)) / (b - a); } return points.at(-1)[1]; };
export const perSecond = (t) => ramp(t, [[0, 0.9], [15, 1.5], [35, 2.5], [50, 4], [62, 7], [80, 14]]);
export const FULL = 1; // the screen counts as covered when the bubbles together are this big

export class Awake {
  constructor(rnd = Math.random) { Object.assign(this, { rnd, t: 0, next: 0.6, id: 0, popped: 0, list: [] }); }
  /** How covered the screen is, from 0 to 1. */
  get cover() { let a = 0; for (const b of this.list) a += b.s; return Math.min(1, a / FULL); }
  step(dt) {
    this.t += dt; this.next -= dt;
    while (this.next <= 0) {
      this.next += (0.75 + this.rnd() * 0.5) / perSecond(this.t);
      const tough = this.t > 15 && this.rnd() < Math.min(0.35, (this.t - 15) / 60);
      this.list.push({ id: ++this.id, u: 0.08 + this.rnd() * 0.84, v: 0.12 + this.rnd() * 0.78, s: 0.008, hp: tough ? 2 : 1, tough });
    }
    const grow = 0.011 + 0.0003 * this.t;
    for (const b of this.list) b.s = Math.min(0.15, b.s + grow * dt * (b.tough ? 1.3 : 1));
  }
  /** Returns true when the bubble is gone. */
  tap(id) {
    const i = this.list.findIndex((b) => b.id === id); if (i < 0) return false;
    if (--this.list[i].hp > 0) { this.list[i].s *= 0.6; return false; }
    this.list.splice(i, 1); this.popped++; return true;
  }
}
