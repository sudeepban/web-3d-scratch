// Draws the sea from the side, like an aquarium. The rock is one carved sheet: it comes towards us where there is
// stone and falls away where there is water, so its edge is exactly where the swimming rules say it is.
// The style is low poly: big flat facets on everything, no smooth shading and few corners.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA, GLOWS, BUBBLERS, room, space, cliff, floorAt, inCave } from '../shared/sea.js';
import { COLORS } from '../../src/palette.js';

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
    this.cam = new THREE.PerspectiveCamera(40, 1, 1, 160); this.at = { x: SEA.sub.x + 9, y: SEA.sub.y };
    this.sky = new THREE.HemisphereLight('#e6fbff', '#4a5fb0', 2.6); this.sun = new THREE.DirectionalLight('#fff3d6', 1.7); this.sun.position.set(-5, 12, 9);
    this.lamp = new THREE.PointLight('#fff0c4', 0, 17, 1.2); this.scene.add(this.sky, this.sun, this.lamp);
    this.mat = new THREE.MeshLambertMaterial(FLAT); this.hidden = 1; this.divers = new Map(); this.drones = []; this.gone = 0;
    this.rock(); this.water(); this.plants(); this.sub(); this.pearls(); this.fish(); this.bubbles(); this.whale();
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
    const st = 0.9, x0 = -16, y0 = -(SEA.h + 10), nx = Math.ceil((SEA.w + 32) / st), ny = Math.ceil((SEA.h + 13) / st), shake = (k) => { const v = Math.sin(k * 127.1) * 43758.5453; return (v - Math.floor(v) - 0.5) * st * 0.62; };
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

    const g = new THREE.PlaneGeometry(250, 46, 68, 9).rotateX(-Math.PI / 2).translate(SEA.w / 2, 0, -37), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, floorAt(p.getX(i)) - 0.3 - (p.getZ(i) + 14) * 0.1 + wob(p.getX(i) * 0.3, p.getZ(i) * 0.3) * 1.2 * clamp((-14 - p.getZ(i)) / 6, 0, 1));
    g.computeVertexNormals(); this.scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#e9cf9c', flatShading: true })));
  }

  water() {
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(500, 190), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { a: { value: TOPSEA }, b: { value: DEEPSEA }, dark: { value: 0 } },
      vertexShader: 'varying float y; void main(){ vec4 w = modelMatrix*vec4(position,1.); y = w.y; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform vec3 a,b; uniform float dark; varying float y; void main(){ float t = clamp((y+60.)/64.,0.,1.); gl_FragColor = vec4(mix(mix(b,a,t), vec3(.004,.01,.05), dark), 1.);\n#include <colorspace_fragment>\n}' }));
    this.back.position.set(SEA.w / 2, -20, -50); this.back.renderOrder = -1; this.scene.add(this.back);
    // the surface, seen from below, with light falling through it
    this.waves = new THREE.Mesh(new THREE.PlaneGeometry(250, 60, 92, 14).rotateX(Math.PI / 2).translate(SEA.w / 2, 0.15, -26), new THREE.MeshLambertMaterial({ color: '#a8f0ff', emissive: '#4fb4d8', flatShading: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); this.scene.add(this.waves);
    const ray = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute float k; uniform float t; varying vec2 u; varying float a; void main(){ u = uv; a = .10+.08*sin(t*.5+k*2.3); vec3 p = position; p.x += sin(t*.16+k)*1.6*(1.-uv.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }',
      fragmentShader: 'varying vec2 u; varying float a; void main(){ float e = smoothstep(0.,.5,u.x)*smoothstep(1.,.5,u.x); gl_FragColor = vec4(.85,1.,.95,a*e*u.y*u.y); }' });
    this.rays = new THREE.Mesh(mergeGeometries(Array.from({ length: 17 }, (_, i) => { const g = new THREE.PlaneGeometry(3.5 + (i * 7 % 5), 26).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, -0.35, 0, 0, 0)); g.translate(i * 8.6 - 2, -13, -5 - (i * 5 % 9)); g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(4).fill(i), 1)); return g; })), ray); this.rays.renderOrder = 4; this.scene.add(this.rays);
  }

  plants() {
    // kelp that sways
    const leaf = new THREE.PlaneGeometry(0.6, 1, 1, 6).translate(0, 0.5, 0), kelp = new THREE.MeshLambertMaterial({ color: '#4fbf6a', flatShading: true, side: THREE.DoubleSide });
    this.sway = { value: 0 };
    kelp.onBeforeCompile = (s) => { s.uniforms.sway = this.sway; s.vertexShader = 'uniform float sway;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat o = instanceMatrix[3].x*3.; transformed.x += sin(sway*1.3+o+position.y*5.)*.55*position.y + sin(position.y*22.+o)*.16; transformed.x *= 1.1-position.y*.55;'); };
    const spots = []; for (let i = 0; i < 78; i++) { const x = 34 + i * 0.8 + Math.sin(i * 5.1) * 0.5; if (Math.sin(x * 0.55) > -0.25) spots.push([x, -0.8 - (i * 7 % 5) * 1.5, 3 + (i * 13 % 7) * 0.9]); }
    const k = new THREE.InstancedMesh(leaf, kelp, spots.length); k.frustumCulled = false;
    spots.forEach(([x, z, h], i) => k.setMatrixAt(i, M4.compose(P.set(x, floorAt(x) - 0.4, z), Q.identity(), S.set(1, h, 1)))); this.scene.add(k);
    // corals on the sand
    const bits = [], cols = ['#ff7fa8', '#ff9d5c', '#ffd35c', '#c58bff', '#ff6a6a'];
    for (let i = 0; i < 34; i++) {
      const x = 34.5 + i * 1.8, z = -1 - (i * 3 % 4) * 1.1, y = floorAt(x) - 0.2, color = cols[i % 5];
      for (let j = 0; j < 4; j++) bits.push([i % 3 ? new THREE.CylinderGeometry(0.1, 0.17, 0.9 + (j * 5 % 3) * 0.3, 5).rotateZ((j - 1.5) * 0.45).translate(x + (j - 1.5) * 0.34, y + 0.4, z) : gem(0.34 + j * 0.07, 0).translate(x + (j - 1.5) * 0.4, y + 0.1, z + (j % 2) * 0.4), color]);
    }
    this.scene.add(new THREE.Mesh(paint(bits), this.mat));
    // glowing plants show the way into the cave
    const glow = []; const put = (x, y, z, s) => { for (let j = 0; j < 3; j++) glow.push(gem((0.2 + j * 0.06) * s, 0).translate(x + (j - 1) * 0.42 * s, y + [0.1, 0.5, 0.2][j] * s, z)); };
    for (const [x, y0, k] of GLOWS) { let y = y0; while (space(x, y) > 0.2) y -= 0.1; put(x, y, -1.6, k); }
    this.glowM = new THREE.MeshLambertMaterial({ color: '#5fe8c8', emissive: '#2fd8b0', flatShading: true }); this.scene.add(new THREE.Mesh(mergeGeometries(glow), this.glowM));
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight('#62ffd8', 0, 13, 1.5); l.userData.k = -1; this.scene.add(l); return l; }); // always at the crystals nearest to the picture
    // vents for the springs
    this.scene.add(new THREE.Mesh(paint(BUBBLERS.flatMap((b) => [[new THREE.CylinderGeometry(0.5, 1.5, 1.5, 7).translate(b.x, b.y + 0.4, -0.6), '#7a5a66'], [new THREE.CylinderGeometry(0.42, 0.42, 0.1, 7).translate(b.x, b.y + 1.17, -0.6), '#ffb35c'], [gem(0.6, 0).translate(b.x + 1.5, b.y + 0.2, -1), '#6a4f60'], [gem(0.45, 0).translate(b.x - 1.4, b.y + 0.2, 0), '#8a6672']])), this.mat));
  }

  sub() {
    const { x, y, half, r } = SEA.sub, yel = '#ffc933', red = '#ff6a4d', parts = [[new THREE.CapsuleGeometry(r, half * 2, 3, 10).rotateZ(Math.PI / 2), yel], [new THREE.CylinderGeometry(0.8, 0.95, 1.5, 8).translate(0.4, r + 0.5, 0), yel], [new THREE.CylinderGeometry(0.95, 0.95, 0.24, 8).translate(0.4, r + 1.25, 0), red], [new THREE.TorusGeometry(r + 0.03, 0.15, 4, 10).rotateZ(Math.PI / 10).rotateY(Math.PI / 2).translate(-2.6, 0, 0), red], [new THREE.TorusGeometry(r + 0.03, 0.15, 4, 10).rotateZ(Math.PI / 10).rotateY(Math.PI / 2).translate(3.2, 0, 0), red]];
    for (let i = -1; i <= 1; i++) parts.push([new THREE.TorusGeometry(0.58, 0.14, 4, 8).translate(0.3 + i * 1.9, 0.15, r - 0.12), '#e6eef8'], [gem(0.58).scale(1, 1, 0.35).translate(0.3 + i * 1.9, 0.15, r - 0.12), '#8fe8ff']);
    const g = (this.boat = new THREE.Group()); g.position.set(x, y, 0); g.add(new THREE.Mesh(paint(parts), this.mat));
    this.prop = new THREE.Mesh(paint([0, 1, 2].map((i) => [new THREE.BoxGeometry(0.12, 1.5, 0.5).translate(0, 0.75, 0).rotateX(i * 2.094), '#e6eef8'])), this.mat); this.prop.position.x = -half - r - 0.1; g.add(this.prop); this.scene.add(g);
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

  /** A diver swims along +x, its back up. */
  diver(color) {
    const suit = COLORS[color] || COLORS[0], dark = '#' + C(suit).multiplyScalar(0.62).getHexString(), skin = '#ffd9b0', fin = color === 0 ? '#ff6a4d' : '#ffd02e', parts = [
      [new THREE.CapsuleGeometry(0.29, 0.42, 2, 7).rotateZ(Math.PI / 2).translate(-0.12, 0, 0), suit], [new THREE.TorusGeometry(0.28, 0.06, 4, 7).rotateY(Math.PI / 2).translate(-0.02, 0, 0), dark],
      [gem(0.35).translate(0.5, 0.1, 0), skin], [new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, 1.5).rotateZ(0.65).translate(0.46, 0.12, 0), suit],
      [new THREE.CapsuleGeometry(0.16, 0.5, 1, 6).rotateZ(Math.PI / 2).translate(-0.12, 0.36, 0.14), '#dfe7f2'], [new THREE.CapsuleGeometry(0.16, 0.5, 1, 6).rotateZ(Math.PI / 2).translate(-0.12, 0.36, -0.14), '#dfe7f2']], eyes = [], lids = [];
    for (const s of [-1, 1]) {
      parts.push([new THREE.CapsuleGeometry(0.09, 0.3, 1, 5).rotateZ(1.9).translate(0.2, -0.16, s * 0.3), suit], [gem(0.11, 0).translate(0.4, -0.24, s * 0.3), skin]);
      eyes.push([gem(0.11).translate(0.74, 0.14, s * 0.15), '#ffffff'], [gem(0.06).translate(0.82, 0.14, s * 0.15), '#16304f']);
      lids.push([gem(0.115).translate(0.74, 0.13, s * 0.15), '#f0bd92'], [new THREE.BoxGeometry(0.05, 0.035, 0.17).translate(0.845, 0.1, s * 0.15), '#5a3a3a']);
    }
    const man = new THREE.Group(), body = new THREE.Group(), o = { man, body, face: 0, flip: 0, rolled: 0, legs: 0, fast: 0, next: 0, color };
    man.add(body); body.add(new THREE.Mesh(paint(parts), this.mat));
    o.eyes = new THREE.Mesh(paint(eyes), this.mat); o.lids = new THREE.Mesh(paint(lids), this.mat); body.add(o.eyes, o.lids);
    const leg = paint([[new THREE.CapsuleGeometry(0.11, 0.36, 1, 5).rotateZ(Math.PI / 2).translate(-0.22, 0, 0), suit], [new THREE.CylinderGeometry(0.34, 0.12, 0.56, 4, 1).rotateY(Math.PI / 4).scale(0.35, 1, 1).rotateZ(Math.PI / 2).translate(-0.72, 0, 0), fin]]);
    o.leg = [-1, 1].map((s) => { const l = new THREE.Mesh(leg, this.mat); l.position.set(-0.5, -0.02, s * 0.14); body.add(l); return l; });
    this.scene.add(man); return o;
  }
  /** `s`: x, y, vx, vy, a, effort, charge, asleep, held. Points where it swims, rolls over so its tank stays on top, and shows us its face. */
  pose(o, s, dt, t) {
    const speed = Math.hypot(s.vx, s.vy), still = s.effort < 0.05 && speed < 1.2, left = Math.cos(s.a) < -0.05;
    o.fast = Math.max(0, o.fast - dt); o.eyes.visible = !s.asleep; o.lids.visible = !!s.asleep;
    const want = s.asleep ? (left ? Math.PI + 0.55 : -0.55) + Math.sin(t * 0.9) * 0.12 : still ? (left ? Math.PI - 0.12 : 0.12) : s.a;
    o.face = turn(o.face, want, 1 - Math.exp(-(still || s.asleep ? 2.5 : 11) * dt));
    if (Math.abs(Math.cos(o.face)) > 0.2) o.flip = Math.cos(o.face) < 0 ? Math.PI : 0;
    o.rolled = damp(o.rolled, o.flip, 9, dt); o.legs += dt * (s.asleep ? 0.8 : 3 + 13 * s.effort + (o.fast ? 22 : 0));
    o.man.position.set(s.x, s.y + Math.sin(t * 1.8 + o.color) * 0.07, 0); o.man.rotation.y = -0.5 * Math.cos(o.face);
    const long = 1 + (o.fast ? 0.22 : 0) - 0.16 * (s.charge || 0); o.body.rotation.set(o.rolled + Math.sin(o.legs * 0.5) * 0.06, 0, o.face, 'ZYX'); o.body.scale.set(1.12 * long, 1.12 / Math.sqrt(long), 1.12 / Math.sqrt(long));
    o.leg.forEach((l, i) => { l.rotation.z = s.asleep ? -0.25 - i * 0.2 : Math.sin(o.legs + i * Math.PI) * (0.16 + 0.4 * s.effort); });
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
  }

  fish() {
    const g = paint([[new THREE.OctahedronGeometry(0.36).scale(1.25, 0.8, 0.5), '#ffffff'], [new THREE.ConeGeometry(0.24, 0.36, 4).scale(1, 1, 0.35).rotateZ(-Math.PI / 2).translate(-0.5, 0, 0), '#ffffff'], [gem(0.055, 0).translate(0.2, 0.06, 0.09), '#16304f']]);
    this.schools = [[82, -9, 9, 2.5, '#ffb02e', 12, -1], [34, -13, 10, 4, '#ff7fa8', 12, -2], [88, -19, 5, 4, '#8ff0ff', 12, -3], [68, -45, 3, 2, '#c9ff7a', 7, -1], [56, -30, 8, 4, '#ffd35c', 12, -3], [80, -37, 7, 3, '#c58bff', 10, -2], [116, -8, 8, 2, '#8ff0ff', 8, -2]];
    const all = this.schools.flatMap((s, k) => Array.from({ length: s[5] }, (_, i) => ({ s, k, i, x: s[0], y: s[1], ox: 0, oy: 0, dir: 1 }))); this.shoal = all;
    this.fishes = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(FLAT), all.length); this.fishes.frustumCulled = false;
    all.forEach((f, i) => this.fishes.setColorAt(i, TMP.set(f.s[4]))); this.scene.add(this.fishes);
  }

  bubbles() {
    this.air = Array.from({ length: 170 }, () => ({ life: 0 })); this.puff = 0;
    this.airs = new THREE.InstancedMesh(gem(1.1, 0), new THREE.MeshLambertMaterial({ color: '#e8fdff', emissive: '#5fa8c0', flatShading: true, transparent: true, opacity: 0.6, depthWrite: false }), 170); this.airs.frustumCulled = false; this.airs.renderOrder = 6; this.scene.add(this.airs);
  }
  blow(x, y, vx, vy, size, life = 1.6 + Math.random()) { const b = this.air.find((o) => o.life <= 0); if (b) Object.assign(b, { x, y, z: Math.random() - 0.3, vx, vy, size, life }); }
  whoosh(id, s, pow) { const o = this.divers.get(id); if (o) o.fast = 0.35; const c = Math.cos(s.a), n = Math.sin(s.a); for (let i = 0; i < 8 + pow * 14; i++) { const v = -2 - Math.random() * 5, o = (Math.random() - 0.5) * 3; this.blow(s.x - c * 0.7, s.y - n * 0.7, c * v - n * o, n * v + c * o, 0.06 + Math.random() * 0.13); } }

  /** `w`: { focus: {x, y, vx, vy}, divers: [...], pearls: [[id, x, y, state]], lamp: whether we light our own way, mark: {x, y, age}, whale: seconds or -1 } */
  draw(w, dt, t) {
    for (const [id, o] of this.divers) { const s = w.divers.find((d) => d.id === id); if (!s || s.color !== o.color) { this.scene.remove(o.man); this.divers.delete(id); } }
    let drones = 0, beam = null; const f = w.focus;
    for (const s of w.divers) {
      if (!this.divers.has(s.id)) this.divers.set(s.id, this.diver(s.color));
      const o = this.divers.get(s.id); o.man.visible = s.st !== 'sub';
      if (s.st === 'sub') {
        const d = (this.drones[drones] ||= this.scene.add(new THREE.Mesh(this.droneG, this.mat)).children.at(-1)); drones++;
        d.visible = w.whale < 0; d.position.set(s.x, s.y + Math.sin(t * 2) * 0.1, 1); d.rotation.y = Math.sin(t) * 0.3;
        if (!beam || Math.hypot(s.x - f.x, s.y - f.y) < Math.hypot(beam.x - f.x, beam.y - f.y)) beam = s;
      } else this.pose(o, s, dt, t);
      if (s.giveTo && Math.random() < dt * 22) { const g = s.giveTo, d = Math.hypot(g.x - s.x, g.y - s.y) || 1; this.blow(s.x, s.y + 0.2, ((g.x - s.x) / d) * 9, ((g.y - s.y) / d) * 9, 0.12, 0.45); }
    }
    for (let i = drones; i < this.drones.length; i++) this.drones[i].visible = false;
    this.beamL.intensity = beam ? 30 : 0; if (beam) this.beamL.position.set(beam.x, beam.y, 4.5);
    this.gems.forEach((g, i) => { const o = w.pearls[i]; g.visible = !!o && o[3] !== 2 && w.whale < 0; if (g.visible) { g.position.set(o[1], o[2] + (o[3] ? -0.75 : Math.sin(t * 1.6 + i) * 0.12), o[3] ? 0.5 : 0); g.scale.setScalar(o[3] ? 0.7 : 1); g.children[0].rotation.y = t * 0.8 + i; } });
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
    this.boat.position.y = by + lift;

    // the camera looks a little ahead and never past the edges of the sea
    const edge = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi)), slow = wt >= 0 ? 2 : 3.4;
    this.at.x = damp(this.at.x, wt >= 0 ? bx - 2 : edge(f.x + f.vx * 0.32, this.halfW - 3, SEA.w + 3 - this.halfW), slow, dt);
    this.at.y = damp(this.at.y, wt >= 0 ? by - 2 + lift : edge(f.y + f.vy * 0.3, this.halfH - SEA.h - 1, 1.6 - this.halfH), slow, dt);
    this.back2 = damp(this.back2 || 0, wt >= 0 ? Math.max(9, (16 / this.cam.aspect - this.halfH) / Math.tan(THREE.MathUtils.degToRad(20))) : 0, 1.6, dt); // further away, so all of the whale fits
    this.cam.position.set(this.at.x, this.at.y, this.halfH / Math.tan(THREE.MathUtils.degToRad(20)) + this.back2);

    // light: blue and bright above, dark in the caves, where your lamp comes on
    this.hidden = damp(this.hidden, inCave(f.x, f.y) && wt < 0 ? 0 : 1, 9, dt); this.front.material.opacity = this.hidden; this.front.visible = this.hidden > 0.01;
    const dark = 1 - this.hidden, deep = clamp(-this.at.y / (SEA.h - 6), 0, 1), night = wt >= 0 ? clamp(Math.min(wt * 1.5, (7.5 - wt) * 0.6), 0, 0.75) : 0;
    this.sky.intensity = lerp(2.9 - 1.5 * deep, 0.75, dark) * (1 - night * 0.8); this.sun.intensity = lerp(1.7 - 1.1 * deep, 0.15, dark) * (1 - night * 0.8);
    this.lamp.intensity = w.lamp ? lerp(deep * 14, 30, dark) : 0; this.lamp.position.set(f.x + Math.cos(w.face || 0) * 1.2, f.y + Math.sin(w.face || 0) * 1.2 + 0.4, 4);
    this.scene.fog.color.copy(TOPSEA).lerp(DEEPSEA, deep).lerp(DARK, Math.max(dark * 0.6, night)); this.back.material.uniforms.dark.value = Math.max(dark * 0.6, night); this.rays.visible = dark < 0.6 && night < 0.3;
    const near = GLOWS.map(([x, y], i) => [Math.hypot(x - this.at.x, y - this.at.y), i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((o) => o[1]);
    for (const l of this.lights) {
      const ok = near.includes(l.userData.k); l.intensity = damp(l.intensity, ok ? 30 * GLOWS[l.userData.k][2] : 0, 5, dt);
      if (!ok && l.intensity < 0.5) { const k = near.find((i) => !this.lights.some((o) => o.userData.k === i)); if (k !== undefined) { l.userData.k = k; l.position.set(GLOWS[k][0], GLOWS[k][1] + 1.4, 0.5); } }
    }
    if ((this.puff -= dt) < 0) { this.puff = 0.09; for (const b of BUBBLERS) if (Math.abs(b.x - this.at.x) < this.halfW + 3 && b.y + b.h > this.at.y - this.halfH) this.blow(b.x + (Math.random() - 0.5) * 0.8, b.y + 1.3, (Math.random() - 0.5) * 1.6, 2.5, 0.1 + Math.random() * 0.17, 3.6); }

    this.sway.value = t; this.rays.material.uniforms.t.value = t; this.prop.rotation.x = t * 1.5; this.glowM.emissiveIntensity = 0.85 + 0.3 * Math.sin(t * 2);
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
      if (b.life > 0) { b.life -= dt; b.vx *= Math.exp(-3 * dt); b.vy = damp(b.vy, 2.1, 3, dt); b.x += b.vx * dt + Math.sin(t * 6 + i) * 0.006; b.y += b.vy * dt; if (b.y > 0) b.life = 0; }
      this.airs.setMatrixAt(i, M4.compose(P.set(b.x || 0, b.y || 0, b.z || 0), Q.identity(), S.setScalar(b.life > 0 ? b.size * Math.min(1, b.life * 3) : 0)));
    }); this.airs.instanceMatrix.needsUpdate = true;
    this.r.render(this.scene, this.cam);
  }
  /** Where a place in the sea is on the screen, in pixels. */
  spot(x, y) { P.set(x, y, 0).project(this.cam); return [(P.x * 0.5 + 0.5) * innerWidth, (0.5 - P.y * 0.5) * innerHeight]; }
}
