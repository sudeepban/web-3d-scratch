// Draws the sea from the side, like an aquarium. The rock is one carved sheet: it comes towards us where there is
// stone and falls away where there is water, so its edge is exactly where the swimming rules say it is.
// The style is low poly: big flat facets on everything, no smooth shading and few corners.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA, HOLE, GLOWS, BUBBLERS, JELLIES, EELS, jellyAt, map, room, stone as solid, dug, plain, currentAt, ships, deckAt, space, cliff, hull, floorAt, roofAt, inCave } from '../shared/sea.js';
import { COLORS } from '../../src/palette.js';
import { gem, paint } from './shapes.js';
import { Cabin } from './cabin.js';
import { SKINS, looksOf } from '../shared/looks.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp;
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const C = (c) => new THREE.Color(c), TMP = new THREE.Color();
const wob = (x, y) => Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 1.7 - x * 0.9); // the same bumps every time
const FLAT = { vertexColors: true, flatShading: true };
/** The sand behind the sea, where nobody can swim: it rises a little far away. */
const backFloor = (x, z) => floorAt(x) - 0.3 + Math.max(0, -14 - z) * 0.1 + wob(x * 0.3, z * 0.3) * 1.2 * clamp((-14 - z) / 6, 0, 1);
const STAR_G = (() => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 5 + Math.PI / 2) * (i % 2 ? 0.11 : 0.26), Math.sin((i * Math.PI) / 5 + Math.PI / 2) * (i % 2 ? 0.11 : 0.26)))), { depth: 0.04, bevelEnabled: false }); g.center(); return g; })();
const STAR = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.4 : 1), Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.4 : 1))));
const FOG = 36; // how far back you see things, before they are only water
const DARK = C('#101a3f'), NIGHT = C('#01030c'), CORALS = ['#ff7fa8', '#ff9d5c', '#ffd35c', '#c58bff', '#ff6a6a'];
/** How each kind of layer looks. top and deep: the water; stone: two colours; moss: what grows on it; glow: the crystals; kelp and coral: how much grows there. */
const LOOK = {
  reef: { top: '#48c9ee', deep: '#0f3f7d', sand: '#ffe2a6', stone: ['#8f83d6', '#5f74c4'], moss: '#6fd0a0', inner: '#6a5cb0', glow: '#62ffd8', kelp: 0.5, tall: 7, coral: 34, fish: ['#ffb02e', '#ff7fa8', '#8ff0ff', '#c9ff7a', '#ffd35c', '#c58bff', '#8ff0ff'] },
  kelp: { top: '#5fd3b4', deep: '#0f5a58', sand: '#dccf8e', stone: ['#7f9c8a', '#54796f'], moss: '#a3d468', inner: '#4b6f6a', glow: '#d8ff62', kelp: 1.9, tall: 21, coral: 14, fish: ['#ffb02e', '#e7ff8a', '#ffd35c', '#9be86a', '#ffd35c', '#ffa45c', '#e7ff8a'] },
  wreck: { top: '#58b6cc', deep: '#123f5f', sand: '#dccba0', stone: ['#7f8f96', '#5d6d78'], moss: '#5f9a80', inner: '#5f4230', glow: '#ffc76a', kelp: 0.5, tall: 6, coral: 18, fish: ['#c9d6e6', '#ffb02e', '#c9d6e6', '#ff9d5c', '#8ff0ff', '#c9d6e6', '#ffd35c'] },
  vents: { top: '#7f86a8', deep: '#43203a', sand: '#8d6b62', stone: ['#6b5566', '#473b50'], moss: '#c4603e', inner: '#4a3346', glow: '#ff8a4a', kelp: 0.12, tall: 4, coral: 10, fish: ['#ff8a4a', '#ffd35c', '#ff6a6a', '#ffb02e', '#ff8a4a', '#ffd35c', '#ff6a6a'] },
  crystal: { top: '#6a7de0', deep: '#241a66', sand: '#b7a4e0', stone: ['#6f5fc0', '#4a4698'], moss: '#b48aec', inner: '#4b3f94', glow: '#ff8fe6', kelp: 0, tall: 0, coral: 22, fish: ['#ff8fe6', '#8ff0ff', '#c58bff', '#ffffff', '#8ff0ff', '#ff8fe6', '#c58bff'] },
  open: { top: '#3fb3e6', deep: '#082a6e', sand: '#d6c596', stone: ['#7f90aa', '#5c6c88'], moss: '#7fb8a8', inner: '#4d5a74', glow: '#8ff0ff', kelp: 0.12, tall: 5, coral: 5, fish: ['#c9e8ff', '#8ff0ff', '#ffffff', '#c9e8ff', '#8ff0ff', '#ffffff', '#c9e8ff'] },
  dark: { top: '#2f5f96', deep: '#0a1a44', sand: '#7f8cae', stone: ['#51609a', '#384679'], moss: '#4a8fa0', inner: '#33406e', glow: '#6fd0ff', kelp: 0.3, tall: 6, coral: 12, fish: ['#6fd0ff', '#b8f4ff', '#6fd0ff', '#b8f4ff', '#6fd0ff', '#b8f4ff', '#6fd0ff'] },
  den: { top: '#3a4a86', deep: '#0c1038', sand: '#7c78a0', stone: ['#59548c', '#3a3a6c'], moss: '#6a5f9c', inner: '#37335f', glow: '#8fb4ff', kelp: 0.15, tall: 5, coral: 8, fish: ['#8fb4ff', '#c9d6ff', '#8fb4ff', '#c9d6ff', '#8fb4ff', '#c9d6ff', '#8fb4ff'] },
};

export class SeaView {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#48c9ee', 24, 66);
    this.cam = new THREE.PerspectiveCamera(40, 1, 1, 160); this.at = { x: SEA.sub.x + 9, y: SEA.sub.y };
    this.sky = new THREE.HemisphereLight('#e6fbff', '#4a5fb0', 2.6); this.sun = new THREE.DirectionalLight('#fff3d6', 1.7); this.sun.position.set(-5, 12, 9);
    this.lamp = new THREE.PointLight('#fff0c4', 0, 17, 1.2); this.scene.add(this.sky, this.sun, this.lamp);
    this.mat = new THREE.MeshLambertMaterial(FLAT); this.starM = new THREE.MeshBasicMaterial({ color: '#ffe25c', fog: false }); this.hidden = 1; this.divers = new Map(); this.drones = []; this.light = this.lit = 1;
    this.sway = { value: 0 }; this.glowM = new THREE.MeshLambertMaterial({ flatShading: true });
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ffffff', 0, 13, 1.5); l.userData.k = -1; this.scene.add(l); return l; }); // always at the crystals nearest to the picture
    this.pals = [0, 1].map(() => { const l = new THREE.PointLight('#fff0c4', 0, 15, 1.2); this.scene.add(l); return l; }); // the lamps of the friends next to us
    this.water(); this.snowfall(); this.cabin = new Cabin(this); this.boat = this.cabin.boat; this.thrusters(); this.pearls(); this.bubbles(); this.streams(); this.whale(); this.things(); this.monsters(); this.build();
    addEventListener('resize', () => this.size()); this.size();
  }
  size() {
    const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.halfH = Math.max(7.4, 5.6 / this.cam.aspect); this.halfW = this.halfH * this.cam.aspect; // a phone held upright sees further up and down
    this.cam.position.z = this.halfH / Math.tan(THREE.MathUtils.degToRad(20)); this.cam.updateProjectionMatrix();
    this.scene.fog.near = this.cam.position.z + 2; this.scene.fog.far = this.cam.position.z + FOG;
  }

  /** Draws the sea of this layer, instead of the one before. */
  /** Three thrusters under the submarine: each pearl you bring gives one of them power. */
  thrusters() {
    const { half, r } = SEA.sub; this.jets = [];
    for (let i = 0; i < 3; i++) {
      const x = -half + 0.6 + i * half * 0.85, g = new THREE.Group(); g.position.set(x, -r + 0.05, 0.95); this.boat.add(g);
      g.add(new THREE.Mesh(paint([[new THREE.CylinderGeometry(0.3, 0.3, 0.9, 7).rotateZ(Math.PI / 2), '#e0a03c'], [new THREE.CylinderGeometry(0.12, 0.12, 0.5, 5).translate(0, 0.3, 0), '#9aa7b8']]), this.mat));
      const m = new THREE.MeshBasicMaterial({ color: '#33414f', fog: false }), glow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 7).rotateZ(Math.PI / 2).translate(-0.62, 0, 0), m); g.add(glow); this.jets.push({ g, m, on: 0 });
    }
  }
  /** The hole in the floor to the next layer: dark inside, stones round its edge, and a current of bubbles blowing out. */
  hole() {
    if (!HOLE) return; const { x, y } = HOLE, cols = this.look.stone;
    const T = 0.55, cz = 0.4, cy = y - 0.1, V = [Math.sin(T), -Math.cos(T)]; // the mouth leans a little towards you, so you see into it
    this.mouth = new THREE.Mesh(new THREE.CircleGeometry(1, 22).scale(6.2, 2.7, 1).rotateX(-Math.PI / 2 + T).translate(x, cy, cz), new THREE.MeshBasicMaterial({ color: '#02060e', transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })); this.mouth.renderOrder = 6; this.world.add(this.mouth);
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(6, 5, 16, 14, 1, true).translate(x, y - 7.5, -1.2), new THREE.MeshBasicMaterial({ color: '#03080f', side: THREE.BackSide })); this.world.add(pit);
    const rim = [];
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, s = 0.75 + ((i * 7) % 5) * 0.16, v = Math.sin(a) * 3.3; rim.push([gem(s).scale(1.3, 0.7, 1).rotateY(i).translate(x + Math.cos(a) * 6.9, cy + v * V[0] + 0.15, cz + v * V[1]), cols[i % 2]]); }
    this.rim = new THREE.Mesh(paint(rim), Object.assign(this.mat.clone(), { transparent: true })); this.rim.renderOrder = 6; this.world.add(this.rim);
  }
  build() {
    if (this.world) { this.scene.remove(this.world); this.world.traverse((o) => { o.geometry?.dispose(); if (o.material && o.material !== this.mat && o.material !== this.glowM) o.material.dispose(); o.dispose?.(); }); }
    this.world = new THREE.Group(); this.scene.add(this.world); const k = (this.look = LOOK[map.kind]);
    this.TOP = C(k.top); this.DEEP = C(k.deep); this.back.material.uniforms.a.value = this.TOP; this.back.material.uniforms.b.value = this.DEEP;
    this.glowM.color.set(k.glow); this.glowM.emissive.set(k.glow).multiplyScalar(0.75); for (const l of this.lights) { l.color.set(k.glow); l.userData.k = -1; l.intensity = 0; }
    this.rock(); this.plants(); this.backdrop(); this.hole(); this.fish(); this.jelly.count = JELLIES.length; this.jelly.material.emissive.set(k.glow);
  }

  rock() {
    const fleet = ships(), even = fleet.length ? 0.12 : 1, st = fleet.length ? 0.8 : 0.9, x0 = -24, // a ship is straight, a rock is not
       y0 = -(SEA.h + 18), nx = Math.ceil((SEA.w + 48) / st), ny = Math.ceil((SEA.h + 21) / st), shake = (k) => { const v = Math.sin(k * 127.1) * 43758.5453; return (v - Math.floor(v) - 0.5) * st * 0.62 * even; };
    const k = this.look, sand = C(k.sand), stone = C(k.stone[0]), stone2 = C(k.stone[1]), moss = C(k.moss), inner = C(k.inner), c = new THREE.Color();
    const color = (x, y, d) => {
      const w = wob(x, y); c.copy(stone).lerp(stone2, 0.5 + 0.5 * Math.sin(x * 0.4 + y * 0.9 + w));
      if (cliff(x, y) > -0.5 && y < floorAt(x) + 0.7 && x > 1 && x < SEA.w - 1) return c.copy(sand).lerp(stone, clamp((floorAt(x) - y - 1) / 6, 0, 0.7));
      if (d > -1.2 && y < -3 && room(x, y + 1.6) > 0) c.lerp(moss, clamp(1.3 + d, 0, 0.85));
      return c;
    };
    const face = { p: [], c: [] }, side = { p: [], c: [] }, wall = { p: [], c: [] }, lid = { p: [], c: [] }, plug = { p: [], c: [] };
    const put = (o, x, y, z, col) => { o.p.push(x, y, z); col.toArray(o.c, o.c.length); };
    const front = ([x, y, d]) => Math.min(fleet.length ? 2.3 : 6.5, Math.sqrt(Math.max(0, -d)) * 1.7 + Math.max(0, -d - 1.5) * 0.6) + shake(x * 3 + y) * Math.min(1, Math.max(0, -d)); // the rock does not stop where you swim: deep in, it comes out towards you
    const clip = (q, f) => { // the part of a square where f is below 0, and where its edge is cut
      const poly = [], cut = [];
      for (let k = 0; k < q.length; k++) {
        const u = q[k], v = q[(k + 1) % q.length], fu = f(u), fv = f(v);
        if (fu <= 0) poly.push(u);
        if (fu <= 0 !== fv <= 0) { const t = fu / (fu - fv), e = u.map((n, i) => n + (v[i] - n) * t); e.out = fu <= 0; poly.push(e); cut.push(e); }
      }
      return [poly, cut];
    };
    const BACK = 6, back = (v) => -Math.min(BACK, Math.sqrt(Math.max(0, -v[2])) * 2.6); // the back of the rock: round at its edge, flat further in, like a pillow
    const fan = (poly, each) => { for (let k = 1; k + 1 < poly.length; k++) [poly[0], poly[k], poly[k + 1]].forEach(each); };
    const at = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * st + shake(i + j * 311), y = y0 + j * st + shake(i * 7.3 + j * 91 + 5); at.push([x, y, dug(x, y), cliff(x, y), plain(x, y)]); } // the stones by the hole are drawn in hole()
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, q = [at[a], at[a + 1], at[a + nx + 2], at[a + nx + 1]];
      const [poly] = clip(q, (v) => v[2]);
      const shaft = HOLE && Math.abs(q[0][0] - HOLE.x) < 9 && q[0][1] < HOLE.y + 2; // by the hole the rock comes out as if it was not there, so the two meet
      fan(poly, (v) => put(face, v[0], v[1], front(shaft ? [v[0], v[1], v[4]] : v), color(...v)));
      if (shaft) { const [p0] = clip(q, (v) => v[4]), [hid] = clip(p0, (v) => -v[2]); fan(hid, (v) => put(plug, v[0], v[1], front([v[0], v[1], v[4]]) - 2.6 * clamp((6 - Math.abs(v[0] - HOLE.x)) / 1.5, 0, 1) * clamp((v[4] + 3.2) / 2, 0, 1), color(v[0], v[1], v[4]))); } // the rock in front of the hole, so you look down into it
      if (!q.every((v) => v[2] < -5.6)) fan(poly, (v) => { const z = back(v); put(side, v[0], v[1], z, color(v[0], v[1], 0).multiplyScalar(1 - (0.25 * -z) / BACK)); }); // so a rock is solid, seen from any side
      if (q.some((v) => v[3] < -1.2 && v[2] > -0.9)) { // the wall at the back of a cave: where the cave opens it goes on backwards, like the side of a rock
        const z = (v) => -3.4 + shake(v[0] + v[1] * 5) * 1.6, col = (v) => c.copy(inner).lerp(stone2, 0.35 + 0.3 * wob(v[1], v[0])), [poly, cut] = clip(q, (v) => v[3] + 1.2);
        fan(poly, (v) => put(wall, v[0], v[1], z(v), col(v)));
        if (cut.length === 2) for (const [v, far] of [[cut[0], 0], [cut[0], 1], [cut[1], 0], [cut[1], 0], [cut[0], 1], [cut[1], 1]]) put(wall, v[0] + (far ? shake(v[1]) : 0), v[1], far ? -7 : z(v), color(v[0], v[1], -2));
      }
      if (q.some((v) => v[2] > -1.4 && v[4] > -1.4)) { // the rock in front of a cave (not over the way down to the hole) is as thick as a real one, and round at its edge
        const z = (v) => 2.45 - 0.75 * clamp(1 - (-2.2 - v[3]) / 1.4, 0, 1) + shake(v[0] * 2 + v[1]) * 0.8, [poly, cut] = clip(q, (v) => v[3] + 2.2);
        fan(poly, (v) => put(lid, v[0], v[1], z(v), color(v[0], v[1], -2)));
        if (cut.length === 2) { // towards us it leans over the way in, so there is a lip of stone
          const back = (v) => { const e = 0.05, nx = cliff(v[0] + e, v[1]) - cliff(v[0] - e, v[1]), ny = cliff(v[0], v[1] + e) - cliff(v[0], v[1] - e), n = Math.hypot(nx, ny) || 1; return [v[0] + (nx / n) * 0.55, v[1] + (ny / n) * 0.55]; };
          const row = (v) => [[v[0], v[1], z(v)], [...back(v), 1.1], [v[0], v[1], 0.6]], A = row(cut[0]), B = row(cut[1]);
          for (let k = 0; k < 2; k++) for (const w of [A[k], A[k + 1], B[k], B[k], A[k + 1], B[k + 1]]) put(lid, ...w, color(cut[0][0], cut[0][1], k ? -2.4 : -2));
        }
      }
    }
    const board = [C('#9a6a42'), C('#875a36'), C('#a87850'), C('#7a5030')], green = C('#5c7a55');
    const planks = (o, shade, deck) => { for (let i = 0; i < o.p.length; i += 9) { // boards: each a little different
      const x = (o.p[i] + o.p[i + 3] + o.p[i + 6]) / 3, y = (o.p[i + 1] + o.p[i + 4] + o.p[i + 7]) / 3, z = (o.p[i + 2] + o.p[i + 5] + o.p[i + 8]) / 3; if (!fleet.length || cliff(x, y) > 0.35 || y < floorAt(x) + 0.4) continue;
      const row = deck ? Math.floor(z / 1.3) : Math.floor((y - y0) / st + 0.02), n = Math.abs(row * 7 + Math.floor((x + row * 3.7) / 5.5) * 3) % 4; c.copy(board[n]).multiplyScalar(shade); if (!deck && shade > 0.7 && y < floorAt(x) + 3.5) c.lerp(green, 0.45); for (let k = 0; k < 9; k += 3) c.toArray(o.c, i + k);
    } }; planks(face, 1); planks(lid, 1); planks(wall, 0.55); planks(side, 0.9, true);
    const mesh = (o, extra) => { for (let i = 0; i < o.c.length; i += 9) for (let k = 0; k < 3; k++) o.c[i + k] = o.c[i + k + 3] = o.c[i + k + 6] = (o.c[i + k] + o.c[i + k + 3] + o.c[i + k + 6]) / 3; /* one colour for each facet */ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ ...FLAT, side: THREE.DoubleSide, ...extra })); this.world.add(m); return m; };
    mesh(face); mesh(side); mesh(wall);
    this.front = mesh(lid, { transparent: true }); this.front.renderOrder = 5; // solid from outside; it fades away when you swim in
    this.plug = plug.p.length ? mesh(plug, { transparent: true }) : null; if (this.plug) this.plug.renderOrder = 5;
    for (const s of fleet) this.ship(s);

    const g = new THREE.PlaneGeometry(250, 57, 68, 12).rotateX(-Math.PI / 2).translate(SEA.w / 2, 0, -31), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, backFloor(p.getX(i), p.getZ(i)) - (p.getZ(i) > -4 ? 1.8 : 0)); // its front edge tucks in under the rock, so there is no gap to see through
    g.computeVertexNormals(); this.world.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: C(k.sand).multiplyScalar(0.88), flatShading: true })));
    if (map.roof) { const r = new THREE.PlaneGeometry(250, 57, 68, 12).rotateX(Math.PI / 2).translate(SEA.w / 2, 0, -31), q = r.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, roofAt(q.getX(i)) + 0.4 + (q.getZ(i) > -4 ? 1.8 : 0) + wob(q.getX(i) * 0.4, q.getZ(i) * 0.3) * 1.8 * clamp((-14 - q.getZ(i)) / 6, 0, 1)); r.computeVertexNormals(); this.world.add(new THREE.Mesh(r, new THREE.MeshLambertMaterial({ color: C(k.stone[1]), flatShading: true }))); }
  }

  /** All that makes a wreck look like a ship: railings, masts with torn sails, portholes, an anchor. */
  ship(s) {
    const { cx, y, w, h, side, decks } = s, dark = '#5b3a22', wood = '#8a5c38', light = '#b98a58', brass = '#e0a03c', cloth = '#e9dfc6', iron = '#4a5566', still = [], hullside = [];
    const rod = (ax, ay, bx, by, r, z = 0, r2 = r) => new THREE.CylinderGeometry(r2, r, Math.hypot(bx - ax, by - ay), 6).rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2).translate((ax + bx) / 2, (ay + by) / 2, z);
    const box = (bw, bh, bd, x, yy, z) => new THREE.BoxGeometry(bw, bh, bd).translate(x, yy, z), X = (u) => cx + side * u, whole = (x, yy) => solid(x, yy) < -0.05;
    // the railing, with gaps where the way in is
    const from = -w * 0.6, to = w + 4; for (let u = from, last = null; u <= to; u += 1.5) { const x = X(u), top = deckAt(s, x); if (!whole(x, top - 0.5)) { last = null; continue; } still.push([box(0.2, 1.3, 0.2, x, top + 0.6, 1.7), light]); if (last) still.push([rod(last[0], last[1] + 1.25, x, top + 1.25, 0.13, 1.7), wood], [rod(last[0], last[1] + 0.7, x, top + 0.7, 0.07, 1.7), wood]); last = [x, top]; }
    // the cabin on the stern: a roof, windows and a lantern
    const sx = X(-w * 0.82), st = deckAt(s, sx) + 3.2; still.push([box(w * 0.44, 0.35, 4.4, sx, st + 0.1, 0.2), dark], [rod(X(-w), st, X(-w), st + 1.5, 0.1), iron], [gem(0.36, 0).translate(X(-w), st + 1.8, 0), '#ffd27a']);
    for (const k of [-0.1, 0.02]) still.push([box(1.3, 1.1, 0.2, X(-w * (0.82 + k)), st - 1.9, 2.3), brass], [box(1, 0.8, 0.24, X(-w * (0.82 + k)), st - 1.9, 2.32), '#2b4a63']);
    // the bow: a long pole in front, a golden figure below it
    const bx = X(w + 4.4), by = deckAt(s, bx); still.push([rod(X(w + 1), by + 0.1, X(w + 11), by + 3.6, 0.34, 0.3, 0.16), wood], [gem(0.55, 1).scale(0.9, 1.3, 0.9).translate(X(w + 5.5), by - 1.1, 0.4), brass], [gem(0.34, 1).translate(X(w + 5.8), by - 0.1, 0.4), '#f2c46a']);
    still.push([box(1.6, 5.5, 0.5, X(-w - 1), y + 3.6, 0.5), dark]); // the rudder
    s.masts.forEach(([[ax, ay, tx, ty], [lx, ly, rx, ry]], i) => {
      still.push([rod(ax, ay, tx, ty, 0.52, 0, 0.3), wood], [rod(lx, ly, rx, ry, 0.26), dark], [new THREE.CylinderGeometry(0.95, 0.7, 0.8, 8).translate(ax + (tx - ax) * 0.8, ay + (ty - ay) * 0.8 + (ly > ay + (ty - ay) * 0.7 ? 1.7 : 0), 0), light], [gem(0.36, 0).translate(tx, ty + 0.2, 0), brass]);
      const len = rx - lx, drop = Math.min(7, Math.max(2, ly - ay - 2.2)), cut = [0.75, 1, 0.55, 0.9, 0.35, 0.7, 0.5], shape = new THREE.Shape([new THREE.Vector2(0.3, 0), ...cut.map((k, j) => new THREE.Vector2(0.3 + (j / 6) * (len - 0.6), -drop * (i ? cut[6 - j] : k))), new THREE.Vector2(len - 0.3, 0)]); // a torn sail
      const hole = new THREE.Path(); hole.absarc(len * 0.36, -drop * 0.25, Math.min(0.5, drop * 0.1), 0, Math.PI * 2); shape.holes.push(hole); still.push([new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false, curveSegments: 3 }).rotateZ(Math.atan2(ry - ly, len)).translate(lx, ly, -0.75), cloth]);
      const stay = i ? X(w + 8) : X(-w * 0.62), sy = i ? by + 2.4 : deckAt(s, stay); still.push([rod(tx, ty - 0.4, stay, sy, 0.05, 0.2), '#cdbb8f']); if (i) still.push([box(2.3, 1.5, 0.07, tx - side * 1.3, ty - 0.9, 0.05), '#1d1a26'], [gem(0.36, 0).translate(tx - side * 1.3, ty - 0.8, 0.12), '#ffffff'], [box(0.4, 0.22, 0.1, tx - side * 1.3, ty - 1.2, 0.16), '#ffffff']);
    });
    // on the side of the hull: this fades away together with it when you swim in
    for (let d = 0; d < decks; d++) { const yy = y + 3.4 + d * 6; for (let u = -w + 4.5; u < w - 2; u += 4.4) if (cliff(X(u), yy) < -2.4) hullside.push([new THREE.TorusGeometry(0.72, 0.17, 5, 10).translate(X(u), yy, 2.62), brass], [new THREE.CircleGeometry(0.66, 10).translate(X(u), yy, 2.66), '#1f3f58'], [new THREE.CircleGeometry(0.2, 5).translate(X(u) - 0.22, yy + 0.22, 2.7), '#7fc4e0']); }
    for (let d = 0; d <= decks; d++) { const yy = y + 0.9 + d * 6 - (d === decks ? 0.5 : 0); if (d) hullside.push([box(2 * w - 1.5 + d * 1.2, 0.42, 0.5, cx + side * d * 0.6, yy, 2.5), dark]); }
    const px = X(w - 1.2), py = deckAt(s, px) - 4.6; hullside.push([rod(px, py + 3, px, py - 0.6, 0.15, 2.95), iron], [new THREE.TorusGeometry(0.95, 0.16, 4, 8, Math.PI).rotateZ(Math.PI).translate(px, py + 0.3, 2.95), iron], [new THREE.TorusGeometry(0.3, 0.1, 4, 7).translate(px, py + 3.2, 2.95), iron], [box(1.3, 0.2, 0.2, px, py + 2.4, 2.95), iron]);
    this.world.add(new THREE.Mesh(paint(still), this.mat)); const m = new THREE.Mesh(paint(hullside), this.front.material); m.renderOrder = 6; this.front.add(m);
  }

  /** Sea snow: little white specks that slowly sink, the deeper the more you see of them. */
  snowfall() {
    const n = 420, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([Math.random() * 60, Math.random() * 36, -12 + Math.random() * 20], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#e8f4ff', size: 0.13, transparent: true, opacity: 0, depthWrite: false })); this.snow.frustumCulled = false; this.snowY = 0; this.scene.add(this.snow);
  }

  water() {
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(500, 190), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { lit: { value: 1 }, a: { value: C('#48c9ee') }, b: { value: C('#0f3f7d') }, dark: { value: 0 } },
      vertexShader: 'varying float y; void main(){ vec4 w = modelMatrix*vec4(position,1.); y = w.y; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 a,b; uniform float dark,lit; varying float y; void main(){ float t = clamp((y+60.)/64.,0.,1.); gl_FragColor = vec4(mix(mix(vec3(.001,.003,.012), mix(b,a,t*lit), lit*lit*.85+lit*.15), vec3(.004,.01,.05), dark), 1.);\n#include <colorspace_fragment>\n}' }));
    this.back.position.set(SEA.w / 2, -20, -50); this.back.renderOrder = -1; this.scene.add(this.back);
    // the surface, seen from below, with light falling through it
    this.waves = new THREE.Mesh(new THREE.PlaneGeometry(250, 92, 92, 30).rotateX(Math.PI / 2).translate(SEA.w / 2, 0.15, -10), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, lit: { value: 1 } }, // facets of the waves, and the sun glinting through them
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'uniform float t,lit; varying vec3 w; void main(){ vec3 n = normalize(cross(dFdx(w), dFdy(w))); float f = abs(dot(n, normalize(vec3(.45,1.,.3)))); float g = sin(w.x*.55+w.z*.2+t*1.3)*sin(w.z*.8-w.x*.15-t*.9); float glint = smoothstep(.55,.95,g); vec3 c = cameraPosition.y > w.y ? mix(vec3(.1,.45,.72), vec3(.3,.72,.9), pow(f,4.)*.7) + vec3(.9,1.,.95)*glint*.12 : mix(vec3(.2,.62,.82), vec3(.62,.92,1.), pow(f,6.)*.75) + vec3(.9,1.,.95)*glint*.38; /* from above it is the blue sea */ gl_FragColor = vec4(c*lit, .93);\n#include <colorspace_fragment>\n}' })); this.scene.add(this.waves);
    const ray = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute float k; uniform float t; varying vec2 u; varying float a; void main(){ u = uv; a = .10+.08*sin(t*.5+k*2.3); vec3 p = position; p.x += sin(t*.16+k)*1.6*(1.-uv.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: 'varying vec2 u; varying float a; void main(){ float e = smoothstep(0.,.5,u.x)*smoothstep(1.,.5,u.x); gl_FragColor = vec4(.85,1.,.95,a*e*u.y*u.y); }' });
    this.rays = new THREE.Mesh(mergeGeometries(Array.from({ length: 17 }, (_, i) => { const g = new THREE.PlaneGeometry(3.5 + (i * 7 % 5), 26).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, -0.35, 0, 0, 0)); g.translate(i * 8.6 - 2, -13, -5 - (i * 5 % 9)); g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(4).fill(i), 1)); return g; })), ray); this.rays.renderOrder = 4; this.scene.add(this.rays);
  }

  plants() {
    const look = this.look, deco = []; // places on the sea floor where something can grow
    for (let x = 3; x < SEA.w - 3; x += 0.55) if (space(x, floorAt(x) + 1.1) > 0.45 && !(HOLE && Math.abs(x - HOLE.x) < 8.5)) deco.push(x); // nothing grows in the hole
    const some = (n) => Array.from({ length: deco.length ? n : 0 }, (_, i) => deco[Math.floor(((i + 0.5) / n) * deco.length)] + Math.sin(i * 5.1) * 0.25);
    if (look.kelp) { // kelp that sways
      const leaf = new THREE.PlaneGeometry(0.6, 1, 1, 8).translate(0, 0.5, 0), kelp = new THREE.MeshLambertMaterial({ color: map.kind === 'kelp' ? '#5cb552' : '#4fbf6a', flatShading: true, side: THREE.DoubleSide });
      kelp.onBeforeCompile = (s) => { s.uniforms.sway = this.sway; s.vertexShader = 'uniform float sway;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat o = instanceMatrix[3].x*3.; transformed.x += sin(sway*1.3+o+position.y*5.)*.55*position.y + sin(position.y*22.+o)*.16; transformed.x *= 1.1-position.y*.55;'); };
      const spots = some(Math.round(120 * look.kelp)).map((x, i) => [x, map.kind === 'kelp' && i % 9 === 0 ? 1.6 : -0.8 - ((i * 7) % 5) * 1.5, look.tall * (0.4 + (((i * 13) % 7) / 7) * 0.75)]).filter(([x], i) => map.kind === 'kelp' || Math.sin(x * 0.55 + i * 0.01) > -0.25);
      const far = Array.from({ length: Math.round(46 * look.kelp) }, (_, i) => { const r = (k) => { const v = Math.sin(i * 91.7 + k * 13.1 + map.seed) * 43758.5453; return v - Math.floor(v); }, z = -8 - r(1) * 18; return [-12 + r(2) * (SEA.w + 24), z, look.tall * (0.7 + r(3) * 0.7) + 3]; }); // and far away, behind the sea where you swim
      const m = new THREE.InstancedMesh(leaf, kelp, spots.length + far.length); m.frustumCulled = false; let n = 0;
      for (const [x, z, h] of spots) { let up = 1; const y = floorAt(x); while (up < h && room(x, y + up + 1) > 0.2) up += 1; if (z > 0 || up >= 2) m.setMatrixAt(n++, M4.compose(P.set(x, y - 0.4, z), Q.identity(), S.set(look.tall > 12 ? 1.5 : 1, Math.min(h, up), 1))); }
      for (const [x, z, h] of far) m.setMatrixAt(n++, M4.compose(P.set(x, backFloor(x, z) - 0.5, z), Q.identity(), S.set(look.tall > 12 ? 1.9 : 1.3, h, 1)));
      m.count = n; this.world.add(m);
    }
    const bits = []; // corals on the sand
    some(look.coral).forEach((x, i) => {
      const z = -1 - (i * 3 % 4) * 1.1, sink = -((z / 2.6) ** 2); if (solid(x, floorAt(x) + 1.2) < 0.3) return; // not inside a rock on the sand
      let lo = floorAt(x) - 5, hi = floorAt(x) + 1.2; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (solid(x, m) > sink) hi = m; else lo = m; } // the top of the sand at this depth: further back the rock is round and lower
      const y = lo - 0.2, color = map.kind === 'reef' ? CORALS[i % 5] : i % 3 ? look.moss : look.glow;
      for (let j = 0; j < 4; j++) bits.push([i % 3 ? new THREE.CylinderGeometry(0.1, 0.17, 0.9 + (j * 5 % 3) * 0.3, 5).rotateZ((j - 1.5) * 0.45).translate(x + (j - 1.5) * 0.34, y + 0.4, z) : gem(0.34 + j * 0.07, 0).translate(x + (j - 1.5) * 0.4, y + 0.1, z + (j % 2) * 0.4), color]);
    });
    this.growth(bits);
    // vents for the springs, with hot stone around them
    for (const b of BUBBLERS) bits.push([new THREE.CylinderGeometry(0.75, 2.3, 2, 8).translate(b.x, b.y + 0.45, -1.2), '#6f4d58'], [new THREE.CylinderGeometry(0.66, 0.66, 0.1, 8).translate(b.x, b.y + 1.43, -1.2), '#ff9a3c'], [new THREE.CylinderGeometry(0.82, 0.95, 0.3, 8, 1, true).translate(b.x, b.y + 1.4, -1.2), '#8a5a5c'], [gem(0.7, 0).translate(b.x + 2.2, b.y + 0.2, -1), '#6a4f60'], [gem(0.5, 0).translate(b.x - 2.1, b.y + 0.2, -0.4), '#8a6672']);
    this.world.add(new THREE.Mesh(paint(bits), this.mat));
    // glowing crystals show the way into the caves
    const glow = [], tall = map.kind === 'crystal'; const put = (x, y, z, s) => { for (let j = 0; j < 3; j++) glow.push((tall ? new THREE.ConeGeometry(0.26 * s, (1 + j * 0.5) * s, 5).rotateZ((1 - j) * 0.4).toNonIndexed() : gem((0.2 + j * 0.06) * s, 0)).translate(x + (j - 1) * 0.42 * s, y + [0.1, 0.5, 0.2][j] * s, z)); };
    this.crystals = []; for (const [x, y0, k] of GLOWS) { let y = y0; while (y > -SEA.h && space(x, y) > 0.2) y -= 0.1; if (this.crystals.some((o) => Math.hypot(o[0] - x, o[1] - y) < 3)) continue; put(x, y, -1.6, k); this.crystals.push([x, y, k]); }
    if (glow.length) this.world.add(new THREE.Mesh(mergeGeometries(glow), this.glowM)); // some layers have none
  }

  pearls() {
    this.pearlM = new THREE.MeshLambertMaterial({ color: '#fff4fb', emissive: '#ff9fd0', emissiveIntensity: 0.55, flatShading: true });
    this.haloM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float t; varying vec2 u; void main(){ float d = max(0., 1.-length(u)); gl_FragColor = vec4(1.,.72,.9,d*d*(.6+.15*sin(t*2.5))); }' });
    this.gemG = gem(0.42); this.haloG = new THREE.PlaneGeometry(4.4, 4.4);
    this.gems = [0, 1, 2].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(this.gemG, this.pearlM), new THREE.Mesh(this.haloG, this.haloM)); g.children[1].position.z = -0.5; g.visible = false; this.scene.add(g); return g; });
    // the Captain's little lamp boat, and the ring where the Captain points
    this.droneG = paint([[gem(0.42), '#ffc933'], [new THREE.CylinderGeometry(0.3, 0.4, 0.3, 6).rotateX(Math.PI / 2).translate(0, 0, 0.4), '#fffbe0'], [new THREE.TorusGeometry(0.48, 0.08, 4, 8), '#ff6a4d']]);
    this.beamL = new THREE.PointLight('#fff3c4', 0, 22, 1.1); this.scene.add(this.beamL);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 8), new THREE.MeshBasicMaterial({ color: '#ffd02e', transparent: true, depthTest: false, side: THREE.DoubleSide })); this.ring.visible = false; this.ring.renderOrder = 8; this.scene.add(this.ring);
  }

  /** What a diver can wear: 0 is nothing. Made around the top of the head, with y up. */
  hat(n) {
    const cyl = (a, b, h, k = 8) => new THREE.CylinderGeometry(a, b, h, k), gold = '#ffc933', P = [];
    if (n === 1) { P.push([cyl(0.3, 0.27, 0.16).translate(0, 0.06, 0), gold]); for (let i = 0; i < 5; i++) { const a = i * 1.257; P.push([new THREE.ConeGeometry(0.09, 0.22, 4).translate(Math.cos(a) * 0.23, 0.24, Math.sin(a) * 0.23), gold], [gem(0.05, 0).translate(Math.cos(a) * 0.24, 0.37, Math.sin(a) * 0.24), '#ff5f7a']); } }
    if (n === 2) P.push([cyl(0.44, 0.44, 0.06).translate(0, 0, 0), '#2a2d45'], [cyl(0.29, 0.26, 0.46).translate(0, 0.25, 0), '#2a2d45'], [cyl(0.285, 0.275, 0.1).translate(0, 0.1, 0), '#e5323f']);
    if (n === 3) P.push([new THREE.ConeGeometry(0.26, 0.6, 7).translate(0, 0.28, 0), '#ff6fb0'], [cyl(0.17, 0.2, 0.07, 7).translate(0, 0.2, 0), '#ffffff'], [gem(0.12, 0).translate(0, 0.6, 0), gold]);
    if (n === 4) for (const s of [-1, 1]) P.push([new THREE.CapsuleGeometry(0.1, 0.42, 1, 6).scale(0.6, 1, 1).rotateX(s * 0.25).translate(-0.02, 0.3, s * 0.17), '#ffffff'], [new THREE.CapsuleGeometry(0.055, 0.34, 1, 5).scale(0.6, 1, 1).rotateX(s * 0.25).translate(0.04, 0.3, s * 0.17), '#ff9bd2']);
    if (n === 5) { for (let i = 0; i < 6; i++) { const a = i * 1.047; P.push([gem(0.15, 0).scale(1, 0.45, 1).translate(Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2), '#ffffff']); } P.push([gem(0.13, 0).translate(0, 0.13, 0), gold]); }
    if (n === 6) { P.push([new THREE.SphereGeometry(0.37, 8, 3, 0, 7, 0, 1.5).translate(0, -0.1, 0), '#aeb9cc'], [new THREE.TorusGeometry(0.36, 0.05, 4, 8).rotateX(Math.PI / 2).translate(0, -0.06, 0), gold]); for (const s of [-1, 1]) P.push([cyl(0.06, 0.11, 0.26, 5).rotateX(s * 1.15).translate(0, 0.04, s * 0.45), '#fff3dc'], [new THREE.ConeGeometry(0.065, 0.28, 5).rotateX(s * 0.25).translate(0, 0.24, s * 0.58), '#fff3dc']); }
    if (n === 7) P.push([new THREE.SphereGeometry(0.36, 8, 3, 0, 3.14, 0, 1.5).translate(0, -0.1, 0), '#e5323f'], [new THREE.SphereGeometry(0.36, 8, 3, 3.14, 3.14, 0, 1.5).translate(0, -0.1, 0), '#3fa7ff'], [cyl(0.03, 0.03, 0.2, 5).translate(0, 0.34, 0), '#e6eef8'], [new THREE.BoxGeometry(0.12, 0.04, 0.8).rotateY(0.5).translate(0, 0.45, 0), gold]);
    if (n === 8) P.push([gem(0.4).scale(0.75, 0.5, 1.15).translate(0, 0.06, 0), '#2a2d45'], [new THREE.CapsuleGeometry(0.05, 0.75, 1, 5).rotateX(Math.PI / 2).translate(0.27, 0.1, 0), '#ffffff'], [gem(0.12, 0).translate(0.3, 0.2, 0), '#ffffff']);
    if (n === 9) P.push([new THREE.ConeGeometry(0.32, 0.62, 4).scale(1, 1, 0.28).rotateZ(0.45).translate(-0.1, 0.22, 0), '#6f86a8']);
    for (const [g] of P) g.rotateZ(0.22).translate(0.4, 0.48, 0);
    return P;
  }
  /** Patterns on the suit: 0 is plain. */
  pattern(n, suit) {
    const ring = (x, c, w = 0.05) => [new THREE.TorusGeometry(0.285, w, 4, 7).rotateY(Math.PI / 2).translate(x, 0, 0), c], light = suit === '#f4f6ff' ? '#3fa7ff' : '#ffffff', P = [];
    if (n === 1) for (const x of [-0.42, -0.22, 0.14]) P.push(ring(x, light));
    if (n === 2) P.push([gem(0.3).scale(1.5, 0.75, 0.9).translate(-0.06, -0.13, 0), light]); // a pale belly
    if (n === 3) for (let i = 0; i < 9; i++) { const a = -0.5 - (i % 3) * 1.1; for (const s of [-1, 1]) P.push([gem(0.065, 0).translate(-0.4 + Math.floor(i / 3) * 0.22 + (i % 2) * 0.06, Math.sin(a) * 0.28, s * Math.abs(Math.cos(a)) * 0.28), light]); }
    if (n === 4) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) P.push([new THREE.ConeGeometry(0.06, 0.2, 3).translate(0, 0.1, 0).rotateZ(i * 1.257).translate(-0.12, -0.02, s * 0.3), suit === '#ffd02e' ? '#ff6a4d' : '#ffd02e']);
    return P;
  }
  /** A picture of a diver on a small canvas. */
  portrait(look, canvas) {
    const W = canvas.width * 2, H = canvas.height * 2, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 30), o = this.diver(look), rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace });
    this.scene.remove(o.man); o.man.rotation.y = -0.62; o.body.rotation.z = 0.12; o.lids.visible = false; scene.add(o.man, new THREE.HemisphereLight('#e6fbff', '#6a7fc0', 2.9)); const sun = new THREE.DirectionalLight('#fff3d6', 1.8); sun.position.set(3, 6, 8); scene.add(sun); cam.position.set(-0.05, 0.35, 4.6); cam.lookAt(-0.05, 0.1, 0);
    const px = new Uint8Array(W * H * 4); this.r.setRenderTarget(rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(scene, cam); this.r.readRenderTargetPixels(rt, 0, 0, W, H, px); this.r.setRenderTarget(null); this.r.setClearColor(0, 1); rt.dispose();
    canvas.width = W / 2; canvas.height = H / 2; const g = canvas.getContext('2d'), big = new OffscreenCanvas(W, H), q = big.getContext('2d'), img = q.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; for (let k = 0; k < 4; k++) img.data[b + k] = px[a + k]; }
    q.putImageData(img, 0, 0); g.clearRect(0, 0, W, H); g.drawImage(big, 0, 0, W / 2, H / 2);
    o.man.traverse((m) => m.geometry?.dispose());
  }

  /** A diver swims along +x, its back up. */
  diver({ color, hat = 0, suit: pat = 0, skin: tone = 1 }) {
    const suit = COLORS[color] || COLORS[0], dark = '#' + C(suit).multiplyScalar(0.62).getHexString(), skin = SKINS[tone] || SKINS[1], lid = '#' + C(skin).multiplyScalar(0.8).getHexString(), fin = color === 0 ? '#ff6a4d' : '#ffd02e', parts = [
      [new THREE.CapsuleGeometry(0.29, 0.42, 2, 7).rotateZ(Math.PI / 2).translate(-0.12, 0, 0), suit], [new THREE.TorusGeometry(0.28, 0.06, 4, 7).rotateY(Math.PI / 2).translate(-0.02, 0, 0), dark],
      [gem(0.35).translate(0.5, 0.1, 0), skin], [new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, 1.5).rotateZ(0.65).translate(0.46, 0.12, 0), suit],
      [new THREE.CapsuleGeometry(0.16, 0.5, 1, 6).rotateZ(Math.PI / 2).translate(-0.12, 0.36, 0.14), '#dfe7f2'], [new THREE.CapsuleGeometry(0.16, 0.5, 1, 6).rotateZ(Math.PI / 2).translate(-0.12, 0.36, -0.14), '#dfe7f2']], eyes = [], lids = [];
    for (const s of [-1, 1]) {
      eyes.push([gem(0.11).translate(0.74, 0.14, s * 0.15), '#ffffff'], [gem(0.06).translate(0.82, 0.14, s * 0.15), '#16304f']);
      lids.push([gem(0.115).translate(0.74, 0.13, s * 0.15), lid], [new THREE.BoxGeometry(0.05, 0.035, 0.17).translate(0.845, 0.1, s * 0.15), '#5a3a3a']);
    }
    const man = new THREE.Group(), body = new THREE.Group(), o = { man, body, face: 0, flip: 0, rolled: 0, legs: 0, fast: 0, next: 0, color, key: looksOf({ color, hat, suit: pat, skin: tone }) };
    parts.push(...this.hat(hat), ...this.pattern(pat, suit)); man.add(body); body.add(new THREE.Mesh(paint(parts), this.mat));
    o.eyes = new THREE.Mesh(paint(eyes), this.mat); o.lids = new THREE.Mesh(paint(lids), this.mat); body.add(o.eyes, o.lids);
    const leg = paint([[new THREE.CapsuleGeometry(0.11, 0.36, 1, 5).rotateZ(Math.PI / 2).translate(-0.22, 0, 0), suit], [new THREE.CylinderGeometry(0.34, 0.12, 0.56, 4, 1).rotateY(Math.PI / 4).scale(0.35, 1, 1).rotateZ(Math.PI / 2).translate(-0.72, 0, 0), fin]]);
    const arm = paint([[new THREE.CapsuleGeometry(0.09, 0.3, 1, 5).rotateZ(1.9).translate(0.12, -0.08, 0), suit], [gem(0.11, 0).translate(0.32, -0.16, 0), skin]]);
    o.arm = [-1, 1].map((s) => { const a = new THREE.Mesh(arm, this.mat); a.position.set(0.08, -0.08, s * 0.3); body.add(a); return a; });
    o.leg = [-1, 1].map((s) => { const l = new THREE.Mesh(leg, this.mat); l.position.set(-0.5, -0.02, s * 0.14); body.add(l); return l; });
    o.stars = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(STAR_G, this.starM); m.position.set(Math.cos((i * Math.PI * 2) / 3) * 0.62, 0, Math.sin((i * Math.PI * 2) / 3) * 0.62); o.stars.add(m); } o.stars.visible = false; // spinning round your head when you are dizzy
    this.scene.add(man, o.stars); return o;
  }
  /** `s`: x, y, vx, vy, a, effort, charge, asleep, held. Points where it swims, rolls over so its tank stays on top, and shows us its face. */
  pose(o, s, dt, t) {
    const speed = Math.hypot(s.vx, s.vy), still = s.effort < 0.05 && speed < 1.2, left = Math.cos(s.a) < -0.05;
    o.fast = Math.max(0, o.fast - dt); o.eyes.visible = !s.asleep; o.lids.visible = !!s.asleep;
    o.stars.visible = !!s.dizzy && !s.asleep; if (o.stars.visible) { o.stars.position.set(s.x + Math.cos(s.a) * 0.3, s.y + 0.95 + Math.sin(t * 3) * 0.06, 0.4); o.stars.rotation.set(0.35, t * 3.2, 0); o.stars.children.forEach((m, i) => { m.rotation.set(0, -t * 3.2, t * 5 + i); }); }
    const towed = s.tow !== undefined; // held by the octopus: upright, wriggling, with an arm of it around you. Carried by a friend (`hug`: that is the friend): on your back, in their arms
    const want = s.held ? Math.PI / 2 + Math.sin(t * 8) * 0.2 : towed ? s.tow + Math.sin(t * 1.6) * 0.1 : s.asleep ? (left ? Math.PI + 0.55 : -0.55) + Math.sin(t * 0.9) * 0.12 : still ? (left ? Math.PI - 0.12 : 0.12) : s.a;
    o.face = turn(o.face, want, 1 - Math.exp(-(still || s.asleep ? 2.5 : 11) * dt));
    if (s.held) o.flip = 0; else if (Math.abs(Math.cos(o.face)) > 0.2) o.flip = (Math.cos(o.face) < 0 ? Math.PI : 0) + (towed ? Math.PI : 0);
    o.rolled = damp(o.rolled, o.flip, 9, dt); o.legs += dt * (s.asleep ? 0.8 : 3 + 13 * s.effort + (o.fast ? 22 : 0));
    o.man.position.set(s.x, s.y + Math.sin(t * 1.8 + o.color) * 0.07, s.held ? 2.1 : s.z || 0); o.man.rotation.y = s.held ? -1.15 + Math.sin(t * 5) * 0.25 : -0.5 * Math.cos(o.face);
    const long = 1 + (o.fast ? 0.22 : 0) - 0.16 * (s.charge || 0); o.body.rotation.set(o.rolled + Math.sin(o.legs * 0.5) * 0.06, 0, o.face, 'ZYX'); o.body.scale.set(1.12 * long, 1.12 / Math.sqrt(long), 1.12 / Math.sqrt(long));
    o.arm.forEach((a, i) => { a.rotation.z = damp(a.rotation.z, s.held ? 1.5 + Math.sin(t * 13 + i * 2.2) * 0.75 : towed ? 0.9 + Math.sin(t * 1.6) * 0.08 : s.hug ? -1.25 + Math.sin(t * 2 + i) * 0.06 : s.asleep ? -0.5 + Math.sin(t * 0.9 + i) * 0.15 : 0, 14, dt); const k = s.hug ? 1.75 : 1; a.scale.x = damp(a.scale.x, k, 10, dt); a.position.z = damp(a.position.z, (i ? 1 : -1) * (s.hug ? 0.4 : 0.3), 10, dt); }); o.eyes.scale.setScalar(s.held ? 1.18 : 1);
    if (s.held) { if (this.coil.parent !== o.body) o.body.add(this.coil); this.coil.visible = true; this.coil.scale.setScalar(1 + Math.sin(t * 6) * 0.05); } else if (this.coil.parent === o.body) this.coil.removeFromParent();
    o.leg.forEach((l, i) => { l.rotation.z = s.held ? Math.sin(t * 15 + i * Math.PI) * 0.6 : s.asleep ? -0.25 - i * 0.2 : Math.sin(o.legs + i * Math.PI) * (0.16 + 0.4 * s.effort); });
    if ((o.next -= dt) < 0) { o.next = (s.asleep ? 1.8 : 0.9) + Math.random() * 1.2; for (let i = 0; i < (s.asleep ? 1 : 3); i++) this.blow(s.x + Math.cos(o.face) * 0.6, s.y + 0.2 + i * 0.12, s.vx * 0.3, 0.6, 0.06 + Math.random() * 0.08); }
  }

  whale() {
    const blue = '#4f7fb8', pale = '#dcecf7', parts = [], body = gem(1, 3), p = body.attributes.position, belly = [], back = [];
    for (let i = 0; i < p.count; i += 3) { // shape it: a big round head, and a tail that gets thin
      const t = []; for (let k = i; k < i + 3; k++) { const x = p.getX(k), thin = x < 0 ? 1 - 0.8 * Math.pow(-x, 1.3) : 1; t.push(x * 12, p.getY(k) * 4.1 * thin + (x < 0 ? x * x * 1.6 : 0), p.getZ(k) * 3.8 * thin); }
      ((t[1] + t[4] + t[7]) / 3 < -0.9 && t[0] > -7 ? belly : back).push(...t);
    }
    for (const [v, c] of [[belly, pale], [back, blue]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); parts.push([g, c]); }
    for (const s of [-1, 1]) parts.push([gem(0.5).translate(8, -0.2, s * 2.9), '#ffffff'], [gem(0.3).translate(8.2, -0.2, s * 3.2), '#16304f'], [gem(1, 1).scale(2.6, 0.25, 1.1).rotateZ(0.6).rotateY(s * 0.5).translate(3, -2.8, s * 3.9), '#3f6ba3']);
    this.mama = new THREE.Group(); this.mama.add(new THREE.Mesh(paint(parts), this.mat));
    this.fluke = new THREE.Group(); this.fluke.position.set(-11.4, 1.5, 0); this.fluke.add(new THREE.Mesh(paint([-1, 1].map((s) => [gem(1, 1).scale(1.5, 0.28, 3).rotateY(s * 0.5).translate(-1.2, 0, s * 2.3), '#3f6ba3'])), this.mat)); this.mama.add(this.fluke);
    this.mama.visible = false; this.scene.add(this.mama);
    this.baby = this.mama.clone(); this.baby.scale.setScalar(0.17); this.baby.visible = false; this.scene.add(this.baby); this.babyA = 0;
    this.babyL = new THREE.PointLight('#8fd4ff', 0, 18, 1.2); this.scene.add(this.babyL);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), this.haloM.clone()); halo.material.uniforms = this.haloM.uniforms; halo.material.fragmentShader = halo.material.fragmentShader.replace('1.,.72,.9', '.35,.7,1.'); halo.position.z = -6; this.baby.add(halo);
  }

  things() {
    // what you build with: golden nuts, coils of kelp, lava stones, crystals and drops of glowing jelly
    const bit = (g, color, glow, k, more) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color, emissive: glow, emissiveIntensity: k, flatShading: true, ...more }), 48); m.frustumCulled = false; m.count = 0; this.scene.add(m); return m; };
    const hoop = (y, r) => new THREE.TorusGeometry(r, 0.13, 4, 8).rotateX(Math.PI / 2).translate(0, y, 0).toNonIndexed(), spike = (h, r, x, a) => new THREE.OctahedronGeometry(r, 0).scale(1, h, 1).rotateZ(a).translate(x, 0, 0);
    this.bits = {
      m: bit(new THREE.TorusGeometry(0.36, 0.16, 4, 6), '#ffc46a', '#c8741e', 0.55),
      k: bit(mergeGeometries([hoop(-0.2, 0.4), hoop(0, 0.46), hoop(0.2, 0.38)]), '#c9f25a', '#5f9a12', 0.7),
      l: bit(mergeGeometries([gem(0.42, 0).scale(1.1, 0.85, 1), gem(0.26, 0).translate(0.36, 0.2, 0.1)]), '#5a2a26', '#ff5414', 0.5),
      c: bit(mergeGeometries([spike(2.3, 0.26, 0, 0), spike(1.8, 0.19, 0.26, -0.5), spike(1.7, 0.18, -0.26, 0.5)]).scale(1.35, 1.35, 1.35), '#d9f4ff', '#4fb0ff', 0.8),
      j: bit(mergeGeometries([gem(0.4, 1), gem(0.18, 0).translate(0.42, 0.3, 0), gem(0.13, 0).translate(-0.36, 0.36, 0)]), '#d8ff9a', '#4fd61e', 0.9, { transparent: true, opacity: 0.85 }),
    };
    this.rope = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: '#d8ef7a', emissive: '#5f7a12', emissiveIntensity: 0.5 }), 24); this.rope.frustumCulled = false; this.rope.count = 0; this.scene.add(this.rope);
    // the bell: glass with a brass rim, and the air inside it
    const brass = '#e0a03c'; this.bell = new THREE.Group(); this.bell.add(new THREE.Mesh(paint([[new THREE.TorusGeometry(0.78, 0.12, 4, 9).rotateX(Math.PI / 2).translate(0, -0.35, 0), brass], [new THREE.TorusGeometry(0.6, 0.06, 4, 9).rotateX(Math.PI / 2).translate(0, 0.25, 0), brass], [gem(0.17, 0).translate(0, 0.72, 0), brass], [new THREE.TorusGeometry(0.17, 0.05, 4, 7).translate(0, 0.95, 0), brass]]), this.mat));
    this.airIn = new THREE.Mesh(gem(0.62, 1), new THREE.MeshLambertMaterial({ color: '#d8fbff', emissive: '#5fe3ff', emissiveIntensity: 0.9, flatShading: true })); this.bell.add(this.airIn, new THREE.Mesh(new THREE.SphereGeometry(0.76, 9, 5, 0, Math.PI * 2, 0, 1.75), new THREE.MeshLambertMaterial({ color: '#a8ecff', emissive: '#2f86a8', emissiveIntensity: 0.4, flatShading: true, transparent: true, opacity: 0.42, depthWrite: false })));
    const crack = (a, pts) => paint(pts.slice(1).map(([x, y], i) => { const [u, v] = pts[i]; return [new THREE.BoxGeometry(Math.hypot(x - u, y - v) + 0.03, 0.045, 0.03).rotateZ(Math.atan2(y - v, x - u)).translate((x + u) / 2, (y + v) / 2, 0.77).rotateY(a), '#ffffff']; }));
    this.cracks = [crack(0.25, [[-0.2, 0.42], [0.02, 0.22], [-0.1, 0.05], [0.16, -0.14]]), crack(-0.45, [[0.15, 0.4], [-0.08, 0.24], [0.1, 0.02], [-0.14, -0.1], [0.02, -0.28]])].map((c) => { const m = new THREE.Mesh(c, new THREE.MeshBasicMaterial({ vertexColors: true })); this.bell.add(m); return m; });
    this.bell.visible = false; this.scene.add(this.bell); this.fireL = new THREE.PointLight('#ff8a3c', 0, 22, 1.2); this.scene.add(this.fireL); this.shake = 0; this.lampK = 1;
  }
  /** The rescue rope breaks: pieces of it fly away. */
  snap(x, y) { this.ends = { x, y, t: 0 }; }
  /** Materials, the rope, the bell and the volcanoes. `g`: bits [[x, y, which, size]], rope [[who pulls, who is pulled]], bell {x, y, fill, uses, in: hangs in the submarine}, fire [0 quiet, 1 rumbles, 2 erupts, 3 asleep] */
  gear(g, dt, t) {
    const n = {}; for (const [x, y, k, size = 1] of g.bits || []) { const m = this.bits[k], i = (n[k] = (n[k] || 0) + 1) - 1; if (m && i < 48) m.setMatrixAt(i, M4.compose(P.set(x, y + 0.1 + Math.sin(t * 2 + x * 3) * 0.06, size < 1 ? 0.5 : 0.2), Q.setFromEuler(E.set(k === 'm' ? 0.5 : 0.2, t * 0.9 + x, 0.2)), S.setScalar(size))); }
    for (const k in this.bits) { this.bits[k].count = Math.min(48, n[k] || 0); this.bits[k].instanceMatrix.needsUpdate = true; }
    const ropes = (g.rope || []).slice(0, 8); ropes.forEach(([a, b], i) => this.rope.setMatrixAt(i, M4.compose(P.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0.4), Q.setFromEuler(E.set(0, 0, Math.atan2(b.y - a.y, b.x - a.x))), S.set(Math.hypot(b.x - a.x, b.y - a.y), 1, 1)))); let k = ropes.length; if (this.ends) { const o = this.ends; o.t += dt; for (let i = 0; i < 7 && k < 24; i++) this.rope.setMatrixAt(k++, M4.compose(P.set(o.x + Math.cos(i * 0.9) * (0.5 + o.t * 2.4), o.y + Math.sin(i * 0.9) * (0.4 + o.t * 1.6) - o.t * o.t * 1.5, 0.9), Q.setFromEuler(E.set(0, 0, i * 1.7 + o.t * 5)), S.setScalar(Math.max(0.01, 0.6 - o.t * 0.3)).setY(Math.max(0.1, 1.6 - o.t)))); if (o.t > 1.6) this.ends = null; } this.rope.count = k; this.rope.instanceMatrix.needsUpdate = true;
    this.bell.visible = !!g.bell; if (g.bell) { const b = g.bell; this.bell.position.set(b.x, b.y, b.in ? -0.2 : 0.1); this.bell.scale.setScalar(b.in ? 0.62 : 1); this.cracks.forEach((c, i) => { c.visible = b.uses <= 2 - i; }); this.bell.rotation.z = Math.sin(t * 1.7) * (b.in ? 0.04 : 0.08); this.airIn.visible = b.fill > 0.02; this.airIn.scale.set(1, 0.9, 1).multiplyScalar(Math.cbrt(b.fill) * (1 + Math.sin(t * 5) * 0.03)); this.airIn.rotation.y = t; }
    let best = 0, shake = 0;
    BUBBLERS.forEach((b, i) => {
      const st = g.fire?.[i]; if (st !== 1 && st !== 2) return; const d = Math.hypot(b.x - this.at.x, b.y + 5 - this.at.y), close = clamp(1 - d / 34, 0, 1); shake = Math.max(shake, close * (st === 2 ? 0.16 : 0.1));
      if (close > best) { best = close; this.fireL.position.set(b.x, b.y + 2.5, 3); this.fireL.intensity = (st === 2 ? 70 : 25) * (0.8 + Math.random() * 0.3); }
      if (st === 2 && close > 0) for (let k = dt * 75; k > Math.random(); k--) this.blow(b.x + (Math.random() - 0.5) * 2.6, b.y + 1.5, (Math.random() - 0.5) * 3, 9, 0.16 + Math.random() * 0.34, 1.6 + Math.random() * 0.7, 8);
    });
    if (!best) this.fireL.intensity = 0; this.shake = shake;
  }
  monsters() {
    // jellyfish: a bell with a frill, and four thin arms
    const bell = [[new THREE.SphereGeometry(0.75, 9, 4, 0, Math.PI * 2, 0, 1.7), '#ffffff'], [new THREE.CylinderGeometry(0.72, 0.5, 0.16, 9).translate(0, -0.12, 0), '#ffb8ea']];
    for (let i = 0; i < 5; i++) { const a = i * 1.257; bell.push([new THREE.ConeGeometry(0.07, 1.5 + (i % 2) * 0.5, 4).rotateX(Math.PI).translate(Math.cos(a) * 0.36, -0.95, Math.sin(a) * 0.36), '#ff9be0']); }
    this.jelly = new THREE.InstancedMesh(paint(bell), new THREE.MeshLambertMaterial({ ...FLAT, color: '#ffd6f2', emissive: '#ff8fe6', emissiveIntensity: 0.6, transparent: true, opacity: 0.86 }), 12); this.jelly.frustumCulled = false; this.jelly.count = 0; this.scene.add(this.jelly);
    // the octopus: a great head with eyes that glow, and eight arms of many pieces
    const skin = '#c23a55', dark = '#7e2148', head = gem(1.35, 2), p = head.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * (y > 0 ? 1.05 : 0.8), y * (y > 0 ? 1.35 : 0.85), p.getZ(i) * (y > 0 ? 1 : 0.85)); }
    const bits = [[head, skin]]; for (let i = 0; i < 7; i++) bits.push([gem(0.16 + (i % 3) * 0.06, 0).translate(Math.sin(i * 2.4) * 0.85, 0.5 + (i % 4) * 0.35, 0.75 + Math.cos(i * 2.4) * 0.25), dark]);
    for (const s of [-1, 1]) bits.push([new THREE.BoxGeometry(0.85, 0.2, 0.3).rotateZ(s * -0.42).translate(s * 0.55, 0.52, 1.16), dark]); // angry eyebrows
    this.octo = new THREE.Group(); this.octo.add(new THREE.Mesh(paint(bits), this.mat)); this.eyesM = new THREE.MeshLambertMaterial({ color: '#ffe36a', emissive: '#ffcf3a', emissiveIntensity: 1, flatShading: true });
    this.octo.add(new THREE.Mesh(mergeGeometries([-1, 1].map((s) => gem(0.34).scale(1, 0.85, 0.6).translate(s * 0.52, 0.2, 1.08))), this.eyesM), new THREE.Mesh(paint([-1, 1].map((s) => [new THREE.BoxGeometry(0.42, 0.1, 0.1).translate(s * 0.52, 0.2, 1.3), '#1a0d1c'])), this.mat));
    this.coil = new THREE.Mesh(paint([0, 1].flatMap((i) => [[new THREE.TorusGeometry(0.43, 0.15 - i * 0.03, 5, 9).rotateY(Math.PI / 2 + 0.25 - i * 0.4).translate(-0.28 + i * 0.3, 0, 0), skin], ...[0, 1, 2].map((k) => [gem(0.07, 0).translate(-0.28 + i * 0.3 + 0.05, -0.3 + k * 0.1, 0.5 - k * 0.16), '#ffb3b8'])])), this.mat); // the arm that holds you
    this.octo.visible = false; this.octo.scale.setScalar(1.25); this.scene.add(this.octo); this.arms = new THREE.InstancedMesh(paint([[new THREE.CylinderGeometry(0.8, 1, 1.25, 6).translate(0, 0.5, 0), skin], [gem(0.42, 0).scale(1, 0.8, 1).translate(0.2, 0.45, 0.72), '#ffb3b8']]), this.mat, 8 * 8); this.arms.frustumCulled = false; this.arms.visible = false; this.scene.add(this.arms);
    this.eyeL = new THREE.PointLight('#ff7a4a', 0, 12, 1.3); this.scene.add(this.eyeL); this.oc = { lean: 0, grab: 0, wave: 0 };
  }
  /** The anglerfish: [what it does (0: only its light, 1: wakes up, 2: bites, 3: goes away, 4: gone), x, y, which way, light x, light y], and the thief crab: [x, y, which way, what it carries, on its back, how the ground slopes]. */
  beasts(fish, crab, dt, t) {
    if (!this.anglers) {
      const skin = '#3d2b4f', fin = '#5a3d6e', tooth = '#fff6dd';
      this.anglers = [0, 1].map(() => {
        const g = new THREE.Group(), coat = this.mat.clone(), teeth = (k) => [0, 1, 2, 3, 4].map((i) => [new THREE.ConeGeometry(0.09, 0.36 + (i % 2) * 0.14, 4).rotateX(k > 0 ? Math.PI : 0).translate(0.75 + Math.cos((i - 2) * 0.6) * 0.5, k * 0.02, Math.sin((i - 2) * 0.6) * 0.62), tooth]);
        const top = new THREE.Mesh(paint([[gem(1.1, 1).scale(1.2, 0.85, 0.85).translate(-0.1, 0.35, 0), skin], [new THREE.ConeGeometry(0.6, 1.1, 4).scale(1, 1, 0.25).rotateZ(-Math.PI / 2).translate(-1.75, 0.3, 0), fin], [new THREE.ConeGeometry(0.4, 0.8, 4).scale(1, 1, 0.2).rotateZ(0.5).translate(-0.6, 1.25, 0), fin], [new THREE.CylinderGeometry(0.05, 0.08, 1.15, 5).rotateZ(-0.55).translate(0.75, 1.5, 0), fin], [new THREE.CylinderGeometry(0.04, 0.05, 0.85, 5).rotateZ(-1.75).translate(1.42, 1.9, 0), fin], ...teeth(1)]), coat);
        const low = new THREE.Mesh(paint([[gem(0.95, 1).scale(1.2, 0.42, 0.85).translate(0.35, -0.1, 0), skin], ...teeth(-1)]), coat); low.position.set(-0.3, -0.25, 0);
        const eyes = new THREE.Mesh(mergeGeometries([-1, 1].map((s) => gem(0.17, 0).translate(0.62, 0.78, s * 0.55))), new THREE.MeshLambertMaterial({ color: '#ffe9a0', emissive: '#ffd24a', emissiveIntensity: 0, flatShading: true }));
        const lure = new THREE.Group(); lure.add(new THREE.Mesh(this.gemG, this.pearlM), new THREE.Mesh(this.haloG, this.haloM)); lure.children[1].position.z = -0.5; g.add(top, low, eyes); this.scene.add(g, lure); g.userData = { coat, lit: 0.1, low, eyes, lure, open: 0, turn: 1 }; return g;
      });
      const red = '#e2572f', dark = '#b03a22', c = (this.crab = new THREE.Group()), claw = paint([[new THREE.CapsuleGeometry(0.11, 0.42, 1, 5).rotateZ(-0.9).translate(0.18, 0.12, 0), dark], [gem(0.3, 1).scale(1.15, 0.8, 0.6).translate(0.5, 0.36, 0), red], [new THREE.ConeGeometry(0.13, 0.5, 4).rotateZ(-0.5).translate(0.74, 0.62, 0), red], [new THREE.ConeGeometry(0.1, 0.4, 4).rotateZ(-1.25).translate(0.88, 0.38, 0), dark]]), leg = paint([[new THREE.CapsuleGeometry(0.07, 0.4, 1, 4).rotateZ(1).translate(0.2, 0.06, 0), dark], [new THREE.ConeGeometry(0.07, 0.6, 4).rotateZ(Math.PI + 0.2).translate(0.44, -0.18, 0), red]]);
      c.add(new THREE.Mesh(paint([[gem(0.72, 1).scale(1.15, 0.62, 0.9), red], [gem(0.2, 0).translate(0.2, 0.38, 0.35), '#ffb08a'], [gem(0.14, 0).translate(-0.3, 0.36, 0.3), '#ffb08a'], ...[-1, 1].flatMap((s) => [[new THREE.CylinderGeometry(0.05, 0.05, 0.4, 5).translate(s * 0.24, 0.55, 0.3), dark], [gem(0.15).translate(s * 0.24, 0.8, 0.32), '#ffffff'], [gem(0.08).translate(s * 0.24, 0.81, 0.45), '#16304f']]), [new THREE.BoxGeometry(0.62, 0.17, 0.1).translate(0, 0.8, 0.28), '#1d1a26'], [new THREE.BoxGeometry(0.2, 0.06, 0.03).translate(0, 0.02, 0.66), '#5a1a10']]), this.mat)); // with a robber's mask behind its eyes
      this.claws = [-1, 1].map((s) => { const m = new THREE.Mesh(claw, this.mat), o = new THREE.Group(); o.add(m); o.position.set(s * 0.62, 0.1, 0.25); o.scale.x = s; c.add(o); return m; });
      this.crabLegs = [-1, 1].flatMap((s) => [0, 1, 2].map((i) => { const m = new THREE.Mesh(leg, this.mat), o = new THREE.Group(); o.add(m); o.position.set(s * 0.5, -0.12, 0.35 - i * 0.35); o.scale.x = s; c.add(o); return m; }));
      this.scene.add(c); c.userData = { x: null, y: 0, lean: 0, back: 0 };
    }
    this.anglers.forEach((g, i) => {
      const f = fish?.[i], u = g.userData; g.visible = !!f && f[0] < 4; u.lure.visible = f?.[0] === 0; if (!g.visible) { u.st = 4; return; }
      const [st, x, y, dir, lx, ly] = f; if (u.st === 4 || u.st === undefined) { u.x = x; u.y = y; u.turn = dir; u.gone = 0; } u.st = st; const q = 1 - Math.exp(-(st === 2 ? 35 : 10) * dt); u.x += (x - u.x) * q; u.y += (y - u.y) * q; u.turn = damp(u.turn, dir, 12, dt); u.gone = st === 3 ? u.gone + dt : 0;
      u.open = damp(u.open, st === 1 ? 1 : st === 2 ? (Math.hypot(x - u.x, y - u.y) < 0.4 ? 0 : 0.8) : 0.12, st === 2 ? 22 : 12, dt); u.low.rotation.z = -u.open * 0.95; u.eyes.material.emissiveIntensity = st === 0 ? 0 : 1.1; u.eyes.material.color.set(st === 0 ? '#14121c' : '#ffe9a0'); u.lit = damp(u.lit, st === 0 ? 0.09 : 1.25, 9, dt); u.coat.color.setScalar(u.lit); // while it waits you can hardly see it
      const k = Math.min(1, u.gone / 1.4); g.position.set(u.x, u.y + Math.sin(t * 1.2 + i * 3) * 0.06, -0.3 - k * 3); g.rotation.set(0, (u.turn < 0 ? Math.PI : 0) + (u.turn < 0 ? -0.35 : -0.35) * (1 - k) + k * 1.2, u.open * 0.12 + Math.sin(t * 1.2 + i) * 0.03); g.scale.setScalar(Math.max(0.01, (1 + (st === 1 ? Math.sin(t * 45) * 0.03 : 0)) * (1 - k * 0.8)));
      if (u.lure.visible) { u.lure.position.set(lx, ly + Math.sin(t * 1.6 + i) * 0.12, 0.3); u.lure.children[0].rotation.y = t + i; }
    });
    const c = this.crab, u = c.userData; c.visible = !!crab; if (!crab) { u.x = null; return; }
    const [x, y, dir, bag, back, lean] = crab; if (u.x === null) Object.assign(u, { x, y, lean }); const q = 1 - Math.exp(-10 * dt), ox = u.x, oy = u.y; u.x += (x - u.x) * q; u.y += (y - u.y) * q; u.lean = turn(u.lean, lean, 1 - Math.exp(-7 * dt)); u.back = damp(u.back, back, 9, dt);
    const go = Math.min(1, Math.hypot(u.x - ox, u.y - oy) / Math.max(0.001, dt) / 3), hop = Math.sin(u.back * Math.PI) * 0.9; c.position.set(u.x, u.y + 0.02 + hop, 0.5); c.rotation.set(0.15, dir * 0.25 * (1 - u.back), u.lean + u.back * Math.PI + (back ? Math.sin(t * 3) * 0.1 : Math.sin(t * 14) * 0.04 * go));
    this.crabLegs.forEach((m, i) => { m.rotation.z = back ? Math.sin(t * 15 + i * 1.9) * 0.6 : Math.sin(t * (6 + 14 * go) + i * 2.1) * (0.06 + 0.4 * go); }); this.claws.forEach((m, i) => { m.rotation.z = back ? Math.sin(t * 11 + i * 2) * 0.5 : bag ? 0.55 + Math.sin(t * 5 + i) * 0.08 : Math.sin(t * 2.2 + i * 1.5) * 0.2; });
  }
  /** Moray eels: a neck of many rings from the hole to the head. `list`: [what it does (1: mouth open, 2: snap), x, y] */
  eels(list, dt, t) {
    if (!this.eelB) {
      const skin = '#7fae3c', pale = '#d8e07a';
      this.eelB = new THREE.InstancedMesh(paint([[new THREE.CylinderGeometry(0.34, 0.36, 0.5, 7).rotateZ(Math.PI / 2), skin], [new THREE.BoxGeometry(0.42, 0.34, 0.1).translate(0, 0.36, 0), '#4d7a2b'], [gem(0.1, 0).translate(0.05, 0.05, 0.33), pale]]), this.mat, 48); this.eelB.frustumCulled = false; this.scene.add(this.eelB);
      this.eelHole = new THREE.InstancedMesh(new THREE.CircleGeometry(0.62, 8), new THREE.MeshBasicMaterial({ color: '#05060f' }), 6); this.eelHole.frustumCulled = false; this.scene.add(this.eelHole);
      this.eelH = Array.from({ length: 4 }, () => {
        const g = new THREE.Group(), jaw = (k) => new THREE.Mesh(paint([[gem(0.42, 1).scale(1.45, 0.55, 0.85).translate(0.42, k * 0.12, 0), skin], ...[0, 1, 2, 3].map((i) => [new THREE.ConeGeometry(0.05, 0.2, 4).rotateX(k > 0 ? Math.PI : 0).translate(0.45 + i * 0.14, k * -0.06, (i % 2 ? 1 : -1) * 0.16), '#ffffff'])]), this.mat);
        const up = jaw(1), low = jaw(-1), eye = new THREE.Mesh(mergeGeometries([-1, 1].map((s) => gem(0.11, 0).translate(0.42, 0.34, s * 0.24))), new THREE.MeshBasicMaterial({ color: '#fff27a' })); up.add(eye); g.add(up, low); g.userData = { up, low, open: 0, x: null, y: 0 }; this.scene.add(g); return g;
      });
    }
    let n = 0, holes = 0; this.eelH.forEach((g, i) => {
      const e = list?.[i], h = EELS[i], u = g.userData; g.visible = !!(e && h); if (!g.visible) { u.x = null; return; }
      const peek = 0.45 + 0.12 * Math.sin(t * 1.1 + i * 2), rest = Math.hypot(e[1] - h.x, e[2] - h.y) < 0.05, tx = rest ? h.x + h.nx * peek : e[1], ty = rest ? h.y + h.ny * peek : e[2], q = 1 - Math.exp(-(e[0] === 2 ? 40 : 14) * dt);
      if (u.x === null) { u.x = tx; u.y = ty; } u.x += (tx - u.x) * q; u.y += (ty - u.y) * q; u.open = damp(u.open, e[0] === 1 ? 1 : e[0] === 2 ? 0.75 : 0.1 + 0.08 * Math.sin(t * 2 + i), 16, dt);
      const bx = h.x - h.nx * 0.5, by = h.y - h.ny * 0.5, len = Math.hypot(u.x - bx, u.y - by) || 1, a = Math.atan2(u.y - by, u.x - bx), back = Math.cos(a) < 0, wave = (k) => Math.sin(k * 5 - t * 5 + i) * 0.16 * Math.sin(k * Math.PI);
      g.position.set(u.x, u.y, 0.3); g.rotation.set(back ? Math.PI : 0, 0, a, 'ZYX'); u.up.rotation.z = u.open * 0.55; u.low.rotation.z = -u.open * 0.55; g.scale.setScalar(1 + (e[0] === 1 ? Math.sin(t * 40) * 0.03 : 0));
      const m = Math.max(2, Math.ceil(len / 0.4)); for (let k = 0; k < m && n < 48; k++) { const f = k / m, w = wave(f); this.eelB.setMatrixAt(n++, M4.compose(P.set(bx + (u.x - bx) * f - Math.sin(a) * w, by + (u.y - by) * f + Math.cos(a) * w, 0.3), Q.setFromEuler(E.set(back ? Math.PI : 0, 0, back ? -a : a)), S.setScalar(0.85 + 0.15 * f))); }
      this.eelHole.setMatrixAt(holes++, M4.compose(P.set(h.x - h.nx * 0.12, h.y - h.ny * 0.12, 0.12), Q.setFromEuler(E.set(0, 0, 0)), S.setScalar(1)));
    });
    this.eelB.count = n; this.eelB.instanceMatrix.needsUpdate = true; this.eelHole.count = holes; this.eelHole.instanceMatrix.needsUpdate = true;
  }
  octopus(o, dt, t) {
    this.octo.visible = this.arms.visible = !!o; this.eyeL.intensity = o ? (o.mode === 'roam' ? 6 : 22) : 0; if (!o && this.zoomed) for (let i = 0; i < 9; i++) this.ink(this.zoomed[0] + (Math.random() - 0.5) * 3, this.zoomed[1] - Math.random() * 2); this.zoomed = o?.mode === 'zoom' ? [o.x, o.y] : null; if (!o) return;
    const c = this.oc, v = Math.hypot(o.vx, o.vy), flee = o.mode === 'flee', hunt = o.mode === 'hunt', grip = o.mode === 'grip', zoom = o.mode === 'zoom', near = o.prey && Math.hypot(o.prey.x - o.x, o.prey.y - o.y) < 5;
    c.lean = damp(c.lean, clamp(o.vx * (flee ? -0.16 : 0.07), -0.9, 0.9), 4, dt); c.puff = damp(c.puff || 0, o.leap === 1 ? 1 : o.leap === 2 ? -1 : 0, 14, dt); c.grab = damp(c.grab, grip || o.leap === 2 ? 1 : o.leap === 1 ? 0 : hunt && near ? 0.7 : hunt ? 0.35 : 0, 4, dt); c.wave += dt * (grip ? 5 : 1.6 + v * 0.75);
    const breathe = 1 + Math.sin(c.wave) * 0.05, y = o.y + (zoom ? -0.9 : 0.9); this.octo.position.set(o.x, y, -0.2); this.octo.rotation.set(0.1, clamp(o.vx * 0.12, -0.6, 0.6), zoom ? Math.PI : -c.lean); this.octo.scale.set(1.25 * breathe * (zoom ? 0.85 : 1), (1.25 / breathe) * (zoom ? 1.3 : 1), 1.25 * breathe); this.octo.scale.multiplyScalar(1 + c.puff * 0.16); if (o.leap === 1) this.octo.position.x += Math.sin(t * 55) * 0.07; /* it zooms head first, with its arms behind it */ this.eyeL.position.set(o.x, o.y + 1, 4); this.eyesM.emissiveIntensity = o.leap ? 3 : hunt || grip ? 1.6 + Math.sin(t * 12) * 0.4 : 1;
    const aim = o.prey ? Math.atan2(o.prey.y - o.y + 0.6, o.prey.x - o.x) : -Math.PI / 2; let n = 0;
    for (let i = 0; i < 8; i++) {
      const s = (i - 3.5) / 3.5; let x = o.x + s * 0.95, yy = o.y + 0.15, z = (i % 2 ? 0.75 : -0.75), a = -Math.PI / 2 + s * 1.15 - c.lean * 0.8; a = zoom ? Math.PI / 2 - s * 0.4 : turn(a, aim + s * 0.5, c.grab * (grip ? 0.25 : 0.75));
      for (let k = 0; k < 8; k++) {
        const size = 0.42 * (1 - k / 9.5); a += (Math.sin(c.wave * 1.1 - k * 0.75 + i * 1.3) * 0.26 + s * (grip ? -0.42 : 0.1)) * (flee || zoom ? 0.3 : 1);
        this.arms.setMatrixAt(n++, M4.compose(P.set(x, yy, z), Q.setFromEuler(E.set(0, 0, a - Math.PI / 2)), S.set(size, 0.62, size))); x += Math.cos(a) * 0.6; yy += Math.sin(a) * 0.6; z += grip ? (0.4 - z) * 0.12 : 0;
      }
    }
    this.arms.instanceMatrix.needsUpdate = true; if (flee && Math.random() < dt * 40) this.ink(o.x, o.y); if (zoom || o.leap === 2) for (let i = 0; i < 3; i++) this.blow(o.x + Math.random() * 2 - 1, o.y + 2 + Math.random() * 3, 0, 1, 0.1 + Math.random() * 0.2, 1);
  }
  /** A dark cloud behind it when it swims away. */
  ink(x, y) { const b = this.inks.find((o) => o.life <= 0); if (b) Object.assign(b, { x: x + Math.random() - 0.5, y: y + Math.random() - 0.5, life: 2.2, size: 0.5 + Math.random() * 0.6 }); }

  /** What grows on top of the rocks: sponges, corals, starfish, shells. Behind the divers, so they never hide a pearl. */
  growth(bits) {
    const kind = map.kind, look = this.look, cols = { reef: CORALS, kelp: ['#ffd35c', '#a3d468', '#ff9d5c', '#e7ff8a'], wreck: ['#e9e4d4', '#ff9d5c', '#c9b48a', '#9fd6c9'], vents: ['#ff6a4a', '#f4efe6', '#ffb02e', '#c95a7a'], crystal: [look.glow, '#c58bff', '#8ff0ff', '#ffffff'] }[kind] || ['#9fe8ff', '#e9e4ff', look.glow, '#7f9cff'];
    let n = 0; const hash = (k) => { const v = Math.sin(n * 12.9898 + k * 78.233 + map.seed * 3.7) * 43758.5453; return v - Math.floor(v); };
    for (let x = 2.5; x < SEA.w - 2.5; x += 0.8) {
      for (let y = Math.min(roofAt(x), 0) - 0.6; y > floorAt(x) + 1.4; y -= 0.25) {
        if (!(solid(x, y) > 0.05 && solid(x, y - 0.25) <= 0)) continue;
        let lo = y - 0.25, hi = y; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (solid(x, m) > 0) hi = m; else lo = m; } // the top of the stone
        n++; if (hash(1) < 0.25 || hull(x, hi) < 6 || room(x, hi + 0.8) < 0.4) continue;
        const z = -(0.3 + hash(2) * 1.3), px = x + (hash(6) - 0.5) * 0.5, sink = -((z / 2.6) ** 2); // where the round back of the rock is at this depth
        let lo2 = hi - 2, hi2 = hi + 0.6; for (let i = 0; i < 9; i++) { const m = (lo2 + hi2) / 2; if (solid(px, m) > sink) hi2 = m; else lo2 = m; }
        const e = 0.1, gx = solid(px + e, lo2) - solid(px - e, lo2), gy = solid(px, lo2 + e) - solid(px, lo2 - e), g = Math.hypot(gx, gy) || 1; if (gy / g < 0.72) continue; // too steep to sit on
        const b = lo2 - 0.12, tilt = -Math.atan2(gx, gy), c = cols[Math.floor(hash(3) * cols.length)], s = 0.95 + hash(4) * 0.7, w = hash(5);
        const at = (g) => g.rotateZ(tilt).translate(px, b, z); // standing straight out of the stone, also where it slopes
        if (w < 0.25) bits.push([at(new THREE.CylinderGeometry(0.17 * s, 0.24 * s, 0.75 * s, 6).translate(0, 0.37 * s, 0)), c], [at(new THREE.CylinderGeometry(0.13 * s, 0.19 * s, 0.5 * s, 6).translate(0.32 * s, 0.25 * s, 0.1)), c]); // sponges
        else if (w < 0.45) bits.push([at(new THREE.ExtrudeGeometry(STAR, { depth: 0.08, bevelEnabled: false }).scale(0.32 * s, 0.32 * s, 1).rotateX(-Math.PI / 2).rotateY(hash(7) * 6)), kind === 'reef' || kind === 'wreck' ? '#ff8f5c' : c]); // a starfish
        else if (w < 0.7) for (let j = 0; j < 3; j++) bits.push([at(new THREE.CylinderGeometry(0.06 * s, 0.1 * s, (0.6 + j * 0.2) * s, 5).translate(0, 0.3 * s, 0).rotateZ((j - 1) * 0.5)), c]); // a little coral tree
        else if (w < 0.85) bits.push([at(gem(0.38 * s, 0).scale(1, 0.6, 1)), c]); // a round coral
        else bits.push([at(gem(0.22 * s, 0).scale(1.3, 0.5, 1)), '#f2e8dc'], [at(gem(0.1, 0).translate(0.15, 0.12, 0.05)), '#fff6ea']); // shells
      }
    }
  }

  /** A sea behind the sea: rocks, corals and wrecks far away that nobody can reach. Further back, they move slower and fade into the water. */
  backdrop() {
    const k = this.look, kind = map.kind, bits = [], a = C(k.stone[0]), b = C(k.stone[1]); let seed = ((map.seed || 1) * 7919) % 2147483647 || 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, to = (p, q) => p + (q - p) * rnd();
    const stone = () => '#' + a.clone().lerp(b, rnd()).multiplyScalar(0.8).getHexString();
    for (let i = 0; i < 48; i++) { // rocks and great stones, the furthest are the biggest
      const z = -to(8, 27), x = to(-16, SEA.w + 16), y = backFloor(x, z), r = to(1.2, 2.6) * (1 - z / 25), h = to(0.6, 1.8) * (map.roof ? 1.2 : 1);
      bits.push([gem(r, 0).scale(1, h, 0.8).rotateY(rnd() * 3).translate(x, y + r * h * 0.45, z), stone()]); if (rnd() < 0.5) bits.push([gem(r * 0.55, 0).rotateY(rnd() * 3).translate(x + r * 0.9, y + r * 0.25, z + 0.5), stone()]);
    }
    for (let i = 0; i < 9; i++) { // a few tall towers of stone far away, so there is something to see higher up too
      const z = -to(19, 30), x = ((i + to(0.2, 0.8)) / 9) * (SEA.w + 30) - 15, y = backFloor(x, z), r = to(2.6, 4), h = to(3.5, 6.5), lean = to(-0.12, 0.12);
      bits.push([gem(r, 0).scale(1, h, 0.85).rotateZ(lean).translate(x, y + r * h * 0.5, z), stone()], [gem(r * 0.8, 0).scale(1.1, 0.7, 1).translate(x + r * 0.5 + lean * r * h, y + r * h * 0.92, z + 0.6), stone()], [gem(r * 1.1, 0).scale(1.4, 0.6, 1).translate(x - r * 0.4, y + r * 0.3, z + 1), stone()]);
    }
    for (let i = 0; i < 34; i++) {
      const z = -to(8, 24), x = to(-14, SEA.w + 14), y = backFloor(x, z) - 0.2, s = to(0.8, 1.8);
      if (kind === 'reef' || kind === 'kelp') { const c = kind === 'reef' ? CORALS[i % CORALS.length] : ['#ffd35c', '#a3d468', '#ff9d5c'][i % 3]; if (i % 3) for (let j = 0; j < 4; j++) bits.push([new THREE.CylinderGeometry(0.12 * s, 0.22 * s, (1.4 + (j % 2)) * s, 5).translate(0, 0.7 * s, 0).rotateZ((j - 1.5) * 0.45).translate(x + (j - 1.5) * 0.3 * s, y, z), c]); else bits.push([new THREE.CircleGeometry(1.3 * s, 6, 0, Math.PI).translate(x, y + 0.2, z), c], [gem(0.7 * s, 0).scale(1, 0.6, 1).translate(x + 1.5 * s, y + 0.2, z + 0.3), CORALS[(i + 2) % 5]]); }
      else if (kind === 'vents') bits.push([new THREE.CylinderGeometry(0.5 * s, 1.6 * s, 3.5 * s, 7).translate(x, y + 1.75 * s, z), '#5e4150'], [new THREE.CylinderGeometry(0.45 * s, 0.45 * s, 0.12, 7).translate(x, y + 3.5 * s + 0.02, z), '#ff9a3c']);
      else if (kind === 'crystal') for (let j = 0; j < 3; j++) bits.push([new THREE.ConeGeometry(0.45 * s, (2.2 + j) * s, 5).rotateZ((1 - j) * 0.35).translate(x + (j - 1) * 0.6 * s, y + (1 + j * 0.5) * s, z), j === 1 ? k.glow : '#9b8cf0']);
      else if (map.roof) { const top = roofAt(x) + 0.4 + Math.max(0, -14 - z) * 0.05; bits.push([new THREE.ConeGeometry(0.8 * s, 4 * s, 6).translate(x, y + 2 * s, z), stone()], [new THREE.ConeGeometry(0.7 * s, 3.4 * s, 6).rotateZ(Math.PI).translate(x + to(-3, 3), top - 1.7 * s, z), stone()]); }
      else bits.push([gem(0.9 * s, 0).scale(1.4, 0.5, 1).translate(x, y + 0.2, z), stone()]);
    }
    if (kind === 'wreck') for (const [x, z, lean] of [[to(30, 55), -to(18, 24), to(-0.25, -0.1)], [to(85, 115), -to(22, 28), to(0.1, 0.25)]]) { // old ships, far away
      const y = backFloor(x, z) + 1.2, hull = new THREE.Shape([[-9, 0], [9, 0], [12, 4.5], [-10, 4], [-10.5, 1.5]].map(([u, v]) => new THREE.Vector2(u, v)));
      bits.push([new THREE.ExtrudeGeometry(hull, { depth: 3.5, bevelEnabled: false }).translate(0, -1.6, -1.75).rotateZ(lean).translate(x, y, z), '#6b4a33'], [new THREE.CylinderGeometry(0.3, 0.4, 13, 5).translate(-2, 9, 0).rotateZ(lean - 0.2).translate(x, y, z), '#5b3a22'], [new THREE.BoxGeometry(7, 0.3, 0.3).translate(-2, 12, 0).rotateZ(lean - 0.2).translate(x, y, z), '#5b3a22']);
    }
    const near = (d) => Math.min(6.5, Math.sqrt(d) * 1.7 + Math.max(0, d - 1.5) * 0.6); // how far out the rock comes, this deep in (as in rock())
    for (let i = 0; i < 30; i++) { // stones on the rock in front of you, lower than where you swim, so the world does not stop at your line
      const x = to(-12, SEA.w + 12), z = to(3.2, 6.2); if (HOLE && Math.abs(x - HOLE.x) < 10) continue; let d = 0; while (near(d) < z && d < 12) d += 0.25;
      const r = to(0.7, 1.7), y = floorAt(x) - d / 0.92 - 0.4; bits.push([gem(r, 0).scale(1.3, 0.6, 1).rotateY(rnd() * 3).translate(x, y, z), stone()]); if (rnd() < 0.4) bits.push([gem(r * 0.5, 0).rotateY(rnd() * 3).translate(x + r, y - 0.2, z + 0.4), stone()]);
      if (map.roof && rnd() < 0.6) { const u = x + to(-6, 6), top = roofAt(u) + d / 0.92 + 0.4; bits.push([gem(r * 0.9, 0).scale(1.2, 0.7, 1).rotateY(rnd() * 3).translate(u, top, z), stone()]); }
    }
    this.world.add(new THREE.Mesh(paint(bits), this.mat));
  }

  fish() {
    const g = paint([[new THREE.OctahedronGeometry(0.36).scale(1.25, 0.8, 0.5), '#ffffff'], [new THREE.ConeGeometry(0.24, 0.36, 4).scale(1, 1, 0.35).rotateZ(-Math.PI / 2).translate(-0.5, 0, 0), '#ffffff'], ...[-1, 1].flatMap((k) => [[gem(0.075, 0).translate(0.2, 0.06, k * 0.08), '#ffffff'], [gem(0.05, 0).translate(0.215, 0.06, k * 0.125), '#16304f']])]);
    const pick = (i) => { for (let k = 0; k < 60; k++) { const v = Math.abs(Math.sin((i + 1) * 91.7 + k * 13.3 + map.seed % 997)), x = 10 + v * (SEA.w - 20), y = -7 - Math.abs(Math.sin(k * 7.1 + i * 3.7)) * 38; if (room(x, y) > 4 && JELLIES.every((j) => Math.hypot(j.x - x, j.y - y) > 13)) return [x, y]; } /* not where a jellyfish could hide among the fish */ return [SEA.sub.x + 20, -14]; };
    this.schools = map.kind === 'reef' && !map.seed ? [[82, -9, 9, 2.5, '#ffb02e', 12, -1], [34, -13, 10, 4, '#ff7fa8', 12, -2], [88, -19, 5, 4, '#8ff0ff', 12, -3], [68, -45, 3, 2, '#c9ff7a', 7, -1], [56, -30, 8, 4, '#ffd35c', 12, -3], [80, -37, 7, 3, '#c58bff', 10, -2], [116, -8, 8, 2, '#8ff0ff', 8, -2]]
      : this.look.fish.map((c, i) => { const [x, y] = pick(i), r = Math.max(2, Math.min(9, room(x, y) - 1)); return [x, y, r, Math.min(4, r * 0.5), c, 11, -1 - (i % 3)]; });
    const all = this.schools.flatMap((s, k) => Array.from({ length: s[5] }, (_, i) => ({ s, k, i, x: s[0], y: s[1], ox: 0, oy: 0, dir: 1 }))); this.shoal = all;
    this.fishes = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ ...FLAT, ...(map.roof && { emissive: this.look.glow, emissiveIntensity: 0.35 }) }), all.length); this.fishes.frustumCulled = false;
    all.forEach((f, i) => this.fishes.setColorAt(i, TMP.set(f.s[4]))); this.world.add(this.fishes);
  }

  /** The current out of the hole: streaks of water, not bubbles, so nobody swims to it for air. */
  streams() {
    this.flows = Array.from({ length: 70 }, () => ({ life: 0 })); this.flowM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1, 0.05).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#e6fbff', transparent: true, opacity: 0.45, depthWrite: false }), 70); this.flowM.frustumCulled = false; this.flowM.renderOrder = 6; this.scene.add(this.flowM);
  }
  flowing(on, dt) {
    let free = on && HOLE ? dt * 22 : 0;
    for (const o of this.flows) {
      if (o.life <= 0) { if (free > Math.random()) { free--; Object.assign(o, { x: HOLE.x + (Math.random() - 0.5) * 10, y: HOLE.y - 2, z: (Math.random() - 0.5) * 3, life: 1.6 + Math.random(), len: 0.9 + Math.random() * 1.6, vx: 0, vy: 8 }); } continue; }
      const [ax, ay] = currentAt(o.x, o.y); o.vx += (ax * 0.5 - o.vx) * Math.min(1, dt * 3); o.vy += (Math.max(3, ay * 0.55) - o.vy) * Math.min(1, dt * 3); o.x += o.vx * dt; o.y += o.vy * dt; o.life -= dt;
    }
    let n = 0; for (const o of this.flows) if (o.life > 0) this.flowM.setMatrixAt(n++, M4.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(0, 0, -Math.atan2(o.vx, o.vy))), S.set(1, o.len * Math.min(1, o.life * 2, Math.hypot(o.vx, o.vy) / 6), 1)));
    this.flowM.count = n; this.flowM.instanceMatrix.needsUpdate = true;
  }
  bubbles() {
    this.air = Array.from({ length: 330 }, () => ({ life: 0 })); this.puff = 0;
    this.airs = new THREE.InstancedMesh(gem(1.1, 0), new THREE.MeshLambertMaterial({ color: '#e8fdff', emissive: '#5fa8c0', flatShading: true, transparent: true, opacity: 0.6, depthWrite: false }), 330); this.airs.frustumCulled = false; this.airs.renderOrder = 6; this.scene.add(this.airs);
    this.inks = Array.from({ length: 40 }, () => ({ life: 0 })); this.inkM = new THREE.InstancedMesh(gem(1, 1), new THREE.MeshLambertMaterial({ color: '#1a1030', flatShading: true, transparent: true, opacity: 0.75, depthWrite: false }), 40); this.inkM.frustumCulled = false; this.inkM.renderOrder = 6; this.scene.add(this.inkM);
  }
  blow(x, y, vx, vy, size, life = 1.6 + Math.random(), rise = 2.1) { const b = this.air.find((o) => o.life <= 0); if (b) Object.assign(b, { x, y, z: Math.random() - 0.3, vx, vy, size, life, rise }); return b; }
  whoosh(id, s, pow) { const o = this.divers.get(id); if (o) o.fast = 0.35; const c = Math.cos(s.a), n = Math.sin(s.a); for (let i = 0; i < 8 + pow * 14; i++) { const v = -2 - Math.random() * 5, o = (Math.random() - 0.5) * 3; this.blow(s.x - c * 0.7, s.y - n * 0.7, c * v - n * o, n * v + c * o, 0.06 + Math.random() * 0.13); } }

  /** `w`: { focus: {x, y, vx, vy}, divers: [...], pearls: [[id, x, y, state]], lamp: whether we light our own way, mark: {x, y, age}, whale: seconds or -1 } */
  draw(w, dt, t) {
    for (const [id, o] of this.divers) { const s = w.divers.find((d) => d.id === id); if (!s || looksOf(s) !== o.key) { this.scene.remove(o.man); this.divers.delete(id); } }
    let drones = 0, beam = null; const f = w.focus;
    for (const s of w.divers) {
      if (!this.divers.has(s.id)) this.divers.set(s.id, this.diver(s));
      const o = this.divers.get(s.id); o.man.visible = s.st !== 'sub' && s.st !== 'in' && !w.down;
      if (w.down || s.st === 'in') continue; // everybody is inside
      if (s.st === 'sub') {
        const d = (this.drones[drones] ||= this.scene.add(new THREE.Mesh(this.droneG, this.mat)).children.at(-1)); drones++;
        d.visible = w.whale < 0; d.position.set(s.x, s.y + Math.sin(t * 2) * 0.1, 1); d.rotation.y = Math.sin(t) * 0.3;
        if (!beam || Math.hypot(s.x - f.x, s.y - f.y) < Math.hypot(beam.x - f.x, beam.y - f.y)) beam = s;
      } else this.pose(o, s, dt, t);
      if (s.giveTo && Math.random() < dt * 22) { const g = s.giveTo, d = Math.hypot(g.x - s.x, g.y - s.y) || 1; this.blow(s.x, s.y + 0.2, ((g.x - s.x) / d) * 9, ((g.y - s.y) / d) * 9, 0.12, 0.45); }
    }
    for (let i = drones; i < this.drones.length; i++) this.drones[i].visible = false;
    this.beamL.intensity = beam ? 30 : 0; if (beam) this.beamL.position.set(beam.x, beam.y, 4.5);
    this.gems.forEach((g, i) => { const o = w.pearls[i]; const home = o?.[3] === 2; g.visible = !!o && w.whale < 0 && (!home || this.cabin.open > 0.05); if (g.visible && home) { g.position.copy(this.boat.localToWorld(P.set(-4.4 + i * 0.65, -0.28 + Math.sin(t * 2 + i) * 0.04, 0.1))); g.scale.setScalar(0.6 * this.cabin.open); g.children[0].rotation.y = t * (w.down ? 6 : 1) + i; } else if (g.visible) { g.position.set(o[1], o[2] + (o[3] ? -0.75 : Math.sin(t * 1.6 + i) * 0.12), o[3] ? 0.5 : 0); g.scale.setScalar(o[3] ? 0.7 : 1); g.children[0].rotation.y = t * 0.8 + i; } });
    this.haloM.uniforms.t.value = t;
    this.ring.visible = !!w.mark; if (w.mark) { const k = (t * 1.2) % 1; this.ring.position.set(w.mark.x, w.mark.y, 1.5); this.ring.scale.setScalar(0.8 + k * 1.8); this.ring.material.opacity = 1 - k; }

    // the mama whale: the light goes out, she dives down, takes the submarine on her back and carries it into the sun
    const { x: bx, y: by } = SEA.sub, wt = w.whale; let lift = 0; this.mama.visible = wt > 1.6; this.boat.rotation.z = 0;
    if (wt >= 0) {
      const ease = (a, b) => { const k = clamp((wt - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, come = ease(1.6, 5.2), up = clamp((wt - 5.4) / 4.2, 0, 1); lift = up * up * 15;
      const x = lerp(lerp(bx - 46, bx - 22, come), lerp(bx - 22, bx - 1, come), come), y = lerp(lerp(by + 9, by - 17, come), lerp(by - 17, by - 6.4, come), come);
      this.mama.position.set(x, y + lift, -0.5); this.mama.rotation.z = lerp(lerp(-0.55, 0.1, come), 0.12, up) + (up ? Math.sin(t * 2) * 0.03 : 0); this.mama.rotation.y = -0.22; this.fluke.rotation.z = Math.sin(t * (up ? 6 : 3)) * 0.4;
      this.boat.rotation.z = up * 0.08; if (Math.random() < dt * 30 && wt > 2) this.blow(x - 8 + Math.random() * 16, y + lift - 3, 0, 0, 0.15 + Math.random() * 0.2);
    }
    const r = w.rise; this.world.visible = !r; // up through the layers: only water, its colour changing from one layer to the next, and everything streaming past
    if (r) {
      const n = Math.max(1, Math.floor(r.f)), k = r.f - n, A = LOOK[r.kinds[n - 1]] || LOOK.reef, B = LOOK[r.kinds[n]] || A; this.TOP.set(A.top).lerp(TMP.set(B.top), k); this.DEEP.set(A.deep).lerp(TMP.set(B.deep), k); this.rising = true; this.fluke.rotation.z = Math.sin(t * 7) * 0.45;
      for (let i = 0; i < 3; i++) this.blow(this.at.x + (Math.random() - 0.5) * this.halfW * 2.4, this.at.y + this.halfH + 1, 0, -18, 0.08 + Math.random() * 0.22, 1.4, -18);
    }
    this.snowY += dt * (r ? 18 : 0.45); const sp = this.snow.geometry.attributes.position, wrap = (v, w) => ((v % w) + w) % w; // the specks stay around the camera
    for (let i = 0; i < sp.count; i++) { const o = (i * 7.31) % 60, u = (i * 3.77) % 36; sp.setXY(i, this.at.x - 30 + wrap(o - this.at.x + Math.sin(t * 0.3 + i) * 0.4, 60), this.at.y - 18 + wrap(u - this.snowY - this.at.y, 36)); }
    sp.needsUpdate = true; this.snow.material.opacity = clamp((0.97 - this.light) * 2.2, 0, 0.75) * (map.roof ? 0.7 : 1);
    if (r) {} else if (this.rising) { this.rising = false; this.TOP.set(this.look.top); this.DEEP.set(this.look.deep); }
    if (w.mama) { // or she picks up everybody who passed out
      const [x, y, lean] = w.mama; this.mama.visible = true; this.mama.position.set(x, y, 6); this.mama.rotation.set(0, -0.22, lean); this.fluke.rotation.z = Math.sin(t * 5) * 0.4; if (Math.random() < dt * 22) this.blow(x - 9 + Math.random() * 18, y - 2 + Math.random() * 3, 0, 0, 0.12 + Math.random() * 0.2);
    }
    if (wt >= 0 && this.was < 0) { this.at.x = bx - 2; this.at.y = by - 2; } this.was = wt;
    let ox = 0, oy = 0, tip = 0; // driving over to the hole, and down into it
    if (w.down && HOLE) { const k = w.sink || 0, e = (a, b) => { const q = clamp((k - a) / (b - a), 0, 1); return q * q * (3 - 2 * q); }; ox = (HOLE.x - bx) * e(0.04, 0.42); oy = (HOLE.y - 7 - by) * e(0.42, 0.92); tip = -0.3 * Math.sin(Math.PI * e(0.38, 0.98)) * Math.sign(HOLE.x - bx || 1); }
    this.boat.position.set(bx + ox, by + lift + oy, 0); if (wt < 0) this.boat.rotation.z = tip;
    const home = (w.pearls || []).filter((o) => o?.[3] === 2).length;
    this.jets.forEach((j, i) => { const on = w.down || i < home; j.on = damp(j.on, on ? 1 : 0, 4, dt); j.m.color.set('#33414f').lerp(TMP.set('#8ff6ff'), j.on); j.g.children[1].scale.set(1 + j.on * (0.6 + Math.sin(t * 30 + i) * 0.2), 1, 1);
      if (on && wt < 0 && Math.random() < dt * (w.down ? 26 : 5)) { const p = j.g.getWorldPosition(P); this.blow(p.x - 0.9, p.y, w.down ? -4 : -1.5, -0.4, 0.06 + Math.random() * 0.1, 0.9); } });
    this.flowing(!!HOLE && wt < 0 && !this.rising, dt); // the current out of the hole
    const b = w.baby; this.baby.visible = !!b; this.babyL.intensity = b ? 22 + 6 * Math.sin(t * 2) : 0;
    if (b) {
      let { x, y } = b, a = Math.hypot(b.vx, b.vy) > 0.4 ? Math.atan2(b.vy, b.vx) : Math.cos(this.babyA) < 0 ? Math.PI : 0;
      if (wt >= 0) { const c = clamp((wt - 2) / 3.4, 0, 1); x = lerp(b.x, bx + 11 + Math.sin(t * 1.3) * 1.5, c); y = lerp(b.y, by + 1 + Math.sin(t * 2.6) * 1.2, c) + lift; a = Math.sin(t * 1.3) * 0.5 + (lift ? 0.8 : 0); }
      this.babyA = turn(this.babyA, a, 1 - Math.exp(-4 * dt)); this.baby.position.set(x, y + Math.sin(t * 1.5) * 0.12, 0); this.babyL.position.set(x, y + 0.5, 3.5);
      const flip = Math.cos(this.babyA) < 0; this.baby.rotation.set(flip ? Math.PI : 0, 0, this.babyA, 'ZYX'); this.baby.children[1].rotation.z = Math.sin(t * 4) * 0.4; if (Math.random() < dt * 2) this.blow(x, y + 0.6, 0, 1, 0.1);
    }

    // the camera looks a little ahead and never past the edges of the sea
    const edge = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi)), slow = wt >= 0 ? 2 : w.down && HOLE ? 7 : 3.4, close = w.down || w.inside;
    if (!w.down && this.wasDown) { this.at.x = bx; this.at.y = by + 0.5; } this.wasDown = w.down; // a new layer: the camera is with the submarine at once
    this.at.x = damp(this.at.x, wt >= 0 || close ? this.boat.position.x - (close ? 0 : 2) : edge(f.x + f.vx * 0.32, this.halfW - 3, SEA.w + 3 - this.halfW), slow, dt);
    this.at.y = damp(this.at.y, close ? this.boat.position.y + 0.5 : wt >= 0 ? by - 2 + lift : edge(f.y + f.vy * 0.3, this.halfH - SEA.h - 1, 1.6 - this.halfH), slow, dt);
    this.back2 = damp(this.back2 || 0, wt >= 0 || w.mama ? Math.max(9, (16 / this.cam.aspect - this.halfH) / Math.tan(THREE.MathUtils.degToRad(20))) : close ? (Math.max(4.1, 6 / this.cam.aspect) - this.halfH) / Math.tan(THREE.MathUtils.degToRad(20)) : 0, close ? 2.6 : 1.6, dt); // further away, so all of the whale fits
    const sh = this.shake; this.cam.position.set(this.at.x + Math.sin(t * 47) * sh, this.at.y + Math.sin(t * 61) * sh, this.halfH / Math.tan(THREE.MathUtils.degToRad(20)) + this.back2); this.scene.fog.near = this.cam.position.z + 2; this.scene.fog.far = this.cam.position.z + FOG;

    // light: blue and bright above, dark in the caves, where your lamp comes on
    this.hidden = damp(this.hidden, ((inCave(f.x, f.y) || (HOLE && solid(f.x, f.y) > 0 && plain(f.x, f.y) < 0.5)) && wt < 0) || (w.down && plain(this.boat.position.x, this.boat.position.y) < 3) ? 0 : 1, 9, dt); this.front.material.opacity = this.hidden; this.front.visible = this.hidden > 0.01; // gone in a cave, in the way the hole cuts through the stone, or when the submarine rides down through it
    if (this.plug && this.rim) { this.open = damp(this.open ?? 0, w.down || (wt < 0 && Math.abs(f.x - HOLE.x) < 7 && f.y < HOLE.y + 1) ? 1 : 0, 6, dt); this.plug.material.opacity = this.mouth.material.opacity = this.rim.material.opacity = 1 - this.open; this.plug.visible = this.mouth.visible = this.rim.visible = this.open < 0.99; } // it fades when you (or the submarine) go into the hole
    const dark = 1 - this.hidden, deep = clamp(-this.at.y / (SEA.h - 6), 0, 1), night = wt >= 0 && !w.won ? clamp(Math.min(wt * 1.5, (7.5 - wt) * 0.6), 0, 0.75) : 0;
    this.lit = damp(this.lit, wt >= 0 ? Math.max(this.light, clamp((wt - 4) / 4, 0, 1)) : this.light, 1.5, dt); const lit = this.lit, dim = 0.06 + 0.94 * lit; // the deeper the layer, the less light is left
    this.sky.intensity = lerp(2.9 - 1.5 * deep, 0.75, dark) * (1 - night * 0.8) * dim; this.sun.intensity = lerp(1.7 - 1.1 * deep, 0.15, dark) * (1 - night * 0.8) * lit;
    this.lamp.intensity = w.lamp ? lerp(lerp(34, deep * 14, lit), 30, dark) * this.lampK : 0; this.lamp.distance = lerp(22, 17, lit) * this.lampK; this.lamp.position.set(f.x + Math.cos(w.face || 0) * 1.2, f.y + Math.sin(w.face || 0) * 1.2 + 0.4, 4);
    this.scene.fog.color.copy(this.TOP).lerp(this.DEEP, deep).lerp(NIGHT, 1 - (lit * lit * 0.85 + lit * 0.15)).lerp(DARK, Math.max(dark * 0.6, night) * lit); this.back.material.uniforms.dark.value = Math.max(dark * 0.6, night); this.back.material.uniforms.lit.value = lit; this.rays.visible = dark < 0.6 && night < 0.3 && lit > 0.8 && !map.roof && !r; this.waves.visible = !map.roof && !r && this.light > 0.98; // deeper down there is no surface to see any more
    this.waves.material.uniforms.lit.value = lit; this.waves.material.uniforms.t.value = t; this.airs.material.emissiveIntensity = 0.15 + 0.85 * lit;
    const pals = w.divers.filter((d) => d.st === 'swim' && Math.hypot(d.x - f.x, d.y - f.y) > 0.5).sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y)); this.pals.forEach((l, i) => { const d = pals[i]; l.intensity = d ? 26 * (1 - lit) : 0; if (d) l.position.set(d.x + Math.cos(d.a) * 1.2, d.y + Math.sin(d.a) * 1.2 + 0.4, 4); });
    const near = this.crystals.map(([x, y], i) => [Math.hypot(x - this.at.x, y - this.at.y), i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((o) => o[1]);
    for (const l of this.lights) {
      const ok = near.includes(l.userData.k); l.intensity = damp(l.intensity, ok ? 30 * this.crystals[l.userData.k][2] : 0, 5, dt);
      if (!ok && l.intensity < 0.5) { const k = near.find((i) => !this.lights.some((o) => o.userData.k === i)); if (k !== undefined) { l.userData.k = k; l.position.set(this.crystals[k][0], this.crystals[k][1] + 1.4, 0.5); } }
    }
    if ((this.puff -= dt) < 0) { this.puff = 0.09; for (const [i, b] of BUBBLERS.entries()) if (w.gear?.fire?.[i] !== 3 && Math.abs(b.x - this.at.x) < this.halfW + 3 && b.y + b.h > this.at.y - this.halfH) this.blow(b.x + (Math.random() - 0.5) * 0.8, b.y + 1.3, (Math.random() - 0.5) * 1.6, 2.5, 0.1 + Math.random() * 0.17, 3.6); }

    this.sway.value = t; this.rays.material.uniforms.t.value = t; this.glowM.emissiveIntensity = 0.85 + 0.3 * Math.sin(t * 2);
    const v = this.waves.geometry.attributes.position; if (this.at.y > -30) { for (let i = 0; i < v.count; i++) v.setY(i, 0.3 + 0.26 * Math.sin(v.getX(i) * 0.8 + t * 1.4) + 0.24 * Math.sin(v.getZ(i) * 0.7 + v.getX(i) * 0.3 + t)); v.needsUpdate = true; }
    const me = w.focus;
    this.shoal.forEach((f, n) => { // fish go round in groups and dart away from you
      const [cx, cy, rx, ry, , , z] = f.s, a = t * 0.22 * (f.k % 2 ? -1 : 1) + f.k * 2 + f.i * 0.11, tx = cx + Math.cos(a) * rx + Math.sin(f.i * 4.3) * 1.1, ty = cy + Math.sin(a * 2) * ry * 0.5 + Math.cos(f.i * 2.9) * 0.9;
      const dx = tx + f.ox - me.x, dy = ty + f.oy - me.y, d = Math.hypot(dx, dy) || 1, shy = d < 3 ? (3 - d) * 12 : 0;
      f.ox += ((dx / d) * shy - f.ox * 1.4) * dt; f.oy += ((dy / d) * shy - f.oy * 1.4) * dt;
      const x = tx + f.ox, y = ty + f.oy; if (Math.abs(x - f.x) > 0.002) f.dir = damp(f.dir, x > f.x ? 1 : -1, 8, dt); f.x = x; f.y = y;
      this.fishes.setMatrixAt(n, M4.compose(P.set(x, y, z + Math.sin(f.i) * 0.7), Q.setFromEuler(E.set(0, (1 - f.dir) * Math.PI / 2 + Math.sin(t * 9 + f.i) * 0.16, 0)), S.setScalar(0.9 + (f.i % 3) * 0.15)));
    }); this.fishes.instanceMatrix.needsUpdate = true;
    this.air.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.vx *= Math.exp(-3 * dt); b.vy = damp(b.vy, b.rise, 3, dt); b.x += b.vx * dt + Math.sin(t * 6 + i) * 0.006; b.y += b.vy * dt; if (b.y > 0 || (b.rise < 0 && b.y < this.at.y - this.halfH - 2)) b.life = 0; }
      this.airs.setMatrixAt(i, M4.compose(P.set(b.x || 0, b.y || 0, b.z || 0), Q.identity(), S.setScalar(b.life > 0 ? b.size * Math.min(1, b.life * 3) : 0)));
    }); this.airs.instanceMatrix.needsUpdate = true;
    this.inks.forEach((b, i) => { if (b.life > 0) b.life -= dt; this.inkM.setMatrixAt(i, M4.compose(P.set(b.x || 0, b.y || 0, 0.8), Q.identity(), S.setScalar(b.life > 0 ? b.size * (1 + (2.2 - b.life) * 0.7) * Math.min(1, b.life) : 0))); }); this.inkM.instanceMatrix.needsUpdate = true;
    this.gear(wt < 0 ? w.gear || {} : {}, dt, t); this.octopus(wt < 0 && !w.mama ? w.octo : null, dt, t); this.eels(wt < 0 && !w.mama ? w.eels : null, dt, t); this.beasts(wt < 0 && !w.mama ? w.fish : null, wt < 0 && !w.mama ? w.crab : null, dt, t); this.fireL.color.set(w.mama ? '#bfe2ff' : '#ff8a3c'); if (w.mama) { this.fireL.position.set(w.mama[0] + 5, w.mama[1] + 5, 14); this.fireL.intensity = 90; } this.jelly.visible = wt < 0;
    const inside = this.cabin.draw({ crew: w.divers.filter((d) => wt < 0 && (w.down || d.st === 'sub' || d.st === 'in')), open: w.down || (wt < 0 && !w.mama && hull(f.x, f.y) < 5), air: w.air || 0, down: w.down }, dt, t);
    if (inside && !this.fireL.intensity) { this.fireL.color.set('#ffd9a0'); this.fireL.position.set(this.boat.position.x + 0.3, this.boat.position.y + 0.9, 1.6); this.fireL.intensity = 9 * this.cabin.open; } // the lamp in the submarine
    if (w.down && (!HOLE || (w.sink || 0) > 0.45)) for (let k = dt * 90; k > Math.random(); k--) { const b = this.blow(this.boat.position.x + (Math.random() - 0.5) * 26, this.boat.position.y - 9, 0, 9, 0.08 + Math.random() * 0.24, 1.9, 10); if (b) b.z = -3 - Math.random() * 5; } // the sea rushes past
    JELLIES.forEach((j, i) => { const [x, y] = jellyAt(j, w.time), q = Math.sin(t * 2.6 + i * 1.9); this.jelly.setMatrixAt(i, M4.compose(P.set(x, y, 0), Q.setFromEuler(E.set(0, t * 0.2 + i, Math.sin(t * 0.8 + i) * 0.16)), S.set(1 + q * 0.12, 1 - q * 0.14, 1 + q * 0.12))); }); this.jelly.instanceMatrix.needsUpdate = true;
    this.r.render(this.scene, this.cam);
  }
  /** Where a place in the sea is on the screen, in pixels. */
  spot(x, y) { P.set(x, y, 0).project(this.cam); return [(P.x * 0.5 + 0.5) * innerWidth, (0.5 - P.y * 0.5) * innerHeight]; }
}
