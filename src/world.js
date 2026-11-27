// The town: terrain, houses with porches, fence, pines, pond, mailbox, streetlamp, backdrop hills.
// Everything here is static and generated once at load.
import { Geo, shade, mixc } from './geo.js';
import { sin, cos, PI, TAU, hypot, atan2, exp, min, max, abs, clamp, lerp, sstep, noise, fbm, rng, tp } from './math.js';

export const SNOW = 0xeef2f9, TRIM = 0xf1ebdf, KRAFT = 0x8b6b4e;
const PANE = 0xf48a1e;
export const POND = [-7, 11, 5.6, 4.1, 0.35];   // x, z, radii, turn
export const HILL = [18, -5];
export const START = [2.5, 9.5];
export const LIMIT = 25.5;                      // how far from the middle of town you can walk
export const SUNAZ = atan2(0.963, -0.268);      // the sun comes up behind the hill

const R = rng(20261127);
const pads = [];   // levelled ground under houses and the green: x, z, radius, height
let porch = null;  // the yellow house's porch, which you can walk on

const raw = (x, z) => {
  let h = (fbm(x * 0.045 + 3.1, z * 0.045 + 7.7) - 0.5) * 1.1 + (fbm(x * 0.21, z * 0.21, 2) - 0.5) * 0.14;
  const dx = x - HILL[0], dz = z - HILL[1], r = hypot(x, z);
  h += 3.7 * exp(-(dx * dx * 0.9 + dz * dz * 0.7) / 52);
  // the town sits in a shallow bowl, so the edge of the world is a rise with trees on it
  return h + sstep(24, 56, r) ** 1.4 * 6.5 + (fbm(x * 0.07 + 20, z * 0.07) - 0.4) * 5 * sstep(27, 46, r);
};
// 1 at the shoreline, smaller inside the pond
export function pondD(x, z) {
  const dx = x - POND[0], dz = z - POND[1], c = cos(POND[4]), s = sin(POND[4]);
  const u = (dx * c + dz * s) / POND[2], v = (dz * c - dx * s) / POND[3], l = hypot(u, v) || 1;
  return l * (1 + (noise((u / l) * 1.6 + 9, (v / l) * 1.6 + 4) - 0.5) * 0.3);
}
export function H(x, z) {
  let h = raw(x, z);
  for (const p of pads) h = lerp(p[3], h, sstep(p[2], p[2] + 3.2, hypot(x - p[0], z - p[1])));
  return lerp(-0.2, h, sstep(1.0, 1.3, pondD(x, z)));
}

// ---- things you bump into: circles {x,z,r} and turned boxes {x,z,hw,hd,c,s}
export const solids = [];
const circle = (x, z, r, tree = 0) => solids.push({ x, z, r, tree, y: tree ? H(x, z) : 0 });   // tree: 1 pine, 2 bare trunk
const bodies = [];   // houses as a snowball meets them: footprint, wall height, roof
const obb = (x, z, hw, hd, yaw) => solids.push({ x, z, hw, hd, c: cos(yaw), s: sin(yaw) });
// push the point p=[x,z] out of everything solid; returns true if it touched something
export function collide(p, rad) {
  let hit = false;
  for (const o of solids) {
    const dx = p[0] - o.x, dz = p[1] - o.z;
    if (o.r) {
      const d = hypot(dx, dz), m = o.r + rad;
      if (d < m) { const k = (m - d) / (d || 1); p[0] += dx * k; p[1] += dz * k; hit = true; }
    } else {
      // into the box's own frame, clamp, and push out along the nearest face
      const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, ex = o.hw + rad, ez = o.hd + rad;
      if (abs(lx) < ex && abs(lz) < ez) {
        let ox = 0, oz = 0;
        if (ex - abs(lx) < ez - abs(lz)) ox = (lx < 0 ? -ex : ex) - lx; else oz = (lz < 0 ? -ez : ez) - lz;
        p[0] += ox * o.c + oz * o.s; p[1] += oz * o.c - ox * o.s; hit = true;
      }
    }
  }
  const r = hypot(p[0], p[1]);
  if (r > LIMIT) { p[0] *= LIMIT / r; p[1] *= LIMIT / r; }
  return hit;
}

// ---- snow lying on a sloped sheet: a white layer whose lower edge is cut into uneven scallops
function snowSheet(g, xa, xb, z0, z1, y, sc = 0.55, under = 0x3d4258) {
  const va = g.va; g.va = 0;
  g.poly([[xa, y, z0], [xa, y, z1], [xb, y, z1], [xb, y, z0]], SNOW, 0b1101);
  for (let x = xa; x < xb - 0.08;) {
    const wd = min(sc * g.r.r(0.7, 1.35), xb - x), dp = wd * g.r.r(0.3, 0.55);
    const arc = (yy, o) => [[x, yy, z1 - 0.07], ...Array.from({ length: 7 }, (_, k) => [x + (wd * k) / 6, yy, z1 + sin((k / 6) * PI) * dp + o * (0.35 + sin((k / 6) * PI))]), [x + wd, yy, z1 - 0.07]];
    g.poly(arc(y - 0.03, 0.045), under, 0);
    g.poly(arc(y + 0.002, 0), SNOW, 0b1111110);
    x += wd;
  }
  g.va = va;
}
// both slopes of a gable roof. ry = which way the ridge runs, hs = half span, L = ridge length
function roof(g, ry, hs, L, rh, y, col) {
  const a = atan2(rh, hs), S = hypot(hs, rh) * (1 + 0.42 / hs);
  for (const yw of [ry, ry + PI]) {
    g.push().move(0, y, 0, yw, a);
    g.slab([[-L / 2, 0, 0], [-L / 2, 0, S], [L / 2, 0, S], [L / 2, 0, 0]], 0.07, col);
    const cover = g.r.r(0.66, 0.78);
    snowSheet(g, -L / 2 + 0.03, L / 2 - 0.03, -0.04, S * cover, 0.05, 0.6, shade(col, 0.55));
    g.va = 0; snowSheet(g, -L / 2 + 0.16, L / 2 - 0.16, -0.06, S * (cover - 0.13), 0.12, 0.5, 0xc3cde3); g.va = 0.05;
    g.pop();
  }
}
// clapboard wall from a to b (points on the ground plan), n = outward direction. gh > 0 adds a gable on top
function wall(g, a, b, n, y0, y1, col, gh = 0, hole = null) {
  const P = (t, y, o) => [a[0] + (b[0] - a[0]) * t + n[0] * o, y, a[1] + (b[1] - a[1]) * t + n[1] * o];
  const top = y1 + gh, bk = shade(col, 0.45), R4 = (ta, tb, ya, yb) => g.poly([P(ta, ya, -0.004), P(tb, ya, -0.004), P(tb, yb, -0.004), P(ta, yb, -0.004)], bk, 0);
  // hole = [from, to, height]: a doorway, as fractions of the wall's length
  if (hole) { R4(0, hole[0], y0, y1); R4(hole[1], 1, y0, y1); R4(hole[0], hole[1], hole[2], y1); } else R4(0, 1, y0, y1);
  if (gh) g.poly([P(0, y1, -0.004), P(1, y1, -0.004), P(0.5, top, -0.004)], bk, 0);
  for (let y = y0; y < top - 0.02; y += 0.3) {
    const y2 = min(y + 0.3, top), s0 = y <= y1 ? 0 : ((y - y1) / gh) * 0.5, s1 = y2 <= y1 ? 0 : ((y2 - y1) / gh) * 0.5;
    for (const [ta, tb] of hole && y + 0.15 < hole[2] ? [[0, hole[0]], [hole[1], 1]] : [[s0, 1 - s0]])
      g.poly([P(ta, y, 0.045), P(tb, y, 0.045), P(hole ? tb : 1 - s1, y2, 0), P(hole ? ta : s1, y2, 0)], col, 1);
  }
}
// a window on the wall the current frame faces: lit pane goes to the glow mesh, frame and shutters to the town
function win(g, gw, cx, cy, ww, wh, shut, sh) {
  const x0 = cx - ww / 2, x1 = cx + ww / 2, y0 = cy - wh / 2, y1 = cy + wh / 2, f = 0.07, sw = shut ? 0.27 : 0;
  g.poly([[x0 - f - sw + 0.03, y0 - f - 0.05, 0.052], [x1 + f + sw + 0.03, y0 - f - 0.05, 0.052], [x1 + f + sw + 0.03, y1 + f - 0.03, 0.052], [x0 - f - sw + 0.03, y1 + f - 0.03, 0.052]], sh, 0);
  gw.cc = 0xffe9a0; gw.poly([[x0, y0, 0.06], [x1, y0, 0.06], [x1, y1, 0.06], [x0, y1, 0.06]], PANE, 0); gw.cc = null;
  for (const s of [-1, 1]) gw.poly([[cx + s * ww / 2, y1, 0.064], [cx + s * ww * 0.08, y1, 0.064], [cx + s * ww * 0.3, cy + wh * 0.05, 0.064], [cx + s * ww / 2, y0 + wh * 0.12, 0.064]], 0xd9641f, 0);
  const z = 0.078;
  for (const [a, b, c, d] of [[x0 - f, y1, x1 + f, y1 + f], [x0 - f, y0 - f, x1 + f, y0], [x0 - f, y0, x0, y1], [x1, y0, x1 + f, y1], [cx - 0.02, y0, cx + 0.02, y1], [x0, cy - 0.02, x1, cy + 0.02]])
    g.poly([[a, b, z], [c, b, z], [c, d, z], [a, d, z]], TRIM);
  if (shut) for (const s of [-1, 1]) { const a = s < 0 ? x0 - f - 0.24 : x1 + f + 0.02; g.poly([[a, y0 - 0.03, 0.068], [a + 0.22, y0 - 0.03, 0.068], [a + 0.22, y1 + 0.03, 0.068], [a, y1 + 0.03, 0.068]], shut); }
  // a little snow on the sill
  g.poly([[x0 - 0.12, y0 - 0.09, 0.13], [x1 + 0.12, y0 - 0.09, 0.13], [x1 + 0.08, y0 + 0.03, 0.09], [x0 - 0.08, y0 + 0.03, 0.09]], SNOW);
}

function house(g, gw, x, z, yaw, o) {
  const y = H(x, z), { w, d, h, rh, fg, col } = o;
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
  g.push().move(x, y, z, yaw); gw.push().move(x, y, z, yaw);
  { const m = 0.42, f = z1 + 1.35 + 0.5; g.slab([[x0 - m, 0.075, z0 - m], [x0 - m, 0.075, f], [x1 + m, 0.075, f], [x1 + m, 0.075, z0 - m]], 0.2, 0xe6dcc8, 0xd3c8b2); }
  g.gy = [y, y + 1.1, 0.8];
  g.box(x0 - 0.03, -0.6, z0 - 0.03, x1 + 0.03, 0.2, z1 + 0.03, 0x9a949c, 'yY', 0);
  wall(g, [x0, z1], [x1, z1], [0, 1], 0.2, h, col, fg ? rh : 0, o.open ? [(w / 2 - 0.38) / w, (w / 2 + 0.38) / w, 1.74] : null);
  wall(g, [x1, z0], [x0, z0], [0, -1], 0.2, h, col, fg ? rh : 0);
  wall(g, [x1, z1], [x1, z0], [1, 0], 0.2, h, col, fg ? 0 : rh);
  wall(g, [x0, z0], [x0, z1], [-1, 0], 0.2, h, col, fg ? 0 : rh);
  for (const cx of [x0, x1]) for (const cz of [z0, z1]) g.box(cx - 0.075, 0.2, cz - 0.075, cx + 0.075, h, cz + 0.075, TRIM, 'yY');
  g.gy = null;
  if (fg) roof(g, PI / 2, w / 2, d + 0.7, rh, h + rh, o.roof); else roof(g, 0, d / 2, w + 0.7, rh, h + rh, o.roof);
  // chimney with a snow cap
  const cx = w * 0.24, cz = -d * 0.16, ct = h + rh + 0.55;
  g.box(cx - 0.26, h + rh * 0.3, cz - 0.26, cx + 0.26, ct, cz + 0.26, 0xa3564b, 'y');
  g.slab([[cx - 0.33, ct + 0.1, cz - 0.33], [cx - 0.33, ct + 0.1, cz + 0.33], [cx + 0.33, ct + 0.1, cz + 0.33], [cx + 0.33, ct + 0.1, cz - 0.33]], 0.1, SNOW, SNOW);

  // front of the house: door, two windows, porch
  const pd = 1.35, pw = w - 0.3, py = 1.98, fl = 0.22, pc = 0xb7a58e;
  g.push().move(0, 0, z1); gw.push().move(0, 0, z1);
  const dsh = shade(col, 0.5);
  // the door leaf, built round its hinge so it can swing
  const leaf = (q, z) => {
    q.poly([[0, 0, z], [0.76, 0, z], [0.76, 1.52, z], [0, 1.52, z]], o.door);
    for (const [pa, pb] of [[0.1, 0.4], [0.5, 0.88]]) q.poly([[0.12, pa, z + 0.004], [0.64, pa, z + 0.004], [0.64, pb, z + 0.004], [0.12, pb, z + 0.004]], shade(o.door, 0.8));
    q.push().move(0.65, 0.76, z + 0.02).disc(0.04, 6, 0xe2b95a).pop();
  };
  let dg = null, hinge = null;
  if (o.open) {
    dg = new Geo(40); dg.wob = 0.004; leaf(dg, 0);
    dg.poly([[0.18, 0.98, 0.006], [0.58, 0.98, 0.006], [0.58, 1.33, 0.006], [0.18, 1.33, 0.006]], 0xffd98a, 0);
    dg.poly([[0.76, 0, -0.03], [0, 0, -0.03], [0, 1.52, -0.03], [0.76, 1.52, -0.03]], shade(o.door, 0.85));
    hinge = tp(g.M, -0.38, fl, 0.03);
    // through the doorway: floor, and the glow of the room
    g.poly([[-0.38, fl, -1], [-0.38, fl, 0.05], [0.38, fl, 0.05], [0.38, fl, -1]], pc, 0);
    for (const s of [-1, 1]) g.poly([[s * 0.38, fl, 0.03], [s * 0.38, fl, -1], [s * 0.38, 1.74, -1], [s * 0.38, 1.74, 0.03]], 0x8a5a2c, 0);
    gw.cc = 0xffe2a0; gw.poly([[-0.5, fl, -1], [0.5, fl, -1], [0.5, 1.9, -1], [-0.5, 1.9, -1]], PANE, 0);
  } else {
    g.poly([[-0.43, fl, 0.052], [0.5, fl, 0.052], [0.5, 1.79, 0.052], [-0.43, 1.79, 0.052]], dsh, 0);
    g.push().move(-0.38, fl, 0.07); leaf(g, 0); g.pop();
    gw.cc = 0xffc56a; gw.poly([[-0.2, 1.2, 0.078], [0.2, 1.2, 0.078], [0.2, 1.55, 0.078], [-0.2, 1.55, 0.078]], PANE, 0);
  }
  for (const [a, b, c, e] of [[-0.46, fl, -0.38, 1.82], [0.38, fl, 0.46, 1.82], [-0.38, 1.74, 0.38, 1.82]]) g.poly([[a, b, 0.08], [c, b, 0.08], [c, e, 0.08], [a, e, 0.08]], TRIM);
  gw.cc = 0xffc56a;
  const doorAt = tp(g.M, 0, fl, 0);
  const wx = w / 2 - 0.95;
  win(g, gw, -wx, 1.32, 0.66, 0.86, o.shut, dsh); win(g, gw, wx, 1.32, 0.66, 0.86, o.shut, dsh);
  if (fg) { g.push().move(0.025, h + rh * 0.4 - 0.03, 0.053).disc(0.35, 10, dsh, 0).pop(); g.push().move(0, h + rh * 0.4, 0.066).disc(0.33, 10, TRIM).pop(); gw.push().move(0, h + rh * 0.4, 0.078).disc(0.25, 10, PANE, 0).pop(); }
  gw.cc = null;
  // porch floor, steps, posts, rail, roof
  g.slab([[-pw / 2, fl, 0], [-pw / 2, fl, pd], [pw / 2, fl, pd], [pw / 2, fl, 0]], 0.1, pc);
  g.box(-pw / 2, -0.5, 0, pw / 2, fl - 0.1, pd - 0.04, shade(pc, 0.78), 'yYz', 0);
  g.box(-0.62, -0.3, pd, 0.62, 0.11, pd + 0.32, pc, 'y');
  for (const px of [-pw / 2 + 0.07, -0.72, 0.72, pw / 2 - 0.07]) g.box(px - 0.05, fl, pd - 0.16, px + 0.05, py, pd - 0.06, TRIM, 'yY');
  for (const s of [-1, 1]) {
    const a = s * 0.72, b = s * (pw / 2 - 0.07);
    g.box(min(a, b), 0.74, pd - 0.14, max(a, b), 0.8, pd - 0.08, TRIM);
    for (let bx = min(a, b) + 0.17; bx < max(a, b) - 0.05; bx += 0.19) g.poly([[bx - 0.022, fl, pd - 0.11], [bx + 0.022, fl, pd - 0.11], [bx + 0.022, 0.74, pd - 0.11], [bx - 0.022, 0.74, pd - 0.11]], TRIM);
    g.box(b - 0.03, 0.74, 0, b + 0.03, 0.8, pd - 0.1, TRIM);
    for (let bz = 0.18; bz < pd - 0.15; bz += 0.19) g.poly([[b, fl, bz - 0.022], [b, fl, bz + 0.022], [b, 0.74, bz + 0.022], [b, 0.74, bz - 0.022]], TRIM);
  }
  g.box(-pw / 2, py, pd - 0.17, pw / 2, py + 0.14, pd - 0.05, TRIM);
  const pa = atan2(0.36, pd + 0.3), pS = hypot(pd + 0.3, 0.36);
  g.push().move(0, py + 0.52, -0.02, 0, pa);
  g.slab([[-pw / 2 - 0.2, 0, 0], [-pw / 2 - 0.2, 0, pS], [pw / 2 + 0.2, 0, pS], [pw / 2 + 0.2, 0, 0]], 0.06, o.roof);
  snowSheet(g, -pw / 2 - 0.16, pw / 2 + 0.16, 0, pS * 0.76, 0.05, 0.5, shade(o.roof, 0.55));
  g.pop();
  const wins = [[-wx, 1.32, 0.2], [wx, 1.32, 0.2]].map((p) => tp(g.M, p[0], p[1], p[2]));
  const light = tp(g.M, 0, 1.5, pd + 0.9);
  g.pop(); gw.pop();
  // one window on each side wall
  g.push().move(x1, 0, 0, PI / 2); gw.push().move(x1, 0, 0, PI / 2); win(g, gw, 0, 1.4, 0.66, 0.86, o.shut, shade(col, 0.5)); wins.push(tp(g.M, 0, 1.4, 0.2)); g.pop(); gw.pop();
  g.push().move(x0, 0, 0, -PI / 2); gw.push().move(x0, 0, 0, -PI / 2); win(g, gw, 0, 1.4, 0.66, 0.86, o.shut, shade(col, 0.5)); wins.push(tp(g.M, 0, 1.4, 0.2)); g.pop(); gw.pop();
  const chim = tp(g.M, cx, ct + 0.2, cz);
  g.pop(); gw.pop();
  if (o.open) {
    // only the walls and the porch rails are solid here
    const lobb = (lx, lz, hw, hd) => obb(x + lx * cos(yaw) + lz * sin(yaw), z - lx * sin(yaw) + lz * cos(yaw), hw, hd, yaw), e = pw / 2 - 0.07;
    obb(x, z, w / 2 + 0.1, d / 2 + 0.1, yaw);
    for (const s of [-1, 1]) { lobb(s * (e + 0.72) / 2, z1 + pd - 0.11, (e - 0.72) / 2, 0.05); lobb(s * e, z1 + pd / 2, 0.05, pd / 2); }
    porch = { x, z, c: cos(yaw), s: sin(yaw), hw: pw / 2, z0: z1, z1: z1 + pd, y: y + fl, sy: y + 0.11 };
  } else obb(x + sin(yaw) * pd * 0.5, z + cos(yaw) * pd * 0.5, w / 2 + 0.1, d / 2 + pd * 0.5 + 0.1, yaw);
  bodies.push({ x, z, c: cos(yaw), s: sin(yaw), w, d, pd, y, h, rh, fg });
  return { x, z, yaw, wins, light, chim, dg, hinge, door: doorAt, fs: sin(yaw), fc: cos(yaw) };
}

// pleated paper pine: stacked folded cones, each with snow on its upper half
const GREENS = [0x2c6650, 0x377556, 0x265a4c, 0x336b4d];
function pine(g, x, z, s) {
  const tiers = 3 + (R() * 3 | 0), n = 7 + (R() * 3 | 0), slim = R.r(0.74, 1.12), step = (2.25 * R.r(0.92, 1.3)) / tiers;
  g.push().move(x, H(x, z) - 0.05, z, R() * TAU, R.r(-0.05, 0.05), R.r(-0.05, 0.05), s);
  g.mat = 1; g.tube(0.14, 0.11, 0, 0.8, 6, KRAFT, 1, 0, 0); g.mat = 0;
  for (let i = 0; i < tiers; i++) {
    const yb = 0.5 + i * step, r = (1.28 - i * (0.98 / tiers)) * slim, h = step * 1.8 - i * 0.04, col = GREENS[(i + n) % 4], t = R.r(0.4, 0.55);
    g.push().move(0, 0, 0, R() * 0.3);
    g.tube(r, 0, yb, yb + h, n, col, 0.6, 0, 1);
    g.tube(r * (1 - t) * 1.07, 0, yb + h * t, yb + h + 0.03, n, SNOW, 0.6);
    g.pop();
  }
  g.pop();
  circle(x, z, 0.3 * s, 1);
}
// distant trees are flat cut-outs, facing the middle of town
function flatPine(g, x, z, s, col) {
  g.push().move(x, H(x, z) - 0.1, z, atan2(-x, -z) + R.r(-0.25, 0.25), 0, R.r(-0.04, 0.04), s);
  g.poly([[-0.12, 0, 0], [0.12, 0, 0], [0.1, 0.7, 0], [-0.1, 0.7, 0]], shade(KRAFT, 0.8), 0);
  for (let i = 0; i < 3; i++) {
    const yb = 0.5 + i * 0.8, w = 1.15 - i * 0.3, h = 1.25, z = i * 0.03;
    g.poly([[-w, yb, z], [w, yb, z], [0, yb + h, z]], col);
    g.poly([[-w * 0.5, yb + h * 0.5, z + 0.02], [-w * 0.2, yb + h * 0.42, z + 0.02], [w * 0.15, yb + h * 0.5, z + 0.02], [w * 0.5, yb + h * 0.5, z + 0.02], [0, yb + h, z + 0.02]], SNOW);
  }
  g.pop();
}
// bare tree on the hilltop: two crossed cut-outs
function bareTree(g, x, z) {
  const col = 0x5d4a3c;
  const br = (bx, by, a, len, w, dep) => {
    const ex = bx + sin(a) * len, ey = by + cos(a) * len, px = cos(a), py = -sin(a), w2 = w * 0.62;
    g.poly([[bx - px * w, by - py * w, 0], [bx + px * w, by + py * w, 0], [ex + px * w2, ey + py * w2, 0], [ex - px * w2, ey - py * w2, 0]], col, 0b1010);
    if (dep > 1 && abs(a) > 0.3) g.poly([[bx, by + w * 0.5, 0.02], [ex, ey + w2 * 0.5, 0.02], [ex, ey + w2 * 1.4, 0.02], [bx, by + w * 1.4, 0.02]], SNOW, 0);
    if (dep) { br(ex, ey, a - R.r(0.35, 0.75), len * R.r(0.62, 0.76), w2, dep - 1); br(ex, ey, a + R.r(0.35, 0.75), len * R.r(0.62, 0.76), w2, dep - 1); }
  };
  g.mat = 1;
  g.push().move(x, H(x, z) - 0.1, z).tube(0.2, 0.13, 0, 1.55, 7, col).pop();
  for (const yw of [0.4, 0.4 + PI / 3, 0.4 + 2 * PI / 3]) { g.push().move(x, H(x, z) - 0.1, z, yw); br(R.r(-0.05, 0.05), 1.4, R.r(-0.25, 0.25), 1.1, 0.13, 4); g.pop(); }
  g.mat = 0;
  circle(x, z, 0.3, 2);
}
function fence(g, xa, za, xb, zb) {
  const L = hypot(xb - xa, zb - za), yaw = atan2(za - zb, xb - xa), n = round2(L / 0.2), col = 0xf7f1e3;
  let prev;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = lerp(xa, xb, t), z = lerp(za, zb, t), y = H(x, z) - 0.04, post = i % 8 == 0 || i == n;
    g.push().move(x, y, z, yaw + R.r(-0.06, 0.06), 0, R.r(-0.035, 0.035));
    if (post) {
      g.box(-0.05, 0, -0.05, 0.05, 0.78, 0.05, col, 'y');
      g.push().move(0, 0.8, 0).ball(0.085, SNOW, 0, 0.12, 0.62).pop();
    } else {
      const h = R.r(0.6, 0.67);
      for (const z of [0.045, 0.015]) g.poly([[-0.062, 0, z], [0.062, 0, z], [0.062, h - 0.08, z], [0, h, z], [-0.062, h - 0.08, z]], col);
      g.box(-0.062, 0, 0.015, 0.062, h - 0.08, 0.045, 0xe4dccb, 'zZyY');
      g.push().move(0, h - 0.02, 0.03).ball(0.052, SNOW, 0, 0.15, 0.75).pop();
    }
    g.pop();
    if (prev) for (const ry of [0.22, 0.47]) g.poly([[prev[0], prev[1] + ry, prev[2]], [x, y + ry, z], [x, y + ry + 0.07, z], [prev[0], prev[1] + ry + 0.07, prev[2]]], shade(col, 0.93), 0b0101);
    prev = [x, y, z];
  }
  obb((xa + xb) / 2, (za + zb) / 2, L / 2, 0.09, yaw);
}
const round2 = (x) => max(1, Math.round(x));

export function makeWorld(GL) {
  const g = new Geo(11);
  const houses = [];
  const HS = [
    // x, z, w, d, wall height, roof height, front-gabled, wall, roof, door, shutters
    [-12, -9, 4.4, 3.8, 2.5, 1.9, 1, 0xb4544b, 0x5a5f78, 0x2f6d73, 0],
    [-1, -15.5, 5.2, 3.6, 2.5, 1.7, 0, 0xe0b65e, 0x7a4a45, 0xa8463f, 0x56708f],
    [10, -12.5, 4.2, 3.9, 2.6, 2.0, 1, 0x6f90ae, 0x4f5670, 0xd9a441, 0],
    [-16.5, 4, 4.8, 3.5, 2.4, 1.6, 0, 0x91a98b, 0x6b4e48, 0x7a4f6a, 0xf1ebdf],
  ];
  pads.push([0, 0, 3.4, raw(0, 0)]);
  for (const h of HS) pads.push([h[0], h[1], 4.3, raw(h[0], h[1]) + 0.05]);
  for (const [x, z, w, d, h, rh, fg, col, roofc, door, shut] of HS) {
    const m = new Geo(3 + houses.length); m.wob = 0.004; m.em = 1;
    houses.push({ ...house(g, m, x, z, atan2(-x, -z) + R.r(-0.12, 0.12), { w, d, h, rh, fg, col, roof: roofc, door, shut, open: houses.length == 1 }), gm: m });
  }

  // picket fences
  fence(g, -18.5, -2.6, -9.2, -4.6);
  fence(g, -6.4, -9.8, -2.3, -10.6);
  fence(g, -0.3, -10.8, 4.6, -10.2);
  fence(g, -12.2, 0.6, -12.6, 7.4);
  fence(g, -14, 16.4, -2.5, 17.6);

  // mailbox by the yellow house's gate
  const MB = [-2.6, -9.9];
  g.push().move(MB[0], H(MB[0], MB[1]), MB[1], 0.25);
  g.mat = 1; g.box(-0.05, -0.1, -0.05, 0.05, 0.78, 0.05, KRAFT, 'yY'); g.mat = 0;
  {
    const pr = [[-0.17, 0.78], [0.17, 0.78], [0.17, 1.0], [0.12, 1.09], [0, 1.13], [-0.12, 1.09], [-0.17, 1.0]], c = 0x4d8588, z0 = -0.26, z1 = 0.3;
    g.poly(pr.map(([a, b]) => [a, b, z1]), shade(c, 1.08));
    g.poly(pr.map(([a, b]) => [a, b, z0]).reverse(), c);
    for (let i = 0; i < 7; i++) { const a = pr[i], b = pr[(i + 1) % 7]; g.poly([[a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]], i > 1 && i < 6 ? SNOW : c, 0); }
    g.poly([[0.18, 0.95, 0.1], [0.18, 0.95, 0.14], [0.18, 1.32, 0.14], [0.18, 1.32, 0.1]], 0xc9483f);
    g.poly([[0.185, 1.2, 0.1], [0.185, 1.2, -0.08], [0.185, 1.32, -0.08], [0.185, 1.32, 0.1]], 0xc9483f);
  }
  g.pop();
  circle(MB[0], MB[1], 0.25);

  // streetlamp on the green
  const LP = [-3.9, -7.3], ly = H(LP[0], LP[1]), lg = new Geo(5);
  g.push().move(LP[0], ly, LP[1], 0.3);
  g.tube(0.15, 0.09, -0.1, 0.35, 6, 0x2f3d3f).tube(0.07, 0.055, 0.35, 2.62, 6, 0x34474a).tube(0.1, 0.24, 2.62, 2.7, 4, 0x2f3d3f);
  g.tube(0.31, 0, 3.1, 3.34, 4, 0x2f3d3f).tube(0.22, 0, 3.2, 3.4, 4, SNOW, 1, 0, 0);
  g.pop();
  lg.wob = 0; lg.em = 1;
  lg.push().move(LP[0], ly, LP[1], 0.3).tube(0.13, 0.23, 2.7, 3.1, 4, 0xffdf9a, 1, 0, 0).pop();
  circle(LP[0], LP[1], 0.2);

  // confetti dots mark where the snowman goes
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + R.r(-0.08, 0.08), x = sin(a) * 1.25, z = cos(a) * 1.25;
    g.push().move(x, H(x, z) + 0.02, z, R() * TAU, -PI / 2).disc(R.r(0.07, 0.1), 7, [0xc9483f, 0xe2b65a, 0x4d8588][i % 3]).pop();
  }

  // trees
  g.wob = 0.03;
  const PINES = [-17, -14.5, 1.3, -14.5, -16.5, 1, -19.5, -10.5, 1.1, -8, -19.5, 1.4, -5.2, -21, 0.9, 4.2, -20.5, 1.2, 6.4, -18.6, 0.8, 14.5, -17.2, 1.4, 17, -14.2, 1,
    22.5, -11, 1.2, 24, -1, 0.9, 22.5, 4, 1.1, 20.5, 8, 1.4, 14, 12, 1.2, 17, 14.5, 0.9, 11, 16.5, 0.8, 3.2, 19.5, 1.1, -3, 21.5, 0.9, 7.2, 21, 1.3,
    -14.5, 13.6, 1.2, -17, 10.4, 0.9, -12, 19, 1, -21.5, -1, 1.2, -22.5, 7.5, 1, 7.4, 5.6, 0.72, -6, -3, 0.66, 8.5, -6.4, 0.6, -20.5, -5.5, 0.85, 12.5, 4.5, 0.7];
  for (let i = 0; i < PINES.length; i += 3) pine(g, PINES[i], PINES[i + 1], PINES[i + 2]);
  bareTree(g, HILL[0] + 0.3, HILL[1] - 0.4);
  for (let i = 0; i < 190; i++) {
    const a = R() * TAU, r = R.r(28.5, 58), x = sin(a) * r, z = cos(a) * r;
    if (i < 60 && r > 40) continue;
    flatPine(g, x, z, R.r(0.9, 2.1) * (1 + r * 0.008), mixc(GREENS[i % 4], 0x6f8fa0, sstep(30, 60, r) * 0.32));
  }
  g.wob = 0.012;

  // layered paper hills all around, lower where the sun comes up
  const RING = [[64, 8, 5, 0xaebbd6], [86, 12, 7, 0xbcc4dc], [114, 16, 10, 0xcccbe0], [150, 22, 14, 0xdad2e3]];
  RING.forEach(([rad, base, amp, col], k) => {
    const N = 110, top = (i) => { const a = (i / N) * TAU; return (base + amp * (fbm(sin(a) * 2.2 + k * 9, cos(a) * 2.2 + k * 5, 3) * 2 - 0.5)) * (1 - 0.6 * exp(-(((a - SUNAZ + PI * 3) % TAU - PI) ** 2) / 0.35)); };
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, ta = top(i), tb = top(i + 1);
      const A = [sin(a) * rad, cos(a) * rad], B = [sin(b) * rad, cos(b) * rad];
      g.poly([[A[0], -8, A[1]], [B[0], -8, B[1]], [B[0], tb, B[1]], [A[0], ta, A[1]]], col, 0b100);
      if (k < 3 && R() < 0.5) { const hh = R.r(1.6, 3.4) * (1 + k * 0.4); g.poly([[A[0], ta - 1, A[1]], [B[0], tb - 1, B[1]], [(A[0] + B[0]) / 2, (ta + tb) / 2 + hh, (A[1] + B[1]) / 2]], shade(col, 0.9), 0b110); }
    }
  });
  // paper clouds hung in front of the sky
  for (let i = 0; i < 9; i++) {
    const a = SUNAZ + 0.45 + (i / 9) * (TAU - 0.9) + R.r(-0.15, 0.15), r = 170, y = R.r(44, 78), s = R.r(6, 11);
    for (const [o, c] of [[1, 0xdcd3e6], [0, 0xf8f4f6]]) {
      g.push().move(sin(a) * (r + o * 3), y - o * s * 0.2, cos(a) * (r + o * 3), a + PI, 0, 0, s);
      for (const [cx, cy, cr] of [[-1.25, 0.05, 0.36], [-0.72, 0.22, 0.55], [0, 0.4, 0.78], [0.75, 0.2, 0.6], [1.3, 0.04, 0.34]]) g.push().move(cx + o * 0.35, cy, 0).poly(Array.from({ length: 13 }, (_, k) => [cos((k / 12) * TAU) * cr, sin((k / 12) * TAU) * cr * 0.8, 0]), c, -1).pop();
      g.pop();
    }
  }

  // snow ground: a grid that is finer in town than out at the edges
  const gg = new Geo(2), N = 124, co = (i) => { const u = (i / N) * 2 - 1; return 72 * (0.42 * u + 0.58 * u * u * u); };
  const vt = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = co(i), z = co(j), y = H(x, z), e = 0.35;
    const nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e), l = hypot(nx, 2 * e, nz);
    const c = mixc(mixc(0xf1f4fa, 0xe4eaf6, fbm(x * 0.09, z * 0.09)), 0xd9dfee, sstep(30, 62, hypot(x, z)) * 0.6);
    vt.push([[x, y, z], [nx / l, (2 * e) / l, nz / l], c]);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = vt[j * (N + 1) + i], b = vt[j * (N + 1) + i + 1], c = vt[(j + 1) * (N + 1) + i + 1], d = vt[(j + 1) * (N + 1) + i];
    gg.tri(a[0], d[0], c[0], a[1], d[1], c[1], a[2], d[2], c[2]); gg.tri(a[0], c[0], b[0], a[1], c[1], b[1], a[2], c[2], b[2]);
  }
  // frozen pond
  const pg = new Geo(4), ring = [];
  const PN = 64, UP = [0, 1, 0], at = (a, d, y) => { let r = 3; for (let k = 0; k < 16; k++) r += (d - pondD(POND[0] + sin(a) * r, POND[1] + cos(a) * r)) * 2.2; return [POND[0] + sin(a) * r, y, POND[1] + cos(a) * r, r]; };
  const lipIn = [], lipOut = [];
  for (let i = 0; i < PN; i++) { const a = (i / PN) * TAU; ring.push(at(a, 1.24, -0.105)); lipIn.push(at(a, 1.03 + R.r(-0.012, 0.012), -0.072)); lipOut.push(at(a, 1.36, -0.072)); }
  for (let i = 0; i < PN; i++) {
    const j = (i + 1) % PN, e = (k) => 4.6 * (1 - ring[k][3] / lipIn[k][3]);
    // edge value = distance in from the snow lip, so the shader can lay the lip's shadow on the ice
    pg.mat = 0; pg.v([POND[0], -0.105, POND[1]], UP, 4.6, 0x86a8cc); pg.v(ring[i], UP, e(i), 0xa3bfdb); pg.v(ring[j], UP, e(j), 0xa3bfdb);
    g.poly([lipIn[i], lipIn[j], lipOut[j], lipOut[i]], SNOW, 1);
  }

  const sky = new Geo(1); sky.ball(400, 0xffffff, 2, 0);
  return {
    town: GL.mesh(g.done()), ground: GL.mesh(gg.done()), pond: GL.mesh(pg.done()), sky: GL.mesh(sky.done()),
    lamp: GL.mesh(lg.done()), lampPos: [LP[0], ly + 2.9, LP[1]],
    houses: houses.map((h) => ({ ...h, gm: GL.mesh(h.gm.done()), glow: 0 })),
    door: GL.mesh(houses[1].dg.done()), ...makeRoom(GL),
  };
}

// is this point inside a house (walls, roof, porch roof) or a tree? Used for aiming and for snowballs in flight
export function hitThing(x, y, z) {
  for (const b of bodies) {
    const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    if (abs(lx) < b.w / 2 + 0.06 && abs(lz) < b.d / 2 + 0.06) { if (y < b.y + b.h + b.rh * max(0, 1 - (b.fg ? abs(lx) / (b.w / 2) : abs(lz) / (b.d / 2))) + 0.12) return true; }
    else if (abs(lx) < b.w / 2 && lz > 0 && lz < b.d / 2 + b.pd + 0.3 && y > b.y + 1.95 && y < b.y + 2.6) return true;
  }
  for (const o of solids) if (o.tree) {
    const hh = y - o.y, top = o.tree == 1 ? o.r * 12.5 : 1.7;
    // a pine is a cone; the bare tree is just its trunk
    if (hh < top && hh > -1 && hypot(x - o.x, z - o.z) < (o.tree == 1 ? max(o.r, o.r * 4.2 * (1 - hh / top)) : 0.24)) return true;
  }
  return false;
}
// ground height you actually stand on (the pond is a sheet lying a little above its bed)
export const groundY = (x, z) => {
  if (z > 200) return 0;                 // the room inside the yellow house is built far outside town
  if (porch) {
    const dx = x - porch.x, dz = z - porch.z, lx = dx * porch.c - dz * porch.s, lz = dx * porch.s + dz * porch.c;
    if (abs(lx) < porch.hw && lz > porch.z0 - 0.4 && lz < porch.z1) return porch.y;
    if (abs(lx) < 0.62 && lz >= porch.z1 && lz < porch.z1 + 0.32) return porch.sy;
  }
  return max(H(x, z), pondD(x, z) < 1.2 ? -0.1 : -9);
};

// ---- inside the yellow house: a paper-theatre room with the front wall left off
export const ROOM = { z: 300, door: [3.05, 301.3], hook: [-2.74, 1.22, 299.5], fire: [0, 0.45, 298.5], lamp: [2.5, 1.75, 298.45], mug: [1.45, 0.72, 299.35], chim: [1.5, 5.75, 297.6], solid: [[-1.55, 299.45, 0.62], [1.45, 299.35, 0.5], [2.5, 298.45, 0.22]] };
// keep p = [x, z] inside the room and out of the furniture
export function roomWalls(p, r) {
  p[0] = clamp(p[0], -2.72, abs(p[1] - ROOM.door[1]) < 0.36 ? 3.5 : 2.72);       // the doorway is in the right-hand wall
  p[1] = clamp(p[1], 298.15 + (abs(p[0]) < 1.2 ? 0.75 : 0), 301.95);
  for (const [x, z, rr] of ROOM.solid) { const ax = p[0] - x, az = p[1] - z, l = hypot(ax, az), m = rr + r; if (l < m) { p[0] = x + (ax / (l || 1)) * m; p[1] = z + (az / (l || 1)) * m; } }
}
function makeRoom(GL) {
  const g = new Geo(31), e = new Geo(32), X = 3, Z0 = -2.1, Z1 = 2.1, HH = 2.7, PAPER = 0xecdcb8, WOOD = 0xb98a5e, BRICK = 0xa85a4a, RED = 0xb7483f, GRN = 0x6f9a86;
  g.wob = 0.008; e.wob = 0; e.em = 1;
  g.move(0, 0, ROOM.z); e.move(0, 0, ROOM.z);
  const rect = (q, xa, ya, xb, yb, z, col, edge = -1) => q.poly([[xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z]], col, edge);
  // floorboards
  g.mat = 1;
  for (let i = 0; i < 10; i++) { const a = -X + (i * 2 * X) / 10, b = a + (2 * X) / 10; g.poly([[a, 0, Z0], [a, 0, Z1 + 0.55], [b, 0, Z1 + 0.55], [b, 0, Z0]], shade(WOOD, 0.88 + (i % 3) * 0.07), 0b0101); }
  g.mat = 0;
  // three card walls; you look in over where the fourth would be
  g.box(-X - 0.12, 0, Z0 - 0.12, X + 0.12, HH, Z0, { o: 0xd9cbb0, Z: PAPER });
  g.box(-X - 0.12, 0, Z0, -X, HH, Z1, { o: 0xd9cbb0, X: PAPER });
  g.box(X, 0, Z0, X + 0.12, HH, 0.85, { o: 0xd9cbb0, x: PAPER }).box(X, 0, 1.75, X + 0.12, HH, Z1, { o: 0xd9cbb0, x: PAPER }).box(X, 2, 0.85, X + 0.12, HH, 1.75, { o: 0xd9cbb0, x: PAPER });
  for (let x = -2.7; x < 2.8; x += 0.45) rect(g, x, 0.9, x + 0.07, HH, Z0 + 0.004, 0xd3bd92, 0);          // wallpaper stripes
  rect(g, -X, 0, X, 0.86, Z0 + 0.008, 0xf4eee2, 0b100); g.box(-X, 0.86, Z0, X, 0.92, Z0 + 0.05, 0xfaf6ec);   // wainscot
  for (const s of [-1, 1]) {
    const x = s * (X - 0.008);
    for (let z = -1.9; z < 2; z += 0.45) if (s < 0 || z < 0.75 || z > 1.76) g.poly([[x, 0.9, z], [x, 0.9, z + 0.07], [x, HH, z + 0.07], [x, HH, z]], 0xd3bd92, 0);
    for (const [za, zb] of s < 0 ? [[Z0, Z1]] : [[Z0, 0.85], [1.75, Z1]]) g.poly([[x - s * 0.004, 0, za], [x - s * 0.004, 0, zb], [x - s * 0.004, 0.86, zb], [x - s * 0.004, 0.86, za]], 0xf4eee2, 0);
  }
  // fireplace with a mantel, logs and a hearth
  g.box(-0.95, 0, Z0, 0.95, 1.3, Z0 + 0.4, BRICK);
  for (let y = 0.16; y < 1.3; y += 0.16) rect(g, -0.95, y, 0.95, y + 0.018, Z0 + 0.404, 0xd9b9a4, 0);
  rect(g, -0.5, 0, 0.5, 0.8, Z0 + 0.407, 0x2a1b18, 0);
  e.cc = 0xffc24a; rect(e, -0.46, 0.02, 0.46, 0.66, Z0 + 0.41, 0xd9571a, 0); e.cc = null;
  g.box(-1.12, 1.3, Z0, 1.12, 1.4, Z0 + 0.54, 0xfaf6ec);
  g.box(-1.05, 0, Z0 + 0.4, 1.05, 0.06, Z0 + 0.9, 0x8d8790);
  g.mat = 1;
  for (const [x, r] of [[-0.14, 0.35], [0.12, -0.3]]) g.push().move(x, 0.13, Z0 + 0.62, r, 0, PI / 2).tube(0.07, 0.07, -0.28, 0.28, 6, 0x5d4433, 1, 3).pop();
  g.mat = 0;
  // on the mantel: a little paper tree and a picture of the hill
  g.push().move(-0.75, 1.4, Z0 + 0.25).tube(0.14, 0, 0, 0.36, 7, GRN, 0.6, 0, 1).tube(0.09, 0, 0.2, 0.46, 7, 0x5d8a76, 0.6, 0, 1).pop();
  rect(g, 0.25, 1.62, 0.95, 2.14, Z0 + 0.01, 0xfaf6ec); rect(g, 0.3, 1.67, 0.9, 2.09, Z0 + 0.016, 0xb7cdf0, 0);
  g.poly([[0.3, 1.67, Z0 + 0.02], [0.9, 1.67, Z0 + 0.02], [0.9, 1.78, Z0 + 0.02], [0.66, 1.92, Z0 + 0.02], [0.42, 1.8, Z0 + 0.02], [0.3, 1.82, Z0 + 0.02]], 0xf4f6fb, 0);
  g.push().move(0.74, 1.98, Z0 + 0.022).disc(0.05, 8, 0xf2b84a, 0).pop();
  // paper bunting
  for (let i = 0; i < 11; i++) { const x = -2.6 + i * 0.52, y = 2.42 - sin((i / 10) * PI) * 0.16; g.poly([[x - 0.14, y, Z0 + 0.012], [x + 0.14, y, Z0 + 0.012], [x, y - 0.27, Z0 + 0.012]], [RED, 0xe2b65a, 0x4d8588, 0xf4eee2][i % 4]); }
  // rug
  for (const [r, c] of [[1.25, RED], [1.0, 0xf1e6cf], [0.68, 0x4d8588], [0.36, 0xf1e6cf]]) g.push().move(0, 0.012 + (1.3 - r) * 0.004, -0.35, 0, -PI / 2).disc(r, 18, c, -1, r * 0.72).pop();
  // armchair by the fire
  g.push().move(-1.55, 0, -0.55, 0.6);
  g.box(-0.45, 0, -0.38, 0.45, 0.4, 0.36, GRN).box(-0.45, 0.4, -0.38, 0.45, 1.08, -0.2, GRN);
  for (const s of [-1, 1]) g.box(s * 0.45 - 0.09, 0.4, -0.3, s * 0.45 + 0.09, 0.62, 0.36, shade(GRN, 0.9));
  g.box(-0.3, 0.4, -0.2, 0.3, 0.5, 0.3, 0xf1e6cf);
  g.pop();
  // small round table with a mug of cocoa
  g.mat = 1; g.push().move(1.45, 0, -0.65).tube(0.42, 0.42, 0.62, 0.68, 12, WOOD, 1, 3).tube(0.1, 0.06, 0, 0.62, 6, shade(WOOD, 0.8)).tube(0.24, 0.1, 0, 0.04, 8, shade(WOOD, 0.8)); g.mat = 0;
  g.tube(0.11, 0.135, 0.68, 0.9, 10, 0xf4eee2).tube(0.137, 0.137, 0.74, 0.8, 10, RED);
  g.push().move(0, 0.875, 0, 0, -PI / 2).disc(0.118, 10, 0x6a4332, 0).pop();
  g.poly([[0.13, 0.71, 0], [0.24, 0.74, 0], [0.24, 0.85, 0], [0.13, 0.88, 0]], 0xf4eee2).pop();
  // standing lamp
  g.push().move(2.5, 0, -1.55).tube(0.2, 0.05, 0, 0.06, 8, 0x3a3f4a).tube(0.03, 0.03, 0.06, 1.55, 5, 0x3a3f4a).pop();
  e.push().move(2.5, 0, -1.55); e.cc = 0xfff0c0; e.tube(0.3, 0.17, 1.52, 1.95, 9, 0xf6c66a, 1, 0); e.cc = null; e.pop();
  // window in the right wall, blue with the morning
  { const x = X - 0.012; g.poly([[x, 1.0, -0.9], [x, 1.0, 0.1], [x, 2.0, 0.1], [x, 2.0, -0.9]], 0x8fa9dc, 0);
    for (const [za, ya, zb, yb] of [[-0.97, 0.93, 0.17, 1.0], [-0.97, 2.0, 0.17, 2.07], [-0.97, 1.0, -0.9, 2.0], [0.1, 1.0, 0.17, 2.0], [-0.42, 1.0, -0.38, 2.0], [-0.9, 1.48, 0.1, 1.52]]) g.poly([[x - 0.006, ya, za], [x - 0.006, ya, zb], [x - 0.006, yb, zb], [x - 0.006, yb, za]], 0xfaf6ec);
    for (const s of [-1, 1]) g.poly([[x - 0.02, 2.12, -0.4 + s * 0.62], [x - 0.02, 0.85, -0.4 + s * 0.68], [x - 0.02, 1.0, -0.4 + s * 0.4], [x - 0.02, 2.12, -0.4 + s * 0.3]], RED); }
  // coat pegs on the left wall: the hat hangs here
  g.mat = 1; g.box(-X, 1.26, -1.15, -X + 0.04, 1.36, 0.15, WOOD);
  for (const z of [-0.95, -0.5, -0.05]) g.box(-X + 0.04, 1.29, z - 0.025, -X + 0.16, 1.33, z + 0.025, shade(WOOD, 0.8));
  // the way out: the doorway in the right-hand wall, its door standing open, a mat, and the morning outside
  g.mat = 0;
  for (const z of [0.85, 1.75]) g.box(X - 0.03, 0, z - 0.045, X + 0.15, 2.04, z + 0.045, 0xfaf6ec);
  g.box(X - 0.03, 2, 0.85, X + 0.15, 2.09, 1.75, 0xfaf6ec);
  g.poly([[X - 0.02, 0.02, 1.74], [X - 0.72, 0.02, 2.18], [X - 0.72, 1.92, 2.18], [X - 0.02, 1.92, 1.74]], 0xa8463f);
  g.mat = 1; g.poly([[2.05, 0.014, 0.95], [2.05, 0.014, 1.65], [2.85, 0.014, 1.65], [2.85, 0.014, 0.95]], 0x8b6b4e); g.mat = 0;
  e.cc = 0xe8f0ff; e.poly([[X + 0.7, 0, 0.5], [X + 0.7, 0, 2.1], [X + 0.7, 2.3, 2.1], [X + 0.7, 2.3, 0.5]], 0xa9c2ee, 0); e.cc = null;
  // this is a dolls' house with its front taken off: the gable and roof rise behind the room,
  // it stands on its card base, and outside it is still the blue hour
  const YEL = 0xe0b65e, RF = 0x7a4a45, zb = Z0 - 0.13, GA = [[-3.5, -0.2], [3.5, -0.2], [3.5, HH], [0, 5.25], [-3.5, HH]];
  g.poly(GA.map(([x, y]) => [x, y, zb]), YEL, 0);
  for (let y = HH + 0.02; y < 5.1; y += 0.3) { const w = 3.5 * (1 - (y - HH) / 2.55); rect(g, -w, y, w, y + 0.022, zb + 0.004, 0xb98f43, 0); }
  for (const q of [-1, 1]) {
    g.poly([[q * 3.95, HH - 0.33, zb + 0.02], [q * 3.95, HH - 0.02, zb + 0.02], [0, 5.55, zb + 0.02], [0, 5.24, zb + 0.02]], RF);
    g.poly([[q * 3.4, HH + 0.46, zb + 0.03], [q * 3.4, HH + 0.72, zb + 0.03], [q * 0.3, 5.6, zb + 0.03], [q * 0.3, 5.34, zb + 0.03]], 0xeef2f9, 0b1010);
  }
  g.push().move(0, 3.85, zb + 0.012).disc(0.5, 12, 0xfaf6ec).pop();
  e.cc = 0xffe9a0; e.push().move(0, 3.85, zb + 0.024).disc(0.38, 12, 0xf48a1e, 0).pop(); e.cc = null;
  g.box(1.22, 4.05, zb - 0.5, 1.78, 5.5, zb, 0xa3564b).box(1.14, 5.5, zb - 0.58, 1.86, 5.62, zb + 0.08, 0xeef2f9);
  g.slab([[-3.9, -0.05, Z0 - 0.6], [-3.9, -0.05, Z1 + 1.5], [3.9, -0.05, Z1 + 1.5], [3.9, -0.05, Z0 - 0.6]], 0.2, 0xe6dcc8, 0xd3c8b2);
  g.va = 0.02;
  g.poly([[-40, -0.2, -30], [-40, -0.2, 24], [40, -0.2, 24], [40, -0.2, -30]], 0x8f9fd0, 0);
  for (let i = 0; i < 9; i++) { const x = -15 + i * 3.7 + (i % 2) * 1.1, z = -9 - (i % 3) * 4, h = 3 + (i % 4) * 0.9; g.poly([[x - h * 0.42, -0.2, z], [x + h * 0.42, -0.2, z], [x, h, z]], i % 2 ? 0x2c5a56 : 0x244d52); g.poly([[x - h * 0.2, h * 0.5, z + 0.03], [x + h * 0.2, h * 0.5, z + 0.03], [x, h, z + 0.03]], 0xb9c6e6, 0); }
  return { room: GL.mesh(g.done()), roomGlow: GL.mesh(e.done()) };
}
export const onIce = (x, z) => pondD(x, z) < 1.12;
// is this point inside a house? (used to keep the camera out of walls)
export const inHouse = (x, z, pad = 0) => solids.some((o) => {
  if (o.r || o.hd < 1) return false;
  const dx = x - o.x, dz = z - o.z;
  return abs(dx * o.c - dz * o.s) < o.hw + pad && abs(dx * o.s + dz * o.c) < o.hd + pad;
});
