import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARENA } from '../shared/arena.js';
import { platformAt } from '../shared/sim.js';
import { COLORS } from './palette.js';

const CRYSTAL = { 1: ['#35e0ff', 0.62], 3: ['#ff5ad1', 0.85], 5: ['#ffc21f', 1.1], 10: ['#a06bff', 1.25], 25: ['#ff5436', 1.45] }; // value -> colour, size
const MAXC = 460, MAXP = 320;
// Each twist has its own sky, so every round looks different at a glance.
const SKY = { eruption: '#f39a80', gold: '#f7c15c', turbo: '#8b86ff', mega: '#f58bb0', isles: '#4fcbbd', ice: '#9fd4ee' };
const PLACED = { Islet: 8, Pad: 16, Path: 8, Mushroom: 8, Stone: 8 }; // one copy per item in the layout, and the most there can be
const ICE = { FK_Grass: '#bfe9f7', FK_Grass2: '#a5dcf0', FK_Rim: '#effcff' };
const touch = matchMedia('(pointer: coarse)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
// scratch objects, so the frame loop does not allocate
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), STRETCH = new THREE.Vector3(), COL = new THREE.Color();

const flat = (geometry, opts) => new THREE.Mesh(geometry.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...opts }));
function pool(geometry, material, max) {
  const m = new THREE.InstancedMesh(geometry, material, max);
  m.frustumCulled = false; m.setColorAt(0, COL.set('#fff')); m.count = 0;
  return m;
}

export class View {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio, touch ? 1.5 : 2);
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false; // scenery shadows are drawn once; birds use cheap blobs
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#62b8ff'); this.scene.fog = new THREE.Fog('#62b8ff', 45, 105);
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.5, 160);
    this.look = new THREE.Vector3(); this.camPos = new THREE.Vector3(0, 30, 30);
    this.scene.add(new THREE.HemisphereLight('#e4f4ff', '#8f86c9', 2.0));
    const sun = new THREE.DirectionalLight('#fff0cf', 2.1);
    sun.position.set(-14, 30, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 1, far: 70 });
    this.scene.add(sun);
    Object.assign(this, { birds: new Map(), crystals: new Map(), parts: [], shake: 0, t: 0, blast: 9, warn: 0, perf: { n: 0, t: 0 }, fps: 0 });
    this.maxRatio = this.ratio; this.skyTo = new THREE.Color('#62b8ff'); this.grass = [];
    this.arena = ARENA; this.placed = {}; this.kick = 0; this.blastOn = true;
    this.resize();
    addEventListener('resize', () => this.resize());
    // Android may drop the graphics context of a background tab; the baked shadows must then be redrawn.
    canvas.addEventListener('webglcontextrestored', () => { this.r.shadowMap.needsUpdate = true; });
  }

  async load() {
    const { scene } = await new GLTFLoader().loadAsync('/models/game.glb');
    const get = (n) => scene.getObjectByName(n);
    const arena = get('Arena');
    this.crown = get('Crown'); this.birdProto = get('Bird');
    this.hats = COLORS.map((_, i) => get(`Hat${i}`));
    const crystal = get('Crystal'), cloud = get('Cloud');
    const dress = (o) => {
      o.castShadow = o.receiveShadow = true;
      if (!o.material.name.startsWith('FK_Leaf')) o.material.side = THREE.FrontSide;
      if (o.material.name === 'FK_VentGlow') this.vent = o.material;
      if (ICE[o.material.name] && !this.grass.some((g) => g.m === o.material)) this.grass.push({ m: o.material, base: o.material.color.clone(), ice: new THREE.Color(ICE[o.material.name]) });
    };
    arena.traverse((o) => { if (o.isMesh) dress(o); });
    for (const [name, max] of Object.entries(PLACED)) {
      this.placed[name] = [];
      get(name).traverse((o) => {
        if (!o.isMesh) return;
        const m = new THREE.InstancedMesh(o.geometry, o.material, max);
        m.frustumCulled = false; m.count = 0; dress(m);
        this.placed[name].push(m); this.scene.add(m);
      });
    }
    this.setArena(this.arena);
    this.crown.visible = false;
    this.cm = pool(crystal.geometry, new THREE.MeshStandardMaterial({ roughness: 0.2, flatShading: true, emissive: '#ffffff', emissiveIntensity: 0.12 }), MAXC);
    this.halo = pool(new THREE.CircleGeometry(0.6, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false }), MAXC);
    this.pm = pool(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial(), MAXP);
    this.clouds = new THREE.InstancedMesh(cloud.geometry, new THREE.MeshLambertMaterial({ emissive: '#9ecbff', emissiveIntensity: 0.35 }), 16);
    this.clouds.frustumCulled = false;
    this.cloudD = Array.from({ length: 16 }, (_, i) => ({ a: i * 2.4, r: 18 + ((i * 7) % 32), y: -13 - ((i * 5) % 12), s: 1.2 + (i % 4) * 0.5 }));
    this.jet = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 1, 18, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#9bf6ff', transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    this.warnRing = flat(new THREE.RingGeometry(2.1, 2.45, 40), { color: '#ff3d7f' }); this.warnRing.position.y = 0.06;
    this.ring = flat(new THREE.RingGeometry(0.8, 0.98, 36), { opacity: 0.9 });
    this.puffs = Array.from({ length: 6 }, () => { const m = flat(new THREE.RingGeometry(0.72, 1, 32), {}); m.age = 9; m.visible = false; this.scene.add(m); return m; });
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.75, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ff4f7b' }));
    this.bubbleG = new THREE.SphereGeometry(1.02, 20, 14);
    this.bubbleM = new THREE.ShaderMaterial({ // soap bubble: clear in the middle, bright at the rim
      transparent: true, depthWrite: false,
      vertexShader: 'varying float f; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); f = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float f; void main(){ gl_FragColor = vec4(mix(vec3(.75,.95,1.), vec3(1.), f), .1 + .75 * f * f); }',
    });
    const star = document.createElement('canvas'); star.width = star.height = 128;
    const c = star.getContext('2d'); c.translate(64, 64);
    for (const [r, fill] of [[62, '#ffd02e'], [46, '#ffffff']]) {
      c.beginPath();
      for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, q = i % 2 ? r * 0.5 : r * (i % 4 ? 0.8 : 1); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
      c.fillStyle = fill; c.fill();
    }
    const starT = new THREE.CanvasTexture(star); starT.colorSpace = THREE.SRGBColorSpace;
    this.stars = Array.from({ length: 5 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starT, depthTest: false, fog: false, transparent: true }));
      s.visible = false; s.age = 9; s.renderOrder = 9; this.scene.add(s);
      return s;
    });
    this.blobG = new THREE.CircleGeometry(0.72, 24).rotateX(-Math.PI / 2);
    this.blobM = new THREE.MeshBasicMaterial({ color: '#1d3a2a', transparent: true, opacity: 0.32, depthWrite: false });
    this.scene.add(arena, this.crown, this.cm, this.halo, this.pm, this.clouds, this.jet, this.warnRing, this.ring, this.arrow);
    this.r.shadowMap.needsUpdate = true;
  }
  /** Puts islets, pads, mushrooms and rocks where this round's layout says. */
  setArena(arena) {
    this.arena = arena;
    if (!this.placed.Stone) return; // models still loading
    const put = (name, list) => {
      for (const m of this.placed[name]) {
        m.count = list.length;
        list.forEach(([o, turnY], i) => m.setMatrixAt(i, M4.compose(P.set(o.x, 0, o.z), Q.setFromEuler(E.set(0, turnY, 0)), S.setScalar(1))));
        m.instanceMatrix.needsUpdate = true;
      }
    };
    const of = (kind) => arena.obstacles.filter((o) => o.kind === kind).map((o, i) => [o, i * 2.1]);
    put('Islet', arena.platforms.slice(1).map((p, i) => [p, i * 1.7]));
    put('Pad', arena.pads.map((p) => [p, Math.atan2(p.z - p.to.z, p.to.x - p.x)]));
    put('Path', arena.pads.filter((p) => !p.home).map((p) => [{ x: 0, z: 0 }, Math.atan2(-p.z, p.x)]));
    put('Mushroom', of('mushroom')); put('Stone', of('rock'));
    this.r.shadowMap.needsUpdate = true;
  }
  resize() {
    this.r.setPixelRatio(this.ratio); this.r.setSize(innerWidth, innerHeight, false);
    this.shifted = false; this.cam.clearViewOffset();
    this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix();
  }

  // --- birds ----------------------------------------------------------------
  setRoster(list) {
    const ids = new Set(list.map((p) => p.id));
    for (const [id, b] of this.birds) {
      if (ids.has(id)) continue;
      this.scene.remove(b.g, b.blob, b.tag, b.bubble);
      b.tex.dispose(); b.tag.material.dispose(); b.mat.dispose();
      this.birds.delete(id);
    }
    for (const p of list) {
      let b = this.birds.get(p.id);
      if (!b) this.birds.set(p.id, (b = this.makeBird()));
      if (b.color !== p.color || !b.hat) { b.hat?.removeFromParent(); b.hat = this.hats[p.color].clone(true); b.hat.position.set(0, 1, 0); b.prop = b.hat.getObjectByName('Propeller'); b.body.add(b.hat); }
      b.name = p.name; b.color = p.color; b.mat.color.set(COLORS[p.color] || '#fff');
    }
  }
  makeBird() {
    const g = this.birdProto.clone(true), mat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    g.traverse((o) => { if (o.isMesh && o.material.name === 'FK_Body') o.material = mat; });
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, fog: false }));
    tag.scale.set(3.4, 0.85, 1); tag.renderOrder = 10;
    const blob = new THREE.Mesh(this.blobG, this.blobM); blob.renderOrder = 1;
    const bubble = new THREE.Mesh(this.bubbleG, this.bubbleM); bubble.visible = false; bubble.renderOrder = 8;
    this.scene.add(g, blob, tag, bubble);
    const n = (k) => g.getObjectByName(k);
    return { g, mat, tag, blob, bubble, hat: null, crest: n('BirdCrest'), hold: 0, ox: 0, oz: 0, cv, tex, body: n('BirdBody'), wl: n('BirdWingL'), wr: n('BirdWingR'), fl: n('BirdFootL'), fr: n('BirdFootR'), walk: Math.random() * 6, sq: 0, sqv: 0, h: 0, x: 0, y: 0, z: 0, sp: 0, hop: 0, label: '' };
  }
  label(b, text, gold = false) {
    if (b.label === text) return;
    b.label = text;
    const c = b.cv.getContext('2d');
    c.clearRect(0, 0, 256, 64);
    c.font = '900 34px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 9;
    c.strokeStyle = '#2a2350'; c.strokeText(text, 128, 33, 244);
    c.fillStyle = gold ? '#ffd94a' : '#fff'; c.fillText(text, 128, 33, 244);
    b.tex.needsUpdate = true;
  }
  /** Star flash, sparks, and a few frames of freeze: what makes a hit feel like a hit. */
  impact(a, v, color, big) {
    const x = (a.x + v.x) / 2, z = (a.z + v.z) / 2;
    const s = this.stars.reduce((m, k) => (k.age > m.age ? k : m));
    Object.assign(s, { age: 0, big: big ? 4.6 : 3.2 }); s.position.set(x, Math.max(0, v.y) + 1.1, z); s.material.rotation = Math.random() * 6;
    this.burst(x, 1, z, '#ffffff', big ? 12 : 7, 8, 5, 1.3); this.burst(x, 1, z, color, big ? 18 : 9, 7, 6, 1.3);
    if (big) a.hold = v.hold = 0.075;
  }
  /** Take-off: a ring of dust, sparks in the bird's colour and, for your own bird, a kick of the camera. */
  dash(id, own) {
    const b = this.birds.get(id);
    if (!b) return;
    const r = this.puffs.reduce((m, k) => (k.age > m.age ? k : m));
    r.age = 0; r.position.set(b.x, 0.08, b.z);
    this.burst(b.x, 0.35, b.z, '#ffffff', own ? 12 : 6, 5, 3, 1.2); this.burst(b.x, 0.6, b.z, COLORS[b.color], own ? 12 : 6, 4, 4, 1.2);
    b.sqv -= 5;
    if (own) { this.kick = 1; this.shake = Math.max(this.shake, 0.3); }
  }
  setTwist(id) {
    this.skyTo.set(SKY[id] || '#62b8ff');
    for (const g of this.grass) g.m.color.copy(id === 'ice' ? g.ice : g.base);
  }
  /** World point to screen pixels. */
  project(x, y, z) { P.set(x, y, z).project(this.cam); return { x: (P.x * 0.5 + 0.5) * innerWidth, y: (0.5 - P.y * 0.5) * innerHeight }; }
  squash(id, v) { const b = this.birds.get(id); if (b) b.sqv += v; }
  pose(b, s, dt, dance) {
    if (b.hold > 0) { b.hold -= dt; b.ox = b.x - s.x; b.oz = b.z - s.z; if (Math.hypot(b.ox, b.oz) > 4) b.ox = b.oz = b.hold = 0; }
    else { const k = Math.exp(-20 * dt); b.ox *= k; b.oz *= k; }
    s.x += b.ox; s.z += b.oz;
    const t = this.t, dist = Math.hypot(s.x - b.x, s.z - b.z), sp = dist > 3 ? 0 : dist / Math.max(dt, 0.001);
    b.x = s.x; b.y = s.y; b.z = s.z; b.sp = lerp(b.sp, sp, 0.25); b.h = turn(b.h, s.h, 1 - Math.exp(-18 * dt));
    const dead = s.flags & 1, dash = s.flags & 2, stun = s.flags & 4, safe = s.flags & 8, grounded = s.flags & 16;
    const run = Math.min(1, b.sp / 6);
    if (grounded && b.sp > 0.4) b.walk += dt * (5 + b.sp * 1.9);
    // squash-and-stretch spring, sub-stepped so it stays stable on slow frames
    for (let i = 0, h = dt / 4; i < 4; i++) { b.sqv += (-b.sq * 260 - b.sqv * 15) * h; b.sq += b.sqv * h; }
    b.sq = Math.max(-0.45, Math.min(0.5, b.sq));
    const w = Math.sin(b.walk);
    b.hop = dance ? Math.abs(Math.sin(t * 7 + b.color)) * 0.55 : 0;
    const tall = 1 + b.sq + Math.sin(t * 3 + b.color) * 0.025 * (1 - run) + (dash ? -0.26 : 0), wide = 1 / Math.sqrt(Math.max(0.4, tall));
    b.g.position.set(b.x, b.y + b.hop, b.z);
    b.g.rotation.y = (dance ? 0 : b.h) + (stun ? Math.sin(t * 30) * 0.5 : 0) + (dance ? Math.sin(t * 3.5) * 0.6 : 0);
    b.body.scale.set(wide, tall, wide * (dash ? 1.6 : 1));
    b.body.rotation.set(dash ? 0.7 : run * 0.16, 0, w * 0.15 * run);
    b.body.position.y = Math.abs(w) * 0.09 * run;
    const flap = !grounded || dance ? Math.sin(t * 38) * 0.9 + 1.3 : stun ? 1.8 : dash ? 1.2 : 0.12 + run * 0.35 + Math.abs(w) * 0.2 * run;
    b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
    b.fl.position.z = 0.05 + w * 0.26 * run; b.fr.position.z = 0.05 - w * 0.26 * run;
    b.fl.position.y = Math.max(0, Math.cos(b.walk)) * 0.14 * run; b.fr.position.y = Math.max(0, -Math.cos(b.walk)) * 0.14 * run;
    b.g.visible = !dead;
    if (dash && !dead) for (let i = 0, n = Math.min(8, Math.ceil(dt * 130)); i < n && this.parts.length < MAXP; i++) { // speed streaks left hanging in the air
      const back = Math.random() * 0.9, side = (Math.random() - 0.5) * 0.9, sn = Math.sin(b.h), cs = Math.cos(b.h);
      this.parts.push({ x: b.x - sn * back + cs * side, y: 0.2 + Math.random() * 1.1, z: b.z - cs * back - sn * side, c: i % 3 ? COLORS[b.color] : '#ffffff', vx: 0, vz: 0, vy: 2, life: 0.34, age: 0, s: 0.9, long: 5, h: b.h });
    }
    b.bubble.visible = !!safe && !dead && !stun && this.playing;
    if (b.bubble.visible) { b.bubble.position.set(b.x, b.y + 0.75, b.z); b.bubble.scale.setScalar(1.1 + Math.sin(t * 9) * 0.04); }
    if (b.prop) b.prop.rotation.y += dt * (4 + b.sp * 4 + (grounded ? 0 : 30));
    b.blob.visible = !dead && b.y > -0.2 && this.hasGround(b.x, b.z);
    b.blob.position.set(b.x, 0.035, b.z); b.blob.scale.setScalar(Math.max(0.35, 1 - b.y * 0.12));
    b.tag.visible = !dead && b.y > -3; b.tag.position.set(b.x, b.y + b.hop + 2.35, b.z);
  }

  hasGround(x, z) { return !!platformAt(this.arena, x, z, 0.1); }

  // --- crystals and effects ---------------------------------------------------
  addCrystal([id, x, z, v], from) { this.crystals.set(id, { x, z, v, from, age: from ? 0 : 1, pop: 0 }); }
  takeCrystal(id, by) {
    const c = this.crystals.get(id);
    if (!c) return;
    this.crystals.delete(id);
    if (!by) return;
    this.burst(c.x, 0.7, c.z, CRYSTAL[c.v][0], c.v > 1 ? 9 : 4, 3);
    this.squash(by, 1.6);
  }
  clearCrystals() { this.crystals.clear(); }
  burst(x, y, z, c, n, speed = 5, up = 4, size = 1) {
    for (let i = 0; i < n && this.parts.length < MAXP; i++) {
      const a = Math.random() * 6.28, s = speed * (0.4 + Math.random() * 0.7);
      this.parts.push({ x, y, z, c, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.5 + Math.random()), life: 0.45 + Math.random() * 0.35, age: 0, s: (0.7 + Math.random()) * size });
    }
  }
  confetti(at) { for (let i = 0; i < 160; i++) this.burst(at.x + (Math.random() - 0.5) * 9, 4 + Math.random() * 6, at.z + (Math.random() - 0.5) * 7, COLORS[i % 8], 1, 2, 3); }
  geyserWarn(sec) { this.warn = sec; }
  geyser() { this.warn = 0; this.blast = 0; this.burst(0, 1, 0, '#b8fbff', 40, 5, 11); }

  // --- frame --------------------------------------------------------------------
  /** opts: follow, tv, scores, frenzy, crown / lucky / star (player ids; star = camera close-up), dance (Set of ids), you (point at own bird) */
  frame(dt, states, me, opts) {
    this.t += dt; this.playing = opts.scores;
    this.scene.background.lerp(this.skyTo, 1 - Math.exp(-3 * dt)); this.scene.fog.color.copy(this.scene.background);
    const big = opts.tv ? 1.35 : 1; // readable from the sofa
    for (const [id, b] of this.birds) {
      const s = states.get(id);
      if (!s) { b.g.visible = b.blob.visible = b.tag.visible = b.bubble.visible = false; continue; }
      const top = id === me || id === opts.crown;
      const lead = id === opts.leader;
      this.label(b, id === me && opts.you ? 'YOU' : (lead ? '⭐ ' : '') + (opts.scores && top && !opts.tv ? `${b.name}  ${s.score}` : b.name), lead);
      b.hat.visible = id !== opts.crown; b.crest.visible = !b.hat.visible; // the crown replaces the leader's hat
      b.g.scale.setScalar(big);
      this.pose(b, s, dt, opts.dance?.has(id));
      const z = opts.tv ? 1.8 : top ? 1 : 0.74;
      b.tag.scale.set(3.4 * z, 0.85 * z, 1); if (opts.tv) b.tag.position.y += 1;
      if (opts.star) b.tag.visible = false;
      if (id === opts.lucky && Math.random() < dt * 16) this.burst(b.x, 0.4, b.z, '#ffe04d', 1, 1.2, 4);
    }
    const king = this.birds.get(opts.crown), mine = this.birds.get(me), t = this.t;
    this.crown.visible = !!king?.g.visible;
    if (king) {
      this.crown.position.set(king.x, king.y + king.hop + 1.34 * big * (1 + king.sq) + Math.sin(t * 5) * 0.04, king.z);
      this.crown.rotation.y = t * 1.6; this.crown.scale.setScalar(1.15 * big);
      king.tag.position.y += 0.25;
    }
    this.ring.visible = !!mine?.blob.visible && !!opts.follow;
    if (mine) { this.ring.position.set(mine.x, 0.05, mine.z); this.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.05); this.ring.material.color.set(COLORS[mine.color]); }
    this.arrow.visible = !!opts.you && !!mine?.g.visible;
    if (this.arrow.visible) { this.arrow.position.set(mine.x, mine.y + 3.6 + Math.abs(Math.sin(t * 5)) * 0.5, mine.z); this.arrow.rotation.y = t * 3; }
    for (const s of this.stars) {
      s.age += dt; const k = s.age / 0.24; s.visible = k < 1;
      if (s.visible) { s.scale.setScalar(s.big * (0.45 + 0.55 * Math.min(1, k * 3))); s.material.opacity = 1 - k * k; }
    }
    for (const r of this.puffs) {
      r.age += dt; const k = r.age / 0.32; r.visible = k < 1;
      if (r.visible) { r.scale.setScalar(0.6 + 2 * Math.sqrt(k)); r.material.opacity = 0.8 * (1 - k); }
    }
    this.drawCrystals(dt, opts.frenzy);
    this.drawParts(dt);
    this.drawScenery(dt);
    this.moveCamera(dt, opts, mine);
    this.r.render(this.scene, this.cam);
    this.adapt(dt);
  }
  drawCrystals(dt, frenzy) {
    let i = 0;
    const t = this.t;
    for (const c of this.crystals.values()) {
      if (i >= MAXC) break;
      c.age += dt; c.pop = Math.min(1, c.pop + dt * 5);
      let { x, z } = c, y = 0.3 + Math.sin(t * 3 + c.x) * 0.1;
      const k = c.age / 0.45;
      if (c.from && k < 1) { x = lerp(c.from[0], x, k); z = lerp(c.from[2], z, k); y = lerp(c.from[1], y, k) + Math.sin(k * Math.PI) * 2.6; }
      const [color, size] = CRYSTAL[c.v], s = size * c.pop * (frenzy ? 1.2 + Math.sin(t * 12 + c.x) * 0.1 : 1);
      this.cm.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, t * 2 + c.x, 0.16)), S.setScalar(s * 1.35)));
      this.halo.setMatrixAt(i, M4.compose(P.set(x, 0.03, z), Q.identity(), S.setScalar(s)));
      this.cm.setColorAt(i, COL.set(color)); this.halo.setColorAt(i, COL);
      i++;
    }
    for (const m of [this.cm, this.halo]) { m.count = i; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  drawParts(dt) {
    this.parts = this.parts.filter((p) => (p.age += dt) < p.life);
    this.parts.forEach((p, j) => {
      p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      this.pm.setMatrixAt(j, M4.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(p.long ? E.set(0, p.h, 0) : E.set(this.t * 9 + j, this.t * 7, 0)), S.setScalar(p.s * (1 - p.age / p.life) * 1.3).multiply(STRETCH.set(p.long ? 0.6 : 1, p.long ? 0.6 : 1, p.long || 1))));
      this.pm.setColorAt(j, COL.set(p.c));
    });
    this.pm.count = this.parts.length; this.pm.instanceMatrix.needsUpdate = true; this.pm.instanceColor.needsUpdate = true;
  }
  drawScenery(dt) {
    const t = this.t;
    this.blast += dt; this.warn = Math.max(0, this.warn - dt);
    const k = this.blast / 0.9;
    this.jet.visible = k < 1;
    if (k < 1) { this.jet.scale.set(1 + k * 0.6, 0.01 + 9 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.62), 1 + k * 0.6); this.jet.material.opacity = 0.75 * (1 - k); }
    this.warnRing.visible = this.warn > 0 && this.blastOn;
    this.warnRing.material.opacity = 0.5 + 0.5 * Math.sin(t * 18);
    if (this.warn > 0 && Math.random() < dt * 30) this.burst(0, 0.4, 0, '#b8fbff', 1, 1.5, 5);
    if (this.vent) this.vent.emissiveIntensity = this.warn > 0 ? 2.5 + Math.sin(t * 25) : 1.3;
    this.cloudD.forEach((c, j) => {
      const a = c.a + t * 0.012;
      this.clouds.setMatrixAt(j, M4.compose(P.set(Math.cos(a) * c.r, c.y, Math.sin(a) * c.r), Q.setFromEuler(E.set(0, -a, 0)), S.setScalar(c.s)));
    });
    this.clouds.instanceMatrix.needsUpdate = true;
  }
  /** Winner's close-up: slide the picture so the bird sits beside (or above) the results card. */
  offset(on) {
    if (this.shifted === on) return;
    this.shifted = on;
    const w = innerWidth, h = innerHeight;
    if (!on) this.cam.clearViewOffset();
    else if (w > h) this.cam.setViewOffset(w, h, -w * 0.27, 0, w, h);
    else this.cam.setViewOffset(w, h, 0, h * 0.27, w, h);
  }
  moveCamera(dt, opts, mine) {
    const star = this.birds.get(opts.star);
    this.offset(!!star?.g.visible);
    const aspect = this.cam.aspect, t = this.t;
    let rate = 3;
    if (opts.follow && mine) { // fixed angle, so "up" on the stick is always up on the screen
      const falling = mine.y < -1.2 || !mine.g.visible, d = Math.hypot(mine.x, mine.z);
      rate = falling ? 4 : 9;
      const f = aspect < 1 ? 1.55 : innerHeight < 460 ? 0.94 : 1, k = falling ? Math.min(1, 6 / d) : 0.92, kz = falling ? k : aspect < 1 ? 0.8 : 0.88; // after a fall, look at the island, not the sky
      P.set(mine.x * k, Math.max(0, mine.y) * 0.35, mine.z * kz + (aspect < 1 ? 1.6 : 0.7)); // a little extra view towards the player's side
      S.set(P.x, P.y + 14.2 * f, P.z + 10.8 * f);
    } else if (opts.tv) { // zoom to fit whoever is furthest out, so the birds are as big as possible
      let x0 = -8, x1 = 8, z0 = -8, z1 = 8;
      for (const b of this.birds.values()) if (b.g.visible && b.y > -1) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); }
      const f = Math.max((z1 - z0 + 7) / 41, (x1 - x0 + 8) / (36 * aspect));
      rate = 1.6; P.set((x0 + x1) / 2, 0, (z0 + z1) / 2 + 1.5 * f); S.set(P.x, 37 * f, P.z + 23 * f);
    }
    else if (star?.g.visible) { const a = Math.sin(t * 0.5) * 0.6; const r = aspect < 1 ? 8.6 : 6.8; rate = 5; P.set(star.x, 1.15, star.z); S.set(star.x + Math.sin(a) * r, 3, star.z + Math.cos(a) * r); }
    else if (opts.dance) { P.set(0, 1, 0); S.set(Math.sin(t * 0.25) * 17, 9, Math.cos(t * 0.25) * 17); }
    else { P.set(0, 0, 0); S.set(Math.sin(t * 0.12) * 24, 17, Math.cos(t * 0.12) * 24); }
    const k = 1 - Math.exp(-rate * dt);
    this.look.lerp(P, k); this.camPos.lerp(S, k);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const q = this.shake ** 2 * 0.7;
    this.cam.position.copy(this.camPos).add(P.set(Math.sin(t * 71) * q, Math.sin(t * 83) * q, 0));
    this.cam.lookAt(this.look);
    this.kick = Math.max(0, this.kick - dt * 3.4); // the view widens for a moment on a dash
    const fov = 45 + 7 * Math.sin(this.kick * Math.PI) * this.kick;
    if (Math.abs(fov - this.cam.fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }
  /** Slower tablet? Trade resolution for smoothness, and take it back if it did not help or is no longer needed. */
  adapt(dt) {
    this.perf.n++; this.perf.t += dt;
    if (this.perf.t < 2) return;
    this.fps = this.perf.n / this.perf.t; this.perf = { n: 0, t: 0 };
    const set = (r) => { this.ratio = r; this.resize(); };
    if (this.trial) { // did the last reduction help? If not (battery saver caps at 30), sharpness was lost for nothing.
      if (this.fps < this.trial.fps * 1.12) { set(this.trial.ratio); this.fixed = true; }
      this.trial = null; return;
    }
    if (this.fixed || this.fps < 12) return;
    if (this.fps < 47 && this.ratio > 0.75) { this.trial = { fps: this.fps, ratio: this.ratio }; this.good = 0; this.dropped = (this.dropped || 0) + 1; set(Math.max(0.75, this.ratio * 0.8)); }
    else if (this.fps > 57 && this.ratio < this.maxRatio && (this.good = (this.good || 0) + 1) > 8 * this.dropped) { this.good = 0; set(Math.min(this.maxRatio, this.ratio * 1.25)); }
  }
}
