// Single source of truth for the arena. The server, the client prediction and the
// Blender asset script (via arena.json, written by `npm run arena`) all use it.
// Units are metres, ground is y = 0, +x is screen right and +z is towards the camera.
const polar = (r, deg) => ({ x: +(r * Math.cos((deg * Math.PI) / 180)).toFixed(3), z: +(r * Math.sin((deg * Math.PI) / 180)).toFixed(3) });
const DIAG = [45, 135, 225, 315];

export const ARENA = {
  platforms: [
    { id: 'main', x: 0, z: 0, r: 11 },
    ...DIAG.map((a, i) => ({ id: `islet${i}`, ...polar(19.5, a), r: 4 })),
  ],
  pads: [
    ...DIAG.map((a) => ({ ...polar(9.2, a), r: 0.95, to: polar(18.3, a) })),
    ...DIAG.map((a) => ({ ...polar(21.9, a), r: 0.95, to: polar(5.5, a) })),
  ],
  obstacles: [
    ...[0, 90, 180, 270].map((a) => ({ kind: 'mushroom', ...polar(6.2, a), r: 0.85, bouncy: true })),
    ...[22, 112, 202, 292].map((a) => ({ kind: 'rock', ...polar(8.6, a), r: 0.75, bouncy: false })),
  ],
  geyser: { x: 0, z: 0, r: 1.3 },
};
