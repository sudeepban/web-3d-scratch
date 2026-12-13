// Low poly building blocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const gem = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
/** Shapes painted in plain colours and joined into one mesh. */
export function paint(list) {
  return mergeGeometries(list.map(([g, color]) => {
    g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
    const c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }));
}
