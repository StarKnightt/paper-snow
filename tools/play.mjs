// Play-test bot: plays Paper Snow from the title to the end card with REAL input events
// (keyboard + locked mouse on desktop, multi-touch on a phone-sized screen) and screenshots every milestone.
//   node tools/play.mjs [--mode desktop|phone|phone-land] [--speed 2] [--tag play] [--url https://...] [--headed]
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, assertGpu, openGame, bye, arg, ROOT } from './lib.mjs';

const mode = arg('mode', 'desktop'), phone = mode != 'desktop', speed = +arg('speed', 2), tag = arg('tag', 'play');
const SIZE = { desktop: [1280, 720], phone: [390, 844], 'phone-land': [844, 390] }[mode];
const OUT = path.join(ROOT, '.check');
fs.mkdirSync(OUT, { recursive: true });

const url = arg('url', null) || (await serve());   // --url plays a deployed copy instead of the local build
await launch({ headed: arg('headed', false) === true });
const page = await openGame(url, { width: SIZE[0], height: SIZE[1], dpr: phone ? 3 : 1, mobile: phone, query: arg('query', '') || '' });
await assertGpu(page);
const cdp = phone ? await page.context().newCDPSession(page) : null;
let shot = 0;
const snap = async (name) => { const f = path.join(OUT, `${tag}-${mode}-${String(++shot).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('  [shot]', path.basename(f)); };
const state = () => page.evaluate(() => {
  const { G, In } = window.__ps, K = G.kid, b = G.ball, a = G.aim, sl = G.sled;
  // is the kid whole on screen? project feet and hat with the game's own matrix
  const m = window.__ps.E.vp, ny = (y) => { const w = m[3] * K.x + m[7] * y + m[11] * K.z + m[15]; return (m[1] * K.x + m[5] * y + m[9] * K.z + m[13]) / w; };
  return { stage: G.stage, x: K.x, z: K.z, yaw: G.in ? Math.PI : G.cam.yaw, placed: G.placed, moved: G.moved, thrown: G.thrown, hint: G.hint, card: G.card, endT: G.endT, dog: G.dog.st,
    in: G.in, door: G.door, locked: In.locked, feet: ny(K.y), head: ny(K.y + 1.3), hit: G.hit, sled: { x: sl.x, z: sl.z, on: sl.on, v: sl.v }, near: G.near,
    aim: a && { th: a.th, land: [a.sx + a.vx * a.th, a.sy + a.vy * a.th - 6.5 * a.th * a.th, a.sz + a.vz * a.th] },
    ball: b && { x: b.x, z: b.z, r: b.r, ready: b.ready, grab: b.grab }, items: G.items.map((i) => ({ type: i.type, x: i.x, z: i.z, st: i.st })), dpr: +(document.querySelector('canvas').width / innerWidth).toFixed(2) };
});
const check = async (ok, what) => { if (!ok) { await snap('FAILED'); await bye(1, 'play-test failed: ' + what + '\n' + JSON.stringify(await state())); } console.log('  ok:', what); };
const wait = (ms) => page.waitForTimeout(ms);
let loud = 0, lowFeet = 1, cut = 0, frames = 0;
const listen = async () => { const v = await page.evaluate(() => window.__ps.S.level()); loud = Math.max(loud, v); };
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });

// ---- steering with real input
const keysDown = new Set();
const JOY = [SIZE[0] * 0.22, SIZE[1] * 0.72];
let touching = false;
async function steer(fwd, right) {
  if (!phone) {
    const want = new Set();
    if (fwd > 0.38) want.add('KeyW'); if (fwd < -0.38) want.add('KeyS'); if (right > 0.38) want.add('KeyD'); if (right < -0.38) want.add('KeyA');
    for (const k of keysDown) if (!want.has(k)) { await page.keyboard.up(k); keysDown.delete(k); }
    for (const k of want) if (!keysDown.has(k)) { await page.keyboard.down(k); keysDown.add(k); }
  } else {
    const l = Math.hypot(fwd, right) || 1, p = { x: JOY[0] + (right / l) * 52, y: JOY[1] - (fwd / l) * 52, id: 1 };
    if (!touching) { await touch('touchStart', [{ x: JOY[0], y: JOY[1], id: 1 }]); touching = true; }
    await touch('touchMove', [p]);
  }
}
async function stop() {
  for (const k of keysDown) await page.keyboard.up(k);
  keysDown.clear();
  if (touching) { await touch('touchEnd', []); touching = false; }
}
// walk until within `near` of (tx, tz), or until done() says so. Steers relative to wherever the camera is looking.
async function walkTo(tx, tz, near = 0.5, done = null, maxMs = 45000) {
  const t0 = Date.now();
  let lastPos = null, stuckAt = Date.now(), dodge = 0;
  for (;;) {
    const s = await state();
    // the kid must be whole on screen the entire time (never cut off at the bottom)
    if (s.stage == 'play' || s.stage == 'free') { frames++; lowFeet = Math.min(lowFeet, s.feet); if (s.feet < -1 || s.head > 1) cut++; }
    if (done ? done(s) : Math.hypot(tx - s.x, tz - s.z) < near) break;
    if (Date.now() - t0 > maxMs / speed * 2) { await stop(); return false; }
    let dx = tx - s.x, dz = tz - s.z;
    if (lastPos && Math.hypot(s.x - lastPos[0], s.z - lastPos[1]) > 0.05) { stuckAt = Date.now(); lastPos = [s.x, s.z]; } else if (!lastPos) lastPos = [s.x, s.z];
    if (Date.now() - stuckAt > 1200) { dodge = Date.now() + 900; stuckAt = Date.now(); }       // blocked: sidestep for a moment
    if (Date.now() < dodge) [dx, dz] = [dz, -dx];
    const f = [Math.sin(s.yaw), Math.cos(s.yaw)];
    await steer(dx * f[0] + dz * f[1], -dx * f[1] + dz * f[0]);
    await listen();
    await wait(70);
  }
  await stop();
  return true;
}
const route = async (pts, near) => { for (const [x, z] of pts) if (!(await walkTo(x, z, near))) return false; return true; };
async function tapAt(x, y) { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); }
const act = async () => { if (phone) { const b = await page.locator('#act').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.keyboard.press('KeyE'); };

// ---- the play-through
console.log(`[play] ${mode} ${SIZE.join('x')} at ${speed}x`);
await wait(1200);
await snap('title');
await check((await state()).stage == 'title', 'opens on the title');
await tapAt(SIZE[0] / 2, SIZE[1] * 0.5);
await wait(500);
let s = await state();
await check(s.stage == 'play', 'first tap/click starts the game');
// the end card is hidden during play, and nothing on it may be tappable (it once swallowed taps meant for the action button)
await check(await page.evaluate(() => { const b = document.querySelector('#again').getBoundingClientRect(), el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return el && el.id == 'c'; }), 'the hidden end card cannot be tapped by accident');
await page.evaluate((v) => { window.__ps.G.ts = v; }, speed);
await wait(1800 / speed + 600);
await snap('start');

if (!phone) {
  // ---- mouse lock: click takes the mouse, movement turns the camera, Esc gives it back, dragging still works
  await check(s.locked, 'clicking the game locks the mouse');
  await check(await page.locator('#lock').isVisible(), 'the hint "click to lock mouse, Esc to release" is on screen');
  let y0 = (await state()).yaw;
  await page.mouse.move(700, 360); await page.mouse.move(820, 360, { steps: 8 }); await wait(120);
  await check(Math.abs((await state()).yaw - y0) > 0.15, 'with the mouse locked, moving it turns the camera');
  await page.evaluate(() => document.exitPointerLock()); await wait(200);      // what Esc does
  await check(!(await state()).locked, 'Esc releases the mouse');
  y0 = (await state()).yaw;
  await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.move(560, 300, { steps: 8 }); await page.mouse.up(); await wait(120);
  s = await state();
  await check(Math.abs(s.yaw - y0) > 0.2 && s.thrown == 0, 'unlocked, dragging still turns the camera (fallback) and does not throw');
  await page.mouse.click(640, 360); await wait(250);
  await check((await state()).locked, 'a click locks the mouse again');
}
await route([[1.5, 6.5], [4.5, 5]], 0.6);
await check((await state()).moved > 3, 'walking works and covers ground');
await snap('footprints');
if (phone) {
  // look around with a right-hand drag while standing
  const y0 = (await state()).yaw;
  await touch('touchStart', [{ x: SIZE[0] * 0.75, y: SIZE[1] * 0.4, id: 2 }]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [{ x: SIZE[0] * 0.75 - i * 12, y: SIZE[1] * 0.4, id: 2 }]); await wait(16); }
  await touch('touchEnd', []);
  await check(Math.abs((await state()).yaw - y0) > 0.2, 'dragging on the right turns the camera');
}
// ---- a quick throw: at the crosshair with the mouse, at the tapped spot on a phone
if (phone) await tapAt(SIZE[0] * 0.62, SIZE[1] * 0.45); else await page.mouse.click(640, 360);
await wait(250);
s = await state();
await check(s.thrown == 1 && s.dog == 1, phone ? 'a tap throws a snowball and the dog runs after it' : 'a click throws at the crosshair and the dog runs after it');
await wait(350 / speed + 120);
await snap('throw');
await wait(1700 / speed + 400);

// ---- an aimed throw: hold to see the arc, move it, let go, and the snowball must land where the ring was
let before, after;
if (phone) {
  const b = await page.locator('#thr').boundingBox(), bx = b.x + b.width / 2, by = b.y + b.height / 2;
  await touch('touchStart', [{ x: bx, y: by, id: 3 }]); await wait(200);
  before = (await state()).aim;
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [{ x: bx - i * 7, y: by - i * 9, id: 3 }]); await wait(20); }
  await wait(250);
  after = (await state()).aim;
  await snap('aiming');
  await touch('touchEnd', []);
} else {
  await page.mouse.down({ button: 'right' }); await wait(300);
  before = (await state()).aim;
  await page.mouse.move(900, 300, { steps: 10 }); await wait(1300);       // locked: this turns the view, and the arc follows the crosshair (let the aim camera settle)
  after = (await state()).aim;
  await snap('aiming');
  await page.mouse.up({ button: 'right' });
}
await check(before && after && Math.hypot(before.land[0] - after.land[0], before.land[2] - after.land[2]) > 0.3, 'holding aim shows the arc, and it follows live as you move');
await wait(200);
await check((await state()).thrown == 2, 'letting go throws');
await page.waitForFunction(() => window.__ps.G.hit, null, { timeout: 8000 });
s = await state();
const miss = Math.hypot(s.hit[0] - after.land[0], s.hit[1] - after.land[1], s.hit[2] - after.land[2]);
await check(miss < 0.12, `the snowball lands on the ring: ${(miss * 100).toFixed(1)} cm from where the line ended`);
await wait(900 / speed + 300);

// ---- three snowballs: pack, roll round the green until big enough, bring it to the ring
const LOOP = [[6, 6], [9, 2], [9.5, -2.5], [6, -6], [1, -7], [-4, -6], [-7, -2], [-7, 3], [-3, 7], [2, 8]];
for (let n = 0; n < 3; n++) {
  await act();
  await wait(250);
  s = await state();
  await check(!!s.ball, `ball ${n + 1}: packing makes a snowball`);
  await walkTo(s.ball.x, s.ball.z, 0, (q) => q.ball && q.ball.grab, 8000);
  let i = LOOP.reduce((b, p, k) => Math.hypot(p[0] - s.x, p[1] - s.z) < Math.hypot(LOOP[b][0] - s.x, LOOP[b][1] - s.z) ? k : b, 0);
  for (let laps = 0; laps < 40; laps++) {
    i = (i + 1) % LOOP.length;
    await walkTo(LOOP[i][0], LOOP[i][1], 1.3, (q) => !q.ball || q.ball.ready || Math.hypot(LOOP[i][0] - q.x, LOOP[i][1] - q.z) < 1.3, 20000);
    s = await state();
    if (!s.ball || s.ball.ready) break;
    if (!s.ball.grab) await walkTo(s.ball.x, s.ball.z, 0, (q) => q.ball && q.ball.grab, 8000);
    if (laps == 1 && n == 0) await snap('rolling');
  }
  await check(s.ball && s.ball.ready, `ball ${n + 1}: grows to full size (r=${s.ball && s.ball.r.toFixed(2)})`);
  await walkTo(0, 0, 0, (q) => q.placed > n, 30000);
  s = await state();
  await check(s.placed == n + 1, `ball ${n + 1}: placed on the snowman`);
  await wait(900 / speed + 300);
  await snap(`placed-${n + 1}`);
  await route([[2.5, 3.5]], 0.8);
}

// ---- find the carrot
const got = async (k) => (await state()).items[k].st > 0;
await route([[-5, 5.5], [-11, 8.5], [-13.7, 9.2]], 0.5);
await check(await got(0), 'found the carrot'); await snap('carrot');

// ---- the yellow house: up the steps, the door opens, inside for the hat, and out the same door
const H1 = await page.evaluate(() => { const h = window.__ps.G.houses[1]; return { d: [h.door[0], h.door[2]], n: [h.fs, h.fc] }; });
const front = (k) => [H1.d[0] + H1.n[0] * k, H1.d[1] + H1.n[1] * k];
await route([[-10.5, 9.8], [-6, 3.5], [-1, -6], front(4.6), front(3.0)], 0.6);
await walkTo(...front(1.5), 0.35);
s = await state();
await check(s.door > 0.6, 'the front door swings open as you walk up');
await snap('door-open');
await walkTo(...front(0), 0, (q) => q.in, 12000);
await wait(900);
s = await state();
await check(s.in == 1, 'walking through the door takes you inside');
await snap('inside');
await walkTo(-2.3, 299.5, 0, (q) => q.items[3].st > 0, 15000);
await check(await got(3), 'took the hat from its peg');
await snap('hat');
await walkTo(3.6, 301.3, 0, (q) => !q.in, 15000);          // the door is in the right-hand wall
await wait(900);
s = await state();
await check(!s.in && Math.hypot(s.x - H1.d[0], s.z - H1.d[1]) < 2, 'walking out of the same door puts you back on the porch');
await snap('outside-again');

// ---- the sticks, then the sled
await route([front(3.0), [6.1, -10.6], [5.4, -17.6]], 0.5);
await check(await got(1), 'found the first stick');
await route([[6.1, -10.6], [11, -6.5], [17, -4.1]], 0.5);
await check(await got(2), 'found the stick on the hill'); await snap('hilltop');
s = await state();
const sled0 = [s.sled.x, s.sled.z];
await walkTo(sled0[0] + 0.5, sled0[1] + 0.4, 0, (q) => q.near == 'sled', 15000);
await act(); await wait(200);
await check((await state()).sled.on, 'E / the button gets you on the sled');
await steer(0, -1); await wait(500 / speed); await stop();          // lean left for a moment
await wait(700 / speed);
await snap('sledding');
let top = 0;
for (let i = 0; i < 300; i++) { s = await state(); top = Math.max(top, s.sled.v); if (!s.sled.on) break; await listen(); await wait(100); }
const ran = Math.hypot(s.sled.x - sled0[0], s.sled.z - sled0[1]);
await check(!s.sled.on && ran > 6, `slid ${ran.toFixed(1)} units down the hill at up to ${top.toFixed(1)} units a second, then stepped off`);
await wait(600);
const s2 = await state();
await check(Math.hypot(s2.sled.x - s.sled.x, s2.sled.z - s.sled.z) < 0.01 && Math.hypot(s2.x - s2.sled.x, s2.z - s2.sled.z) > 0.4, 'the sled stays where it stopped');
await snap('sled-stopped');

// ---- back to the snowman: everything flies on and the town wakes
await route([[2.5, 1.5]], 0.9);
await walkTo(1.2, 0.8, 0, (q) => q.stage != 'play', 20000);
s = await state();
await check(s.stage == 'ending', 'everything flies onto the snowman and the ending starts');
await wait(5500 / speed + 300); await snap('ending-windows');
await wait(5000 / speed + 300); await snap('ending-sunrise');
await page.waitForFunction(() => window.__ps.G.card, null, { timeout: 30000 });
await page.evaluate(() => { window.__ps.G.ts = 1; });
await wait(2200); await snap('end-card');
if (!phone) await check(!(await state()).locked, 'the mouse is given back when the end card appears, so its buttons can be clicked');
const kb = await page.locator('#keep').boundingBox();
await tapAt(kb.x + kb.width / 2, kb.y + kb.height / 2);
await wait(2500);
s = await state();
await check(s.stage == 'free' && !s.card, '"keep playing" hands control back');
await route([[-3, 3]], 0.8);
await snap('free-roam');
await check(cut == 0, `the kid was whole on screen in all ${frames} sampled play frames (feet never lower than ${(50 - lowFeet * 50).toFixed(0)}% down the screen)`);
const au = await page.evaluate(() => window.__ps.S.audioState());
await check(au == 'running' && loud > 0.02 && loud < 0.98, `sound: context ${au}, loudest sample ${loud.toFixed(3)} (audible, not clipping)`);
console.log(`[play] ${mode}: complete. canvas pixel ratio ${s.dpr}`);
if (page.errors.length) await bye(1, 'page errors:\n  ' + page.errors.join('\n  '));
await bye(0);
