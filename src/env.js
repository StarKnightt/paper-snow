// Light and camera. One sun drives everything: the key light, the shadow map, the sky glow and the fog tint.
// dawn = 0 is the blue-pink hour before sunrise, dawn = 1 is the sun over the hill.
import { m4, mul, persp, ortho, lookAt, invert, lerp, sin, cos, PI, round } from './math.js';
import { SUNAZ } from './world.js';

const D = PI / 180;
// [before sunrise, sun up], linear light
const K = {
  sunC: [[0.26, 0.17, 0.22], [2.7, 1.15, 0.4]],
  skyC: [[0.15, 0.22, 0.49], [0.22, 0.34, 0.7]],
  gndC: [[0.08, 0.1, 0.2], [0.24, 0.19, 0.2]],
  fogC: [[0.3, 0.32, 0.58], [0.72, 0.47, 0.42]],
  skyA: [[0.07, 0.14, 0.4], [0.13, 0.33, 0.8]],
  skyB: [[0.72, 0.36, 0.42], [0.52, 0.27, 0.22]],
  sunG: [[1.0, 0.42, 0.1], [1.7, 0.4, 0.07]],
};
export const E = {
  vp: m4(), sv: m4(), inv: m4(), cam: [0, 0, 0], sun: [0, 1, 0], disc: [0, 1, 0], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, -1],
  pl: new Float32Array(24), pc: new Float32Array(18), fog: 0.011, exp: 0.85, rim: 0, t: 0, dawn: 0, soft: 1,
};
export function setDawn(t) {
  E.dawn = t;
  for (const k in K) E[k] = K[k][0].map((a, i) => lerp(a, K[k][1][i], t));
  const el = lerp(25, 14, t) * D, de = lerp(-7, 10.5, t) * D;
  E.sun = [cos(el) * sin(SUNAZ), sin(el), cos(el) * cos(SUNAZ)];
  E.disc = [cos(de) * sin(SUNAZ), sin(de), cos(de) * cos(SUNAZ)];
  E.fog = lerp(0.0105, 0.0085, t); E.exp = lerp(1.0, 0.78, t); E.rim = t * 0.5; E.soft = lerp(1.9, 1.05, t);
}

const V = m4(), P = m4(), LV = m4(), LP = m4();
const SX = 30, SY = 13;   // half size of the shadow box, in light space
export function setCam(pos, tgt, fov, asp, shSize) {
  lookAt(V, pos, tgt); persp(P, fov, asp, 0.2, 700);
  mul(E.vp, P, V); invert(E.inv, E.vp);
  E.cam = pos; E.right = [V[0], V[4], V[8]]; E.up = [V[1], V[5], V[9]]; E.fwd = [-V[2], -V[6], -V[10]];
  // shadow box sits a little ahead of where the camera looks, snapped to whole texels so edges do not crawl
  const fx = tgt[0] + E.fwd[0] * 5, fz = tgt[2] + E.fwd[2] * 5, s = E.sun;
  lookAt(LV, [fx + s[0] * 90, tgt[1] + s[1] * 90, fz + s[2] * 90], [fx, tgt[1], fz]);
  const tx = (2 * SX) / shSize, ty = (2 * SY) / shSize;
  LV[12] = round(LV[12] / tx) * tx; LV[13] = round(LV[13] / ty) * ty;
  ortho(LP, -SX, SX, -SY, SY, 1, 220);
  mul(E.sv, LP, LV);
}
// screen point (-1..1) to a world ray
export function ray(nx, ny) {
  const m = E.inv, a = [], b = [];
  for (const [z, o] of [[-1, a], [1, b]]) {
    const w = m[3] * nx + m[7] * ny + m[11] * z + m[15];
    for (let i = 0; i < 3; i++) o[i] = (m[i] * nx + m[4 + i] * ny + m[8 + i] * z + m[12 + i]) / w;
  }
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]);
  return [a, [d[0] / l, d[1] / l, d[2] / l]];
}
