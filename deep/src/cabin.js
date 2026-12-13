// The submarine, outside and inside. Its side fades away when you come near, just like the rock in front of a cave: you see
// the captains on their bench, the engine with the pearls in it, and how much air is left. Between two layers
// everybody sits in here together.
import * as THREE from 'three';
import { SEA } from '../shared/sea.js';
import { COLORS } from '../../src/palette.js';
import { SKINS, looksOf } from '../shared/looks.js';
import { gem, paint } from './shapes.js';

const { x: BX, y: BY, half, r } = SEA.sub, yel = '#ffc933', red = '#ff6a4d', steel = '#e6eef8', wood = '#b9713f', brass = '#e0a03c';
const cyl = (a, b, h, k = 8) => new THREE.CylinderGeometry(a, b, h, k), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** Only the triangles whose middle passes `keep(x, y, z)`. `flip`: seen from the other side. */
function part(g, keep, flip = false) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, v = [];
  for (let i = 0; i < p.count; i += 3) { if (keep((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3)) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) v.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k)); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); o.computeVertexNormals(); return o;
}
const hullG = (k = r) => new THREE.CapsuleGeometry(k, half * 2, 3, 10).rotateZ(Math.PI / 2), ringG = (x) => new THREE.TorusGeometry(r + 0.03, 0.15, 4, 10).rotateZ(Math.PI / 10).rotateY(Math.PI / 2).translate(x, 0, 0);
const FLOOR = -1.22, isFront = (x, y, z) => z > 0.35, isBack = (x, y, z) => z <= 0.35;

export class Cabin {
  constructor(view) {
    this.v = view; this.open = 0; this.crew = new Map(); const g = (this.boat = new THREE.Group()), mat = view.mat; g.position.set(BX, BY, 0); view.scene.add(g);
    g.add(new THREE.Mesh(paint([[part(hullG(), isBack), yel], [part(ringG(-2.6), isBack), red], [part(ringG(3.2), isBack), red], [cyl(0.8, 0.95, 1.5).translate(0.4, r + 0.5, 0), yel], [cyl(0.95, 0.95, 0.24).translate(0.4, r + 1.25, 0), red]]), mat));
    const face = [[part(hullG(), isFront), yel], [part(ringG(-2.6), isFront), red], [part(ringG(3.2), isFront), red]];
    for (let i = -1; i <= 1; i++) face.push([new THREE.TorusGeometry(0.58, 0.14, 4, 8).translate(0.3 + i * 1.9, 0.15, r - 0.12), steel], [gem(0.58).scale(1, 1, 0.35).translate(0.3 + i * 1.9, 0.15, r - 0.12), '#8fe8ff']);
    this.faceM = mat.clone(); this.faceM.transparent = true; this.face = new THREE.Mesh(paint(face), this.faceM); this.face.renderOrder = 4; g.add(this.face);
    this.prop = new THREE.Mesh(paint([0, 1, 2].map((i) => [box(0.12, 1.5, 0.5).translate(0, 0.75, 0).rotateX(i * 2.094), steel])), mat); this.prop.position.x = -half - r - 0.1; g.add(this.prop);

    const room = (this.room = new THREE.Group()); g.add(room); // everything in here is only drawn while the side is open
    const wall = [[part(hullG(r - 0.16), (x, y, z) => z < 0.3, true), '#7d5a4a']], things = [[box(9.2, 0.14, 2.2).translate(0, FLOOR - 0.07, -0.25), wood], [box(9, 0.05, 0.12).translate(0, FLOOR + 0.02, 0.8), brass]];
    const edge = (k) => { const s = [-1, 1].flatMap((d) => [-90, -60, -30, 0, 30, 60, 90].map((a) => { const q = (a * Math.PI) / 180; return new THREE.Vector2(d * (half + Math.cos(q) * k), d * Math.sin(q) * k); })); return s; }, rim = new THREE.Shape(edge(r + 0.02)); rim.holes.push(new THREE.Path(edge(r - 0.2))); // a yellow rim where the side was
    things.push([new THREE.ExtrudeGeometry(rim, { depth: 0.4, bevelEnabled: false }).translate(0, 0, 0.05), yel]);
    for (const [x, c] of [[-0.65, '#ffb6d0'], [1.25, '#bfe8a0']]) things.push([box(0.62, 0.5, 0.06).translate(x, 0.62, -1.2), brass], [box(0.48, 0.36, 0.06).translate(x, 0.62, -1.17), c], [gem(0.13).scale(1.3, 0.8, 0.4).translate(x + 0.03, 0.62, -1.12), '#4f7fb8'], [new THREE.ConeGeometry(0.08, 0.14, 3).rotateZ(-Math.PI / 2).translate(x - 0.17, 0.65, -1.12), '#4f7fb8']); // pictures of the whales
    for (let i = -1; i <= 1; i++) { wall.push([new THREE.CircleGeometry(0.5, 8).translate(0.3 + i * 1.9, 0.62, -1.24), '#6fd8ff']); things.push([new THREE.TorusGeometry(0.52, 0.1, 4, 8).translate(0.3 + i * 1.9, 0.62, -1.22), brass]); }
    things.push([box(5.7, 0.16, 0.8).translate(0.35, FLOOR + 0.46, -0.45), red], [box(5.7, 0.5, 0.14).translate(0.35, FLOOR + 0.85, -0.9), red]); for (const x of [-2.2, 0.35, 2.9]) things.push([box(0.14, 0.45, 0.5).translate(x, FLOOR + 0.2, -0.45), '#8a5233']);
    things.push([box(2, 0.55, 1.1).translate(-3.75, FLOOR + 0.27, -0.3), '#5a6b8c'], [cyl(0.34, 0.42, 0.9, 7).rotateZ(Math.PI / 2).translate(-3.75, FLOOR + 1.6, -0.7), '#7c8db0'], [cyl(0.1, 0.1, 1.2, 5).translate(-4.2, FLOOR + 1.1, -0.6), brass], [cyl(0.1, 0.1, 1.2, 5).translate(-3.2, FLOOR + 1.1, -0.6), brass]); // the engine
    for (let i = 0; i < 3; i++) things.push([cyl(0.27, 0.2, 0.16, 6).translate(-4.4 + i * 0.65, FLOOR + 0.6, 0), brass]);
    things.push([box(0.5, 0.9, 1).translate(4.35, FLOOR + 0.45, -0.3), '#5a6b8c'], [box(0.5, 0.1, 1.1).rotateZ(0.4).translate(4.25, FLOOR + 0.95, -0.3), brass], [cyl(0.02, 0.3, 0.16, 7).translate(0.35, 1.5, -0.2), brass], [gem(0.13, 0).translate(0.35, 1.36, -0.2), '#fff6c9']); // the steering desk, and the lamp
    things.push([cyl(0.3, 0.3, 0.12, 7).translate(3.35, 0.95, -0.5), brass], [cyl(0.3, 0.3, 0.12, 7).translate(3.35, FLOOR + 0.1, -0.5), brass]);
    room.add(new THREE.Mesh(paint(wall), new THREE.MeshBasicMaterial({ vertexColors: true })), new THREE.Mesh(paint(things), mat));
    this.wheel = new THREE.Mesh(paint([[new THREE.TorusGeometry(0.34, 0.06, 4, 8), wood], ...[0, 1, 2].map((i) => [box(0.95, 0.06, 0.06).rotateZ(i * 1.047), wood]), [gem(0.1, 0), brass]]), mat); this.wheel.position.set(4.02, FLOOR + 1.25, 0.05); this.wheel.rotation.y = -0.75; room.add(this.wheel);
    this.gauge = new THREE.Mesh(cyl(0.2, 0.2, 1, 7).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#8ff0ff', emissive: '#2fb8e8', emissiveIntensity: 0.8, flatShading: true })); this.gauge.position.set(3.35, FLOOR + 0.15, -0.5); room.add(this.gauge, new THREE.Mesh(cyl(0.26, 0.26, 1.95, 7).translate(3.35, -0.1, -0.5), new THREE.MeshLambertMaterial({ color: '#dffaff', transparent: true, opacity: 0.22, depthWrite: false, flatShading: true })));
    room.visible = false;
  }
  /** Somebody on the bench, without fins. */
  sitter({ color, hat = 0, suit: pat = 0, skin: tone = 1 }) {
    const suit = COLORS[color] || COLORS[0], skin = SKINS[tone] || SKINS[1], parts = [[new THREE.CapsuleGeometry(0.29, 0.4, 2, 7), suit], ...this.v.pattern(pat, suit).map(([g, c]) => [g.rotateZ(Math.PI / 2).translate(0, 0.12, 0), c])];
    const head = [[gem(0.35).translate(0.5, 0.1, 0), skin], [new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, 1.5).rotateZ(0.65).translate(0.46, 0.12, 0), suit], ...this.v.hat(hat)];
    for (const s of [-1, 1]) {
      head.push([gem(0.11).translate(0.74, 0.14, s * 0.15), '#ffffff'], [gem(0.06).translate(0.82, 0.14, s * 0.15), '#16304f']);
      parts.push([new THREE.CapsuleGeometry(0.12, 0.4, 1, 5).rotateZ(Math.PI / 2).translate(0.26, -0.36, s * 0.16), suit], [new THREE.CapsuleGeometry(0.11, 0.26, 1, 5).translate(0.54, -0.55, s * 0.16), suit], [gem(0.14, 0).translate(0.6, -0.76, s * 0.16), skin], [new THREE.CapsuleGeometry(0.09, 0.34, 1, 5).rotateZ(0.9).translate(0.16, 0.02, s * 0.33), suit], [gem(0.11, 0).translate(0.36, -0.14, s * 0.3), skin]);
    }
    for (const [g, c] of head) parts.push([g.translate(-0.44, 0.52, 0), c]);
    const m = new THREE.Mesh(paint(parts), this.v.mat); this.room.add(m); return m;
  }
  /** Somebody who walks about, with two legs. */
  walker({ color, hat = 0, suit: pat = 0, skin: tone = 1 }) {
    const suit = COLORS[color] || COLORS[0], skin = SKINS[tone] || SKINS[1], parts = [[new THREE.CapsuleGeometry(0.29, 0.4, 2, 7).translate(0, 0.95, 0), suit], ...this.v.pattern(pat, suit).map(([g, c]) => [g.rotateZ(Math.PI / 2).translate(0, 1.07, 0), c])];
    const head = [[gem(0.35).translate(0.5, 0.1, 0), skin], [new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, 1.5).rotateZ(0.65).translate(0.46, 0.12, 0), suit], ...this.v.hat(hat)];
    for (const s of [-1, 1]) head.push([gem(0.11).translate(0.74, 0.14, s * 0.15), '#ffffff'], [gem(0.06).translate(0.82, 0.14, s * 0.15), '#16304f']);
    for (const [g, c] of head) parts.push([g.translate(-0.44, 1.47, 0), c]);
    const limb = (c, l) => paint([[new THREE.CapsuleGeometry(0.11, l, 1, 5).translate(0, -l / 2, 0), c], [gem(0.13, 0).scale(1.3, 0.8, 1).translate(0.04, -l - 0.1, 0), skin]]), man = new THREE.Group(), mat = this.v.mat; man.add(new THREE.Mesh(paint(parts), mat));
    const put = (g, x, y, z) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); man.add(m); return m; }, leg = limb(suit, 0.42), arm = limb(suit, 0.32);
    man.userData = { legs: [put(leg, 0, 0.6, 0.15), put(leg, 0, 0.6, -0.15)], arms: [put(arm, 0, 1.2, 0.36), put(arm, 0, 1.2, -0.36)], face: -1.2, step: 0, x: null }; man.scale.setScalar(0.84); this.room.add(man); return man;
  }
  /** Where number `i` of `n` sits, in the sea. */
  static seat(i, n) { return [BX + 0.35 + (i - (n - 1) / 2) * Math.min(1.15, 5.4 / n), BY + FLOOR + 1]; }
  walk(m, s, i, dt, t) {
    const u = m.userData, wheel = s.st === 'sub', x = wheel ? 3.45 : s.x - BX, v = u.x === null ? 0 : (x - u.x) / Math.max(dt, 0.001), go = Math.min(1, Math.abs(v) / 2); u.x = x; u.step += dt * 11 * go;
    const face = wheel ? -0.35 : go > 0.15 ? (v > 0 ? -0.3 : -Math.PI + 0.3) : -1.25 + Math.sin(t * 0.6 + i * 2) * 0.35; u.face = THREE.MathUtils.damp(u.face, face, 10, dt);
    m.position.set(x, FLOOR + Math.abs(Math.sin(u.step)) * 0.05, 0.15 + (i % 3) * 0.16); m.rotation.y = u.face;
    u.legs.forEach((l, k) => { l.rotation.z = Math.sin(u.step + k * Math.PI) * 0.75 * go; }); u.arms.forEach((a, k) => { a.rotation.z = wheel ? 1.35 + Math.sin(t * 1.4 + k * 2) * 0.2 : Math.sin(u.step + (1 - k) * Math.PI) * 0.6 * go; a.rotation.x = wheel ? 0 : (k ? 1 : -1) * 0.12; });
  }
  /** `crew`: who sits inside, who has `st: 'in'` walks about at its own `x`, and `sub` stands at the wheel. `open`: can we look in, `air`: 0 to 1, `down`: are we sinking to the next layer. Gives back whether there is something to see. */
  draw({ crew, open, air, down }, dt, t) {
    this.open = THREE.MathUtils.damp(this.open, open ? 1 : 0, 6, dt); const seen = this.open > 0.02; this.room.visible = seen; this.face.visible = this.open < 0.98; this.faceM.opacity = 1 - this.open; this.faceM.depthWrite = !seen; this.prop.rotation.x += dt * (down ? 16 : 1.5);
    for (const [id, o] of this.crew) { const s = crew.find((d) => d.id === id); if (!s || o.key !== `${looksOf(s)}|${down}`) { this.room.remove(o.m); o.m.traverse((m) => m.geometry?.dispose()); this.crew.delete(id); } }
    if (!seen) return false;
    crew.forEach((s, i) => {
      if (!this.crew.has(s.id)) this.crew.set(s.id, { key: `${looksOf(s)}|${down}`, m: down ? this.sitter(s) : this.walker(s) });
      if (!down) return this.walk(this.crew.get(s.id).m, s, i, dt, t);
      const { m } = this.crew.get(s.id), [x, y] = Cabin.seat(i, crew.length), hop = down ? Math.abs(Math.sin(t * 5 + i * 0.9)) * 0.09 : 0; m.position.set(x - BX, y - BY + hop, -0.3); m.rotation.set(0, -0.75 + Math.sin(t * 0.7 + i * 1.7) * 0.25, Math.sin(t * 1.3 + i) * 0.04);
    });
    this.gauge.scale.y = Math.max(0.01, Math.min(1, air) * 1.95); this.wheel.rotation.z = Math.sin(t * (down ? 2.2 : 0.4)) * (down ? 1.2 : 0.3); return true;
  }
}
