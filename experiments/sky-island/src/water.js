import * as THREE from 'three';

/** Stylized animated pond: concentric ripples, interference sparkles, depth gradient. */
export function makeWaterMaterial(center, radius) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uNight: { value: 0 },
      uCenter: { value: center },
      uRadius: { value: radius },
      uDeep: { value: new THREE.Color('#1c6aa6') },
      uShallow: { value: new THREE.Color('#86e6f2') },
      uSky: { value: new THREE.Color('#bfe3ff') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight, uRadius;
      uniform vec3 uCenter, uDeep, uShallow, uSky;
      varying vec3 vLocal;
      void main() {
        vec2 q = vLocal.xz - uCenter.xz;
        float r = clamp(length(q) / uRadius, 0.0, 1.0);
        vec2 p = vLocal.xz * 3.0;
        float w = sin(p.x * 2.1 + uTime * 1.3) * sin(p.y * 1.7 - uTime * 1.1)
                + 0.5 * sin((p.x + p.y) * 3.3 + uTime * 2.0);
        float ring = sin(r * 24.0 - uTime * 2.2) * 0.5 + 0.5;
        vec3 col = mix(uDeep, uShallow, smoothstep(0.15, 1.0, r));
        col = mix(col, uSky, 0.22);
        float spark = smoothstep(1.05, 1.4, w + ring * 0.45);
        col += spark * mix(vec3(1.0), vec3(0.55, 0.65, 1.0), uNight) * 0.55;
        col *= mix(1.0, 0.32, uNight);
        gl_FragColor = vec4(col, mix(0.82, 0.96, smoothstep(0.6, 1.0, r)));
      }`,
  });
}
