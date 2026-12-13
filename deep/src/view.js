// Draws the sea from the side, like an aquarium. The rock is one carved sheet: it comes towards us where there is
// stone and falls away where there is water, so its edge is exactly where the swimming rules say it is.
// The style is low poly: big flat facets on everything, no smooth shading and few corners.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA, room, cliff, floorAt, inCave } from '../shared/sea.js';

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp;
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const C = (c) => new THREE.Color(c), TMP = new THREE.Color();
const wob = (x, y) => Math.sin(x * 2.1 + y * 1.3) * Math.sin(y * 1.7 - x * 0.9); // the same bumps every time
const gem = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail), FLAT = { vertexColors: true, flatShading: true };
const TOPSEA = C('#48c9ee'), DEEPSEA = C('#0f3f7d'), DARK = C('#101a3f');

/** Shapes painted in plain colours and joined into one mesh. */
function paint(list) {
  return mergeGeometries(list.map(([g, color]) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
    const c = C(color), a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }));
}

export class SeaView {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#48c9ee', 24, 66);
    this.cam = new THREE.PerspectiveCamera(40, 1, 1, 160); this.at = { x: SEA.start.x, y: SEA.start.y };
    this.sky = new THREE.HemisphereLight('#e6fbff', '#4a5fb0', 2.6); this.sun = new THREE.DirectionalLight('#fff3d6', 1.7); this.sun.position.set(-5, 12, 9);
    this.lamp = new THREE.PointLight('#fff0c4', 0, 17, 1.2); this.scene.add(this.sky, this.sun, this.lamp);
    this.mat = new THREE.MeshLambertMaterial(FLAT); this.hidden = 1; this.rolled = 0; this.face = 0; this.legs = 0; this.fast = 0;
    this.rock(); this.water(); this.plants(); this.sub(); this.diver(); this.fish(); this.bubbles();
    addEventListener('resize', () => this.size()); this.size();
  }
  size() {
    const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.halfH = Math.max(7.4, 5.6 / this.cam.aspect); this.halfW = this.halfH * this.cam.aspect; // a phone held upright sees further up and down
    this.cam.position.z = this.halfH / Math.tan(THREE.MathUtils.degToRad(20)); this.cam.updateProjectionMatrix();
    this.scene.fog.near = this.cam.position.z + 3; this.scene.fog.far = this.cam.position.z + 46;
  }

  rock() {
    const st = 0.9, x0 = -16, y0 = -46, nx = Math.ceil((SEA.w + 32) / st), ny = Math.ceil(49 / st), shake = (k) => { const v = Math.sin(k * 127.1) * 43758.5453; return (v - Math.floor(v) - 0.5) * st * 0.62; };
    const sand = C('#ffe2a6'), stone = C('#8f83d6'), stone2 = C('#5f74c4'), moss = C('#6fd0a0'), inner = C('#6a5cb0'), c = new THREE.Color();
    const color = (x, y, d) => {
      const w = wob(x, y); c.copy(stone).lerp(stone2, 0.5 + 0.5 * Math.sin(x * 0.4 + y * 0.9 + w));
      if (cliff(x, y) > -0.5 && y < floorAt(x) + 0.7 && x > 1 && x < SEA.w - 1) return c.copy(sand).lerp(stone, clamp((floorAt(x) - y - 1) / 6, 0, 0.7));
      if (d > -1.2 && y < -3 && room(x, y + 1.6) > 0) c.lerp(moss, clamp(1.3 + d, 0, 0.85));
      return c;
    };
    const face = { p: [], c: [] }, side = { p: [], c: [] }, wall = { p: [], c: [] }, lid = { p: [], c: [] };
    const put = (o, x, y, z, col) => { o.p.push(x, y, z); col.toArray(o.c, o.c.length); };
    const front = ([x, y, d]) => Math.min(2.3, Math.sqrt(Math.max(0, -d)) * 1.7) + shake(x * 3 + y) * Math.min(1, Math.max(0, -d));
    const clip = (q, f) => { // the part of a square where f is below 0, and where its edge is cut
      const poly = [], cut = [];
      for (let k = 0; k < 4; k++) {
        const u = q[k], v = q[(k + 1) % 4], fu = f(u), fv = f(v);
        if (fu <= 0) poly.push(u);
        if (fu <= 0 !== fv <= 0) { const t = fu / (fu - fv), e = u.map((n, i) => n + (v[i] - n) * t); e.out = fu <= 0; poly.push(e); cut.push(e); }
      }
      return [poly, cut];
    };
    const fan = (poly, each) => { for (let k = 1; k + 1 < poly.length; k++) [poly[0], poly[k], poly[k + 1]].forEach(each); };
    const at = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * st + shake(i + j * 311), y = y0 + j * st + shake(i * 7.3 + j * 91 + 5); at.push([x, y, room(x, y), cliff(x, y)]); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, q = [at[a], at[a + 1], at[a + nx + 2], at[a + nx + 1]];
      const [poly, cut] = clip(q, (v) => v[2]);
      fan(poly, (v) => put(face, v[0], v[1], front(v), color(...v)));
      if (cut.length === 2) { // its edge goes straight back, away from us
        const [e, f] = cut[0].out ? cut : [cut[1], cut[0]], z = -15;
        for (const [v, depth] of [[e, 0], [e, z], [f, 0], [f, 0], [e, z], [f, z]]) put(side, v[0], v[1], depth, color(v[0], v[1], 0));
      }
      if (q.some((v) => v[3] < -1.2 && v[2] > -0.9)) fan(q, (v) => put(wall, v[0], v[1], -3.4 + shake(v[0] + v[1] * 5) * 1.6, c.copy(inner).lerp(stone2, 0.35 + 0.3 * wob(v[1], v[0]))));
      if (q.some((v) => v[2] > -1.4)) fan(clip(q, (v) => v[3] + 2.2)[0], (v) => put(lid, v[0], v[1], 2.45 + shake(v[0] * 2 + v[1]) * 0.8, color(v[0], v[1], -2)));
    }
    const mesh = (o, extra) => { for (let i = 0; i < o.c.length; i += 9) for (let k = 0; k < 3; k++) o.c[i + k] = o.c[i + k + 3] = o.c[i + k + 6] = (o.c[i + k] + o.c[i + k + 3] + o.c[i + k + 6]) / 3; /* one colour for each facet */ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ ...FLAT, side: THREE.DoubleSide, ...extra })); this.scene.add(m); return m; };
    mesh(face); mesh(side); mesh(wall);
    this.front = mesh(lid, { transparent: true }); this.front.renderOrder = 5; // solid from outside; it fades away when you swim in

    const g = new THREE.PlaneGeometry(190, 46, 52, 9).rotateX(-Math.PI / 2).translate(SEA.w / 2, 0, -37), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, floorAt(p.getX(i)) - 0.3 - (p.getZ(i) + 14) * 0.1 + wob(p.getX(i) * 0.3, p.getZ(i) * 0.3) * 1.2 * clamp((-14 - p.getZ(i)) / 6, 0, 1));
    g.computeVertexNormals(); this.scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#e9cf9c', flatShading: true })));
  }

  water() {
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(400, 150), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { a: { value: TOPSEA }, b: { value: DEEPSEA }, dark: { value: 0 } },
      vertexShader: 'varying float y; void main(){ vec4 w = modelMatrix*vec4(position,1.); y = w.y; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 a,b; uniform float dark; varying float y; void main(){ float t = clamp((y+42.)/46.,0.,1.); gl_FragColor = vec4(mix(mix(b,a,t), vec3(.004,.01,.05), dark), 1.);\n#include <colorspace_fragment>\n}' }));
    this.back.position.set(SEA.w / 2, -20, -50); this.back.renderOrder = -1; this.scene.add(this.back);
    // the surface, seen from below, with light falling through it
    this.waves = new THREE.Mesh(new THREE.PlaneGeometry(190, 60, 70, 14).rotateX(Math.PI / 2).translate(SEA.w / 2, 0.15, -26), new THREE.MeshLambertMaterial({ color: '#a8f0ff', emissive: '#4fb4d8', flatShading: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); this.scene.add(this.waves);
    const ray = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute float k; uniform float t; varying vec2 u; varying float a; void main(){ u = uv; a = .10+.08*sin(t*.5+k*2.3); vec3 p = position; p.x += sin(t*.16+k)*1.6*(1.-uv.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: 'varying vec2 u; varying float a; void main(){ float e = smoothstep(0.,.5,u.x)*smoothstep(1.,.5,u.x); gl_FragColor = vec4(.85,1.,.95,a*e*u.y*u.y); }' });
    this.rays = new THREE.Mesh(mergeGeometries(Array.from({ length: 11 }, (_, i) => { const g = new THREE.PlaneGeometry(3.5 + (i * 7 % 5), 26).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, -0.35, 0, 0, 0)); g.translate(i * 8.6 - 2, -13, -5 - (i * 5 % 9)); g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(4).fill(i), 1)); return g; })), ray); this.rays.renderOrder = 4; this.scene.add(this.rays);
  }

  plants() {
    // kelp that sways
    const leaf = new THREE.PlaneGeometry(0.6, 1, 1, 6).translate(0, 0.5, 0), kelp = new THREE.MeshLambertMaterial({ color: '#4fbf6a', flatShading: true, side: THREE.DoubleSide });
    this.sway = { value: 0 };
    kelp.onBeforeCompile = (s) => { s.uniforms.sway = this.sway; s.vertexShader = 'uniform float sway;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat o = instanceMatrix[3].x*3.; transformed.x += sin(sway*1.3+o+position.y*5.)*.55*position.y + sin(position.y*22.+o)*.16; transformed.x *= 1.1-position.y*.55;'); };
    const spots = []; for (let i = 0; i < 64; i++) { const x = 2 + i * 0.77 + Math.sin(i * 5.1) * 0.5; if (Math.sin(x * 0.55) > -0.25) spots.push([x, -0.8 - (i * 7 % 5) * 1.5, 3 + (i * 13 % 7) * 0.9]); }
    const k = new THREE.InstancedMesh(leaf, kelp, spots.length); k.frustumCulled = false;
    spots.forEach(([x, z, h], i) => k.setMatrixAt(i, M4.compose(P.set(x, floorAt(x) - 0.4, z), Q.identity(), S.set(1, h, 1)))); this.scene.add(k);
    // corals on the sand
    const bits = [], cols = ['#ff7fa8', '#ff9d5c', '#ffd35c', '#c58bff', '#ff6a6a'];
    for (let i = 0; i < 26; i++) {
      const x = 3 + i * 1.75, z = -1 - (i * 3 % 4) * 1.1, y = floorAt(x) - 0.2, color = cols[i % 5];
      for (let j = 0; j < 4; j++) bits.push([i % 3 ? new THREE.CylinderGeometry(0.1, 0.17, 0.9 + (j * 5 % 3) * 0.3, 5).rotateZ((j - 1.5) * 0.45).translate(x + (j - 1.5) * 0.34, y + 0.4, z) : gem(0.34 + j * 0.07, 0).translate(x + (j - 1.5) * 0.4, y + 0.1, z + (j % 2) * 0.4), color]);
    }
    this.scene.add(new THREE.Mesh(paint(bits), this.mat));
    // glowing plants show the way into the cave
    const glow = []; const put = (x, y, z, s) => { for (let j = 0; j < 3; j++) glow.push(gem((0.2 + j * 0.06) * s, 0).translate(x + (j - 1) * 0.42 * s, y + [0.1, 0.5, 0.2][j] * s, z)); };
    for (const [x, y, s] of [[52, -24.8, 1.2], [57, -24.9, 1], [61.5, -27.6, 1], [67, -28.8, 1.5], [71.5, -28.9, 1.7], [73.6, -20.5, 1], [72.2, -13.5, 1], [60.5, -18.7, 1.2]]) put(x, y, -1.6, s);
    this.glowM = new THREE.MeshLambertMaterial({ color: '#5fe8c8', emissive: '#2fd8b0', flatShading: true }); this.scene.add(new THREE.Mesh(mergeGeometries(glow), this.glowM));
    for (const [x, y, v] of [[SEA.glow.x, SEA.glow.y - 2, 60], [52, -22.5, 34]]) { const l = new THREE.PointLight('#62ffd8', v, 13, 1.5); l.position.set(x, y, 0.5); this.scene.add(l); }
  }

  sub() {
    const { x, y, half, r } = SEA.sub, yel = '#ffc933', red = '#ff6a4d', parts = [[new THREE.CapsuleGeometry(r, half * 2, 3, 10).rotateZ(Math.PI / 2), yel], [new THREE.CylinderGeometry(0.8, 0.95, 1.5, 8).translate(0.4, r + 0.5, 0), yel], [new THREE.CylinderGeometry(0.95, 0.95, 0.24, 8).translate(0.4, r + 1.25, 0), red], [new THREE.TorusGeometry(r + 0.03, 0.15, 4, 10).rotateZ(Math.PI / 10).rotateY(Math.PI / 2).translate(-2.6, 0, 0), red], [new THREE.TorusGeometry(r + 0.03, 0.15, 4, 10).rotateZ(Math.PI / 10).rotateY(Math.PI / 2).translate(3.2, 0, 0), red]];
    for (let i = -1; i <= 1; i++) parts.push([new THREE.TorusGeometry(0.58, 0.14, 4, 8).translate(0.3 + i * 1.9, 0.15, r - 0.12), '#e6eef8'], [gem(0.58).scale(1, 1, 0.35).translate(0.3 + i * 1.9, 0.15, r - 0.12), '#8fe8ff']);
    const g = new THREE.Group(); g.position.set(x, y, 0); g.add(new THREE.Mesh(paint(parts), this.mat));
    this.prop = new THREE.Mesh(paint([0, 1, 2].map((i) => [new THREE.BoxGeometry(0.12, 1.5, 0.5).translate(0, 0.75, 0).rotateX(i * 2.094), '#e6eef8'])), this.mat); this.prop.position.x = -half - r - 0.1; g.add(this.prop); this.scene.add(g);
  }

  diver() { // swims along +x, its back up
    const suit = '#ff6a4d', skin = '#ffd9b0', parts = [
      [new THREE.CapsuleGeometry(0.29, 0.42, 2, 7).rotateZ(Math.PI / 2).translate(-0.12, 0, 0), suit], [new THREE.TorusGeometry(0.28, 0.06, 4, 7).rotateY(Math.PI / 2).translate(-0.02, 0, 0), '#ffffff'],
      [gem(0.35).translate(0.5, 0.1, 0), skin], [new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, 1.5).rotateZ(0.65).translate(0.46, 0.12, 0), suit],
      [new THREE.CapsuleGeometry(0.16, 0.5, 1, 6).rotateZ(Math.PI / 2).translate(-0.12, 0.36, 0.14), '#ffd02e'], [new THREE.CapsuleGeometry(0.16, 0.5, 1, 6).rotateZ(Math.PI / 2).translate(-0.12, 0.36, -0.14), '#ffd02e']];
    for (const s of [-1, 1]) parts.push([gem(0.11).translate(0.74, 0.14, s * 0.15), '#ffffff'], [gem(0.06).translate(0.82, 0.14, s * 0.15), '#16304f'], [new THREE.CapsuleGeometry(0.09, 0.3, 1, 5).rotateZ(1.9).translate(0.2, -0.16, s * 0.3), suit], [gem(0.11, 0).translate(0.4, -0.24, s * 0.3), skin]);
    this.man = new THREE.Group(); this.body = new THREE.Group(); this.man.add(this.body); this.body.add(new THREE.Mesh(paint(parts), this.mat));
    const leg = paint([[new THREE.CapsuleGeometry(0.11, 0.36, 1, 5).rotateZ(Math.PI / 2).translate(-0.22, 0, 0), suit], [new THREE.CylinderGeometry(0.34, 0.12, 0.56, 4, 1).rotateY(Math.PI / 4).scale(0.35, 1, 1).rotateZ(Math.PI / 2).translate(-0.72, 0, 0), '#ffd02e']]);
    this.leg = [-1, 1].map((s) => { const o = new THREE.Mesh(leg, this.mat); o.position.set(-0.5, -0.02, s * 0.14); this.body.add(o); return o; });
    this.body.scale.setScalar(1.12); this.scene.add(this.man);
  }

  fish() {
    const g = paint([[new THREE.OctahedronGeometry(0.36).scale(1.25, 0.8, 0.5), '#ffffff'], [new THREE.ConeGeometry(0.24, 0.36, 4).scale(1, 1, 0.35).rotateZ(-Math.PI / 2).translate(-0.5, 0, 0), '#ffffff'], [gem(0.055, 0).translate(0.2, 0.06, 0.09), '#16304f']]);
    this.schools = [[34, -8, 9, 2.5, '#ffb02e', 12, -1], [12, -22, 7, 3, '#ff7fa8', 10, -2], [47, -14, 6, 4, '#8ff0ff', 12, -3], [38, -27, 3, 2, '#c9ff7a', 7, -1]];
    const all = this.schools.flatMap((s, k) => Array.from({ length: s[5] }, (_, i) => ({ s, k, i, x: s[0], y: s[1], ox: 0, oy: 0, dir: 1 }))); this.shoal = all;
    this.fishes = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(FLAT), all.length); this.fishes.frustumCulled = false;
    all.forEach((f, i) => this.fishes.setColorAt(i, TMP.set(f.s[4]))); this.scene.add(this.fishes);
  }

  bubbles() {
    this.air = Array.from({ length: 70 }, () => ({ life: 0 })); this.nextAir = 0;
    this.airs = new THREE.InstancedMesh(gem(1.1, 0), new THREE.MeshLambertMaterial({ color: '#e8fdff', emissive: '#5fa8c0', flatShading: true, transparent: true, opacity: 0.6, depthWrite: false }), 70); this.airs.frustumCulled = false; this.airs.renderOrder = 6; this.scene.add(this.airs);
  }
  blow(x, y, vx, vy, size) { const b = this.air.find((o) => o.life <= 0); if (b) Object.assign(b, { x, y, z: Math.random() - 0.3, vx, vy, size, life: 1.6 + Math.random() }); }
  whoosh(s, pow) { this.fast = 0.35; const c = Math.cos(s.a), n = Math.sin(s.a); for (let i = 0; i < 8 + pow * 14; i++) { const v = -2 - Math.random() * 5, o = (Math.random() - 0.5) * 3; this.blow(s.x - c * 0.7, s.y - n * 0.7, c * v - n * o, n * v + c * o, 0.06 + Math.random() * 0.13); } }

  draw(s, dt, t) {
    const speed = Math.hypot(s.vx, s.vy), inside = inCave(s.x, s.y), deep = clamp(-s.y / 34, 0, 1);
    // the diver: points where it swims, rolls over so its tank stays on top, and shows us its face
    this.fast = Math.max(0, this.fast - dt);
    const still = s.effort < 0.05 && speed < 1.2, level = Math.cos(s.a) < -0.05 ? Math.PI - 0.12 : 0.12;
    this.face = turn(this.face, still ? level : s.a, 1 - Math.exp(-(still ? 2.5 : 11) * dt));
    if (Math.abs(Math.cos(this.face)) > 0.2) this.flip = Math.cos(this.face) < 0 ? Math.PI : 0;
    this.rolled = damp(this.rolled, this.flip || 0, 9, dt);
    this.legs += dt * (3 + 13 * s.effort + (this.fast ? 22 : 0));
    this.man.position.set(s.x, s.y + Math.sin(t * 1.8) * 0.07, 0); this.man.rotation.y = -0.5 * Math.cos(this.face);
    const long = 1 + (this.fast ? 0.22 : 0) - 0.16 * s.charge; this.body.rotation.set(this.rolled + Math.sin(this.legs * 0.5) * 0.06, 0, this.face, 'ZYX'); this.body.scale.set(1.12 * long, 1.12 / Math.sqrt(long), 1.12 / Math.sqrt(long));
    this.leg.forEach((l, i) => { l.rotation.z = Math.sin(this.legs + i * Math.PI) * (0.16 + 0.4 * s.effort); });
    if ((this.nextAir -= dt) < 0) { this.nextAir = 0.9 + Math.random() * 1.2; for (let i = 0; i < 3; i++) this.blow(s.x + Math.cos(this.face) * 0.6, s.y + 0.2 + i * 0.12, s.vx * 0.3, 0.6, 0.06 + Math.random() * 0.08); }

    // the camera looks a little ahead and never past the edges of the sea
    const edge = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi));
    this.at.x = damp(this.at.x, edge(s.x + s.vx * 0.32, this.halfW - 3, SEA.w + 3 - this.halfW), 3.4, dt);
    this.at.y = damp(this.at.y, edge(s.y + s.vy * 0.3, this.halfH - 37, 1.6 - this.halfH), 3.4, dt);
    this.cam.position.x = this.at.x; this.cam.position.y = this.at.y;

    // light: blue and bright above, dark in the cave, where your lamp comes on
    this.hidden = damp(this.hidden, inside ? 0 : 1, 9, dt); this.front.material.opacity = this.hidden; this.front.visible = this.hidden > 0.01;
    const dark = 1 - this.hidden; this.sky.intensity = lerp(2.9 - 1.1 * deep, 0.75, dark); this.sun.intensity = lerp(1.7 - 0.9 * deep, 0.15, dark);
    this.lamp.intensity = lerp(deep * 8, 30, dark); this.lamp.position.set(s.x + Math.cos(this.face) * 1.2, s.y + Math.sin(this.face) * 1.2 + 0.4, 4);
    this.scene.fog.color.copy(TOPSEA).lerp(DEEPSEA, clamp(-this.at.y / 36, 0, 1)).lerp(DARK, dark * 0.6); this.back.material.uniforms.dark.value = dark * 0.6; this.rays.visible = dark < 0.6;

    this.sway.value = t; this.rays.material.uniforms.t.value = t; this.prop.rotation.x = t * 1.5; this.glowM.emissiveIntensity = 0.85 + 0.3 * Math.sin(t * 2);
    const w = this.waves.geometry.attributes.position; for (let i = 0; i < w.count; i++) w.setY(i, 0.3 + 0.26 * Math.sin(w.getX(i) * 0.8 + t * 1.4) + 0.24 * Math.sin(w.getZ(i) * 0.7 + w.getX(i) * 0.3 + t)); w.needsUpdate = true;
    this.shoal.forEach((f, n) => { // fish go round in groups and dart away from you
      const [cx, cy, rx, ry, , , z] = f.s, a = t * 0.22 * (f.k % 2 ? -1 : 1) + f.k * 2 + f.i * 0.11, tx = cx + Math.cos(a) * rx + Math.sin(f.i * 4.3) * 1.1, ty = cy + Math.sin(a * 2) * ry * 0.5 + Math.cos(f.i * 2.9) * 0.9;
      const dx = tx + f.ox - s.x, dy = ty + f.oy - s.y, d = Math.hypot(dx, dy) || 1, shy = d < 3 ? (3 - d) * 12 : 0;
      f.ox += ((dx / d) * shy - f.ox * 1.4) * dt; f.oy += ((dy / d) * shy - f.oy * 1.4) * dt;
      const x = tx + f.ox, y = ty + f.oy; if (Math.abs(x - f.x) > 0.002) f.dir = damp(f.dir, x > f.x ? 1 : -1, 8, dt); f.x = x; f.y = y;
      this.fishes.setMatrixAt(n, M4.compose(P.set(x, y, z + Math.sin(f.i) * 0.7), Q.setFromEuler(E.set(0, (1 - f.dir) * Math.PI / 2 + Math.sin(t * 9 + f.i) * 0.16, 0)), S.setScalar(0.9 + (f.i % 3) * 0.15)));
    }); this.fishes.instanceMatrix.needsUpdate = true;
    this.air.forEach((b, i) => {
      if (b.life > 0) { b.life -= dt; b.vx *= Math.exp(-3 * dt); b.vy = damp(b.vy, 2.1, 3, dt); b.x += b.vx * dt + Math.sin(t * 6 + i) * 0.006; b.y += b.vy * dt; if (b.y > 0) b.life = 0; }
      this.airs.setMatrixAt(i, M4.compose(P.set(b.x || 0, b.y || 0, b.z || 0), Q.identity(), S.setScalar(b.life > 0 ? b.size * Math.min(1, b.life * 3) : 0)));
    }); this.airs.instanceMatrix.needsUpdate = true;
    this.r.render(this.scene, this.cam);
  }
}
