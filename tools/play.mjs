// Play-test bot: plays Paper Snow from the title to the end card with REAL input events
// (keyboard + mouse on desktop, multi-touch on a phone-sized screen) and screenshots every milestone.
//   node tools/play.mjs [--mode desktop|phone|phone-land] [--speed 2] [--tag play] [--headed]
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, assertGpu, openGame, bye, arg, ROOT } from './lib.mjs';

const mode = arg('mode', 'desktop'), phone = mode != 'desktop', speed = +arg('speed', 2), tag = arg('tag', 'play');
const SIZE = { desktop: [1280, 720], phone: [390, 844], 'phone-land': [844, 390] }[mode];
const OUT = path.join(ROOT, '.check');
fs.mkdirSync(OUT, { recursive: true });

const url = await serve();
await launch({ headed: arg('headed', false) === true });
const page = await openGame(url, { width: SIZE[0], height: SIZE[1], dpr: phone ? 3 : 1, mobile: phone, query: arg('query', '') || '' });
await assertGpu(page);
const cdp = phone ? await page.context().newCDPSession(page) : null;
let shot = 0;
const snap = async (name) => { const f = path.join(OUT, `${tag}-${mode}-${String(++shot).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('  [shot]', path.basename(f)); };
const state = () => page.evaluate(() => {
  const { G } = window.__ps, K = G.kid, b = G.ball;
  return { stage: G.stage, x: K.x, z: K.z, yaw: G.cam.yaw, placed: G.placed, moved: G.moved, thrown: G.thrown, hint: G.hint, card: G.card, endT: G.endT, dog: G.dog.st,
    ball: b && { x: b.x, z: b.z, r: b.r, ready: b.ready, grab: b.grab }, items: G.items.map((i) => ({ type: i.type, x: i.x, z: i.z, st: i.st })), dpr: +(document.querySelector('canvas').width / innerWidth).toFixed(2) };
});
const check = async (ok, what) => { if (!ok) { await snap('FAILED'); await bye(1, 'play-test failed: ' + what + '\n' + JSON.stringify(await state())); } console.log('  ok:', what); };
const wait = (ms) => page.waitForTimeout(ms);
let loud = 0, quiet = 1;
const listen = async () => { const v = await page.evaluate(() => window.__ps.S.level()); loud = Math.max(loud, v); quiet = Math.min(quiet, v); };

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
    if (!touching) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: JOY[0], y: JOY[1], id: 1 }] }); touching = true; }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  }
}
async function stop() {
  for (const k of keysDown) await page.keyboard.up(k);
  keysDown.clear();
  if (touching) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); touching = false; }
}
// walk until within `near` of (tx, tz), or until done() says so. Steers relative to wherever the camera is looking.
async function walkTo(tx, tz, near = 0.5, done = null, maxMs = 45000) {
  const t0 = Date.now();
  let lastPos = null, stuckAt = Date.now(), dodge = 0;
  for (;;) {
    const s = await state();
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

// ---- the play-through
console.log(`[play] ${mode} ${SIZE.join('x')} at ${speed}x`);
await wait(1200);
await snap('title');
await check((await state()).stage == 'title', 'opens on the title');
await tapAt(SIZE[0] / 2, SIZE[1] * 0.5);
await wait(400);
await check((await state()).stage == 'play', 'first tap/click starts the game');
await page.evaluate((s) => { window.__ps.G.ts = s; }, speed);
await wait(1800 / speed + 600);
await snap('start');

await route([[1.5, 6.5], [4.5, 5]], 0.6);
await check((await state()).moved > 3, 'walking works and covers ground');
await snap('footprints');
if (phone) {
  // look around with a right-hand drag while standing
  const y0 = (await state()).yaw;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: SIZE[0] * 0.75, y: SIZE[1] * 0.4, id: 2 }] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: SIZE[0] * 0.75 - i * 12, y: SIZE[1] * 0.4, id: 2 }] }); await wait(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await check(Math.abs((await state()).yaw - y0) > 0.2, 'dragging on the right turns the camera');
} else {
  const y0 = (await state()).yaw;
  await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.move(560, 300, { steps: 8 }); await page.mouse.up();
  await check(Math.abs((await state()).yaw - y0) > 0.2, 'dragging the mouse turns the camera');
}
// throw one for the dog
await tapAt(SIZE[0] * 0.62, SIZE[1] * 0.52);
await wait(250);
let s = await state();
await check(s.thrown == 1 && s.dog == 1, 'a tap/click throws a snowball and the dog runs after it');
await wait(350 / speed + 120);
await snap('throw');
await wait(1500 / speed + 300);

// three snowballs: pack, roll round the green until big enough, bring it to the ring
const LOOP = [[6, 6], [9, 2], [9.5, -2.5], [6, -6], [1, -7], [-4, -6], [-7, -2], [-7, 3], [-3, 7], [2, 8]];
for (let n = 0; n < 3; n++) {
  if (phone) await page.touchscreen.tap(SIZE[0] - 66, SIZE[1] - 74); else await page.keyboard.press('KeyE');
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

// find the carrot, sticks and hat. Routes go round fences, houses and the pond
const got = async (k) => (await state()).items[k].st > 0;
await route([[-5, 5.5], [-11, 8.5], [-13.7, 9.2]], 0.5);
await check(await got(0), 'found the carrot'); await snap('carrot');
await route([[-9.5, 15.9]], 0.5);
await check(await got(3), 'found the hat');
await route([[-2, 15], [3, 6], [6.2, -4], [6.1, -10.6], [5.4, -17.6]], 0.5);
await check(await got(1), 'found the first stick');
await route([[6.1, -10.6], [11, -6.5], [17, -4.1]], 0.5);
await check(await got(2), 'found the stick on the hill'); await snap('hilltop');
await route([[9, -1], [2.5, 1.5]], 0.9);
await walkTo(1.2, 0.8, 0, (q) => q.stage != 'play', 20000);
s = await state();
await check(s.stage == 'ending', 'everything flies onto the snowman and the ending starts');
await wait(5500 / speed + 300); await snap('ending-windows');
await wait(5000 / speed + 300); await snap('ending-sunrise');
await page.waitForFunction(() => window.__ps.G.card, null, { timeout: 30000 });
await page.evaluate(() => { window.__ps.G.ts = 1; });
await wait(2200); await snap('end-card');
const kb = await page.locator('#keep').boundingBox();
await tapAt(kb.x + kb.width / 2, kb.y + kb.height / 2);
await wait(2500);
s = await state();
await check(s.stage == 'free' && !s.card, '"keep playing" hands control back');
await route([[-3, 3]], 0.8);
await snap('free-roam');
const au = await page.evaluate(() => window.__ps.S.audioState());
await check(au == 'running' && loud > 0.02 && loud < 0.98, `sound: context ${au}, loudest sample ${loud.toFixed(3)} (audible, not clipping)`);
console.log(`[play] ${mode}: complete. canvas pixel ratio ${s.dpr}`);
if (page.errors.length) await bye(1, 'page errors:\n  ' + page.errors.join('\n  '));
await bye(0);
