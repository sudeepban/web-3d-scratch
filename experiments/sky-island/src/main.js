import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSky } from './sky.js';
import { makeWaterMaterial } from './water.js';
import { createFireflies, createStars, createClouds, createBirds } from './ambient.js';
import './style.css';

// ---------------------------------------------------------------------------
// Renderer / scene / camera
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#bfe3ff', 45, 140);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 600);
const CAM_START = new THREE.Vector3(48, 30, 58);
const CAM_END = new THREE.Vector3(12.5, 6.8, 15);
camera.position.copy(CAM_START);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, -0.3, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 7;
controls.maxDistance = 55;
controls.maxPolarAngle = Math.PI * 0.88; // allow peeking under the island at the crystals
controls.autoRotate = true;
controls.autoRotateSpeed = 0.35;
controls.enablePan = false;

// ---------------------------------------------------------------------------
// Lighting + sky
// ---------------------------------------------------------------------------
const sky = createSky();
scene.add(sky.mesh);

const hemi = new THREE.HemisphereLight('#bfe3ff', '#6b5a48', 1.0);
scene.add(hemi);

const sun = new THREE.DirectionalLight('#fff4e0', 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 80 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

const stars = createStars();
scene.add(stars.object);
const clouds = createClouds();
scene.add(clouds.object);
const birds = createBirds();
scene.add(birds.object);

// Everything that floats with the island lives in `world` so it bobs together.
const world = new THREE.Group();
scene.add(world);
const fireflies = createFireflies();
world.add(fireflies.object);

// ---------------------------------------------------------------------------
// Post-processing
// ---------------------------------------------------------------------------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.4, 0.55, 0.88);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------------------
// Time-of-day palettes
// ---------------------------------------------------------------------------
const palette = (top, horizon, bottom, sunCol, cloud) => ({
  top: new THREE.Color(top), horizon: new THREE.Color(horizon), bottom: new THREE.Color(bottom),
  sun: new THREE.Color(sunCol), cloud: new THREE.Color(cloud),
});
const DAY = palette('#1f6fe0', '#8fcaff', '#5aa6ee', '#fff3dc', '#ffffff');
const DUSK = palette('#2f3a86', '#ff8a5c', '#c86a8a', '#ffad66', '#ffc2a8');
const NIGHT = palette('#040920', '#1c2450', '#10183a', '#9db4ff', '#3a4466');
const MOON = new THREE.Color('#9db4ff');

const smooth = (e0, e1, x) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};
const sunDir = new THREE.Vector3();
const tmp = { top: new THREE.Color(), horizon: new THREE.Color(), bottom: new THREE.Color(), cloud: new THREE.Color() };

// Live handles filled in once the model loads.
const emissive = { window: null, lantern: null, crystals: [] };
const pointLights = { lanterns: [], crystals: [] };
let water = null;
let mixer = null;
let rotorActions = [];
const floaters = [];
const fx = { gust: 0, flare: 0, lightsOn: true, night: 0 };

function applyTimeOfDay(hours, t) {
  const ang = ((hours - 6) / 24) * Math.PI * 2;
  sunDir.set(Math.cos(ang), Math.sin(ang) * 0.9, 0.45).normalize();
  const elev = sunDir.y;
  const night = smooth(0.1, -0.12, elev);
  const dusk = Math.exp(-(((elev - 0.02) / 0.17) ** 2));
  fx.night = night;

  for (const k of ['top', 'horizon', 'bottom', 'cloud']) {
    tmp[k].copy(DAY[k]).lerp(NIGHT[k], night).lerp(DUSK[k], dusk * 0.7);
  }
  sky.uniforms.uTop.value.copy(tmp.top);
  sky.uniforms.uHorizon.value.copy(tmp.horizon);
  sky.uniforms.uBottom.value.copy(tmp.bottom);
  sky.uniforms.uSunColor.value.copy(DUSK.sun).lerp(DAY.sun, smooth(0.0, 0.4, elev));
  sky.uniforms.uSunDir.value.copy(sunDir);
  sky.uniforms.uNight.value = night;
  scene.fog.color.copy(tmp.horizon);
  clouds.material.color.copy(tmp.cloud);

  if (elev > -0.02) {
    sun.position.copy(sunDir).multiplyScalar(35);
    sun.intensity = 3.2 * smooth(-0.02, 0.25, elev);
    sun.color.copy(DUSK.sun).lerp(DAY.sun, smooth(0.02, 0.4, elev));
  } else {
    sun.position.copy(sunDir).multiplyScalar(-35); // moonlight from the opposite side
    sun.intensity = 0.55 * night;
    sun.color.copy(MOON);
  }
  hemi.color.copy(tmp.horizon).lerp(tmp.top, 0.3);
  hemi.groundColor.set('#6b5a48').multiplyScalar(1 - night * 0.65);
  hemi.intensity = 1.0 - 0.6 * night + dusk * 0.15;
  renderer.toneMappingExposure = 1.0 + 0.2 * night;

  // Emissives & practical lights
  const flare = fx.flare;
  const lights = fx.lightsOn ? 1 : 0;
  if (emissive.window) emissive.window.emissiveIntensity = emissive.window.userData.base * (0.08 + 0.92 * night) * lights;
  if (emissive.lantern) emissive.lantern.emissiveIntensity = emissive.lantern.userData.base * (0.05 + 0.95 * night) * lights;
  const pulse = 0.85 + 0.15 * Math.sin(t * 2.2);
  for (const m of emissive.crystals) m.emissiveIntensity = m.userData.base * (0.35 + 0.65 * night) * pulse * (1 + 2.5 * flare);
  for (const l of pointLights.lanterns) l.intensity = 3.5 * night * lights;
  for (const l of pointLights.crystals) l.intensity = l.userData.base * (night * pulse + flare * 1.5);

  bloom.strength = 0.25 + 0.5 * night + 0.7 * flare;
  fireflies.uniforms.uOpacity.value = night;
  stars.uniforms.uOpacity.value = night;
  birds.object.visible = night < 0.6;
  if (water) {
    water.uniforms.uNight.value = night;
    water.uniforms.uSky.value.copy(tmp.horizon);
  }
}

// ---------------------------------------------------------------------------
// Load the Blender export
// ---------------------------------------------------------------------------
const loaderEl = document.getElementById('loader');
const loaderText = document.getElementById('loader-text');
const interactive = [];

new GLTFLoader().load(
  `${import.meta.env.BASE_URL}models/sky_island.glb`,
  (gltf) => {
    const island = gltf.scene;
    world.add(island);

    island.traverse((o) => {
      if (o.isMesh) {
        const m = o.material;
        const glowing = m.emissiveIntensity > 0 && m.emissive && m.emissive.getHex() !== 0;
        o.castShadow = !glowing && m.name !== 'SI_Water';
        o.receiveShadow = true;
        if (glowing && m.userData.base === undefined) {
          m.userData.base = m.emissiveIntensity;
          m.toneMapped = true;
          if (m.name === 'SI_WindowGlow') emissive.window = m;
          else if (m.name === 'SI_LanternGlow') emissive.lantern = m;
          else if (m.name.startsWith('SI_Crystal')) emissive.crystals.push(m);
        }
        if (m.name === 'SI_Water') {
          o.geometry.computeBoundingBox();
          const box = o.geometry.boundingBox;
          const center = box.getCenter(new THREE.Vector3());
          const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
          water = makeWaterMaterial(center, radius);
          o.material = water;
          o.receiveShadow = false;
        }
      }
      if (/^Floater_\d+$/.test(o.name)) {
        floaters.push({ obj: o, baseY: o.position.y, phase: Math.random() * Math.PI * 2, speed: 0.45 + Math.random() * 0.35, spin: (Math.random() - 0.5) * 0.06 });
      }
      if (/^Lantern_\d+$/.test(o.name)) {
        const l = new THREE.PointLight('#ffcf73', 0, 4.5, 2);
        l.position.set(0, 0.72, 0);
        o.add(l);
        pointLights.lanterns.push(l);
      }
      if (o.name === 'Crystal_Pond') {
        const l = new THREE.PointLight('#ff5ec8', 0, 5, 2);
        l.position.set(0, 0.6, 0);
        l.userData.base = 6;
        o.add(l);
        pointLights.crystals.push(l);
      }
      if (/^(Windmill|Windmill_Rotor|Cottage)$/.test(o.name) || o.name.startsWith('Crystal_')) interactive.push(o);
    });

    // Cyan glow washing over the rocky underside from the hanging crystals.
    const under = new THREE.PointLight('#38e8ff', 0, 14, 1.6);
    under.position.set(0.4, -4.5, 0.3);
    under.userData.base = 40;
    world.add(under);
    pointLights.crystals.push(under);

    mixer = new THREE.AnimationMixer(island);
    rotorActions = gltf.animations.map((clip) => {
      const a = mixer.clipAction(clip);
      a.play();
      return a;
    });

    loaderEl.classList.add('done');
    intro.active = true;
  },
  (e) => {
    if (e.total) loaderText.textContent = `Summoning island… ${Math.round((e.loaded / e.total) * 100)}%`;
  },
  (err) => {
    console.error(err);
    loaderText.textContent = 'Could not load the island model.';
  },
);

// ---------------------------------------------------------------------------
// Interaction: hover tooltips + click effects
// ---------------------------------------------------------------------------
const tooltip = document.getElementById('tooltip');
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(9, 9);
let pointerPx = { x: 0, y: 0 };
let downAt = null;
let hovered = null;

const TIPS = {
  windmill: 'Windmill · click for a gust of wind',
  cottage: 'Cottage · click to toggle the lights',
  crystal: 'Sky crystals · click to make them flare',
};
function classify(obj) {
  for (let o = obj; o; o = o.parent) {
    if (o.name === 'Windmill' || o.name === 'Windmill_Rotor') return 'windmill';
    if (o.name === 'Cottage') return 'cottage';
    if (o.name.startsWith('Crystal_')) return 'crystal';
    if (o === world) break;
  }
  return null;
}
function pick() {
  if (!interactive.length) return null;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(world, true).find((h) => h.object.isMesh);
  return hit ? classify(hit.object) : null;
}

canvas.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  pointerPx = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerleave', () => pointer.set(9, 9));
canvas.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
  const kind = pick();
  if (kind === 'windmill') fx.gust = 1;
  if (kind === 'crystal') fx.flare = 1;
  if (kind === 'cottage') fx.lightsOn = !fx.lightsOn;
});

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const ui = {
  clock: document.getElementById('clock'),
  slider: document.getElementById('time'),
  play: document.getElementById('play'),
  skip: document.getElementById('skip'),
  rotate: document.getElementById('rotate'),
};
const DAY_SECONDS = 180;
let hours = 13.5;
let playing = true;
let ffTarget = null;

ui.slider.addEventListener('input', () => {
  hours = parseFloat(ui.slider.value);
  ffTarget = null;
});
ui.play.addEventListener('click', () => {
  playing = !playing;
  ui.play.textContent = playing ? 'Pause' : 'Play';
});
ui.skip.addEventListener('click', () => {
  ffTarget = fx.night > 0.5 ? 9 : 22;
});
ui.rotate.addEventListener('change', () => (controls.autoRotate = ui.rotate.checked));
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') ui.play.click();
});

const crossed = (prev, cur, target) => (cur >= prev ? prev < target && target <= cur : target > prev || target <= cur);
const fmt = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------------------
// Intro fly-in
// ---------------------------------------------------------------------------
const intro = { active: false, t: 0, duration: 4 };
controls.addEventListener('start', () => (intro.active = false));
const easeOutCubic = (x) => 1 - (1 - x) ** 3;

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
const timer = new THREE.Timer();
function frame(timestamp) {
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();

  if (ffTarget !== null) {
    const prev = hours;
    hours = (hours + dt * 7) % 24;
    if (crossed(prev, hours, ffTarget)) {
      hours = ffTarget;
      ffTarget = null;
    }
  } else if (playing) {
    hours = (hours + (dt * 24) / DAY_SECONDS) % 24;
  }
  if (!ui.slider.matches(':active')) ui.slider.value = hours.toFixed(2);
  ui.clock.textContent = fmt(hours);
  ui.skip.textContent = fx.night > 0.5 ? 'Skip to morning' : 'Skip to night';

  fx.gust = Math.max(0, fx.gust - dt * 0.3);
  fx.flare = Math.max(0, fx.flare - dt * 0.45);
  applyTimeOfDay(hours, t);

  if (intro.active) {
    intro.t = Math.min(1, intro.t + dt / intro.duration);
    camera.position.lerpVectors(CAM_START, CAM_END, easeOutCubic(intro.t));
    if (intro.t >= 1) intro.active = false;
  }

  world.position.y = Math.sin(t * 0.5) * 0.18;
  world.rotation.z = Math.sin(t * 0.3) * 0.006;
  for (const f of floaters) {
    f.obj.position.y = f.baseY + Math.sin(t * f.speed + f.phase) * 0.35;
    f.obj.rotation.y += f.spin * dt;
  }
  for (const a of rotorActions) a.timeScale = 1 + fx.gust * 6;
  if (mixer) mixer.update(dt);
  if (water) water.uniforms.uTime.value = t;
  fireflies.uniforms.uTime.value = t;
  stars.uniforms.uTime.value = t;
  clouds.update(t, dt);
  birds.update(t);

  hovered = pick();
  canvas.style.cursor = hovered ? 'pointer' : 'grab';
  tooltip.classList.toggle('show', !!hovered);
  if (hovered) {
    tooltip.textContent = TIPS[hovered];
    tooltip.style.left = `${pointerPx.x}px`;
    tooltip.style.top = `${pointerPx.y}px`;
  }

  controls.update(dt);
  composer.render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
