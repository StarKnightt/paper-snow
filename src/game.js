// The game: walk, leave tracks, roll snowballs, stack a snowman, find its nose, arms and hat,
// throw snowballs for the dog, and wake the town.
import { In } from './input.js';
import { E, setDawn, setCam, ray } from './env.js';
import { H, groundY, onIce, inHouse, collide, solids, START, HILL, SUNAZ } from './world.js';
import { MS, drawKid, drawDog, kidFoot } from './actors.js';
import * as S from './audio.js';
import { m4, mul, trs, sin, cos, PI, TAU, abs, min, max, hypot, atan2, clamp, lerp, sstep, adiff, damp, rng, floor } from './math.js';

const R = rng(99), T = m4(), I = m4(), X = m4();
const TIER = [0.46, 0.35, 0.26], GROW = [24, 16, 9];   // target radius of each snowman ball, and how far it must be rolled
const FACE = -0.74, Q_THUMB = /[?&]thumb/.test(location.search);                                     // which way the snowman looks
const NOTES = [65, 69, 72, 77, 81, 84, 89];

export const G = {
  stage: 'title', t: 0, ts: 1, placed: 0, hint: '', hintT: 0, hintId: '', card: false, endT: 0, moved: 0, thrown: 0, made: 0,
  kid: { x: START[0], z: START[1], y: 0, h: PI, vx: 0, vz: 0, v: 0, ph: 0, step: 0, bob: 0, lean: 0, roll: 0, rollB: 0, hyB: 0, twist: 0, breath: 0, hx: 0, hy: 0, aL: 0, aR: 0, aOut: 0, lL: 0, lR: 0, s1: 0.2, s2: 0.2, sw: 0, snow: 0, jump: 0, jv: 0, thr: 0, cheer: 0, idle: 0, tr: 0 },
  dog: { x: START[0] + 1.1, z: START[1] + 0.5, y: 0, h: PI, v: 0, ph: 0, step: 0, st: 0, tx: 0, tz: 0, idle: 0, sit: 0, jump: 0, jv: 0, hop: 0, stuck: 0, spin: 0, bob: 0, pitch: 0, hx: 0, hy: 0, hz: 0, ear: 0, wag: 0, l0: 0, l1: 0, l2: 0, l3: 0, snow: 0, happy: 0 },
  cam: { yaw: PI, pitch: 0.3, dist: 5.4, d: 5.4, side: 0, sgn: 1, duo: 0, tx: START[0], ty: 1, tz: START[1], pos: [0, 3, 14], tgt: [0, 1, 0], fix: null, blend: 0, auto: 0, fov: 0.82 },
  ball: null, stack: [], shots: [], items: [], houses: [], pending: null, light: 0, fl: [0, 0, 0, 0], show: 0,
};
const K = G.kid, D = G.dog, C = G.cam;
// things to find around town
const ITEMS = [['carrot', -13.7, 9.2], ['stick', 5.4, -17.6], ['stick', HILL[0] - 1.0, HILL[1] + 0.9], ['hat', -9.5, 15.9]];
let GL, W, flakes, NA;
const balls = [];   // matrices for stack
const birds = [];

export function initGame(gl, world) {
  GL = gl; W = world;
  G.houses = W.houses;
  G.houses[1].glow = 1;      // someone is already up in the yellow house
  ITEMS.forEach(([type, x, z], i) => G.items.push({ type, x, z, y: groundY(x, z), st: 0, t: 0, i, px: x, py: 0, pz: z, m: m4() }));
  K.y = groundY(K.x, K.z); D.y = groundY(D.x, D.z);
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

// ---------------------------------------------------------------- kid
function updateKid(dt) {
  const play = G.stage == 'play' || G.stage == 'free';
  let ix = 0, iz = 0;
  if (play) {
    const f = fwdOf(C.yaw);
    ix = f[0] * In.my - f[1] * In.mx; iz = f[1] * In.my + f[0] * In.mx;
  }
  const inp = min(1, hypot(ix, iz)), b = G.ball, grab = b && b.grab, ice = onIce(K.x, K.z);
  let turn = 0;
  if (inp > 0.08) {
    const want = atan2(ix, iz), dh = adiff(K.h, want);
    const mx = (grab ? 2.8 : 13) * dt;
    turn = clamp(dh, -mx, mx); K.h += turn;
    K.idle = 0;
  } else K.idle += dt;
  const top = grab ? 2.0 - b.r * 0.8 : 2.35, f = fwdOf(K.h);
  // while pushing, you walk where you face so the ball stays in your hands
  const tx = (grab ? f[0] * inp : ix) * top, tz = (grab ? f[1] * inp : iz) * top, grip = ice ? 1.6 : 11;
  K.vx = damp(K.vx, tx, grip, dt); K.vz = damp(K.vz, tz, grip, dt);
  const ox = K.x, oz = K.z, p = [K.x + K.vx * dt, K.z + K.vz * dt];
  collide(p, 0.22);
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
    if (!onIce(q[0], q[1])) GL.stamp(q[0], q[1], 0.05, 0.095, K.h, 0.9, 3);
    S.stepSound(ice, 0.55 + amp * 0.45);
    if (!ice) K.snow = min(0.45, K.snow + 0.009);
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
  if (K.thr > 0) { K.thr -= dt; const u = 1 - K.thr / 0.34; aR = u < 0.35 ? lerp(0, 2.3, u / 0.35) : lerp(2.3, -1.7, sstep(0.35, 0.7, u)); K.twist = sin(u * PI) * -0.35; } else K.twist = damp(K.twist, tw, 14, dt);
  if (K.cheer > 0) { K.cheer -= dt; aL = aR = -2.7 + sin(G.t * 14) * 0.15; out = 0.35; if (K.jump <= 0 && K.cheer > 0.3) K.jv = 2.6; }
  K.aL = damp(K.aL, aL, 16, dt); K.aR = damp(K.aR, aR, K.thr > 0 ? 40 : 16, dt); K.aOut = damp(K.aOut, out, 10, dt);
  K.jump = max(0, K.jump + K.jv * dt); K.jv = K.jump > 0 ? K.jv - 12 * dt : 0;
  // scarf: trails behind when running, settles and sways when still
  K.s1 = damp(K.s1, 0.12 + amp * 0.95 + sin(G.t * 9 + 1) * 0.07 * amp + sin(G.t * 1.3) * 0.05, 6, dt);
  K.s2 = damp(K.s2, 0.1 + amp * 1.3 + sin(G.t * 11) * 0.12 * amp, 4, dt);
  K.sw = damp(K.sw, clamp(turn / max(dt, 1e-4) * 0.12, -0.7, 0.7) + sin(G.t * 1.7) * 0.06, 4, dt);

  if (!play) return;
  // the same button lets go of the snowball you are holding, or packs a new one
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
  // throw a snowball at the tapped spot
  for (const tap of In.taps) if (K.thr <= 0 && !G.pending) {
    const [o, d] = ray(tap[0], tap[1]);
    let hit = null;
    for (let t = 1; t < 70 && !hit; t += 0.4) if (o[1] + d[1] * t < groundY(o[0] + d[0] * t, o[2] + d[2] * t)) hit = [o[0] + d[0] * (t - 0.2), o[2] + d[2] * (t - 0.2)];
    if (!hit) hit = [K.x + d[0] * 30, K.z + d[2] * 30];
    let dx = hit[0] - K.x, dz = hit[1] - K.z, l = hypot(dx, dz) || 1;
    const far = clamp(l, 1.6, 12.5);
    dx = (dx / l) * far; dz = (dz / l) * far;
    if (!grab) K.h = atan2(dx, dz);
    K.thr = 0.34; G.pending = [K.x + dx, K.z + dz, 0.12];
    D.st = 1; D.tx = K.x + dx; D.tz = K.z + dz; D.idle = 0;      // the dog is already off
  }
  if (G.pending && (G.pending[2] -= dt) <= 0) {
    const [tx, tz] = G.pending, sx = K.x - f[1] * 0.2, sy = K.y + 0.85, sz = K.z + f[0] * 0.2;
    const d = hypot(tx - sx, tz - sz), tt = clamp(0.36 + d * 0.05, 0.42, 1), ty = groundY(tx, tz);
    G.shots.push({ x: sx, y: sy, z: sz, vx: (tx - sx) / tt, vz: (tz - sz) / tt, vy: (ty - sy + 6.5 * tt * tt) / tt, a: 0 });
    G.pending = null; G.thrown++; S.throwSound();
  }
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
  let tx, tz, top = 3.4;
  if (D.st == 1) { tx = D.tx; tz = D.tz; top = 5.6; } else if (D.st == 2) { tx = D.x; tz = D.z; } else { const f = fwdOf(K.h); tx = K.x - f[0] * 0.5 - f[1] * 1.15; tz = K.z - f[1] * 0.5 + f[0] * 1.15; }
  const dx = tx - D.x, dz = tz - D.z, d = hypot(dx, dz);
  let sp = 0;
  if (d > (D.st == 1 ? 0.25 : D.v > 0.2 ? 0.25 : 0.9)) { sp = min(top, d * 3.2 + 0.4); D.h += clamp(adiff(D.h, atan2(dx, dz)), -9 * dt, 9 * dt); D.idle = 0; } else D.idle += dt;
  D.v = damp(D.v, sp, 8, dt);
  const f = fwdOf(D.h), p = [D.x + f[0] * D.v * dt, D.z + f[1] * D.v * dt], want = D.v * dt;
  if (D.hop > 0) D.hop -= dt; else collide(p, 0.18);
  // blocked by a fence or a tree? take a run and hop over it
  D.stuck = sp > 1 && hypot(p[0] - D.x, p[1] - D.z) < want * 0.4 ? D.stuck + dt : 0;
  if (D.stuck > 0.5 && D.jump <= 0) { D.hop = 0.55; D.jv = 3.4; D.stuck = 0; D.v = 3; }
  // keep off the kid's feet and out of the snowman
  for (const [ox, oz, rr] of [[K.x, K.z, 0.42], [0, 0, G.stack.length ? 0.6 : 0], [G.ball ? G.ball.x : 99, G.ball ? G.ball.z : 99, G.ball ? G.ball.r + 0.2 : 0]]) {
    const ax = p[0] - ox, az = p[1] - oz, l = hypot(ax, az); if (l < rr) { p[0] = ox + (ax / (l || 1)) * rr; p[1] = oz + (az / (l || 1)) * rr; }
  }
  const moved = hypot(p[0] - D.x, p[1] - D.z);
  D.x = p[0]; D.z = p[1]; D.y = groundY(D.x, D.z);
  const amp = clamp(D.v / 2.5), was = floor(D.ph / PI + 0.5);
  D.ph += (moved / 0.26) * PI;
  if (floor(D.ph / PI + 0.5) != was && amp > 0.1 && !onIce(D.x, D.z)) {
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
    s.vy -= 13 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.a += dt * 9;
    if (R() < dt * 34) burstAt(s.x, s.y, s.z, 1, 0.12);      // a few flakes shed in flight
    const gy = groundY(s.x, s.z), snowman = G.stack.length && hypot(s.x, s.z) < 0.5 && s.y < 1.9;
    if (s.y < gy + 0.06 || snowman || (s.y < 3.2 && inHouse(s.x, s.z)) || hypot(s.x, s.z) > 40) {
      burstAt(s.x, max(s.y, gy + 0.15), s.z, 40, 1.3);
      G.fl = [s.x, max(s.y, gy + 0.25), s.z, 1];
      if (s.y < gy + 0.2 && !onIce(s.x, s.z)) GL.stamp(s.x, s.z, 0.3, 0.3, 0, 0.7);
      S.puffSound(clamp(1.3 - hypot(s.x - K.x, s.z - K.z) * 0.06, 0.3, 1));
      // the dog pounces if it got there in time
      if (D.st == 1) { D.st = 0; if (hypot(D.x - s.x, D.z - s.z) < 2.6) { D.jv = 3.3; D.happy = 0.5; S.yip(0.05); S.yip(0.24, 1.12); } }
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
      trs(it.m, it.x, it.y + 0.16 + sin(G.t * 2 + it.i) * 0.05, it.z, G.t * 0.9 + it.i, it.type == 'hat' ? 0.25 : 0.5, 0.3);
      if (G.stage == 'play' && hypot(K.x - it.x, K.z - it.z) < 0.75) {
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
      if (G.placed == 3 && G.stack[2].t > 1 && hypot(K.x, K.z) < 3.4 && !G.items.some((q) => q.st == 2)) { it.st = 2; it.t = 0; it.fx = it.px; it.fy = it.py; it.fz = it.pz; }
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
const blocked = (x, y, z) => (y < 4.6 && inHouse(x, z, 0.35)) || solids.some((o) => o.r && y < o.r * 15 && hypot(x - o.x, z - o.z) < o.r * 3.4);
function updateCam(dt, asp) {
  const tall = asp < 0.9, shs = GL.low ? 1024 : 2048;
  C.fov = tall ? 1.05 : 0.82;
  if (C.fix) { C.pos = C.fix[0]; C.tgt = C.fix[1]; setCam(C.pos, C.tgt, C.fix[2] || C.fov, asp, shs); return; }
  const play = G.stage == 'play' || G.stage == 'free', grab = G.ball && G.ball.grab, drag = In.lx || In.ly;
  // near the snowman the camera stands off to one side so you and it are both in view,
  // and it holds that view firmly for a few seconds whenever a ball goes on
  const sd = hypot(K.x, K.z);
  if (G.show > 0) G.show -= dt;
  C.duo = damp(C.duo, play && G.stack.length && sd > 0.3 ? max(G.show > 0 ? 1 : 0, sstep(4.6, 2.4, sd) * 0.6) : 0, 3, dt);
  if (play) {
    if (drag) { C.yaw -= In.lx * 0.0055; C.pitch = clamp(C.pitch + In.ly * 0.004, 0.06, 1.05); C.auto = 2.5; }
    C.dist = clamp(C.dist + In.zoom * 0.5, 3.2, 8.5);
    C.auto -= dt;
    if (C.duo > 0.05 && !grab) {
      const base = atan2(-K.x, -K.z), l = base + PI / 2, r = base - PI / 2, side = abs(adiff(C.yaw, l)) < abs(adiff(C.yaw, r)) ? l : r;
      if (G.show > 0 || C.auto < 0) C.yaw += adiff(C.yaw, side) * dt * (G.show > 0 ? 3.2 : 0.9) * C.duo;
    } else if (grab) {
      // rolling: stay behind the kid's shoulder as they steer, so the ball never slips out of sight
      const d = adiff(C.yaw, K.h);
      if (!drag && In.my > -0.3) C.yaw += clamp(d * 2, -1.1, 1.1) * dt;
      // if a turn is about to carry the ball behind the kid, cross to the other shoulder
      if (C.sgn * d > 0.3) C.sgn = -C.sgn;
    } else if (C.auto < 0 && K.v > 0.8) { const d = adiff(C.yaw, K.h); if (abs(d) < 2.3) C.yaw += d * dt * 0.7; }   // left alone, drift round to look where you are going
    // a tree or a post between the camera and the kid? swing round it
    const bx = -sin(C.yaw + C.side), bz = -cos(C.yaw + C.side);
    for (const o of solids) if (o.r) {
      const ox = o.x - C.tx, oz = o.z - C.tz, along = ox * bx + oz * bz, lat = bx * oz - bz * ox, w = o.r + 0.75;
      if (along > 0.7 && along < C.d + 0.6 && abs(lat) < w) C.yaw += (lat < 0 ? -1 : 1) * (1 - abs(lat) / w) * dt * 2.6;
    }
  }
  // while you roll a snowball the camera swings out over one shoulder and looks down a little,
  // so the ball is beside you on screen instead of hidden behind you
  C.side = damp(C.side, grab ? 0.66 * C.sgn : 0, 2.6, dt);
  const want = C.dist * (tall ? 1.12 : 1) * (1 + C.duo * 0.22), yaw = C.yaw + C.side, pitch = min(1.05, C.pitch + abs(C.side) * 0.3);
  // aim a little above the kid: more of the town in frame and less empty snow, most of all on a tall phone screen.
  // beside the snowman, aim between the two of you
  const mid = C.duo * 0.5;
  C.tx = damp(C.tx, (K.x + K.vx * 0.2) * (1 - mid), 7, dt); C.tz = damp(C.tz, (K.z + K.vz * 0.2) * (1 - mid), 7, dt);
  C.ty = damp(C.ty, K.y + (tall ? 2.25 : 1.25) + C.duo * 0.2, 6, dt);
  const dir = [sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch)];
  // pull the camera in rather than let it pass through a house or sit inside a tree
  let free = want;
  for (let i = 1; i <= 10; i++) { const d = (want * i) / 10; if (blocked(C.tx - dir[0] * d, C.ty - dir[1] * d, C.tz - dir[2] * d)) { free = max(1.4, d - want / 10); break; } }
  C.d = free < C.d ? damp(C.d, free, 18, dt) : damp(C.d, free, 2.5, dt);
  let px = C.tx - dir[0] * C.d, py = C.ty - dir[1] * C.d, pz = C.tz - dir[2] * C.d;
  py = max(py, H(px, pz) + 0.45);
  let pos = [px, py, pz], tgt = [C.tx, C.ty, C.tz];
  // the title and the ending have their own slow cameras; blend in and out of them
  const cine = G.stage == 'title' ? 1 : G.stage == 'ending' ? sstep(0.4, 2.6, G.endT) : 0;
  C.blend = damp(C.blend, cine, G.stage == 'play' ? 2.2 : 3, dt);
  if (C.blend > 0.002) {
    let cp, ct;
    if (G.stage == 'title') {
      const a = PI + 0.12 + sin(G.t * 0.11) * 0.2;
      cp = [1 - sin(a) * 15, 0, -3 - cos(a) * 15]; cp[1] = H(cp[0], cp[2]) + 3.6; ct = [0, 1.3, -4];
    } else {
      // shot one, from the south: the snowman with the houses behind it as their windows come on.
      // shot two: glide round to look along the line the sun rises on, so it comes up over the hill behind him
      const t = G.endT, go = sstep(5.2, 9.4, t), sx = sin(SUNAZ), sz = cos(SUNAZ), back = (tall ? 12 : 9.2) + t * 0.05, lat = (tall ? 0.4 : 2.8) + sin(t * 0.08) * 0.5;
      const a = tall ? [0.4, 2.7, 16.5] : [1.6, 2.1, 12.5], pan = sstep(1, 4.6, t);
      const ta = tall ? [lerp(-8.5, 7.5, pan), 1.3, -11] : [lerp(-2, 0.5, pan), 1.5, -8];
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
  updateKid(dt);
  updateDog(dt);
  updateShots(dt);
  const carried = updateItems(dt);
  const b = G.ball;
  if (b) b.pop = max(0, b.pop - dt * 2);
  for (const s of G.stack) s.t += dt;

  // the opening hints, one small thing at a time
  const id = G.hintId;
  if ((id == 'walk' && G.moved > 2.5) || (id == 'pack' && G.made) || (id == 'roll' && b && b.grab) || (id == 'throw' && G.thrown)) { G.hint = ''; G.hintT = 0; }
  if (G.stage == 'play' && G.hintT <= 0) {
    if (G.moved < 2.5) say(In.touch ? 'left thumb walks, drag to look' : 'WASD to walk, drag the mouse to look around', 40, 'walk');
    else if (!G.made) say(In.touch ? 'tap pack to make a snowball' : 'press E to pack a snowball', 40, 'pack');
    else if (b && !b.ready && b.r < 0.2 && !b.grab) say('walk into it to roll it. it grows', 30, 'roll');
    else if (!G.thrown && G.placed) say(In.touch ? 'tap anywhere to throw a snowball' : 'click anywhere to throw a snowball', 8, 'throw');
    else if (G.placed == 3 && carried && hypot(K.x, K.z) > 4) say('take it all back to the snowman', 6);
  }
  // ending: the town wakes up
  if (G.stage == 'ending' || G.stage == 'free') {
    const was = G.endT;
    G.endT += dt;
    setDawn(sstep(2.5, 12.5, G.endT));
    [0, 2, 3].forEach((hi, n) => {
      const t0 = 1.5 + n * 1.25;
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
  GL.add(W.ground, I, 1, 0);
  GL.add(W.town, I, 0, 1);
  GL.add(W.pond, I, 4, 0);
  // light: lamp, lit houses, and a warm flash when something good happens
  const lp = W.lampPos, pl = E.pl, pc = E.pc, setL = (i, p, k, r, g, b) => { pl.set([p[0], p[1], p[2], k], i * 4); pc.set([r, g, b], i * 3); };
  const night = 1 - E.dawn * 0.7;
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
    GL.add(MS[it.type], it.m);
    if (it.st == 0) { const k = 0.5 + sin(G.t * 3 + it.i * 2) * 0.3; GL.halo(it.x, it.y + 0.35, it.z, 0.75, 0.3 * k, 0.24 * k, 0.1 * k, 2); }
  }
  if (G.fl[3] > 0) { const k = G.fl[3]; GL.halo(G.fl[0], G.fl[1], G.fl[2], 1.9 - k * 0.7, 0.55 * k, 0.6 * k, 0.75 * k, 1.2); G.fl[3] -= G.dt * 3.2; }
  for (const s of G.shots) GL.add(MS.pellet, trs(s.m || (s.m = m4()), s.x, s.y, s.z, s.a, s.a * 0.7, 0, 0.125));

  // paper flakes
  const fb = MS.flakes, fd = fb.d, cx = C.tgt[0] + E.fwd[0] * 5, cz = C.tgt[2] + E.fwd[2] * 5, dt = G.dt;
  let n = 0;
  for (let i = 0; i < flakes.length; i++) {
    const p = flakes[i];
    if (p.life <= 0) continue;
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
    trs(T, p.x, p.y, p.z, p.a, p.b, p.c, p.s * (i < NA ? 1 : min(1, p.life * 2.5)));
    fd.set(T, n * 20); fd[n * 20 + 16] = fd[n * 20 + 17] = fd[n * 20 + 18] = 1; fd[n * 20 + 19] = p.k;
    n++;
  }
  fb.c = n; GL.addBatch(fb, 3, 0);
  // chimney smoke: curls of paper that rise, turn and grow
  const cb = MS.curl, cd = cb.d;
  n = 0;
  G.houses.forEach((h, hi) => {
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
  if (G.endT > 4.2) for (const bd of birds) {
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
  if (at == 'end' || at == 'card') { G.items.forEach((it) => { it.st = 3; }); G.stage = at == 'card' ? 'ending' : 'free'; G.endT = 14; S.setLevel(4); G.card = at == 'card'; C.blend = at == 'card' ? 1 : 0; K.x = 1.75; K.z = 0.15; K.h = -1.0; D.x = 0.55; D.z = 1.45; D.h = -0.75; D.idle = 9; D.st = Q_THUMB ? 2 : 0; C.yaw = 2.3; K.snow = D.snow = 0.4; }
}
