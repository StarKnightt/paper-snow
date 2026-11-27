// Paper geometry: everything is built from flat cut sheets and folds.
// Vertex = position(3) normal(3) edge-distance(1) material(1) rgba(4 bytes) = 36 bytes.
import { m4, mul, trs, rng, hash2, hypot, sin, cos, PI, TAU, clamp, sstep } from './math.js';

const T = m4();
export const shade = (c, k) => (clamp((c >> 16 & 255) * k, 0, 255) << 16) | (clamp((c >> 8 & 255) * k, 0, 255) << 8) | clamp((c & 255) * k, 0, 255);
export const mixc = (a, b, t) => {
  const f = (s) => ((a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * t) << s;
  return f(16) | f(8) | f(0);
};

export class Geo {
  constructor(seed = 7) {
    this.d = []; this.c = [];
    this.M = m4(); this.st = [];
    this.mat = 0;      // 0 paper, 1 kraft card
    this.em = 0;       // emissive 0..1 (lit windows)
    this.wob = 0.012;  // hand-cut wobble of every corner
    this.es = 1;       // edge scale: bigger = thinner pale line along cut edges (small parts need thin ones)
    this.va = 0.05;    // sheet-to-sheet shade variation
    this.gy = null;    // [y0, y1, k]: darken towards y0 (grime and contact shadow where things meet the ground)
    this.cc = null;    // colour for the middle of the next sheets (a lit pane is hottest in the middle)
    this.r = rng(seed);
  }
  push() { this.st.push(this.M.slice()); return this; }
  pop() { this.M = this.st.pop(); return this; }
  move(x, y, z, ry, rx, rz, sx, sy, sz) { mul(this.M, this.M, trs(T, x, y, z, ry, rx, rz, sx, sy, sz)); return this; }
  // local point -> mesh space, with a small wobble that is the same for every sheet sharing the corner
  pt(p) {
    const m = this.M, x = p[0], y = p[1], z = p[2];
    const o = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    if (this.wob) {
      const a = Math.round(o[0] * 97) + Math.round(o[1] * 131) * 3, b = Math.round(o[2] * 113) - Math.round(o[1] * 59);
      o[0] += (hash2(a, b) - 0.5) * 2 * this.wob; o[1] += (hash2(b, a + 7) - 0.5) * 2 * this.wob; o[2] += (hash2(a + 3, b - 5) - 0.5) * 2 * this.wob;
    }
    return o;
  }
  v(p, n, e, col) {
    let k = 1;
    if (this.gy) k = this.gy[2] + (1 - this.gy[2]) * sstep(this.gy[0], this.gy[1], p[1]);
    this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], e, this.mat);
    this.c.push((clamp((col >> 16 & 255) * k, 0, 255)) | (clamp((col >> 8 & 255) * k, 0, 255) << 8) | (clamp((col & 255) * k, 0, 255) << 16) | ((this.em * 255) << 24));
  }
  // a flat cut sheet. edge is a bit mask: bit i set = the side from point i to i+1 is a cut edge whose pale core shows.
  // -1 = every side, 0 = none
  poly(pts, col, edge = -1) {
    const P = pts.map((p) => this.pt(p)), n = P.length;
    let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
      cx += a[0] / n; cy += a[1] / n; cz += a[2] / n;
    }
    const l = hypot(nx, ny, nz) || 1, N = [nx / l, ny / l, nz / l], C = [cx, cy, cz];
    col = shade(col, 1 + (this.r() - 0.5) * 2 * this.va);
    if (n == 3 && !edge) { for (const p of P) this.v(p, N, 9, col); return this; }
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      // distance from the centre to this edge: the shader turns it into a constant-width pale line
      const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], wx = C[0] - a[0], wy = C[1] - a[1], wz = C[2] - a[2];
      const t = (wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez || 1);
      const on = (edge >> i) & 1;
      this.v(C, N, on ? hypot(wx - ex * t, wy - ey * t, wz - ez * t) * this.es : 9, this.cc ?? col); this.v(a, N, on ? 0 : 9, col); this.v(b, N, on ? 0 : 9, col);
    }
    return this;
  }
  // smooth-shaded triangle with explicit normals (snow ground)
  tri(a, b, c, na, nb, nc, ca, cb, cc) { this.v(a, na, 9, ca); this.v(b, nb, 9, cb); this.v(c, nc, 9, cc); }
  quad(a, b, c, d, col, edge) { return this.poly([a, b, c, d], col, edge); }
  // folded box; skip is a string of faces to leave out: x X y Y z Z (lower case = negative side)
  box(x0, y0, z0, x1, y1, z1, col, skip = '', edge = 0) {
    const f = (k, a, b, c, d) => { if (!skip.includes(k)) this.poly([a, b, c, d], typeof col == 'object' ? col[k] ?? col.o : col, edge); };
    f('z', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    f('Z', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    f('x', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    f('X', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    f('Y', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    f('y', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    return this;
  }
  // rolled or pleated tube / cone standing on y0. pleat < 1 pulls every other corner in, like a folded paper fan
  tube(r0, r1, y0, y1, n, col, pleat = 1, cap = 0, edge = 0) {
    const m = pleat == 1 ? n : n * 2, ring = (r, y) => Array.from({ length: m }, (_, i) => {
      const a = (i / m) * TAU, k = r * (i & 1 && pleat != 1 ? pleat : 1);
      return [sin(a) * k, y, cos(a) * k];
    });
    const A = ring(r0, y0), B = ring(r1, y1);
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      if (r1 < 1e-4) this.poly([A[i], A[j], [0, y1, 0]], col, edge);
      else if (r0 < 1e-4) this.poly([[0, y0, 0], B[j], B[i]], col, edge);
      else this.poly([A[i], A[j], B[j], B[i]], col, edge);
    }
    if (cap & 1 && r1 > 1e-4) this.poly(B, col, edge);
    if (cap & 2 && r0 > 1e-4) this.poly(A.reverse(), col, edge);
    return this;
  }
  // crumpled paper ball: a subdivided icosahedron with every corner pushed in or out a little
  ball(r, col, sub = 1, crumple = 0.07, sy = 1) {
    const t = 1.618, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => V[i]));
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    for (let s = 0; s < sub; s++) F = F.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
    const fix = (p) => {
      const l = hypot(p[0], p[1], p[2]), q = [p[0] / l, p[1] / l, p[2] / l];
      const k = r * (1 + (hash2(Math.round(q[0] * 50) + Math.round(q[1] * 50) * 7, Math.round(q[2] * 50)) - 0.5) * 2 * crumple);
      return [q[0] * k, q[1] * k * sy, q[2] * k];
    };
    const w = this.wob; this.wob = 0;
    for (const f of F) this.poly(f.map(fix), col, 0);
    this.wob = w;
    return this;
  }
  // flat disc / n-gon in the XY plane, facing +z
  disc(r, n, col, edge = -1, ry = r) {
    return this.poly(Array.from({ length: n }, (_, i) => [cos((i / n) * TAU) * r, sin((i / n) * TAU) * ry, 0]), col, edge);
  }
  // a sheet with real thickness: the sides show the pale core of the card
  slab(pts, th, col, core = 0xe9e4da) {
    const n = pts.length, lo = pts.map((p) => [p[0], p[1] - th, p[2]]);
    this.poly(pts, col);
    this.poly(lo.slice().reverse(), shade(col, 0.82));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.poly([pts[j], pts[i], lo[i], lo[j]], core, 0); }
    return this;
  }
  done() {
    const n = this.c.length, buf = new ArrayBuffer(n * 36), f = new Float32Array(buf), u = new Uint32Array(buf);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 8; k++) f[i * 9 + k] = this.d[i * 8 + k]; u[i * 9 + 8] = this.c[i]; }
    return { buf, n };
  }
}
