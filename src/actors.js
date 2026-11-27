// Everything that moves: the kid, the dog, snowballs, snowman parts, items, flakes, smoke curls, birds.
// Characters are little hierarchies of rigid paper parts posed with sines and springs.
import { Geo, shade } from './geo.js';
import { m4, mul, trs, sin, cos, PI, TAU, abs, clamp, lerp } from './math.js';
import { SNOW, KRAFT } from './world.js';

export const MS = {};           // meshes
const T = m4();
const mats = (n) => Array.from({ length: n }, m4);
const KM = mats(12), DM = mats(12);

export function makeActors(GL) {
  const mk = (seed, f, wob = 0.006) => { const g = new Geo(seed); g.wob = wob; g.es = 3.2; f(g); return GL.mesh(g.done()); };
  const RED = 0xc8423b, TEAL = 0x3d7f8a, SKIN = 0xf3c9a5, DARK = 0x2a2b33, NAVY = 0x3b4b6c, CREAM = 0xf0e8d8;

  // ---- the kid. Parts are built around their pivots (hips, neck, shoulder, hip joint)
  MS.body = mk(21, (g) => {
    g.tube(0.215, 0.14, -0.05, 0.37, 9, TEAL, 0.93);                 // coat, slightly pleated
    g.tube(0.225, 0.22, -0.07, -0.01, 9, shade(TEAL, 0.8), 0.93, 0, 1);    // hem
    g.tube(0.16, 0.17, 0.33, 0.43, 8, RED, 1, 1);                    // scarf wrapped round the neck
    g.box(-0.05, 0.3, 0.13, 0.05, 0.4, 0.2, shade(RED, 0.93));       // the knot
    for (const y of [0.08, 0.2]) g.push().move(0, y, 0.198 - y * 0.17, 0, -0.18).disc(0.022, 6, CREAM).pop();
  });
  MS.head = mk(22, (g) => {
    g.push().move(0, 0.17, 0).ball(0.19, SKIN, 1, 0.025, 0.96).pop();
    for (const s of [-1, 1]) {
      g.push().move(s * 0.068, 0.165, 0.176, s * 0.38).disc(0.027, 7, DARK, 0).pop();        // eyes, lying on the curve of the face
      g.push().move(s * 0.112, 0.112, 0.146, s * 0.75).disc(0.032, 7, 0xee9d97, 0).pop();    // cheeks
    }
    g.push().move(0, 0.105, 0.187).poly([[-0.035, 0, 0], [0.035, 0, 0], [0.02, -0.028, 0], [-0.02, -0.028, 0]], 0x9a4a4a, 0).pop();   // smile
    // hair round the back and sides, cut in a fringe, so the back of the head is not bare
    for (let i = 0; i < 9; i++) {
      const w = (TAU - 2.3) / 9, a0 = 1.15 + i * w, a1 = a0 + w, P = (a, r, y) => [sin(a) * r, y, cos(a) * r];
      g.poly([P(a0, 0.2, 0.26), P(a1, 0.2, 0.26), P(a1, 0.196, 0.06 + (i % 2) * 0.035), P(a0, 0.196, 0.06 + ((i + 1) % 2) * 0.035)], 0x5c3f2c, 0b100);
    }
    g.tube(0.205, 0.205, 0.235, 0.3, 9, CREAM, 1);                    // hat brim
    g.tube(0.2, 0.16, 0.3, 0.4, 9, RED).tube(0.16, 0.06, 0.4, 0.475, 9, RED, 1, 1);
    g.push().move(0, 0.51, 0).ball(0.06, 0xf6f4f0, 1, 0.12).pop();    // pom-pom
  });
  MS.arm = mk(23, (g) => { g.tube(0.05, 0.055, -0.25, 0, 6, TEAL, 1, 0); g.push().move(0, -0.28, 0).ball(0.06, RED, 0, 0.05).pop(); });
  MS.leg = mk(24, (g) => { g.tube(0.058, 0.065, -0.2, 0, 6, NAVY); g.box(-0.062, -0.27, -0.07, 0.062, -0.185, 0.125, 0x6d4b37); });
  MS.tail = mk(25, (g) => {
    g.poly([[-0.05, 0, 0], [0.05, 0, 0], [0.055, -0.18, 0], [-0.055, -0.18, 0]], RED);
  });
  MS.tailEnd = mk(26, (g) => {
    g.poly([[-0.055, 0, 0], [0.055, 0, 0], [0.06, -0.15, 0], [-0.06, -0.15, 0]], RED);
    for (let i = 0; i < 5; i++) g.poly([[-0.055 + i * 0.024, -0.15, 0], [-0.04 + i * 0.024, -0.15, 0], [-0.045 + i * 0.024, -0.2, 0]], CREAM, 0);   // fringe
  });

  // ---- the dog: a little orange-and-white paper shiba
  const FUR = 0xd28a48, WHITE = 0xf5efe6;
  MS.dbody = mk(31, (g) => {
    g.push().move(0, 0.1, 0, 0, PI / 2).tube(0.098, 0.12, -0.25, 0.22, 8, FUR, 1, 3).pop();                  // a rolled tube, wider at the chest
    g.push().move(0, 0.085, 0.224).disc(0.1, 8, WHITE, 0, 0.085).pop();                                      // white bib
    g.poly([[-0.07, 0.012, -0.2], [0.07, 0.012, -0.2], [0.085, 0.012, 0.2], [-0.085, 0.012, 0.2]], WHITE, 0);   // belly
    g.push().move(0, 0.1, 0.15, 0, PI / 2).tube(0.125, 0.125, 0, 0.045, 8, 0xc8423b).pop();                     // collar
  });
  MS.dhead = mk(32, (g) => {
    g.box(-0.1, -0.03, -0.04, 0.1, 0.16, 0.16, FUR);
    g.box(-0.058, -0.03, 0.16, 0.058, 0.07, 0.265, WHITE);
    g.push().move(0, 0.06, 0.265).ball(0.026, DARK, 0, 0).pop();
    for (const s of [-1, 1]) {
      g.push().move(s * 0.055, 0.1, 0.163).disc(0.018, 6, DARK, 0).pop();
      g.poly([[s * 0.1, 0.02, 0.165], [s * 0.03, -0.03, 0.165], [s * 0.1, -0.03, 0.165]], WHITE, 0);
    }
  });
  MS.dear = mk(33, (g) => g.poly([[-0.05, 0, 0], [0.05, 0, 0], [0.01, 0.11, 0.02]], shade(FUR, 0.72)));
  MS.dleg = mk(34, (g) => { g.tube(0.03, 0.038, -0.14, 0, 5, FUR); g.tube(0.036, 0.03, -0.2, -0.14, 5, WHITE, 1, 2); });
  MS.dtail = mk(35, (g) => { g.poly([[-0.035, 0, 0], [0.035, 0, 0], [0.04, 0.13, -0.03], [-0.04, 0.13, -0.03]], FUR); g.poly([[-0.04, 0.13, -0.03], [0.04, 0.13, -0.03], [0.02, 0.21, 0.04], [-0.02, 0.21, 0.04]], WHITE); });

  // ---- snow: rolled balls are crumpled paper
  MS.ball = mk(41, (g) => g.ball(1, 0xf2f5fb, 2, 0.05), 0);
  MS.pellet = mk(42, (g) => g.ball(1, 0xf2f5fb, 1, 0.1), 0);
  // snowman face and buttons, on a unit ball
  const dots = (g, list, r) => { for (const [a, b] of list) g.push().move(0, 0, 0, a, -b).move(0, 0, 0.985).disc(r, 6, DARK, 0).pop(); };
  MS.face = mk(43, (g) => dots(g, [[-0.33, 0.3], [0.33, 0.3], [-0.42, -0.28], [-0.2, -0.4], [0, -0.44], [0.2, -0.4], [0.42, -0.28]], 0.085), 0);
  MS.buttons = mk(44, (g) => dots(g, [[0, 0.42], [0, 0.05], [0, -0.32]], 0.075), 0);
  // ---- things to find
  MS.carrot = mk(51, (g) => {
    g.tube(0.055, 0, 0, 0.34, 6, 0xe8853a, 1, 2);
    for (let i = 0; i < 3; i++) g.push().move(0, 0, 0, i * 2.1, 0.5).poly([[-0.02, 0, 0], [0.02, 0, 0], [0, -0.13, 0]], 0x5f9a58).pop();
  });
  MS.stick = mk(52, (g) => {
    g.mat = 1;
    for (const r of [0, PI / 2]) {
      g.push().move(0, 0, 0, r);
      g.poly([[-0.022, 0, 0], [0.022, 0, 0], [0.012, 0.58, 0], [-0.012, 0.58, 0]], 0x6b5140);
      g.poly([[0, 0.3, 0], [0.02, 0.27, 0], [0.16, 0.47, 0], [0.145, 0.49, 0]], 0x6b5140);
      g.poly([[0, 0.42, 0], [-0.015, 0.4, 0], [-0.1, 0.55, 0], [-0.09, 0.565, 0]], 0x6b5140);
      g.pop();
    }
  });
  MS.hat = mk(53, (g) => {
    g.tube(0.17, 0.185, 0.02, 0.26, 10, 0x2e3040, 1, 1).tube(0.29, 0.17, 0.02, 0.02, 10, 0x2e3040).tube(0.29, 0.17, 0.0, 0.0, 10, 0x25262f);
    g.tube(0.176, 0.18, 0.03, 0.09, 10, 0xc8423b);
  });
  // ---- a paper sled: red runners that curl up at the front, a slatted deck, a loop of rope
  MS.sled = mk(54, (g) => {
    for (const s of [-1, 1]) {
      g.box(s * 0.2 - 0.02, 0, -0.42, s * 0.2 + 0.02, 0.05, 0.36, 0xc8423b);
      g.poly([[s * 0.2, 0, 0.36], [s * 0.2, 0.05, 0.36], [s * 0.2, 0.2, 0.52], [s * 0.2, 0.26, 0.47], [s * 0.2, 0.12, 0.42]], 0xc8423b);
      for (const z of [-0.3, 0.22]) g.box(s * 0.2 - 0.015, 0.05, z - 0.02, s * 0.2 + 0.015, 0.13, z + 0.02, 0x9c342f);
    }
    g.mat = 1;
    for (let i = 0; i < 4; i++) g.box(-0.24 + i * 0.125, 0.13, -0.4, -0.135 + i * 0.125, 0.155, 0.34, i % 2 ? 0xb98a5e : 0xa67a50);
    g.mat = 0;
    g.poly([[-0.2, 0.24, 0.5], [0.2, 0.24, 0.5], [0.2, 0.21, 0.5], [-0.2, 0.21, 0.5]], 0xf1e6cf, 0);
  });
  // ---- aiming: beads along the arc of the throw, and a paper ring where it will land
  MS.dot = mk(55, (g) => { g.em = 1; g.ball(1, 0xd8473f, 1, 0.08); }, 0);
  MS.ring = mk(56, (g) => { g.em = 1; g.tube(0.5, 0.33, 0, 0, 18, 0xd8473f, 1, 0, -1).tube(0.1, 0, 0.004, 0.004, 8, 0xd8473f); g.tube(0.33, 0.2, 0.002, 0.002, 18, 0xf6efe0); }, 0.01);
  // ---- a flame for the fireplace
  MS.flame = mk(57, (g) => { g.em = 1; g.cc = 0xffe9a0; g.poly([[-0.11, 0, 0], [0.11, 0, 0], [0.14, 0.12, 0], [0.06, 0.3, 0], [0, 0.44, 0], [-0.07, 0.27, 0], [-0.14, 0.1, 0]], 0xf07a1c, 0); }, 0);
  // ---- instanced bits
  const quad = new Geo(1);
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { quad.mat = v; quad.v([u, v, 0], [0, 0, 1], u, 0xffffff); }
  MS.flakes = GL.batch(GL.mesh(quad.done()), 460);
  // chimney smoke: a strip of paper curled round a pencil
  MS.curl = GL.batch(mk(61, (g) => {
    const n = 26, P = (i) => { const t = i / n, a = t * 9.5, r = 0.1 + t * 0.2; return [cos(a) * r, t * 0.75, sin(a) * r]; };
    for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1), w = 0.15 + (i / n) * 0.06; g.poly([a, b, [b[0], b[1] + w, b[2]], [a[0], a[1] + w, a[2]]], 0xd3cfe2, 0b0101); }
  }, 0.004), 24);
  // paper birds: one folded wing, drawn twice per bird
  MS.wing = GL.batch(mk(62, (g) => {
    g.poly([[0, 0, -0.2], [0, 0, 0.16], [0.36, 0, 0.02], [0.3, 0, -0.1]], 0xfbf6ec);
    g.poly([[0, 0, 0.16], [0, 0, 0.3], [0.035, 0, 0.17]], 0xe9b85c, 0);
  }), 48);
  return MS;
}

// ---- posing. Angles: a limb hangs down from its pivot; negative rx swings it forward.
export function drawKid(GL, k) {
  const m = KM, hy = 0.27 + k.bob;
  trs(m[0], k.x, k.y + k.jump, k.z, k.h, k.pitch);
  mul(m[1], m[0], trs(T, 0, hy, 0, k.twist, k.lean, k.roll, 1, 1 + k.breath, 1));
  GL.add(MS.body, m[1]);
  mul(m[2], m[1], trs(T, 0, 0.4, 0, k.hy, k.hx, 0)); GL.add(MS.head, m[2]);
  mul(m[3], m[1], trs(T, 0.2, 0.33, 0, 0, k.aL, 0.2 + k.aOut)); GL.add(MS.arm, m[3]);
  mul(m[4], m[1], trs(T, -0.2, 0.33, 0, 0, k.aR, -0.2 - k.aOut)); GL.add(MS.arm, m[4]);
  mul(m[5], m[0], trs(T, 0.078, hy, 0, 0, k.lL, 0)); GL.add(MS.leg, m[5], 0, 1, 0, k.snow, 1 / 0.27);
  mul(m[6], m[0], trs(T, -0.078, hy, 0, 0, k.lR, 0)); GL.add(MS.leg, m[6], 0, 1, 0, k.snow, 1 / 0.27);
  // scarf tails: two links each, trailing behind
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, a = m[7 + i * 2], b = m[8 + i * 2];
    mul(a, m[1], trs(T, s * 0.06, 0.37, -0.15, s * 0.35 + k.sw * 0.5, k.s1 + i * 0.12, 0)); GL.add(MS.tail, a, 0, 1, 0, k.snow * 0.8, 1 / 0.18);
    mul(b, a, trs(T, 0, -0.18, 0, k.sw, k.s2 - k.s1 * 0.4, 0)); GL.add(MS.tailEnd, b, 0, 1, 0, k.snow * 0.9, 1 / 0.2);
  }
}
// where the feet are, for footprints: side = 1 left, -1 right
export const kidFoot = (k, side, o = []) => { const f = 0.14, c = cos(k.h), s = sin(k.h); o[0] = k.x + side * 0.078 * c + f * s; o[1] = k.z - side * 0.078 * s + f * c; return o; };

export function drawDog(GL, d) {
  const m = DM, sit = d.sit;
  trs(m[0], d.x, d.y + d.jump, d.z, d.h, 0, 0);
  mul(m[1], m[0], trs(T, 0, 0.2 + d.bob - sit * 0.05, 0, d.spin, d.pitch - sit * 0.42, 0));
  GL.add(MS.dbody, m[1]);
  mul(m[2], m[1], trs(T, 0, 0.17, 0.2, d.hy, d.hx + sit * 0.42, d.hz)); GL.add(MS.dhead, m[2]);
  for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; mul(m[3 + i], m[2], trs(T, s * 0.075, 0.15, 0.02, 0, d.ear, s * -0.25)); GL.add(MS.dear, m[3 + i]); }
  mul(m[5], m[1], trs(T, 0, 0.18, -0.25, d.wag, -0.5 - d.pitch, 0)); GL.add(MS.dtail, m[5]);
  // legs: front pair, back pair
  const L = [[0.07, 0.17, d.l0], [-0.07, 0.17, d.l1], [0.07, -0.19, d.l2], [-0.07, -0.19, d.l3]];
  for (let i = 0; i < 4; i++) {
    const back = i > 1;
    mul(m[6 + i], m[1], trs(T, L[i][0], 0.02, L[i][1], 0, L[i][2] + sit * (back ? -1.0 : 0.42), 0)); GL.add(MS.dleg, m[6 + i], 0, 1, 0, d.snow, 5);
  }
}
