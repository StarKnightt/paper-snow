// The game: walk, leave tracks, roll snowballs, stack a snowman, find its nose, arms and hat,
// throw snowballs for the dog, and wake the town.
import { In } from './input.js';
import { E, setDawn, setCam, ray } from './env.js';
import { H, groundY, onIce, inHouse, hitThing, collide, solids, roomWalls, ROOM, START, HILL, SUNAZ } from './world.js';
import { MS, drawKid, drawDog, kidFoot } from './actors.js';
import * as S from './audio.js';
import { m4, mul, trs, sin, cos, PI, TAU, abs, min, max, hypot, atan2, clamp, lerp, sstep, adiff, damp, rng, floor } from './math.js';

const R = rng(99), T = m4(), I = m4(), X = m4(), DOORM = m4(), AM = Array.from({ length: 44 }, m4);
const TIER = [0.46, 0.35, 0.26], GROW = [24, 16, 9];   // target radius of each snowman ball, and how far it must be rolled
const FACE = -0.74, Q_THUMB = /[?&]thumb/.test(location.search);                                     // which way the snowman looks
const NOTES = [65, 69, 72, 77, 81, 84, 89];

export const G = {
  stage: 'title', t: 0, ts: 1, placed: 0, hint: '', hintT: 0, hintId: '', card: false, endT: 0, moved: 0, thrown: 0, made: 0,
  kid: { x: START[0], z: START[1], y: 0, h: PI, vx: 0, vz: 0, v: 0, ph: 0, step: 0, bob: 0, lean: 0, roll: 0, rollB: 0, hyB: 0, twist: 0, breath: 0, hx: 0, hy: 0, aL: 0, aR: 0, aOut: 0, lL: 0, lR: 0, s1: 0.2, s2: 0.2, sw: 0, snow: 0, jump: 0, jv: 0, thr: 0, cheer: 0, idle: 0, tr: 0, pitch: 0 },
  dog: { x: START[0] + 1.1, z: START[1] + 0.5, y: 0, h: PI, v: 0, ph: 0, step: 0, st: 0, tx: 0, tz: 0, idle: 0, sit: 0, jump: 0, jv: 0, hop: 0, stuck: 0, spin: 0, bob: 0, pitch: 0, hx: 0, hy: 0, hz: 0, ear: 0, wag: 0, l0: 0, l1: 0, l2: 0, l3: 0, snow: 0, happy: 0 },
  cam: { yaw: PI, pitch: 0.3, dist: 5.4, d: 5.4, side: 0, sgn: 1, duo: 0, off: 0, up: 0, tx: START[0], ty: 1, tz: START[1], pos: [0, 3, 14], tgt: [0, 1, 0], fix: null, blend: 0, auto: 0, fov: 0.82 },
  ball: null, stack: [], shots: [], items: [], houses: [], pending: null, light: 0, fl: [0, 0, 0, 0], show: 0,
  aim: null, aimT: null, aimP: null,          // the throw being aimed: its arc, where it lands, and the thumb's spot on phones
  in: 0, door: 0, fx: null, fadeA: 0, near: '', // inside the yellow house; how far its door is open; a fade in progress
  sled: { x: 15.7, z: -3.6, y: 0, h: atan2(-15.7, 3.6), v: 0, pitch: 0, on: false, t: 0, tr: 0, want: 0, rode: 0, m: m4() },
};
const K = G.kid, D = G.dog, C = G.cam;
// things to find around town
const ITEMS = [['carrot', -13.7, 9.2], ['stick', 5.4, -17.6], ['stick', HILL[0] - 1.0, HILL[1] + 0.9], ['hat', -2.3, ROOM.hook[2]]];   // the hat hangs on its peg at home
let GL, W, flakes, NA;
const balls = [];   // matrices for stack
const birds = [];

export function initGame(gl, world) {
  GL = gl; W = world;
  G.houses = W.houses;
  G.houses[1].glow = 1;      // someone is already up in the yellow house
  ITEMS.forEach(([type, x, z], i) => G.items.push({ type, x, z, y: groundY(x, z), st: 0, t: 0, i, px: x, py: 0, pz: z, m: m4(), hang: type == 'hat' }));
  K.y = groundY(K.x, K.z); D.y = groundY(D.x, D.z); G.sled.y = groundY(G.sled.x, G.sled.z);
  // paper flakes: the first NA drift down for ever, the rest are spare for snowball bursts
  NA = GL.low ? 190 : 320;
  flakes = Array.from({ length: 460 }, (_, i) => ({ x: R.r(-9, 9), y: R.r(0, 10), z: R.r(-9, 9), vx: 0, vy: -R.r(0.3, 0.7), vz: 0, a: R() * 7, b: R() * 7, c: R() * 7, wa: R.r(-1.2, 1.2), wb: R.r(-1.6, 1.6), s: R.r(0.06, 0.12) * (R() < 0.1 ? 1.6 : 1), k: R(), life: i < NA ? 1e9 : 0, ph: R() * 7 }));
  for (let i = 0; i < 20; i++) birds.push({ a: R() * TAU, r: R.r(9, 20), h: R.r(6, 11), sp: R.r(0.28, 0.42) * (i % 2 ? 1 : -1), ph: R() * 7, d: i * 0.22 });
  // the walk out from the yellow house this morning, already pressed into the snow
  const path = [[-1.7, -12.3], [-1.3, -10.5], [-0.2, -6.5], [2.4, -1.5], [3.1, 4], [START[0], START[1]]];
  let side = 1, n = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], L = hypot(bx - ax, bz - az), h = atan2(bx - ax, bz - az);
    for (let d = 0; d < L; d += 0.46) {
      const x = lerp(ax, bx, d / L) + sin(n * 1.7) * 0.06, z = lerp(az, bz, d / L);
      GL.stamp(x + side * 0.08 * cos(h), z - side * 0.08 * sin(h), 0.05, 0.095, h, 0.9, 3);
      if (n % 2) GL.stamp(x + 0.75 * cos(h) + sin(n) * 0.2, z - 0.75 * sin(h), 0.032, 0.032, 0, 0.6);
      side = -side; n++;
    }
  }
}

const say = (s, t = 6, id = '') => { if (G.hint != s) { G.hint = s; G.hintT = t; G.hintId = id; } };
const fwdOf = (h) => [sin(h), cos(h)];

// ---------------------------------------------------------------- throwing
const RANGE = 30;       // how far a snowball can be thrown
// is this point inside the snow, a house, a tree or the snowman?
const solid = (x, y, z) => y < groundY(x, z) + 0.05 || hitThing(x, y, z)
  || (G.stack.length > 0 && hypot(x, z) < 0.52 && y < groundY(0, 0) + G.stack[G.stack.length - 1].y + G.stack[G.stack.length - 1].r);
// what a point on the screen (-1..1) is pointing at: the first thing its ray meets, be it snow, wall, tree or snowman.
// Further than a snowball can go, the spot stops at full range (and is flagged, so the ring can show it)
function aimPoint(nx, ny) {
  const [o, d] = ray(nx, ny), P = (t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  // start just past the kid, so nothing between the camera and the kid is picked
  let p = null, t = max(0.6, (K.x - o[0]) * d[0] + (K.y + 0.8 - o[1]) * d[1] + (K.z - o[2]) * d[2] + 0.5);
  for (; t < 95 && !p; t += 0.3) {
    const q = P(t);
    if (solid(q[0], q[1], q[2])) { let a = t - 0.3, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) / 2, r = P(m); if (solid(r[0], r[1], r[2])) b = m; else a = m; } p = P(b); }
  }
  if (!p) { const l = hypot(d[0], d[2]) || 1; p = [K.x + (d[0] / l) * 99, 0, K.z + (d[2] / l) * 99]; }      // pointing at the sky
  return limit(p);
}
function limit(p) {
  const dx = p[0] - K.x, dz = p[2] - K.z, l = hypot(dx, dz) || 1, far = l > RANGE - 0.02, r = clamp(l, 1.3, RANGE);      // at the limit counts as too far
  if (r != l) { p = [K.x + (dx / l) * r, 0, K.z + (dz / l) * r]; p[1] = groundY(p[0], p[2]); }
  p.far = far;
  return p;
}
// a snowball's whole flight is one formula, so the line you aim along and the throw itself cannot differ.
// The strength is whatever makes it come down exactly on P; longer throws are lobbed higher
const at = (s, t) => { s.x = s.sx + s.vx * t; s.y = s.sy + s.vy * t - 6.5 * t * t; s.z = s.sz + s.vz * t; };
function arc(P) {
  const f = fwdOf(K.h), sx = K.x - f[1] * 0.2, sy = K.y + 0.85, sz = K.z + f[0] * 0.2;
  const d = hypot(P[0] - sx, P[2] - sz), tt = 0.42 + d * 0.052;
  const s = { sx, sy, sz, vx: (P[0] - sx) / tt, vz: (P[2] - sz) / tt, vy: (P[1] - sy + 6.5 * tt * tt) / tt, t: 0, a: 0, th: tt + 1.5, tt, d, far: P.far, x: sx, y: sy, z: sz, obj: 0 };
  // follow it until it meets something: usually the spot aimed at, sooner if a house, a tree or the snowman is in the way
  for (let t = 0.04; t < tt + 1.5; t += 0.02) {
    at(s, t);
    if (solid(s.x, s.y, s.z)) {
      let a = t - 0.02, b = t;
      for (let i = 0; i < 5; i++) { const m = (a + b) / 2; at(s, m); if (solid(s.x, s.y, s.z)) b = m; else a = m; }
      s.th = b; at(s, b); s.obj = s.y > groundY(s.x, s.z) + 0.2 ? 1 : 0;      // came down on a thing rather than on the snow
      break;
    }
  }
  return s;
}
function launch(s) {
  at(s, s.th); D.st = 1; D.tx = s.x; D.tz = s.z; D.idle = 0;      // the dog is already off
  at(s, 0); G.shots.push(s); G.thrown++; S.throwSound(); G.hit = null;
}
// a quick throw: turn, wind up, and let go a moment later
function windUp(P) { if (!(G.ball && G.ball.grab)) K.h = atan2(P[0] - K.x, P[2] - K.z); K.thr = 0.34; G.pending = P; P.w = 0.12; }

// ---------------------------------------------------------------- the sled
function boardSled() {
  const sl = G.sled, play = (G.stage == 'play' || G.stage == 'free') && !G.fx && !G.in;
  G.near = play && !sl.on && !(G.ball && G.ball.grab) && hypot(K.x - sl.x, K.z - sl.z) < 1.4 ? 'sled' : '';
  if (G.near && (In.act || sl.want)) { sl.on = true; sl.t = 0; sl.v = 1.7; sl.rode = 1; In.act = 0; K.thr = 0; G.aim = G.pending = null; G.hint = ''; S.puffSound(0.4); }
  sl.want = 0;
}
function rideSled(dt) {
  const sl = G.sled, e = 0.35;
  sl.t += dt;
  const gx = (H(sl.x + e, sl.z) - H(sl.x - e, sl.z)) / (2 * e), gz = (H(sl.x, sl.z + e) - H(sl.x, sl.z - e)) / (2 * e), gl = hypot(gx, gz);
  // steer left and right; the fall line also pulls the nose round a little
  sl.h -= In.mx * 1.5 * dt * clamp(sl.v * 0.5 + 0.2);
  if (gl > 0.03) sl.h += adiff(sl.h, atan2(-gx, -gz)) * gl * 0.9 * dt;
  const f = fwdOf(sl.h), slope = gx * f[0] + gz * f[1];
  sl.v = max(0, sl.v + (-12.5 * slope - 0.7 - sl.v * 0.15) * dt);
  const p = [sl.x + f[0] * sl.v * dt, sl.z + f[1] * sl.v * dt];
  let hit = collide(p, 0.34);
  if (G.stack.length && hypot(p[0], p[1]) < 0.85) { const d = hypot(p[0], p[1]) || 1; p[0] *= 0.85 / d; p[1] *= 0.85 / d; hit = true; }
  if (hit && sl.v > 1.5) { burstAt(p[0], groundY(p[0], p[1]) + 0.3, p[1], 16, 0.8); S.puffSound(0.8); sl.v *= 0.2; }
  const moved = hypot(p[0] - sl.x, p[1] - sl.z);
  sl.x = p[0]; sl.z = p[1]; sl.y = groundY(sl.x, sl.z); sl.pitch = damp(sl.pitch, -Math.atan(slope), 8, dt);
  // runner tracks pressed into the snow, and spray off the back
  sl.tr += moved;
  if (sl.tr > 0.13 && !onIce(sl.x, sl.z)) { sl.tr = 0; for (const q of [-1, 1]) GL.stamp(sl.x - q * f[1] * 0.2, sl.z + q * f[0] * 0.2, 0.045, 0.17, sl.h, 0.8, 3); }
  if (R() < sl.v * dt * 10) { const q = R() < 0.5 ? -1 : 1; burstAt(sl.x - f[0] * 0.45 - q * f[1] * 0.25, sl.y + 0.1, sl.z - f[1] * 0.45 + q * f[0] * 0.25, 1, 0.3 + sl.v * 0.05); }
  S.slide(sl.v);
  // the kid sits on it, legs out in front, leaning into the turns
  K.x = sl.x; K.z = sl.z; K.y = sl.y + 0.03; K.h = sl.h; K.pitch = sl.pitch; K.v = sl.v; K.vx = f[0] * sl.v; K.vz = f[1] * sl.v;
  K.bob = -0.1; K.lL = K.lR = -1.42; K.lean = -0.12 - sl.v * 0.012; K.roll = damp(K.roll, In.mx * -0.28, 6, dt); K.aL = K.aR = damp(K.aL, -0.75, 10, dt); K.aOut = 0.1;
  K.twist = K.hx = K.jump = K.breath = K.sw = K.idle = 0; K.hy = damp(K.hy, -In.mx * 0.4, 6, dt);
  K.s1 = damp(K.s1, 0.2 + sl.v * 0.2, 6, dt); K.s2 = damp(K.s2, 0.2 + sl.v * 0.28 + sin(G.t * 12) * 0.1, 5, dt);
  G.moved += moved;
  // at the bottom, when it has all but stopped, you step off and the sled stays where it is
  if ((sl.t > 1.2 && sl.v < 0.4) || (sl.t > 0.6 && In.act)) {
    sl.on = false; S.slide(0); K.pitch = K.bob = K.roll = 0;
    const q = [sl.x - f[1] * 0.6, sl.z + f[0] * 0.6];
    collide(q, 0.22); K.x = q[0]; K.z = q[1]; K.y = groundY(K.x, K.z); K.vx = K.vz = 0; K.cheer = 0.6;
  }
}

// ---------------------------------------------------------------- the yellow house
// a quick wash of warm paper over the screen while the scene changes behind it
function fade(fn) { if (!G.fx) G.fx = { t: 0, fn }; }
const carry = () => { for (const it of G.items) if (it.st == 1) { it.px = K.x; it.pz = K.z; it.py = K.y + 0.5; } };
function indoors(on) {
  G.in = on; K.vx = K.vz = 0; G.aim = G.pending = null; S.indoors(on);
  if (on) {
    K.x = ROOM.door[0] - 0.6; K.z = ROOM.door[1]; K.h = -PI / 2; D.x = K.x - 0.2; D.z = K.z - 0.6; D.st = 0;
    // lamplight and firelight instead of the sky
    Object.assign(E, { sunC: [0.34, 0.27, 0.2], skyC: [0.5, 0.36, 0.24], gndC: [0.3, 0.2, 0.13], fogC: [0.14, 0.15, 0.32], skyA: [0.06, 0.09, 0.26], skyB: [0.3, 0.2, 0.36], sunG: [0, 0, 0], fog: 0.016, exp: 0.95, rim: 0, soft: 1.5, disc: [0.02, -1, 0.02], sun: [0.25, 0.86, 0.44] });
    if (G.items[3].st == 0) say('home. the hat is on its peg, on the left', 6); else G.hint = '';
  } else {
    const h = G.houses[1];
    K.x = h.door[0] + h.fs * 0.8; K.z = h.door[2] + h.fc * 0.8; K.h = h.yaw; D.x = K.x + h.fc * 0.5; D.z = K.z - h.fs * 0.5;
    C.yaw = h.yaw + 2.3; C.tx = K.x; C.tz = K.z; G.door = 1;
    setDawn(E.dawn);
  }
  K.y = groundY(K.x, K.z); D.y = groundY(D.x, D.z); carry();
}
function updateHouse(dt) {
  const h = G.houses[1], play = (G.stage == 'play' || G.stage == 'free') && !G.fx;
  if (G.in) {
    // out through the same door
    if (play && K.x > ROOM.door[0] && abs(K.z - ROOM.door[1]) < 0.45) fade(() => indoors(0));
    K.snow = max(0, K.snow - dt * 0.03); D.snow = max(0, D.snow - dt * 0.03);
    return;
  }
  // the door swings open as you come up the steps, and shuts behind you
  const dx = K.x - h.door[0], dz = K.z - h.door[2], open = play && hypot(dx, dz) < 2.4 ? 1 : 0;
  if (open && G.door < 0.03) S.creak();
  G.door = damp(G.door, open, 5, dt);
  if (play && G.door > 0.7 && abs(dx * h.fc - dz * h.fs) < 0.36 && dx * h.fs + dz * h.fc < 0.45 && !(G.ball && G.ball.grab)) fade(() => indoors(1));
}

// ---------------------------------------------------------------- kid
function updateKid(dt) {
  const play = (G.stage == 'play' || G.stage == 'free') && !G.fx;
  if (G.sled.on) return rideSled(dt);
  let ix = 0, iz = 0, face = null;
  if (play) {
    const f = fwdOf(G.in ? PI : C.yaw);      // indoors the camera looks in from the front, so "forward" is into the room
    ix = f[0] * In.my - f[1] * In.mx; iz = f[1] * In.my + f[0] * In.mx;
  } else if (G.stage == 'ending' && G.endT > 1.4) {
    // walk to your place beside the snowman, then turn to watch the sun come up
    const dx = 1.75 - K.x, dz = 0.15 - K.z, l = hypot(dx, dz);
    if (l > 0.18) { ix = (dx / l) * min(1, l * 2); iz = (dz / l) * min(1, l * 2); } else face = G.endT > 6.5 ? SUNAZ : atan2(-K.x, -K.z);
  }
  const inp = min(1, hypot(ix, iz)), b = G.ball, grab = b && b.grab, ice = !G.in && onIce(K.x, K.z);
  let turn = 0;
  if (inp > 0.08 || face !== null) {
    const want = face !== null ? face : atan2(ix, iz), dh = adiff(K.h, want);
    const mx = (grab ? 2.8 : face !== null ? 4 : 13) * dt;
    turn = clamp(dh, -mx, mx); K.h += turn;
  }
  if (inp > 0.08) K.idle = 0; else K.idle += dt;
  const top = grab ? 2.0 - b.r * 0.8 : 2.35, f = fwdOf(K.h);
  // while pushing, you walk where you face so the ball stays in your hands
  const tx = (grab ? f[0] * inp : ix) * top, tz = (grab ? f[1] * inp : iz) * top, grip = ice ? 1.6 : 11;
  K.vx = damp(K.vx, tx, grip, dt); K.vz = damp(K.vz, tz, grip, dt);
  const ox = K.x, oz = K.z, p = [K.x + K.vx * dt, K.z + K.vz * dt];
  if (G.in) roomWalls(p, 0.22); else collide(p, 0.22);
  // the snowman is solid once it has a base
  if (G.stack.length) { const d = hypot(p[0], p[1]), m = 0.22 + TIER[0] * 0.9; if (d < m) { p[0] *= m / (d || 1); p[1] *= m / (d || 1); } }
  K.x = p[0]; K.z = p[1];
  if (grab) pushBall(b, f, dt);
  const moved = hypot(K.x - ox, K.z - oz);
  K.v = moved / max(dt, 1e-4);
  G.moved += moved;
  K.y = groundY(K.x, K.z);
  // gait: the phase advances with distance covered, so feet do not skate
  const amp = clamp(K.v / 2.2), was = floor(K.ph / PI + 0.5);
  K.ph += (moved / 0.52) * PI;
  const now = floor(K.ph / PI + 0.5);
  if (now != was && amp > 0.15) {
    const side = now & 1 ? 1 : -1, q = kidFoot(K, side);
    if (!G.in && !onIce(q[0], q[1])) GL.stamp(q[0], q[1], 0.05, 0.095, K.h, 0.9, 3);
    S.stepSound(G.in ? 2 : ice, 0.55 + amp * 0.45);
    if (!ice && !G.in) K.snow = min(0.45, K.snow + 0.009);
  }
  const sw = sin(K.ph) * 0.85 * amp;
  K.lL = damp(K.lL, -sw, 20, dt); K.lR = damp(K.lR, sw, 20, dt);
  K.bob = abs(cos(K.ph)) * 0.07 * amp;
  K.lean = damp(K.lean, amp * 0.13 + (grab ? 0.22 : 0), 8, dt);
  K.rollB = damp(K.rollB, clamp(-turn / max(dt, 1e-4) * 0.02, -0.1, 0.1) * amp, 5, dt);
  K.roll = K.rollB + sin(K.ph) * 0.11 * amp;
  const tw = sin(K.ph) * 0.2 * amp * (grab ? 0.3 : 1);
  K.breath = sin(G.t * 2.1) * 0.012 * (1 - amp);
  K.hyB = damp(K.hyB, clamp(turn / max(dt, 1e-4) * 0.09, -0.6, 0.6) + (K.idle > 2.5 ? sin(G.t * 0.7) * 0.5 : 0), 5, dt);
  K.hy = K.hyB - tw * 0.7;
  K.hx = damp(K.hx, K.cheer > 0 ? -0.3 : 0.05 * amp - cos(K.ph * 2) * 0.06 * amp, 12, dt);
  // arms: swing, or reach forward to push, or throw, or cheer
  let aL = sw * 1.2, aR = -sw * 1.2, out = 0;
  if (grab) { aL = aR = -1.25 + sin(K.ph * 2) * 0.06; }
  if (G.aim) aR = 2.2;                                   // arm drawn back while you aim
  if (K.thr > 0) { K.thr -= dt; const u = 1 - K.thr / 0.34; aR = u < 0.35 ? lerp(0, 2.3, u / 0.35) : lerp(2.3, -1.7, sstep(0.35, 0.7, u)); K.twist = sin(u * PI) * -0.35; } else K.twist = damp(K.twist, tw, 14, dt);
  if (K.cheer > 0) { K.cheer -= dt; aL = aR = -2.7 + sin(G.t * 14) * 0.15; out = 0.35; if (K.jump <= 0 && K.cheer > 0.3) K.jv = 2.6; }
  K.aL = damp(K.aL, aL, 16, dt); K.aR = damp(K.aR, aR, K.thr > 0 ? 40 : 16, dt); K.aOut = damp(K.aOut, out, 10, dt);
  K.jump = max(0, K.jump + K.jv * dt); K.jv = K.jump > 0 ? K.jv - 12 * dt : 0;
  // scarf: trails behind when running, settles and sways when still
  K.s1 = damp(K.s1, 0.12 + amp * 0.95 + sin(G.t * 9 + 1) * 0.07 * amp + sin(G.t * 1.3) * 0.05, 6, dt);
  K.s2 = damp(K.s2, 0.1 + amp * 1.3 + sin(G.t * 11) * 0.12 * amp, 4, dt);
  K.sw = damp(K.sw, clamp(turn / max(dt, 1e-4) * 0.12, -0.7, 0.7) + sin(G.t * 1.7) * 0.06, 4, dt);

  if (!play || G.in) { G.aim = null; return; }
  // the same button lets go of the snowball you are holding, or packs a new one (near the sled it gets you on: see boardSled)
  if (In.act && grab && G.ball) { G.ball.grab = false; K.x -= f[0] * 0.25; K.z -= f[1] * 0.25; }
  else if (In.act && G.placed < 3 && K.thr <= 0) {
    if (G.ball) burstAt(G.ball.x, groundY(G.ball.x, G.ball.z) + G.ball.r, G.ball.z, 10, 0.6);
    G.ball = { x: K.x + f[0] * 0.3 - f[1] * 0.42, z: K.z + f[1] * 0.3 + f[0] * 0.42, r: 0.16, rot: m4(), grab: false, ready: false, tier: G.placed, pop: 1, tr: 0 };
    G.made++; K.cheer = 0; K.thr = 0.2; S.puffSound(0.5); S.chime(84, 0.08);
  }
  // walk into a snowball to take hold of it
  if (b && !b.grab) {
    const dx = b.x - K.x, dz = b.z - K.z, d = hypot(dx, dz);
    if (d < b.r + 0.3) {
      if (inp > 0.2 && (dx * f[0] + dz * f[1]) / (d || 1) > 0.5) b.grab = true;
      else { const k = (b.r + 0.3 - d) / (d || 1); K.x -= dx * k; K.z -= dz * k; }
    }
  }
  // ---- throwing
  const ready = K.thr <= 0 && !G.pending, sl = G.sled;
  // phones: a tap throws at whatever was tapped (a tap on the sled gets you on it instead)
  for (const tap of In.taps) {
    const t = aimPoint(tap[0], tap[1]);
    if (hypot(t[0] - sl.x, t[2] - sl.z) < 1.1 && hypot(K.x - sl.x, K.z - sl.z) < 2.8) sl.want = 1; else if (ready && !G.pending) windUp(t);
  }
  // mouse locked: a click throws at the little crosshair in the middle of the screen
  if (In.click && ready) windUp(aimPoint(0, 0));
  // aiming: every frame the arc is worked out afresh, from the hand to whatever the crosshair is on (or the thumb's spot)
  G.aim = null;
  if (In.aim && ready) {
    if (In.thumb) {
      const c = fwdOf(C.yaw);
      if (!G.aimP) G.aimP = [K.x + c[0] * 5, K.z + c[1] * 5];
      // the further out the spot already is, the faster a drag moves it, so one thumb reaches the whole range
      const k = 0.03 + hypot(G.aimP[0] - K.x, G.aimP[1] - K.z) * 0.0055;
      G.aimP[0] += (-c[1] * In.ax - c[0] * In.ay) * k; G.aimP[1] += (c[0] * In.ax - c[1] * In.ay) * k;
      const q = limit([G.aimP[0], groundY(G.aimP[0], G.aimP[1]), G.aimP[1]]);
      G.aimP = [q[0], q[2]]; G.aimT = q;
    } else G.aimT = aimPoint(In.cx, In.cy);
    if (!grab) K.h += adiff(K.h, atan2(G.aimT[0] - K.x, G.aimT[2] - K.z)) * min(1, dt * 16);
    G.aim = arc(G.aimT);
  }
  // let go: the snowball flies along exactly the line that was showing. It is not worked out again:
  // the arc that was drawn in the last frame is the one that is thrown
  if (In.fire && G.shown && ready) { G.flew = G.shown; launch(G.shown); K.thr = 0.22; }
  G.shown = G.aim;
  if (!In.aim) G.aimT = G.aimP = null;
  if (G.pending && (G.pending.w -= dt) <= 0) { launch(arc(G.pending)); G.pending = null; }
}

// rotate a ball's orientation about a world axis (rolling)
function spin(m, ax, az, ang) {
  const c = cos(ang), s = sin(ang), t = 1 - c;
  const r = [t * ax * ax + c, s * az, t * ax * az, 0, -s * az, c, s * ax, 0, t * ax * az, -s * ax, t * az * az + c, 0, 0, 0, 0, 1];
  mul(m, r, m);
}
function pushBall(b, f, dt) {
  const ox = b.x, oz = b.z, off = b.r + 0.36, p = [K.x + f[0] * off, K.z + f[1] * off];
  // the ball cannot go through things: if it is stopped, so are you
  if (collide(p, b.r * 0.8)) { K.x = p[0] - f[0] * off; K.z = p[1] - f[1] * off; K.vx *= 0.5; K.vz *= 0.5; }
  // at the snowman
  const dS = hypot(p[0], p[1]), tier = G.placed;
  if (dS < (tier ? 1.5 : 0.85)) {
    if (b.ready) return place(b);
    say('keep rolling, it needs to be bigger', 3);
    if (tier) { const m = 1.2; p[0] *= m / dS; p[1] *= m / dS; K.x = p[0] - f[0] * off; K.z = p[1] - f[1] * off; }
  }
  b.x = p[0]; b.z = p[1];
  const dx = b.x - ox, dz = b.z - oz, d = hypot(dx, dz);
  if (d > 1e-5) {
    spin(b.rot, dz / d, -dx / d, d / b.r);
    b.tr += d;
    if (b.tr > 0.12) { b.tr = 0; GL.stamp(b.x, b.z, b.r * 0.8, b.r * 0.8, 0, 0.72); if (R() < 0.6) S.rollSound(0.5 + b.r); }
    if (!b.ready && !onIce(b.x, b.z)) {
      b.r += ((TIER[tier] - 0.16) / GROW[tier]) * d;
      if (b.r >= TIER[tier]) {
        b.r = TIER[tier]; b.ready = true; b.pop = 1;
        S.chime(77, 0.14); S.chime(84, 0.12, 0.12);
        say(tier ? 'big enough! roll it to the snowman' : 'big enough! roll it to the confetti ring', 7);
      }
    }
  }
}
function place(b) {
  const n = G.stack.length, y = [TIER[0] * 0.78, TIER[0] * 1.54 + TIER[1] * 0.74, TIER[0] * 1.54 + TIER[1] * 1.5 + TIER[2] * 0.72][n];
  G.stack.push({ r: b.r, y, rot: b.rot, t: 0, fx: b.x, fy: groundY(b.x, b.z) + b.r * 0.9, fz: b.z, m: m4() });
  G.ball = null; G.placed++;
  S.setLevel(G.placed);
  K.cheer = 0.9; D.happy = 1.6;
  say(G.placed == 1 ? 'two more: a middle and a head' : G.placed == 2 ? 'one more for the head' : 'now find a carrot, two sticks and a hat', 8);
  G.show = 3.4;
}

// ---------------------------------------------------------------- dog
function updateDog(dt) {
  // where the dog wants to be: beside the kid, or under the snowball that is in the air
  let tx, tz, top = G.sled.on ? 8 : 3.4;
  if (D.st == 1 && !G.in) { tx = D.tx; tz = D.tz; top = 5.6; } else if (D.st == 2) { tx = D.x; tz = D.z; } else { const f = fwdOf(K.h); tx = K.x - f[0] * 0.5 - f[1] * 1.15; tz = K.z - f[1] * 0.5 + f[0] * 1.15; }
  const dx = tx - D.x, dz = tz - D.z, d = hypot(dx, dz);
  let sp = 0;
  if (d > (D.st == 1 ? 0.25 : D.v > 0.2 ? 0.25 : 0.9)) { sp = min(top, d * 3.2 + 0.4); D.h += clamp(adiff(D.h, atan2(dx, dz)), -9 * dt, 9 * dt); D.idle = 0; } else D.idle += dt;
  D.v = damp(D.v, sp, 8, dt);
  const f = fwdOf(D.h), p = [D.x + f[0] * D.v * dt, D.z + f[1] * D.v * dt], want = D.v * dt;
  if (G.in) roomWalls(p, 0.18); else if (D.hop > 0) D.hop -= dt; else collide(p, 0.18);
  // blocked by a fence or a tree? take a run and hop over it
  D.stuck = !G.in && sp > 1 && hypot(p[0] - D.x, p[1] - D.z) < want * 0.4 ? D.stuck + dt : 0;
  if (D.stuck > 0.5 && D.jump <= 0) { D.hop = 0.55; D.jv = 3.4; D.stuck = 0; D.v = 3; }
  // keep off the kid's feet and out of the snowman
  for (const [ox, oz, rr] of [[K.x, K.z, 0.42], [0, 0, G.stack.length ? 0.6 : 0], [G.ball ? G.ball.x : 99, G.ball ? G.ball.z : 99, G.ball ? G.ball.r + 0.2 : 0]]) {
    const ax = p[0] - ox, az = p[1] - oz, l = hypot(ax, az); if (l < rr) { p[0] = ox + (ax / (l || 1)) * rr; p[1] = oz + (az / (l || 1)) * rr; }
  }
  const moved = hypot(p[0] - D.x, p[1] - D.z);
  D.x = p[0]; D.z = p[1]; D.y = groundY(D.x, D.z);
  const amp = clamp(D.v / 2.5), was = floor(D.ph / PI + 0.5);
  D.ph += (moved / 0.26) * PI;
  if (floor(D.ph / PI + 0.5) != was && amp > 0.1 && !G.in && !onIce(D.x, D.z)) {
    const s = was & 1 ? 1 : -1;
    GL.stamp(D.x + s * 0.07 * cos(D.h) + f[0] * 0.15, D.z - s * 0.07 * sin(D.h) + f[1] * 0.15, 0.03, 0.034, 0, 0.62);
    GL.stamp(D.x - s * 0.07 * cos(D.h) - f[0] * 0.16, D.z + s * 0.07 * sin(D.h) - f[1] * 0.16, 0.03, 0.034, 0, 0.62);
    D.snow = min(0.5, D.snow + 0.008);
  }
  const run = sstep(3.6, 5, D.v), a = sin(D.ph) * 0.8 * amp, g = sin(D.ph * 0.5) * 1.0 * amp;
  // trot uses diagonal pairs; flat out it bounds with the front pair then the back pair
  D.l0 = lerp(-a, -g, run); D.l1 = lerp(a, -g * 0.9, run); D.l2 = lerp(a, g, run); D.l3 = lerp(-a, g * 0.9, run);
  D.bob = abs(sin(D.ph)) * 0.03 * amp + run * abs(sin(D.ph * 0.5)) * 0.06;
  D.pitch = damp(D.pitch, run * sin(D.ph * 0.5) * 0.18, 14, dt);
  D.sit = damp(D.sit, D.idle > 1.6 && D.st != 1 && D.happy <= 0 ? 1 : 0, 6, dt);
  // look at the kid when sitting, wag harder when happy
  const look = clamp(adiff(D.h, atan2(K.x - D.x, K.z - D.z)), -0.9, 0.9);
  D.hy = damp(D.hy, D.sit > 0.5 ? look : 0, 5, dt);
  D.hx = damp(D.hx, D.st == 1 ? -0.35 : sin(G.t * 3) * 0.04 - D.sit * 0.15, 6, dt);
  D.hz = damp(D.hz, D.sit > 0.5 && sin(G.t * 0.5) > 0.6 ? 0.35 : 0, 5, dt);
  D.wag = sin(G.t * (D.happy > 0 || D.st == 1 ? 22 : 9)) * (0.35 + D.sit * 0.25 + (D.happy > 0 ? 0.4 : 0));
  D.ear = damp(D.ear, -amp * 0.5 - D.jv * 0.08 + sin(G.t * 1.1) * 0.05, 9, dt);
  if (D.happy > 0) { D.happy -= dt; if (D.jump <= 0) { D.jv = 2.4; S.yip(0, 0.95 + R() * 0.2); } D.spin += dt * 9; } else D.spin = damp(D.spin, Math.round(D.spin / TAU) * TAU, 10, dt);
  D.jump = max(0, D.jump + D.jv * dt); D.jv = D.jump > 0 ? D.jv - 11 * dt : 0;
}

// ---------------------------------------------------------------- snowballs in the air, bursts
function burstAt(x, y, z, n, pw) {
  let c = 0;
  for (let i = NA; i < flakes.length && c < n; i++) {
    const p = flakes[i];
    if (p.life > 0) continue;
    const a = R() * TAU, u = R.r(0.3, 1), sp = R.r(1.2, 3.6) * pw;
    Object.assign(p, { x, y, z, vx: cos(a) * sp * (1 - u * 0.5), vy: u * sp * 1.3 + 0.6 * pw, vz: sin(a) * sp * (1 - u * 0.5), life: R.r(1.5, 2.8) * min(1, pw + 0.5), s: R.r(0.08, 0.17) * min(1, pw + 0.35), wa: R.r(-9, 9), wb: R.r(-9, 9) });
    c++;
  }
}
function updateShots(dt) {
  for (let i = G.shots.length - 1; i >= 0; i--) {
    const s = G.shots[i];
    s.t += dt; s.a += dt * 9;
    at(s, min(s.t, s.th));
    if (R() < dt * 34) burstAt(s.x, s.y, s.z, 1, 0.12);      // a few flakes shed in flight
    if (s.t >= s.th) {
      const gy = groundY(s.x, s.z);
      burstAt(s.x, max(s.y, gy + 0.15), s.z, 40, 1.3);
      G.fl = [s.x, max(s.y, gy + 0.25), s.z, 1];
      if (s.y < gy + 0.2 && !onIce(s.x, s.z)) GL.stamp(s.x, s.z, 0.3, 0.3, 0, 0.7);
      S.puffSound(clamp(1.3 - hypot(s.x - K.x, s.z - K.z) * 0.06, 0.3, 1));
      // the dog pounces if it got there in time
      if (D.st == 1) { D.st = 0; if (hypot(D.x - s.x, D.z - s.z) < 2.6) { D.jv = 3.3; D.happy = 0.5; S.yip(0.05); S.yip(0.24, 1.12); } }
      G.hit = [s.x, s.y, s.z];
      G.shots.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- items and the finished snowman
const attachM = (it, o) => {
  const [, y1, y2] = G.stack.map((s) => s.y), r1 = TIER[1], r2 = TIER[2];
  trs(o, 0, groundY(0, 0), 0, FACE);
  const n = it.i;
  if (it.type == 'carrot') mul(o, o, trs(T, 0, y2 - 0.02, r2 * 0.9, 0, PI / 2));
  else if (it.type == 'hat') mul(o, o, trs(T, 0.01, y2 + r2 * 0.78, -0.02, 0.3, -0.08, 0.13));
  else mul(o, o, trs(T, (n == 1 ? 1 : -1) * r1 * 0.78, y1 + 0.06, 0, 0, 0.15, (n == 1 ? -1 : 1) * 1.05));
  return o;
};
function updateItems(dt) {
  let prev = K, carried = 0;
  for (const it of G.items) {
    it.t += dt;
    if (it.st == 0) {
      // waiting to be found: it turns slowly and twinkles
      if (it.hang) trs(it.m, ROOM.hook[0] - 0.1, ROOM.hook[1], ROOM.hook[2], 0, 0, -PI / 2 + 0.12);      // the hat on its peg
      else trs(it.m, it.x, it.y + 0.16 + sin(G.t * 2 + it.i) * 0.05, it.z, G.t * 0.9 + it.i, 0.5, 0.3);
      if ((G.stage == 'play' || G.stage == 'free') && !G.fx && hypot(K.x - it.x, K.z - it.z) < 0.8) {
        it.st = 1; it.t = 0; it.px = it.x; it.py = it.y + 0.3; it.pz = it.z;
        S.chime(NOTES[2 + G.items.filter((q) => q.st > 0).length], 0.16); S.chime(89, 0.07, 0.1);
        K.cheer = 0.5; D.happy = 0.7;
        const left = G.items.filter((q) => q.st == 0).length;
        say(left ? `found the ${it.type}! ${left} more to find` : 'that is everything. back to the snowman!', 6);
      }
    } else if (it.st == 1) {
      // carried: bobbing along behind in a little line
      const ax = it.px - prev.x, az = it.pz - prev.z, l = hypot(ax, az) || 1, gap = prev == K ? 0.55 : 0.42;
      if (l > gap) { it.px = prev.x + (ax / l) * gap; it.pz = prev.z + (az / l) * gap; }
      it.py = damp(it.py, groundY(it.px, it.pz) + 0.55 + sin(G.t * 3 + it.i * 1.3) * 0.06, 8, dt);
      trs(it.m, it.px, it.py, it.pz, G.t * 1.5 + it.i, 0.4, 0);
      prev = { x: it.px, z: it.pz };
      // once the snowman has its head, things fly on one at a time
      if (G.placed == 3 && G.stack[2].t > 1 && hypot(K.x, K.z) < 3.4 && !G.items.some((q) => q.st == 2)) { it.st = 2; it.t = 0; it.fx = K.x; it.fy = K.y + 0.75; it.fz = K.z; }      // out of your hands, onto the snowman
      carried++;
    } else if (it.st == 2) {
      const u = sstep(0, 0.7, it.t), a = attachM(it, X), e = 1 - u;
      trs(it.m, lerp(it.fx, a[12], u), lerp(it.fy, a[13], u) + sin(u * PI) * 0.9, lerp(it.fz, a[14], u), G.t * 6, 0.4 * e, 0);
      if (u >= 1) {
        it.st = 3; S.chime(NOTES[3 + it.i], 0.17); S.puffSound(0.3); burstAt(a[12], a[13], a[14], 5, 0.4);
        if (G.items.every((q) => q.st == 3)) { G.stage = 'ending'; G.endT = 0; G.hint = ''; K.cheer = 2.2; D.happy = 2.5; S.setLevel(4); }
      }
    } else attachM(it, it.m);
  }
  return carried;
}

// ---------------------------------------------------------------- camera
// is the camera inside a wall or the boughs of a tree here?
// 1 = a house, 2 = a tree, 0 = clear
const blocked = (x, y, z) => (y < 4.6 && inHouse(x, z, 0.35) ? 1 : solids.some((o) => o.tree == 1 && y < o.r * 15 && hypot(x - o.x, z - o.z) < o.r * 3.4) ? 2 : 0);
function updateCam(dt, asp) {
  const tall = asp < 0.9, shs = GL.low ? 1024 : 2048;
  C.fov = tall ? 1.05 : 0.82;
  if (C.fix) { C.pos = C.fix[0]; C.tgt = C.fix[1]; setCam(C.pos, C.tgt, C.fix[2] || C.fov, asp, shs); return; }
  if (G.in) {
    // indoors: look into the room from where its fourth wall would be, like a paper theatre
    // (a tall phone screen stands further back and higher, so the whole house fits across it)
    C.pos = tall ? [K.x * 0.12, 6.4, ROOM.z + 11.6] : [K.x * 0.3, 3.3, ROOM.z + 6.6]; C.tgt = tall ? [K.x * 0.12, 2.1, ROOM.z - 0.5] : [K.x * 0.4, 1.35, ROOM.z - 0.3];
    setCam(C.pos, C.tgt, C.fov, asp, shs); return;
  }
  const play = (G.stage == 'play' || G.stage == 'free') && !G.fx, grab = G.ball && G.ball.grab, drag = In.lx || In.ly;
  // near the snowman the camera stands off to one side so you and it are both in view,
  // and it holds that view firmly for a few seconds whenever a ball goes on
  const sd = hypot(K.x, K.z);
  if (G.show > 0) G.show -= dt;
  C.duo = damp(C.duo, play && G.stack.length && sd > 0.3 ? max(G.show > 0 ? 1 : 0, sstep(4.6, 2.4, sd) * 0.6) : 0, 3, dt);
  if (play) {
    if (drag) { C.yaw -= In.lx * 0.0055; C.pitch = clamp(C.pitch + In.ly * 0.004, -0.4, 1.05); C.auto = 2.5; }      // you can look up to the horizon and past it, to aim far
    if (In.locked) C.auto = 2.5;                 // with the mouse locked the camera is yours: it never drifts on its own
    if (In.aim && In.thumb && G.aimT) {
      // thumb aiming: turn to look along the throw, and lift the gaze for far spots, so the landing ring stays on screen
      const ax = G.aimT[0] - K.x, az = G.aimT[2] - K.z, far = hypot(ax, az);
      C.yaw += adiff(C.yaw, atan2(ax, az) + 0.28) * min(1, dt * 3.5); C.pitch = damp(C.pitch, clamp(0.5 - far * 0.014, 0.1, 0.5), 3.5, dt); C.auto = 2.5;
    }
    C.dist = clamp(C.dist + In.zoom * 0.5, 3.2, 8.5);
    C.auto -= dt;
    if (G.sled.on) C.yaw += adiff(C.yaw, G.sled.h) * dt * 3;      // sledding: stay behind the sled
    else if (C.duo > 0.05 && !grab) {
      const base = atan2(-K.x, -K.z), l = base + PI / 2, r = base - PI / 2, side = abs(adiff(C.yaw, l)) < abs(adiff(C.yaw, r)) ? l : r;
      if ((G.show > 0 && !drag) || C.auto < 0) C.yaw += adiff(C.yaw, side) * dt * (G.show > 0 ? 3.2 : 0.9) * C.duo;
    } else if (grab) {
      // rolling: stay behind the kid's shoulder as they steer, so the ball never slips out of sight
      const d = adiff(C.yaw, K.h);
      if (!drag && !In.locked && In.my > -0.3) C.yaw += clamp(d * 2, -1.1, 1.1) * dt;
      // if a turn is about to carry the ball behind the kid, cross to the other shoulder
      if (C.sgn * d > 0.3) C.sgn = -C.sgn;
    } else if (C.auto < 0 && K.v > 0.8) { const d = adiff(C.yaw, K.h); if (abs(d) < 2.3) C.yaw += d * dt * 0.7; }   // left alone, drift round to look where you are going
    // a tree or a post between the camera and the kid? swing round it. Not while you are turning the view yourself:
    // then the camera never argues, it just draws in closer (see `blocked`)
    const bx = -sin(C.yaw + C.side), bz = -cos(C.yaw + C.side);
    if (!In.locked && !drag) for (const o of solids) if (o.r) {
      const ox = o.x - C.tx, oz = o.z - C.tz, along = ox * bx + oz * bz, lat = bx * oz - bz * ox, w = o.r + 0.75;
      if (along > 0.7 && along < C.d + 0.6 && abs(lat) < w) C.yaw += (lat < 0 ? -1 : 1) * (1 - abs(lat) / w) * dt * 2.6;
    }
  }
  // while you roll a snowball the camera swings out over one shoulder and looks down a little,
  // so the ball is beside you on screen instead of hidden behind you
  C.side = damp(C.side, grab ? 0.66 * C.sgn : 0, 2.6, dt);
  const aiming = In.aim && !In.thumb && play ? 1 : 0;
  C.off = damp(C.off, aiming ? 1.25 : In.locked && play && !G.sled.on ? 0.55 : 0, 5, dt); C.up = damp(C.up, aiming, 5, dt);
  const want = C.dist * (tall ? 1.12 : 1) * (1 + C.duo * 0.22) * (1 + C.up * 0.12), yaw = C.yaw + C.side, pitch = min(1.05, C.pitch + abs(C.side) * 0.3);
  // aim a little above the kid: more of the town in frame and less empty snow, most of all on a tall phone screen.
  // beside the snowman, aim between the two of you
  const mid = C.duo * 0.5;
  C.tx = damp(C.tx, (K.x + K.vx * 0.2) * (1 - mid), 7, dt); C.tz = damp(C.tz, (K.z + K.vz * 0.2) * (1 - mid), 7, dt);
  C.ty = damp(C.ty, K.y + (tall ? 2.25 : 1.25) + C.duo * 0.2, 6, dt);
  const dir = [sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch)];
  // the point the camera looks at: the kid, moved a little to the right so they stand left of the crosshair
  const TX = C.tx - cos(yaw) * C.off, TZ = C.tz + sin(yaw) * C.off;
  // pull the camera in rather than let it pass through a house or sit inside a tree
  let free = want, wall = 0;
  for (let i = 1; i <= 10; i++) { const d = (want * i) / 10, k = blocked(TX - dir[0] * d, C.ty - dir[1] * d, TZ - dir[2] * d); if (k) { free = max(2.2, d - want / 10); wall = k == 1; break; } }
  // boxed in against a wall (you walked up to a house with the camera on the far side)? swing round to whichever side has room
  // (only for walls, and never while you are aiming: the crosshair must stay where you put it)
  if (play && wall && !In.aim && free < want * 0.62) {
    const room = (a) => { for (let i = 1; i <= 8; i++) { const d = (want * i) / 8; if (blocked(C.tx - sin(a) * cos(pitch) * d, C.ty - dir[1] * d, C.tz - cos(a) * cos(pitch) * d)) return d; } return want + 1; };
    for (const k of [0.8, 1.6, 2.4, 3.1]) { const l = room(yaw + k), r = room(yaw - k); if (max(l, r) > free + 0.4) { C.yaw += (l >= r ? 1 : -1) * dt * 3.2; break; } }
  }
  C.d = free < C.d ? damp(C.d, free, 18, dt) : damp(C.d, free, 2.5, dt);
  let px = TX - dir[0] * C.d, py = C.ty - dir[1] * C.d, pz = TZ - dir[2] * C.d;
  py = max(py, H(px, pz) + 0.45);
  let pos = [px, py, pz], tgt = [TX, C.ty, TZ];
  // the kid is always whole on screen: if the feet would slip off the bottom (or the hat off the top), tip the view until both fit
  {
    const tf = Math.tan(C.fov / 2), ny = (y) => {
      const fx = tgt[0] - pos[0], fy = tgt[1] - pos[1], fz = tgt[2] - pos[2], l = hypot(fx, fy, fz), vx = K.x - pos[0], vy = y - pos[1], vz = K.z - pos[2];
      const dep = (vx * fx + vy * fy + vz * fz) / l;
      return ((vy - (dep * fy) / l) * l) / (hypot(fx, fz) * dep * tf);
    };
    for (let i = 0; i < 14; i++) {
      const lo = ny(K.y - 0.1), hi = ny(K.y + K.jump + 1.34);
      if (lo < -0.78 && hi < 0.74) tgt[1] -= 0.12; else if (hi > 0.9 && lo > -0.66) tgt[1] += 0.12; else break;
    }
  }
  // the title and the ending have their own slow cameras; blend in and out of them
  const cine = G.stage == 'title' ? 1 : G.stage == 'ending' ? sstep(0.4, 2.6, G.endT) : 0;
  C.blend = damp(C.blend, cine, G.stage == 'play' ? 2.2 : 3, dt);
  if (C.blend > 0.002) {
    let cp, ct;
    if (G.stage == 'title') {
      const a = PI + 0.12 + sin(G.t * 0.11) * 0.2;
      cp = [1.6 - sin(a) * 21, 0, -3 - cos(a) * 21]; cp[1] = H(cp[0], cp[2]) + 3; ct = [0.6, 1.1, -4];
    } else {
      // shot one, from the south: the snowman with the houses behind it as their windows come on.
      // shot two: glide round to look along the line the sun rises on, so it comes up over the hill behind him
      const t = G.endT, go = sstep(5.2, 9.4, t), sx = sin(SUNAZ), sz = cos(SUNAZ), back = (tall ? 12 : 9.2) + t * 0.05, lat = (tall ? 0.4 : 2.8) + sin(t * 0.08) * 0.5;
      const a = tall ? [0.3, 2.2, 15.5] : [1.6, 2.1, 12.5], pan = sstep(1.9, 3.7, t);
      const ta = tall ? [lerp(-5.4, 5.2, pan), 2.6, -11] : [lerp(-2, 0.5, pan), 1.5, -8];
      const b = [-sx * back - sz * lat, 0, -sz * back + sx * lat]; b[1] = H(b[0], b[2]) + (tall ? 2.1 : 1.6);
      const tb = tall ? [HILL[0] - 4, 3.6, HILL[1] + 1] : [9.5, -0.9, -6.5];
      cp = a.map((v, i) => lerp(v, b[i], go)); ct = ta.map((v, i) => lerp(v, tb[i], go));
    }
    const u = sstep(0, 1, C.blend);
    pos = pos.map((v, i) => lerp(v, cp[i], u)); tgt = tgt.map((v, i) => lerp(v, ct[i], u));
  }
  C.pos = pos; C.tgt = tgt;
  setCam(pos, tgt, C.fov, asp, shs);
}

// ---------------------------------------------------------------- one frame
export function update(dt, asp) {
  G.t += dt; G.dt = dt;
  if (G.hintT > 0 && (G.hintT -= dt) <= 0) G.hint = '';
  if (G.fx) {
    const x = G.fx; x.t += dt;
    if (x.t >= 0.3 && x.fn) { x.fn(); x.fn = null; }
    G.fadeA = clamp(x.t < 0.3 ? x.t / 0.3 : 1 - (x.t - 0.3) / 0.45);
    if (x.t > 0.75) G.fx = null;
  }
  boardSled();
  updateKid(dt);
  updateHouse(dt);
  updateDog(dt);
  updateShots(dt);
  const carried = updateItems(dt);
  const b = G.ball;
  if (b) b.pop = max(0, b.pop - dt * 2);
  for (const s of G.stack) s.t += dt;

  // the opening hints, one small thing at a time
  const id = G.hintId;
  if ((id == 'walk' && G.moved > 2.5) || (id == 'pack' && G.made) || (id == 'roll' && b && b.grab) || (id == 'throw' && G.thrown) || (id == 'sled' && !G.near)) { G.hint = ''; G.hintT = 0; }
  const others = G.items.filter((q) => q.st > 0 && !q.hang).length;
  if ((G.stage == 'play' || G.stage == 'free') && G.near && !G.sled.rode && id != 'sled') say(In.touch ? 'tap ride to get on the sled' : 'press E to ride the sled', 30, 'sled');
  if (G.stage == 'play' && G.hintT <= 0 && !G.in) {
    if (G.moved < 2.5) say(In.touch ? 'left thumb walks, drag to look' : 'WASD to walk, mouse to look around', 40, 'walk');
    else if (!G.made) say(In.touch ? 'tap pack to make a snowball' : 'press E to pack a snowball', 40, 'pack');
    else if (b && !b.ready && b.r < 0.2 && !b.grab) say('walk into it to roll it. it grows', 30, 'roll');
    else if (!G.thrown && G.placed) say(In.touch ? 'tap to throw, or hold throw to aim' : 'click to throw, hold right-click to aim', 9, 'throw');
    else if (G.placed == 3 && others == 3 && G.items[3].st == 0 && !G.hatTold) { G.hatTold = 1; say('the hat is at home, in the yellow house', 9); }
    else if (G.placed == 3 && carried && hypot(K.x, K.z) > 4) say('take it all back to the snowman', 6);
  }
  // ending: the town wakes up
  if (G.stage == 'ending' || G.stage == 'free') {
    const was = G.endT;
    G.endT += dt;
    if (!G.in) setDawn(sstep(2.5, 12.5, G.endT));
    [0, 2, 3].forEach((hi, n) => {
      const t0 = [1.4, 3.9, 4.6][n];
      if (was < t0 && G.endT >= t0) { S.chime(NOTES[n + 2], 0.16); S.chime(NOTES[n + 4], 0.09, 0.08); }
      G.houses[hi].glow = max(G.houses[hi].glow, sstep(t0, t0 + 0.7, G.endT));
    });
    if (was < 5 && G.endT >= 5) for (let i = 0; i < 4; i++) S.chime(84 + [0, 5, 9, 12][i], 0.05, i * 0.13);
    if (G.stage == 'ending' && G.endT > 13.5) G.card = true;
  }
  G.light = damp(G.light, K.cheer > 0 ? 1 : 0, 4, dt);
  updateCam(dt, asp);
  S.tickMusic();
}

export function draw() {
  const pl = E.pl, pc = E.pc, setL = (i, p, k, r, g, b) => { pl.set([p[0], p[1], p[2], k], i * 4); pc.set([r, g, b], i * 3); }, sl = G.sled;
  if (G.in) {
    // the room: firelight that flickers, a lamp, three paper flames
    const F = ROOM.fire, fl = 2.3 + sin(G.t * 11) * 0.25 + sin(G.t * 23.7) * 0.18;
    GL.add(W.room, I, 0, 1); GL.add(W.roomGlow, I, 0, 0, 1);
    setL(0, [F[0], F[1], F[2] + 0.55], fl, 1, 0.5, 0.18); setL(1, ROOM.lamp, 1.8, 1, 0.74, 0.42);
    for (let i = 2; i < 6; i++) setL(i, F, 0, 0, 0, 0);
    GL.halo(F[0], F[1] - 0.1, F[2] + 0.2, 1.4, 0.2 * fl, 0.09 * fl, 0.02 * fl, 1.6); GL.halo(ROOM.lamp[0], ROOM.lamp[1], ROOM.lamp[2], 1.1, 0.4, 0.28, 0.12, 2);
    for (let i = 0; i < 3; i++) GL.add(MS.flame, trs(AM[21 + i], F[0] + (i - 1) * 0.2, 0.07, F[2] - 0.05 + i * 0.03, sin(G.t * 3 + i) * 0.3, 0, sin(G.t * 7 + i * 2) * 0.14, 0.8 + (i & 1) * 0.3, (0.75 + (i & 1) * 0.35) * (1 + sin(G.t * 9 + i * 1.7) * 0.2), 1), 0, 0, 1);
    if (R() < G.dt * 6) S.crackle();
  } else {
    GL.add(W.ground, I, 1, 0);
    GL.add(W.town, I, 0, 1);
    GL.add(W.pond, I, 4, 0);
    // light: lamp, lit houses, and a warm flash when something good happens
    const lp = W.lampPos, night = 1 - E.dawn * 0.7;
    setL(0, lp, 2.1 * night, 1, 0.66, 0.3);
    GL.add(W.lamp, I, 0, 0, 1);
    GL.halo(lp[0], lp[1], lp[2], 1.5, 0.5 * night, 0.3 * night, 0.08 * night, 2.2);
    G.houses.forEach((h, i) => {
      GL.add(h.gm, I, 0, 0, h.glow);
      setL(1 + i, h.light, h.glow * 2.3 * night, 1, 0.62, 0.26);
      if (h.glow > 0.01) for (const w of h.wins) GL.halo(w[0], w[1], w[2], 1.25, 0.5 * h.glow * night, 0.27 * h.glow * night, 0.06 * h.glow * night, 2.2);
    });
    setL(5, [K.x, K.y + 1.4, K.z], G.light * 0.9, 1, 0.8, 0.5);
    // the sun itself, once it clears the hill
    if (E.dawn > 0.05) { const s = E.disc, c = E.cam, k = E.dawn; GL.halo(c[0] + s[0] * 300, c[1] + s[1] * 300, c[2] + s[2] * 300, 120, 0.2 * k, 0.11 * k, 0.03 * k, 2); }
    // the yellow house's front door, and the sled
    const h = G.houses[1];
    GL.add(W.door, trs(DOORM, h.hinge[0], h.hinge[1], h.hinge[2], h.yaw + G.door * 1.75));
    GL.add(MS.sled, trs(sl.m, sl.x, sl.y, sl.z, sl.h, sl.pitch));
    if (!sl.rode) { const k = 0.5 + sin(G.t * 3) * 0.3; GL.halo(sl.x, sl.y + 0.4, sl.z, 0.8, 0.3 * k, 0.24 * k, 0.1 * k, 2); }
    // aiming: red paper beads along the arc and a paper ring where the snowball will come down.
    // Both are sized by their distance from the camera, so they are as easy to see at thirty metres as at three
    if (G.aim) {
      const s = G.aim, n = clamp(Math.round(s.d / 0.8) + 6, 9, 38), k = Math.tan(C.fov / 2) / 0.43, glow = s.far ? 0.42 : 1;
      const far = () => hypot(s.x - E.cam[0], s.y - E.cam[1], s.z - E.cam[2]);
      for (let i = 1; i <= n; i++) { at(s, (s.th * i) / (n + 0.7)); GL.add(MS.dot, trs(AM[i], s.x, s.y, s.z, i, i * 2, 0, max(0.07, far() * 0.0085 * k)), 0, 0, glow); }
      at(s, s.th);
      const sc = clamp(1.25 + far() * 0.055 * k, 1.3, 3.4), e = 0.3;
      if (s.obj) {
        // on a wall, a tree or the snowman: stand the ring up, facing you
        const yw = atan2(K.x - s.x, K.z - s.z);
        GL.add(MS.ring, trs(AM[0], s.x + sin(yw) * 0.1, s.y, s.z + cos(yw) * 0.1, yw, PI / 2, 0, sc * 0.75), 0, 0, glow);
      } else {
        // on the snow: lay it on the slope. Seen from far off a flat circle would shrink to a sliver,
        // so then it is propped up towards you, like a paper marker stuck in the snow
        const dh = hypot(s.x - E.cam[0], s.z - E.cam[2]), view = atan2(E.cam[1] - s.y, dh), tilt = max(0, 0.5 - view);
        if (tilt > 0.02) GL.add(MS.ring, trs(AM[0], s.x, groundY(s.x, s.z) + 0.06 + sin(tilt) * 0.5 * sc, s.z, atan2(E.cam[0] - s.x, E.cam[2] - s.z), tilt, 0, sc), 0, 0, glow);
        else GL.add(MS.ring, trs(AM[0], s.x, groundY(s.x, s.z) + 0.06, s.z, 0, -Math.atan((H(s.x, s.z + e) - H(s.x, s.z - e)) / (2 * e)), Math.atan((H(s.x + e, s.z) - H(s.x - e, s.z)) / (2 * e)), sc), 0, 0, glow);
      }
    }
  }

  drawKid(GL, K);
  drawDog(GL, D);
  const b = G.ball;
  if (b) {
    const s = b.r * (1 + b.pop * 0.25), m = b.m || (b.m = m4());
    mul(m, trs(T, b.x, groundY(b.x, b.z) + b.r * 0.9, b.z, 0, 0, 0, s), b.rot);
    GL.add(MS.ball, m);
    if (!b.grab && b.r < 0.25) { const k = 0.6 + sin(G.t * 5) * 0.4; GL.halo(b.x, groundY(b.x, b.z) + b.r, b.z, 0.55, 0.3 * k, 0.32 * k, 0.4 * k, 1.6); }
  }
  // the snowman: each ball hops from where you left it onto the pile, with a squash as it lands
  const gy = groundY(0, 0);
  G.stack.forEach((s, i) => {
    const u = clamp(s.t / 0.55), e = u * u * (3 - 2 * u), sq = u < 1 ? 0 : sin(clamp((s.t - 0.55) / 0.35) * PI) * 0.16;
    mul(s.m, trs(T, lerp(s.fx, 0, e), lerp(s.fy, gy + s.y, e) + sin(u * PI) * (0.5 + i * 0.5), lerp(s.fz, 0, e), FACE * e, 0, 0, s.r * (1 + sq), s.r * (1 - sq), s.r * (1 + sq)), u < 1 ? s.rot : I);
    GL.add(MS.ball, s.m);
    if (u >= 1 && i) GL.add(i == 2 ? MS.face : MS.buttons, s.m);
    if (s.t < 0.6 && s.t + 0.02 > 0.55 && !s.done) { s.done = 1; S.thump(); S.chime(NOTES[i], 0.2); S.chime(NOTES[i + 2], 0.12, 0.09); burstAt(0, gy + s.y - s.r * 0.6, 0, 14, 0.7); if (!i) GL.stamp(0, 0, 0.62, 0.62, 0, 0.95, 4); }
  });
  for (const it of G.items) {
    if (it.st == 1) continue;                 // what you are carrying shows in the top bar, not in the world
    GL.add(MS[it.type], it.m);
    if (it.st == 0 && !it.hang == !G.in) { const k = 0.5 + sin(G.t * 3 + it.i * 2) * 0.3; GL.halo(it.hang ? ROOM.hook[0] + 0.2 : it.x, it.hang ? ROOM.hook[1] : it.y + 0.35, it.z, 0.75, 0.3 * k, 0.24 * k, 0.1 * k, 2); }
  }
  if (G.fl[3] > 0) { const k = G.fl[3]; GL.halo(G.fl[0], G.fl[1], G.fl[2], 1.5 - k * 0.5, 0.26 * k, 0.28 * k, 0.36 * k, 1.2); G.fl[3] -= G.dt * 3.2; }
  for (const s of G.shots) GL.add(MS.pellet, trs(s.m || (s.m = m4()), s.x, s.y, s.z, s.a, s.a * 0.7, 0, 0.15));

  // paper flakes
  const fb = MS.flakes, fd = fb.d, cx = C.tgt[0] + E.fwd[0] * 5, cz = C.tgt[2] + E.fwd[2] * 5, dt = G.dt;
  let n = 0;
  for (let i = 0; i < flakes.length; i++) {
    const p = flakes[i];
    if (p.life <= 0 || (G.in && i < NA)) continue;
    if (i < NA) {
      // drifting snow wraps round a box that follows the camera
      p.x += (sin(G.t * 0.7 + p.ph) * 0.25 + 0.12) * dt; p.y += p.vy * dt; p.z += cos(G.t * 0.5 + p.ph * 1.3) * 0.2 * dt;
      if (p.x - cx > 9) p.x -= 18; if (p.x - cx < -9) p.x += 18; if (p.z - cz > 9) p.z -= 18; if (p.z - cz < -9) p.z += 18;
      if (p.y < C.tgt[1] - 2.5) p.y += 10; if (p.y > C.tgt[1] + 7.5) p.y -= 10;
    } else {
      p.life -= dt; p.vy -= 4.2 * dt; const k = 1 - 2.2 * dt;
      p.vx *= k; p.vz *= k; p.vy *= 1 - 1.4 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const gy = groundY(p.x, p.z) + 0.025; if (p.y < gy) { p.y = gy; if (p.wa || p.wb) p.life = R.r(4, 8); p.vx = p.vz = p.wa = p.wb = 0; p.b = PI / 2; p.c = 0; }
    }
    p.a += p.wa * dt; p.b += p.wb * dt;
    trs(T, p.x, p.y, p.z, p.a, p.b, p.c, p.s * (i < NA ? clamp((hypot(p.x - E.cam[0], p.y - E.cam[1], p.z - E.cam[2]) - 1.2) * 0.45) : min(1, p.life * 2.5)));
    fd.set(T, n * 20); fd[n * 20 + 16] = fd[n * 20 + 17] = fd[n * 20 + 18] = 1; fd[n * 20 + 19] = p.k;
    n++;
  }
  fb.c = n; GL.addBatch(fb, 3, 0);
  // chimney smoke: curls of paper that rise, turn and grow
  const cb = MS.curl, cd = cb.d;
  n = 0;
  // indoors, the cocoa steams instead
  if (G.in) for (let i = 0; i < 5; i++) { const big = i > 1, a = (G.t * (big ? 0.12 : 0.22) + i / (big ? 3 : 2)) % 1, M = big ? ROOM.chim : ROOM.mug; trs(T, M[0] + (big ? a * a * 1.2 : 0), M[1] + (big ? a * 3 : 0.2 + a * 0.5), M[2], G.t + i * 2, 0, 0, (big ? 0.35 + a * 0.9 : 0.2) * sstep(0, 0.2, a) * sstep(1, 0.6, a)); cd.set(T, n * 20); cd[n * 20 + 16] = cd[n * 20 + 17] = cd[n * 20 + 18] = 1; cd[n * 20 + 19] = 0; n++; }
  if (!G.in) G.houses.forEach((h, hi) => {
    if (h.glow < 0.3) return;
    for (let i = 0; i < 4; i++) {
      const a = (G.t * 0.11 + i / 4 + hi * 0.37) % 1, s = (0.4 + a * 1.25) * sstep(0, 0.12, a) * sstep(1, 0.75, a) * h.glow;
      trs(T, h.chim[0] + a * a * 1.6 + sin(G.t * 0.8 + i * 2) * 0.12 * a, h.chim[1] - 0.25 + a * 3.6, h.chim[2] + a * 0.5, G.t * 0.7 + i * 1.7 + hi, sin(i * 3 + hi) * 0.25, 0.2 * a, s);
      cd.set(T, n * 20); cd[n * 20 + 16] = cd[n * 20 + 17] = cd[n * 20 + 18] = 1; cd[n * 20 + 19] = 0;
      n++;
    }
  });
  cb.c = n; GL.addBatch(cb, 0, 0);
  // paper birds come up from behind the hill and circle the town
  const wb = MS.wing, wd = wb.d;
  n = 0;
  if (G.endT > 4.2 && !G.in) for (const bd of birds) {
    const t = G.endT - 4.2 - bd.d;
    if (t < 0) continue;
    const u = sstep(0, 5, t), a = bd.a + t * bd.sp, r = lerp(2, bd.r, u);
    const ox = lerp(HILL[0] + 2, 0, u), oz = lerp(HILL[1], -2, u);
    const x = ox + sin(a) * r, z = oz + cos(a) * r * 0.75, y = lerp(3.5, bd.h, sstep(0, 3, t)) + sin(t * 0.9 + bd.ph) * 0.8;
    const hd = a + (bd.sp > 0 ? PI / 2 : -PI / 2), fl = sin(t * 10 + bd.ph) * (0.75 - 0.35 * max(0, sin(t * 0.6 + bd.ph)));
    trs(X, x, y, z, hd, 0.05, bd.sp > 0 ? -0.25 : 0.25, 1.15);
    for (const w of [fl, PI - fl]) { mul(T, X, trs(DM2, 0, 0, 0, 0, 0, w)); wd.set(T, n * 20); wd[n * 20 + 16] = wd[n * 20 + 17] = wd[n * 20 + 18] = 1; n++; }
  }
  wb.c = n; GL.addBatch(wb, 0, 0);
  GL.add(W.sky, trs(SKY, E.cam[0], E.cam[1], E.cam[2]), 2, 0);
}
const DM2 = m4(), SKY = m4();

// jump straight to a later moment (used by the screenshot and play-test tools, and handy for recording)
export function skipTo(at) {
  G.stage = 'play'; C.blend = 0; G.moved = 9; G.made = 1; G.thrown = 1;
  const stack = (n) => { while (G.stack.length < n) { const i = G.stack.length; place({ x: 1, z: 1, r: TIER[i], rot: m4() }); G.stack[i].t = 2; G.stack[i].done = 1; } K.cheer = 0; D.happy = 0; G.hint = ''; };
  if (at == 'roll') { K.x = 5; K.z = 5; K.h = -2.2; G.ball = { x: 4.4, z: 4.6, r: 0.36, rot: m4(), grab: true, ready: false, tier: 0, pop: 0, tr: 0 }; C.yaw = -2.2; for (let i = 0; i < 60; i++) GL.stamp(9 - i * 0.075, 8 - i * 0.055, 0.3, 0.3, 0, 0.72); }
  if (at == 'built' || at == 'ready' || at == 'end' || at == 'card') { stack(3); K.x = 2.2; K.z = 2.6; K.h = -2.4; C.yaw = -2.5; D.x = 3; D.z = 1.5; }
  if (at == 'ready') G.items.forEach((it) => { it.st = 1; it.px = K.x + 1; it.pz = K.z + 1; });
  if (at == 'sled') { K.x = G.sled.x + 0.9; K.z = G.sled.z + 0.5; K.h = 2.6; C.yaw = G.sled.h; }
  if (at == 'door') { const h = G.houses[1]; K.x = h.door[0] + h.fs * 2.6; K.z = h.door[2] + h.fc * 2.6; K.h = h.yaw + PI; C.yaw = h.yaw + PI; }
  if (at == 'in') indoors(1);
  K.y = groundY(K.x, K.z); C.tx = K.x; C.tz = K.z;
  if (at == 'end' || at == 'card') { G.items.forEach((it) => { it.st = 3; }); G.stage = at == 'card' ? 'ending' : 'free'; G.endT = 14; S.setLevel(4); G.card = at == 'card'; C.blend = at == 'card' ? 1 : 0; K.x = 1.75; K.z = 0.15; K.h = -1.0; D.x = 0.55; D.z = 1.45; D.h = -0.75; D.idle = 9; D.st = Q_THUMB ? 2 : 0; C.yaw = 2.3; K.snow = D.snow = 0.4; }
}
