import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const rand = (a, b) => a + Math.random() * (b - a);

/** Glowing fireflies drifting over the island (HDR color so they bloom). */
export function createFireflies(count = 160, radius = 5.4) {
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const scale = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * radius;
    pos.set([Math.cos(a) * r, rand(0.5, 2.6), Math.sin(a) * r], i * 3);
    phase[i] = Math.random() * Math.PI * 2;
    scale[i] = rand(0.5, 1.4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aScale;
      uniform float uTime, uPixelRatio;
      varying float vFlicker;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.6 + aPhase * 3.0) * 0.35;
        p.y += sin(uTime * 0.9 + aPhase) * 0.25;
        p.z += cos(uTime * 0.5 + aPhase * 2.0) * 0.35;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 4.5 * aScale * uPixelRatio * (20.0 / -mv.z);
        vFlicker = 0.55 + 0.45 * sin(uTime * 3.0 + aPhase * 10.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vFlicker;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = pow(smoothstep(0.5, 0.0, d), 2.0);
        gl_FragColor = vec4(vec3(1.0, 0.88, 0.45) * 1.8, a * uOpacity * vFlicker);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { object: points, uniforms: material.uniforms };
}

/** Twinkling star field on the sky dome. */
export function createStars(count = 1800, radius = 190) {
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const size = new Float32Array(count);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    do v.randomDirection(); while (v.y < -0.15);
    v.multiplyScalar(radius);
    pos.set([v.x, v.y, v.z], i * 3);
    phase[i] = Math.random() * Math.PI * 2;
    size[i] = Math.random() < 0.08 ? rand(2.2, 3.2) : rand(0.8, 1.8);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) } },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime, uPixelRatio;
      varying float vTw;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio;
        vTw = 0.6 + 0.4 * sin(uTime * 2.0 + aPhase * 7.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(1.4), smoothstep(0.5, 0.1, d) * uOpacity * vTw);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { object: points, uniforms: material.uniforms };
}

/** Low-poly puffy clouds orbiting the island at different heights. */
export function createClouds(count = 18) {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1 });
  const group = new THREE.Group();
  const clouds = [];
  for (let i = 0; i < count; i++) {
    const parts = [];
    const n = 4 + Math.floor(Math.random() * 5);
    for (let j = 0; j < n; j++) {
      const g = new THREE.IcosahedronGeometry(rand(0.7, 1.5), 1);
      g.scale(1, rand(0.55, 0.75), rand(0.8, 1.1));
      g.translate((j - n / 2) * 0.9 + rand(-0.2, 0.2), rand(0, 0.45), rand(-0.45, 0.45));
      parts.push(g);
    }
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.scale.setScalar(rand(1.0, 2.6));
    group.add(mesh);
    const high = Math.random() < 0.45;
    clouds.push({ mesh, radius: rand(26, 60), angle: Math.random() * Math.PI * 2, y: high ? rand(9, 16) : rand(-16, -7), speed: rand(0.006, 0.02), phase: Math.random() * 6 });
  }
  return {
    object: group,
    material,
    update(t, dt) {
      for (const c of clouds) {
        c.angle += c.speed * dt;
        c.mesh.position.set(Math.cos(c.angle) * c.radius, c.y + Math.sin(t * 0.2 + c.phase) * 0.3, Math.sin(c.angle) * c.radius);
        c.mesh.rotation.y = -c.angle;
      }
    },
  };
}

/** A small flock of flapping low-poly birds circling the island. */
export function createBirds(count = 8) {
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.1, 0.55, 0, 0.05, 0, 0, 0.14], 3));
  wing.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#2d3044', side: THREE.DoubleSide, flatShading: true });
  const body = new THREE.ConeGeometry(0.06, 0.38, 4).rotateX(Math.PI / 2);
  const group = new THREE.Group();
  const birds = [];
  for (let i = 0; i < count; i++) {
    const bird = new THREE.Group();
    bird.add(new THREE.Mesh(body, material));
    const right = new THREE.Mesh(wing, material);
    const left = new THREE.Mesh(wing, material);
    left.scale.x = -1;
    bird.add(right, left);
    bird.scale.setScalar(rand(0.8, 1.15));
    group.add(bird);
    birds.push({ bird, right, left, dr: rand(-1.4, 1.4), dy: rand(-0.6, 0.6), da: i * 0.09 + rand(0, 0.05), phase: Math.random() * 6 });
  }
  const next = new THREE.Vector3();
  const place = (out, a, b, t) => out.set(Math.cos(a) * (13 + b.dr), 6.5 + b.dy + Math.sin(t * 0.7 + b.phase) * 0.4, Math.sin(a) * (13 + b.dr));
  return {
    object: group,
    update(t) {
      for (const b of birds) {
        const a = -t * 0.16 - b.da;
        place(b.bird.position, a, b, t);
        place(next, a - 0.02, b, t + 0.1);
        b.bird.lookAt(next);
        const flap = Math.sin(t * 11 + b.phase) * 0.75;
        b.right.rotation.z = flap;
        b.left.rotation.z = -flap;
      }
    },
  };
}
