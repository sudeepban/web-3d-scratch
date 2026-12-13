// Egg Run's 3D view: Flock & Knock's renderer, birds, sparks and frame-rate guard, plus islands in a chain,
// the egg, enemies, warnings on the ground and a camera that keeps you and the egg in the picture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { View } from '../../src/view.js';

import { groundAt } from '../shared/sim.js';
import { EGG_POWERS, AFFIXES } from '../shared/data.js';

const MODELS = { nibbler: 'Nibbler', hedgehog: 'Hedgehog', crow: 'Crow', frog: 'Frog', bandit: 'Bandit', ram: 'Ram', cloud: 'Grumble', mole: 'Mole', baron: 'Baron', stormclaw: 'Stormclaw' };
const SIZE = { nibbler: 1.15, hedgehog: 1.05, crow: 1.25, frog: 1.1, bandit: 1, ram: 1, cloud: 1.05, mole: 1.1, baron: 1.15, stormclaw: 1 };
const HATCH = { none: 'HatchNone', ember: 'HatchEmber', frost: 'HatchFrost', thunder: 'HatchThunder', bouncy: 'HatchBouncy', golden: 'HatchGolden', mossy: 'HatchMossy' };
// Each island of the climb has its own light: morning, noon, dusk with the Baron, then up into the storm.
const SKIES = ['#62b8ff', '#62b8ff', '#57c7e8', '#7fb6ff', '#ee9a8e', '#8f8fe0', '#6f78c8', '#5c62ad', '#3c3f7c'];
const GRASS = ['#ffffff', '#ffffff', '#f6ffd8', '#ffeec2', '#ffd9b8', '#dcd6ff', '#c8ccff', '#b9bcf2', '#a9acdf'];
const F = { UNDER: 1, SPIKY: 2, FROZEN: 4, SLEEP: 8, BURN: 16, STUN: 32, HIT: 64, WIND: 128 };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), COL = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const lerp = (a, b, t) => a + (b - a) * t;
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const glow = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...extra });

export class EggView extends View {
  async load() {
    await super.load();
    const { scene } = await new GLTFLoader().loadAsync('/models/egg.glb');
    this.eg = (n) => scene.getObjectByName(n);
    this.scene.remove(this.scene.getObjectByName('Arena'), this.jet, this.warnRing, this.crown);
    const paint = this.eg('Egg').material; paint.side = THREE.FrontSide;
    const tint = (o) => Object.assign(paint.clone(), o);
    this.mats = { plain: paint, hit: tint({ emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.42 }), ice: tint({ color: new THREE.Color('#8fd8ff'), emissive: new THREE.Color('#2f7fd0'), emissiveIntensity: 0.5 }), burn: tint({ emissive: new THREE.Color('#ff5a1f'), emissiveIntensity: 0.5 }), wind: tint({ emissive: new THREE.Color('#ff2f4f'), emissiveIntensity: 0.45 }) };
    this.isleM = tint({}); this.many = {};
    for (const [n, max, m] of [['Isle', 16, this.isleM], ['Plank', 120], ['Tree', 40], ['Seed', 160], ['Berry', 24]]) {
      const k = new THREE.InstancedMesh(this.eg(n).geometry, m || paint, max);
      k.frustumCulled = false; k.count = 0; k.castShadow = k.receiveShadow = n !== 'Seed' && n !== 'Berry';
      this.many[n] = k; this.scene.add(k);
    }
    for (const n of ['Nest', 'Spring', 'Stall']) { const o = (this[n.toLowerCase()] = this.eg(n).clone()); o.visible = false; o.receiveShadow = true; o.castShadow = true; this.scene.add(o); }
    this.ghostM = new THREE.MeshStandardMaterial({ color: '#dff1ff', transparent: true, opacity: 0.55, emissive: '#7fb0ff', emissiveIntensity: 0.4, depthWrite: false });

    // the egg
    const e = (this.egg = new THREE.Group()), shell = this.eg('Egg').clone(true);
    this.eggM = tint({ roughness: 0.4, emissive: new THREE.Color('#000000') }); shell.material = this.eggM;
    e.add(shell); this.cracks = [1, 2, 3].map((i) => shell.getObjectByName(`EggCrack${i}`));
    this.eggBlob = new THREE.Mesh(this.blobG, this.blobM); this.eggGlow = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 48).rotateX(-Math.PI / 2), glow('#ffffff', 0.5));
    this.eggSafe = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 56).rotateX(-Math.PI / 2), glow('#bfe4ff', 0.8));
    this.fried = new THREE.Group();
    const white = new THREE.Mesh(new THREE.SphereGeometry(1.3, 24, 10).scale(1, 0.09, 0.85), new THREE.MeshStandardMaterial({ color: '#fffdf6' })), yolk = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 12).scale(1, 0.6, 1), new THREE.MeshStandardMaterial({ color: '#ffb81f', roughness: 0.25 }));
    yolk.position.y = 0.12; this.fried.add(white, yolk); this.fried.visible = false;
    this.scene.add(e, this.eggBlob, this.eggGlow, this.eggSafe, this.fried);
    // a soft beam over the nest, so the goal can be seen from far away
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 14, 20, 1, true).translate(0, 7, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#ffe27a') }, a: { value: 0.5 } }, vertexShader: 'varying float h; void main(){ h = position.y / 14.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'uniform vec3 c; uniform float a; varying float h; void main(){ gl_FragColor = vec4(c, a * (1. - h) * (1. - h)); }' }));
    this.scene.add(this.beam);

    Object.assign(this, { foes: new Map(), loot: new Map(), zones: [], lobs: [], bolts: [], shields: [], feathers: [], hatchling: null, mood: 0, powers: {} });
    const disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), ring = new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2), strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    const edge = glow('#ff2f4f', 0.9), fill = glow('#ff2f4f', 0.42), base = glow('#ff2f4f', 0.18);
    this.zoneKit = { disc, ring, strip, edge, fill, base };
    this.boltM = glow('#d9f4ff', 1); this.boltG = new THREE.CylinderGeometry(0.13, 0.05, 1, 6, 4).translate(0, 0.5, 0);
    const pos = this.boltG.attributes.position; for (let i = 0; i < pos.count; i++) { const k = Math.round(pos.getY(i) * 4); pos.setX(i, pos.getX(i) + [0, 0.35, -0.3, 0.25, 0][k]); }
    this.bars = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false }), 80);
    this.bars.setColorAt(0, COL.set('#fff')); this.bars.frustumCulled = false; this.bars.renderOrder = 11; this.scene.add(this.bars);
    this.sun = this.scene.children.find((o) => o.isDirectionalLight); this.scene.add(this.sun.target);
    if (this.world) this.setWorld(this.world, this.stage);
  }
  setArena() { /* Flock & Knock's island is not used here */ }
  hasGround(x, z) { return !!this.world && groundAt(this.world, x, z, 0.1); }

  setWorld(w, stage) {
    this.world = w; this.stage = stage;
    if (!this.many) return; // models still loading
    const put = (m, list) => { m.count = list.length; list.forEach(([x, y, z, ry, sx, sy, sz], i) => m.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(sx, sy, sz)))); m.instanceMatrix.needsUpdate = true; };
    put(this.many.Isle, w.platforms.map((p, i) => [p.x, 0, p.z, i * 1.3, p.r / 6, 0.7 + p.r / 20, p.r / 6]));
    put(this.many.Plank, w.bridges.flatMap((b) => { const len = Math.hypot(b.x2 - b.x1, b.z2 - b.z1), n = Math.round(len), h = Math.atan2(-(b.z2 - b.z1), b.x2 - b.x1); return Array.from({ length: n }, (_, i) => [b.x1 + ((b.x2 - b.x1) * i) / n, 0.01, b.z1 + ((b.z2 - b.z1) * i) / n, h, len / n, 1, 1]); }).slice(0, 120));
    const of = (k) => w.obstacles.filter((o) => o.kind === k);
    put(this.many.Tree, of('tree').map((o, i) => [o.x, 0, o.z, i * 2, 1, 0.85 + (i % 4) * 0.12, 1]));
    const old = (name, list) => { for (const m of this.placed[name]) put(m, list); };
    old('Mushroom', of('mushroom').map((o, i) => [o.x, 0, o.z, i * 2, 0.85, 0.85, 0.85])); old('Stone', of('rock').map((o, i) => [o.x, 0, o.z, i * 2, 0.85, 0.85, 0.85]));
    old('Pad', w.pads.map((p) => [p.x, 0, p.z, Math.atan2(p.z - p.to.z, p.to.x - p.x), 1, 1, 1])); old('Islet', []); old('Path', []);
    this.nest.visible = !!w.goal; if (w.goal) this.nest.position.set(w.goal.x, 0, w.goal.z);
    this.spring.visible = w.type === 'spring'; this.stall.visible = w.type === 'market'; this.spring.position.set(0, 0, w.lobby ? -2.5 : -2); this.stall.position.set(0, 0, -2.5);
    this.skyTo.set(SKIES[stage] || SKIES[0]); this.isleM.color.set(GRASS[stage] || '#fff');
    // one shadow map, stretched over however long this island chain is
    const xs = w.platforms.flatMap((p) => [p.x - p.r, p.x + p.r]), zs = w.platforms.flatMap((p) => [p.z - p.r, p.z + p.r]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, half = Math.max(Math.max(...xs) - cx, Math.max(...zs) - cz) + 4;
    this.sun.position.set(cx - 14, 34, cz + 12); this.sun.target.position.set(cx, 0, cz); this.sun.target.updateMatrixWorld();
    Object.assign(this.sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 90 + half * 2 }); this.sun.position.sub(this.sun.target.position).setLength(45 + half).add(this.sun.target.position);
    this.sun.shadow.camera.updateProjectionMatrix(); this.sun.shadow.normalBias = 0.02 + half * 0.0012;
    this.r.shadowMap.needsUpdate = true;
    for (const f of this.foes.values()) this.dropFoe(f);
    this.foes.clear(); this.loot.clear(); this.zones.forEach((z) => this.scene.remove(z.g)); this.zones = []; this.lobs.forEach((l) => this.scene.remove(l.m)); this.lobs = []; this.setHatchling(null); this.fried.visible = false; this.jump = true;
  }
  /** Nothing in front of the camera for the last picture. */
  clearAround(at) {
    for (const m of [this.many.Tree, ...this.placed.Mushroom, ...this.placed.Stone, ...this.placed.Pad]) {
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M4); P.setFromMatrixPosition(M4); if (Math.hypot(P.x - at.x, P.z - at.z - 2) < 7) m.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
      m.instanceMatrix.needsUpdate = true;
    }
    this.r.shadowMap.needsUpdate = true;
    return at;
  }
  setPowers(powers, element) {
    this.powers = powers;
    if (!this.eggM) return;
    const c = element !== 'none' ? EGG_POWERS[element].color : '#ffffff';
    this.eggM.color.set('#ffffff').lerp(COL.set(c), element === 'none' ? 0 : 0.55); this.eggM.emissive.set(c); this.eggM.emissiveIntensity = element === 'none' ? 0 : 0.22;
    this.eggColor = c; this.aura = (powers.ember || 0) + (powers.frost || 0) ? 3 + 0.5 * ((powers.ember || 0) + (powers.frost || 0)) : 0;
  }
  setHatchling(kind) {
    if (this.hatchling) this.scene.remove(this.hatchling);
    this.hatchling = null;
    if (!kind || !this.eg) return;
    this.hatchling = this.eg(HATCH[kind]).clone(); this.hatchling.scale.setScalar(1.15); this.scene.add(this.hatchling); this.hatchT = 0;
  }

  // --- things that come and go -------------------------------------------------
  makeFoe(type, affix) {
    const g = this.eg(MODELS[type]).clone(true), n = MODELS[type], get = (k) => g.getObjectByName(n + k);
    const f = { type, affix, g, meshes: [], wl: get('WL'), wr: get('WR'), spikes: get('Spikes'), al: get('ArmL'), ar: get('ArmR'), x: 0, y: 0, z: 0, h: 0, walk: Math.random() * 6, spike: 0.35, size: SIZE[type] * (affix === 'giant' ? 1.8 : affix ? 1.3 : 1), sp: 0, boss: type === 'baron' || type === 'stormclaw', tall: { baron: 4.2, stormclaw: 3.2, ram: 2, crow: 1.3 }[type] || 1.7, pop: 0 };
    g.traverse((o) => { if (o.isMesh) f.meshes.push(o); });
    f.blob = new THREE.Mesh(this.blobG, this.blobM); f.blob.renderOrder = 1;
    if (type === 'mole') { f.mound = this.eg('Mound').clone(); this.scene.add(f.mound); }
    if (affix) { f.cv = document.createElement('canvas'); f.cv.width = 256; f.cv.height = 64; f.tex = new THREE.CanvasTexture(f.cv); f.tex.colorSpace = THREE.SRGBColorSpace; f.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: f.tex, depthTest: false, fog: false })); f.tag.scale.set(3.4, 0.85, 1); f.tag.renderOrder = 10; View.prototype.label.call(this, f, `${AFFIXES[affix].icon} ${AFFIXES[affix].name}`, true); this.scene.add(f.tag); }
    this.scene.add(g, f.blob);
    return f;
  }
  dropFoe(f) { this.scene.remove(f.g, f.blob); if (f.mound) this.scene.remove(f.mound); if (f.tag) { this.scene.remove(f.tag); f.tex.dispose(); f.tag.material.dispose(); } }
  addLoot([id, x, z, v]) { this.loot.set(id, { x, z, v, age: 0 }); }
  takeLoot(id, by) {
    const c = this.loot.get(id), b = this.birds.get(by);
    this.loot.delete(id);
    if (c && b) { this.burst(c.x, 0.5, c.z, c.v ? '#ffd02e' : '#7b7bff', 5, 3); this.squash(by, 1.6); }
  }
  dropZone(id) { this.zones = this.zones.filter((z) => { if (z.id === id) this.scene.remove(z.g); return z.id !== id; }); }
  addZone({ z: at, x, r, t, line, n }) {
    const z = at;
    const k = this.zoneKit, g = new THREE.Group(), add = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    g.position.set(x, 0.07, z); g.renderOrder = 2;
    let fill;
    if (line) { g.rotation.y = line[0]; const b = add(k.strip, k.base); b.scale.set(r * 2, 1, line[1]); fill = add(k.strip, k.fill); fill.scale.set(r * 2, 1, 0.01); for (const s of [-1, 1]) { const e = add(k.strip, k.edge); e.scale.set(0.1, 1, line[1]); e.position.x = s * r; } }
    else { add(k.disc, k.base).scale.setScalar(r); add(k.ring, k.edge).scale.setScalar(r); fill = add(k.disc, k.fill); fill.scale.setScalar(0.01); }
    fill.position.y = 0.01; this.scene.add(g); this.zones.push({ id: n, g, fill, r, line, t, age: 0 });
  }
  lob({ id, x, z, t, kind }) {
    const f = this.foes.get(id), m = kind === 'bomb' ? this.eg('Bomb').clone() : new THREE.Mesh(this.bubbleG, this.lobM ??= new THREE.MeshStandardMaterial({ color: '#9be86a', roughness: 0.2, transparent: true, opacity: 0.85 }));
    m.scale.setScalar(kind === 'bomb' ? 1.3 : 0.4); this.scene.add(m);
    this.lobs.push({ m, x0: f?.x ?? x, z0: f?.z ?? z, y0: (f?.tall ?? 1) * 0.6, x, z, t, age: 0, kind });
  }
  bolt(x, z, x2, z2) {
    const m = new THREE.Mesh(this.boltG, this.boltM); m.frustumCulled = false;
    if (x2 === undefined) { m.position.set(x, 0, z); m.scale.set(2.4, 11, 2.4); m.rotation.y = Math.random() * 6; this.burst(x, 0.3, z, '#fff6a8', 10, 6, 5); }
    else { const d = Math.hypot(x2 - x, z2 - z); m.position.set(x, 0.8, z); m.quaternion.setFromUnitVectors(UP, P.set((x2 - x) / (d || 1), 0, (z2 - z) / (d || 1))); m.scale.set(1, d, 1); }
    this.scene.add(m); this.bolts.push({ m, age: 0 });
  }
  ringAt(x, z, color, size = 3) { // an expanding ring, borrowed from the dash dust
    const r = this.puffs.reduce((m, k) => (k.age > m.age ? k : m));
    r.age = 0; r.position.set(x, 0.1, z); this.burst(x, 0.3, z, color, 14, size * 2.2, 4, 1.2);
  }
  boom(x, z, r, color = '#ffb52e') { this.ringAt(x, z, color, r); this.burst(x, 0.6, z, '#ffffff', 10, 6, 7, 1.6); this.burst(x, 0.5, z, color, 16, 5, 6, 1.8); this.jolt(x, z, 0.5); }
  /** The ground shakes only close to whatever hit it. */
  jolt(x, z, much, reach = 9) { const d = Math.hypot(x - this.look.x, z - this.look.z); if (d < reach) this.shake = Math.max(this.shake, much * (1 - d / reach)); }
  dash(id, own) { const was = this.shake; super.dash(id, own); this.shake = was; } // the camera's kick is enough
  impact(a, f, color, big) { super.impact(a, f, color, big); a.hold = 0; }
  breakEgg(at) { this.fried.position.set(at.x, 0.06, at.z); this.fried.visible = true; this.egg.visible = false; this.burst(at.x, 1, at.z, '#fffdf6', 40, 6, 7, 1.8); this.burst(at.x, 1, at.z, '#ffb81f', 24, 4, 6, 1.6); }

  // --- every frame ----------------------------------------------------------------
  label(b, text, gold) { super.label(b, text + (b.extra || ''), gold || b.holds); }
  pose(b, s, dt, dance) {
    super.pose(b, s, dt, dance);
    const ghost = !!(s.flags & 32), dead = s.flags & 1; b.gone = !!dead; // not the same as invisible: a bird that cannot be hurt blinks
    if (ghost !== !!b.ghost) {
      b.ghost = ghost;
      b.g.traverse((o) => { if (!o.isMesh) return; if (ghost) { o.userData.was = o.material; o.material = this.ghostM; } else if (o.userData.was) o.material = o.userData.was; });
    }
    if (ghost) { b.g.scale.multiplyScalar(0.68); b.g.position.y += 0.45 + Math.sin(this.t * 4 + b.color) * 0.18; b.blob.visible = false; b.tag.position.y -= 0.3; }
    else if (s.flags & 8 && !dead) b.g.scale.multiplyScalar(1 + Math.sin(this.t * 18) * 0.07); // a quick pulse: cannot be hurt right now. Never hidden, or people lose themselves
    b.hat.visible = !ghost && !b.holds; b.crest.visible = false;
    if (b.holds) { b.wl.rotation.z = 2.5 + Math.sin(b.walk) * 0.12; b.wr.rotation.z = -2.5 + Math.sin(b.walk) * 0.12; b.tag.position.y += 1.75; }
  }
  /** Called by the base class once per frame, before the camera moves. */
  drawScenery(dt) {
    const t = this.t, W = this.now;
    if (!this.foes) return;
    const at = this.look;
    this.cloudD.forEach((c, j) => {
      const a = c.a + t * 0.012;
      this.clouds.setMatrixAt(j, M4.compose(P.set(at.x + Math.cos(a) * (c.r + 6), c.y, at.z + Math.sin(a) * (c.r + 6)), Q.setFromEuler(E.set(0, -a, 0)), S.setScalar(c.s)));
    });
    this.clouds.instanceMatrix.needsUpdate = true;
    if (!W) return;
    this.drawEgg(dt, W); this.drawFoes(dt, W); this.drawLoot(dt, t); this.drawWarnings(dt); this.drawExtras(dt, W, t);
  }
  drawEgg(dt, W) {
    const e = W.egg, t = this.t, g = this.egg, holder = this.birds.get(e.holder);
    const show = !W.hatched && !this.fried.visible && !!this.world;
    g.visible = show; this.eggBlob.visible = show && e.y > 0.05 && !holder && this.hasGround(e.x, e.z); this.eggGlow.visible = show; this.eggSafe.visible = show && W.ghosts;
    if (this.beam.visible = !!(W.goalOpen && this.world?.goal)) { this.beam.position.set(this.world.goal.x, 0, this.world.goal.z); this.beam.material.uniforms.a.value = 0.42 + Math.sin(t * 3) * 0.12; }
    if (!show) return;
    let { x, y, z } = e;
    if (holder?.g.visible !== undefined && holder) { x = holder.x; z = holder.z; y = holder.y + 1.22 * (1 + holder.sq * 0.8) + Math.abs(Math.sin(holder.walk)) * 0.1; }
    const air = e.state === 'a', wob = holder ? Math.sin(holder.walk) * 0.1 * Math.min(1, holder.sp / 5) : 0, sit = !holder && !air ? Math.sin(t * 2.2) * 0.05 + (e.hp / e.max < 0.3 ? Math.sin(t * 22) * 0.05 : 0) : 0;
    g.position.set(x, y, z); g.rotation.set(air ? t * 7 : wob * 0.6, t * (air ? 3 : 0), wob + sit);
    if (air) { g.position.y -= 0.6; g.children[0].position.y = -0.6; g.position.y += 0.6; } else g.children[0].position.y = 0;
    this.squish = lerp(this.squish || 1, 1, 1 - Math.exp(-10 * dt)); g.scale.set(1 / Math.sqrt(this.squish), this.squish, 1 / Math.sqrt(this.squish));
    const hurt = 1 - e.hp / e.max; this.cracks.forEach((c, i) => { c.visible = hurt > [0.2, 0.45, 0.7][i]; });
    this.eggBlob.position.set(x, 0.04, z);
    const on = this.hasGround(x, z), r = this.aura || 1.15 + Math.sin(t * 4) * 0.06;
    this.eggGlow.visible = on; this.eggGlow.position.set(x, 0.055, z); this.eggGlow.scale.setScalar(r); this.eggGlow.material.color.set(this.eggColor || '#fff');
    this.eggSafe.position.set(x, 0.05, z); this.eggSafe.scale.setScalar(W.reviveR); this.eggSafe.visible &&= on;
    const P2 = this.powers;
    if (P2.ember && Math.random() < dt * 14) this.burst(x, y + 1, z, Math.random() < 0.5 ? '#ff6a3c' : '#ffd02e', 1, 1.2, 4, 1.2);
    if (P2.frost && Math.random() < dt * 8) this.burst(x, y + 1.4, z, '#dff6ff', 1, 1.6, 1);
    if (P2.thunder && Math.random() < dt * 9) this.burst(x, y + 0.9, z, '#ffe14d', 1, 4, 3, 0.8);
    if (P2.golden && Math.random() < dt * 6) this.burst(x, y + 1, z, '#ffe27a', 1, 1.5, 3, 0.8);
    if (air) this.burst(x, y + 0.6, z, this.eggColor || '#ffffff', 1, 0.5, 0.5, 1.3);
  }
  drawFoes(dt, W) {
    const t = this.t; let n = 0;
    const bar = (x, y, z, w, h, c) => { if (n >= 80) return; this.bars.setMatrixAt(n, M4.compose(P.set(x, y, z), this.cam.quaternion, S.set(w, h, 1))); this.bars.setColorAt(n++, COL.set(c)); };
    for (const [id, f] of this.foes) if (!W.foes.has(id)) { this.dropFoe(f); this.foes.delete(id); }
    for (const [id, s] of W.foes) {
      let f = this.foes.get(id);
      if (!f) { this.foes.set(id, (f = this.makeFoe(s.type, s.affix))); Object.assign(f, { x: s.x, y: s.y, z: s.z, h: s.h }); if (!f.mound) this.burst(s.x, 0.5, s.z, '#ffffff', 8, 3, 3, 1.4); }
      const sp = Math.hypot(s.x - f.x, s.z - f.z) / Math.max(dt, 0.001), fl = s.flags, still = fl & (F.FROZEN | F.SLEEP | F.STUN);
      Object.assign(f, { x: s.x, y: s.y, z: s.z, hp: s.hp }); f.sp = lerp(f.sp, Math.min(sp, 14), 0.2); f.h = turn(f.h, s.h, 1 - Math.exp(-12 * dt)); f.pop = Math.min(1, f.pop + dt * 4);
      const under = fl & F.UNDER, g = f.g, run = Math.min(1, f.sp / 3); f.walk += dt * (3 + f.sp * 2.2);
      g.visible = !under; f.blob.visible = !under && this.hasGround(s.x, s.z); f.blob.position.set(s.x, 0.04, s.z); f.blob.scale.setScalar(f.size * (f.boss ? 1.7 : 1) * Math.max(0.4, 1 - s.y * 0.1));
      if (f.mound) { f.mound.visible = !!under; f.mound.position.set(s.x, Math.sin(t * 22) * 0.04, s.z); f.mound.rotation.y = t * 2; f.mound.scale.setScalar(f.size); if (under && Math.random() < dt * 9) this.burst(s.x, 0.2, s.z, '#a8704a', 1, 2, 4, 1.2); }
      const w = Math.sin(f.walk), fly = f.type === 'crow' || f.type === 'cloud' || (f.type === 'stormclaw' && s.y > 0.2), hop = f.type === 'frog' || f.type === 'nibbler' ? Math.abs(w) * 0.28 * run : Math.abs(w) * 0.07 * run;
      const k = f.size * (0.2 + 0.8 * f.pop) * (fl & F.WIND ? 1 + Math.sin(t * 40) * 0.05 : 1), flat = fl & F.STUN ? 0.86 + Math.sin(t * 9) * 0.04 : 1;
      g.scale.set(k * (2 - flat), k * flat, k * (2 - flat)); g.position.set(s.x + (fl & F.WIND ? Math.sin(t * 60) * 0.05 : 0), s.y + (still ? 0 : hop) + (fly ? Math.sin(t * 3 + id) * 0.15 : 0), s.z);
      g.rotation.set(f.type === 'crow' && s.y < 1.2 && f.sp > 8 ? 0.35 : 0, f.h + (fl & F.STUN && !(fl & F.FROZEN) ? Math.sin(t * 7) * 0.35 : 0), fl & F.SLEEP ? 0.35 : w * 0.09 * run);
      const flap = fl & F.SLEEP ? -0.5 : f.sp > 12 ? -0.15 : fly ? Math.sin(t * (f.boss ? 7 : 14) + id) * 0.6 : 0.9; // folded while resting on the ground
      if (f.wl) { f.wl.rotation.z = fly ? flap : -1.1; f.wr.rotation.z = fly ? -flap : 1.1; }
      if (f.spikes) { f.spike = lerp(f.spike, fl & F.SPIKY ? 1.12 : 0.42, 1 - Math.exp(-16 * dt)); f.spikes.scale.setScalar(f.spike); }
      if (f.al) { const up = this.thief === id ? -2.4 : fl & F.STUN ? 0.5 : w * 0.5 * run; f.al.rotation.x = up; f.ar.rotation.x = this.thief === id ? up : -up; }
      const mat = fl & F.HIT ? this.mats.hit : fl & F.FROZEN ? this.mats.ice : fl & F.WIND && Math.sin(t * 24) > 0 ? this.mats.wind : fl & F.BURN ? this.mats.burn : this.mats.plain;
      if (f.mat !== mat) { f.mat = mat; for (const m of f.meshes) m.material = mat; }
      if (fl & F.BURN && Math.random() < dt * 12) this.burst(s.x, 0.8, s.z, '#ff8a1f', 1, 1, 4);
      if (fl & F.SLEEP && Math.random() < dt * 3) this.burst(s.x, f.tall * f.size, s.z, '#c9b3ff', 1, 0.6, 3, 1.4);
      if (fl & F.STUN && !f.boss && Math.random() < dt * 5) this.burst(s.x, f.tall * f.size, s.z, '#ffe27a', 1, 1.5, 1.5);
      if (f.tag) { f.tag.visible = !under; f.tag.position.set(s.x, s.y + f.tall * f.size + 0.75, s.z); }
      if (!f.boss && s.hp < 0.999 && !under) { const wd = 1.1 * Math.min(1.6, f.size), y = s.y + f.tall * f.size + 0.2, R = P.set(1, 0, 0).applyQuaternion(this.cam.quaternion), ox = s.x - (R.x * wd) / 2, oz = s.z - (R.z * wd) / 2; bar(ox, y, oz, wd, 0.2, '#2a2350'); bar(ox, y, oz + 0.02, wd * s.hp, 0.13, '#ff4f7b'); }
    }
    this.bars.count = n; this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true;
  }
  drawLoot(dt, t) {
    const n = { Seed: 0, Berry: 0 };
    for (const c of this.loot.values()) {
      c.age += dt; const k = c.v ? 'Seed' : 'Berry', m = this.many[k], pop = Math.min(1, c.age * 4);
      if (n[k] >= m.instanceMatrix.count) continue;
      const old = c.age > 21 && Math.sin(t * 16) > 0 ? 0.5 : 1;
      m.setMatrixAt(n[k]++, M4.compose(P.set(c.x, 0.45 + Math.sin(t * 3 + c.x) * 0.1 + Math.sin(pop * Math.PI) * 0.9, c.z), Q.setFromEuler(E.set(0.25, t * 2 + c.z, 0)), S.setScalar((c.v > 1 ? 1.7 : c.v ? 1.15 : 1.5) * pop * old)));
    }
    for (const k of ['Seed', 'Berry']) { this.many[k].count = n[k]; this.many[k].instanceMatrix.needsUpdate = true; }
  }
  drawWarnings(dt) {
    this.zoneKit.edge.opacity = 0.65 + Math.sin(this.t * 22) * 0.3;
    this.zones = this.zones.filter((z) => {
      const k = (z.age += dt) / z.t;
      if (k >= 1) { this.scene.remove(z.g); return false; }
      if (z.line) z.fill.scale.z = Math.max(0.01, z.line[1] * k); else z.fill.scale.setScalar(Math.max(0.01, z.r * k));
      return true;
    });
    this.lobs = this.lobs.filter((l) => {
      const k = (l.age += dt) / l.t;
      if (k >= 1) { this.scene.remove(l.m); if (l.kind === 'bubble') this.burst(l.x, 0.4, l.z, '#b6f08a', 12, 4, 4, 1.3); return false; }
      l.m.position.set(lerp(l.x0, l.x, k), lerp(l.y0, 0.3, k) + Math.sin(k * Math.PI) * 4.5, lerp(l.z0, l.z, k)); l.m.rotation.x += dt * 7;
      return true;
    });
    this.bolts = this.bolts.filter((b) => { b.age += dt; if (b.age > 0.16) { this.scene.remove(b.m); return false; } b.m.scale.x = b.m.scale.z = 2 * (1 - b.age / 0.18) + 0.2; return true; });
  }
  drawExtras(dt, W, t) {
    // shields
    while (this.shields.length < W.shields.length) { const m = new THREE.Mesh(this.bubbleG, this.bubbleM); m.renderOrder = 8; this.scene.add(m); this.shields.push(m); }
    this.shields.forEach((m, i) => { const s = W.shields[i], b = s && this.birds.get(s[0]); m.visible = !!b; if (b) { m.position.set(b.x, 0.4, b.z); m.scale.setScalar(lerp(m.scale.x, s[1], 0.25)); } else m.scale.setScalar(0.2); });
    // whirling feathers
    let i = 0;
    for (const [id, o] of W.orbits) {
      const b = this.birds.get(id); if (!b) continue;
      for (let k = 0; k < o.n; k++, i++) {
        const m = (this.feathers[i] ||= (() => { const f = this.eg('Feather').clone(); this.scene.add(f); return f; })()), a = o.a + (k / o.n) * Math.PI * 2;
        m.visible = true; m.position.set(b.x + Math.cos(a) * 2.1, 0.8, b.z + Math.sin(a) * 2.1); m.rotation.set(1.3, -a, 0.5, 'YXZ');
      }
    }
    for (; i < this.feathers.length; i++) this.feathers[i].visible = false;
    const h = this.hatchling;
    if (h && W.hatched) { // straight out of the shell: grows, hops, and follows along
      this.hatchT += dt; const e = W.egg, moving = Math.hypot(e.x - h.position.x, e.z - h.position.z) / Math.max(dt, 0.001) > 0.8;
      h.position.set(e.x, Math.abs(Math.sin(t * (moving ? 9 : 4))) * (moving ? 0.35 : 0.12), e.z); h.rotation.y = turn(h.rotation.y, e.hp, 0.15); h.scale.setScalar(1.15 * Math.min(1, 0.2 + this.hatchT * 1.4) * (1 + 0.2 * Math.max(0, Math.sin(this.hatchT * 9)) * Math.max(0, 1 - this.hatchT)));
      this.eggSafe.visible = W.ghosts; this.eggSafe.position.set(e.x, 0.05, e.z); this.eggSafe.scale.setScalar(W.reviveR);
    }
    if (W.wind && Math.random() < dt * 60) { const [wx, wz] = W.wind, b = this.look; this.parts.push({ x: b.x + (Math.random() - 0.5) * 24 - wx * 2, y: 0.5 + Math.random() * 2, z: b.z + (Math.random() - 0.5) * 20 - wz * 2, c: '#ffffff', vx: wx * 5, vz: wz * 5, vy: 4, life: 0.6, age: 0, s: 0.8, long: 8, h: Math.atan2(wx, wz) }); }
  }
  moveCamera(dt, opts, mine) {
    const W = this.now, e = W?.egg, star = this.birds.get(opts.star), aspect = this.cam.aspect, t = this.t, near = (b) => !e || Math.hypot(b.x - e.x, b.z - e.z) < 22;
    this.offset(!!star?.g.visible || !!opts.over);
    let rate = 5;
    if (star?.g.visible) { const a = Math.sin(t * 0.5) * 0.6, r = aspect < 1 ? 8.6 : 6.8; P.set(star.x, 1.15, star.z); S.set(star.x + Math.sin(a) * r, 3, star.z + Math.cos(a) * r); }
    else if (opts.follow && mine) {
      const lost = mine.y < -1.2 || mine.gone; // after a fall, look at the egg instead of the sky
      let x = mine.x, z = mine.z;
      if (e) { const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) || 1, k = lost ? d : Math.min(d * 0.3, 3); x += (dx / d) * k; z += (dz / d) * k; }
      const boss = [...this.foes.values()].find((f) => f.boss); // and lean towards the boss, so it is never a surprise
      if (boss && !lost) { const dx = boss.x - x, dz = boss.z - z, d = Math.hypot(dx, dz) || 1, k = aspect < 1 ? Math.min(d * 0.12, 1.1) : Math.min(d * 0.25, 3); x += (dx / d) * k; z += (dz / d) * k; }
      rate = lost ? 3 : boss ? 5 : 8;
      const f = (aspect < 1 ? 1.6 : innerHeight < 460 ? 1.02 : 1.08) * (opts.boss ? 1.2 : 1);
      P.set(x, Math.max(0, lost ? 0 : mine.y) * 0.35, z + (aspect < 1 ? 1.2 : -0.6)); S.set(P.x, P.y + 15 * f, P.z + 10.8 * f);
    } else if (opts.tv && e) { // the sofa view: the egg and everybody around it
      let x0 = e.x - 6, x1 = e.x + 6, z0 = e.z - 6, z1 = e.z + 4;
      for (const b of [...this.birds.values(), ...[...this.foes.values()].filter((f) => f.boss)]) if (!b.gone && b.y > -1 && near(b)) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); }
      const f = Math.max((z1 - z0 + 8) / 22, (x1 - x0 + 9) / (21 * aspect)); rate = 2;
      P.set((x0 + x1) / 2, 0, (z0 + z1) / 2); S.set(P.x, 19 * f, P.z + 13 * f);
    } else if (opts.over) { // the last picture: everybody round the hatchling, or round what is left of the egg
      const a = Math.sin(t * 0.4) * 0.3, r = (aspect < 1 ? 14.5 : 9.8) * (1 + 0.07 * Math.max(0, this.birds.size - 3)); rate = 3;
      P.set(opts.over.x, 1.2, opts.over.z); S.set(P.x + Math.sin(a) * r, 3.9, P.z + Math.cos(a) * r);
    } else { // between islands, in the lobby and at the end: drift round the egg
      const a = Math.sin(t * 0.18) * 0.7, r = aspect < 1 ? 15 : 11.5; rate = 2.5;
      P.set(e?.x ?? 0, 1.1, e?.z ?? 0); S.set(P.x + Math.sin(a) * r, 6.4, P.z + Math.cos(a) * r);
    }
    const k = this.jump ? 1 : 1 - Math.exp(-rate * dt); this.jump = false;
    this.look.lerp(P, k); this.camPos.lerp(S, k);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const q = this.shake ** 2 * 0.7;
    this.cam.position.copy(this.camPos).add(P.set(Math.sin(t * 71) * q, Math.sin(t * 83) * q, 0)); this.cam.lookAt(this.look);
    this.kick = Math.max(0, this.kick - dt * 3.4);
    const fov = 45 + 7 * Math.sin(this.kick * Math.PI) * this.kick;
    if (Math.abs(fov - this.cam.fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }
}

