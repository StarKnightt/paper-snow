// Aiming test: short, medium, long and out-of-range throws, and throws at a house, a tree and the snowman,
// on desktop (mouse locked, hold right-click) and on a phone (hold the throw button). For every throw it
// photographs the arc, lets go with a real input event, and checks the snowball came down exactly where
// the arc ended.
//   node tools/aim.mjs [--mode desktop|phone] [--tag aim]
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, assertGpu, openGame, bye, arg, ROOT } from './lib.mjs';

const tag = arg('tag', 'aim'), OUT = path.join(ROOT, '.check');
fs.mkdirSync(OUT, { recursive: true });
const url = arg('url', null) || (await serve());
await launch();
const modes = arg('mode', null) ? [arg('mode')] : ['desktop', 'phone'];
// kid position, what to aim at, and what must come of it
const HOUSE = [10, -12.5], TREE = [7.4, 5.6];
const CASES = [
  { name: 'short', kid: [3, 9], dir: [-1, -0.2], dist: 3, want: (r) => r.range < 5 && !r.far && !r.obj },
  { name: 'medium', kid: [3, 9], dir: [-1, -0.2], dist: 10, want: (r) => r.range > 7 && r.range < 14 && !r.far },
  { name: 'long', kid: [-10, -2.5], dir: [1, 0.35], dist: 25, want: (r) => r.range > 20 && r.range < 29.9 && !r.far && !r.obj },
  { name: 'beyond-range', kid: [-10, -2.5], dir: [1, 0.35], dist: 60, want: (r) => Math.abs(r.range - 30) < 0.4 && r.far && !r.obj },
  { name: 'at-house', kid: [4, -5], to: HOUSE, up: 1.3, want: (r) => r.obj && Math.hypot(r.end[0] - HOUSE[0], r.end[2] - HOUSE[1]) < 4.2 },
  { name: 'at-tree', kid: [3.5, 2.2], to: TREE, up: 1.2, want: (r) => r.obj && Math.hypot(r.end[0] - TREE[0], r.end[2] - TREE[1]) < 1.3 },
  { name: 'at-snowman', kid: [3.2, 4.2], to: [0, 0], up: 1.0, want: (r) => r.obj && Math.hypot(r.end[0], r.end[2]) < 0.75 },
  { name: 'tree-in-the-way', kid: [3.5, 2.2], through: TREE, dist: 9, want: (r) => r.obj && Math.hypot(r.end[0] - TREE[0], r.end[2] - TREE[1]) < 1.3 },
];
let fails = 0;
const files = [];
for (const mode of modes) {
  const phone = mode == 'phone', SIZE = phone ? [390, 844] : [1280, 720];
  const page = await openGame(url, { width: SIZE[0], height: SIZE[1], dpr: phone ? 2 : 1, mobile: phone, query: 'at=built' });
  await assertGpu(page);
  const cdp = phone ? await page.context().newCDPSession(page) : null;
  if (phone) await page.touchscreen.tap(SIZE[0] / 2, SIZE[1] * 0.4); else await page.mouse.click(640, 300);      // first press: starts, and locks the mouse
  await page.waitForTimeout(3200);      // let the opening camera move finish
  if (!phone && !(await page.evaluate(() => window.__ps.In.locked))) await bye(1, 'mouse did not lock');
  console.log(`[aim] ${mode} ${SIZE.join('x')}`);
  for (const c of CASES) {
    const { want, ...cs } = c;      // the page only needs the numbers
    // stand the kid, send the dog home, and wait for any earlier snowball to finish
    await page.evaluate((c) => { const { G } = window.__ps, K = G.kid; K.x = c.kid[0]; K.z = c.kid[1]; K.vx = K.vz = 0; G.cam.tx = K.x; G.cam.tz = K.z; G.dog.x = K.x + 1.2; G.dog.z = K.z + 1.4; G.dog.st = 0; G.hit = null; G.shots.length = 0; }, cs);
    const tgt = c.to || c.through || [c.kid[0] + c.dir[0], c.kid[1] + c.dir[1]];
    if (phone) {
      // hold the throw button (a real touch), put the spot where the case wants it, nudge it with a real drag
      const b = await page.locator('#thr').boundingBox(), bx = b.x + b.width / 2, by = b.y + b.height / 2;
      await page.evaluate(() => { const { G } = window.__ps; G.cam.yaw = 2.2; G.cam.pitch = 0.3; });      // start looking somewhere else: the game must bring the spot into view by itself
      await page.waitForTimeout(300);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx, y: by, id: 5 }] });
      await page.waitForTimeout(150);
      await page.evaluate(({ c, tgt }) => {
        const { G } = window.__ps, K = G.kid, dx = tgt[0] - K.x, dz = tgt[1] - K.z, l = Math.hypot(dx, dz);
        // aiming at a thing on a phone means putting the spot on the far side of it; the arc must stop at the thing
        const far = c.dist || l + 3;
        G.aimP = [K.x + (dx / l) * far, K.z + (dz / l) * far];
      }, { c: cs, tgt });
      await page.waitForTimeout(1500);      // the camera turns to look along the throw
      await page.evaluate(({ c, tgt }) => { const { G } = window.__ps, K = G.kid, dx = tgt[0] - K.x, dz = tgt[1] - K.z, l = Math.hypot(dx, dz), far = c.dist || l + 3; G.aimP = [K.x + (dx / l) * far, K.z + (dz / l) * far]; }, { c: cs, tgt });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bx, y: by - 3, id: 5 }] });      // a real drag, a few pixels outward
      await page.waitForTimeout(700);
    } else {
      // hold right-click, then move the (locked) mouse until the crosshair sits on the target, as a player does:
      // look where the target is on screen and move towards it
      await page.evaluate(({ c, tgt }) => { const { G } = window.__ps, K = G.kid; G.cam.yaw = Math.atan2(tgt[0] - K.x, tgt[1] - K.z); G.cam.pitch = 0.3; }, { c: cs, tgt });
      await page.waitForTimeout(300);
      await page.mouse.down({ button: 'right' });
      await page.waitForTimeout(900);
      let mx = 640, my = 360;
      const recentre = async () => { const keep = await page.evaluate(() => [window.__ps.G.cam.yaw, window.__ps.G.cam.pitch]); await page.mouse.move(640, 360); await page.waitForTimeout(60); await page.evaluate((k) => { window.__ps.G.cam.yaw = k[0]; window.__ps.G.cam.pitch = k[1]; }, keep); mx = 640; my = 360; };
      await recentre();
      for (let i = 0; i < 14; i++) {
        // where on screen is the point we want to hit? (-1..1, the crosshair is at 0,0)
        const q = await page.evaluate(({ c, tgt }) => {
          const P = window.__ps, K = P.G.kid, dx = tgt[0] - K.x, dz = tgt[1] - K.z, l = Math.hypot(dx, dz), D = c.dist || l;
          const x = K.x + (dx / l) * D, z = K.z + (dz / l) * D, y = P.groundY(x, z) + (c.up || 0), m = P.E.vp;
          const w = m[3] * x + m[7] * y + m[11] * z + m[15];
          return { nx: (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, ny: (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w, fov: P.G.cam.fov, asp: innerWidth / innerHeight };
        }, { c: cs, tgt });
        if (q.w > 0 && Math.abs(q.nx) < 0.012 && Math.abs(q.ny) < 0.012 && i > 3) break;
        const th = Math.tan(q.fov / 2), ax = Math.atan(q.nx * th * q.asp), ay = Math.atan(q.ny * th);
        // 1 px of locked mouse turns the view 0.00275 rad sideways and 0.002 rad up or down
        const sx = Math.max(-160, Math.min(160, (ax / 0.00275) * 0.8)), sy = Math.max(-160, Math.min(160, (-ay / 0.002) * 0.8));
        if (mx + sx < 40 || mx + sx > 1240 || my + sy < 40 || my + sy > 680) await recentre();
        mx += sx; my += sy;
        await page.mouse.move(mx, my, { steps: 3 });      // real mouse movement
        await page.waitForTimeout(220);
      }
      await page.waitForTimeout(500);
    }
    const file = path.join(OUT, `${tag}-${mode}-${c.name}.png`);
    await page.screenshot({ path: file }); files.push(file);
    await page.waitForTimeout(400);
    // read the arc that is on screen, and let go at once
    const pre = await page.evaluate(() => { const { G } = window.__ps, K = G.kid, a = G.aim; if (!a) return null; const e = [a.sx + a.vx * a.th, a.sy + a.vy * a.th - 6.5 * a.th * a.th, a.sz + a.vz * a.th]; const m = window.__ps.E.vp, w = m[3] * e[0] + m[7] * e[1] + m[11] * e[2] + m[15], sx = (m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12]) / w, sy = (m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13]) / w; return { end: e, range: Math.hypot(e[0] - K.x, e[2] - K.z), far: !!a.far, obj: !!a.obj, th: a.th, on: w > 0 && Math.abs(sx) < 0.93 && Math.abs(sy) < 0.93 }; });
    if (phone) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up({ button: 'right' });
    let hit = null;
    if (pre) { try { await page.waitForFunction(() => window.__ps.G.hit, null, { timeout: 9000 }); hit = await page.evaluate(() => window.__ps.G.hit); } catch {} }
    // G.flew is the very arc that was drawn in the last frame before letting go
    const flew = hit ? await page.evaluate(() => { const a = window.__ps.G.flew; return [a.sx + a.vx * a.th, a.sy + a.vy * a.th - 6.5 * a.th * a.th, a.sz + a.vz * a.th]; }) : null;
    const miss = hit ? Math.hypot(hit[0] - flew[0], hit[1] - flew[1], hit[2] - flew[2]) : NaN;
    const drift = hit ? Math.hypot(flew[0] - pre.end[0], flew[1] - pre.end[1], flew[2] - pre.end[2]) : NaN;
    const ok = pre && hit && miss < 0.01 && drift < 0.25 && c.want(pre) && pre.on;
    if (!ok) fails++;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${c.name.padEnd(16)} arc ends ${pre ? pre.range.toFixed(1) : '?'} m away${pre && pre.obj ? ', on an object' : ''}${pre && pre.far ? ', at full range (ring faded)' : ''}; flight ${pre ? pre.th.toFixed(2) : '?'} s; snowball landed ${Number.isNaN(miss) ? 'nowhere' : (miss * 100).toFixed(1) + ' cm'} from the end of the arc${pre && !pre.on ? '; LANDING SPOT OFF SCREEN' : ''}`);
    await page.waitForTimeout(500);
  }
  if (page.errors.length) await bye(1, 'page errors:\n  ' + page.errors.join('\n  '));
  await page.context().close();
}
console.log(fails ? `[aim] ${fails} FAILED` : '[aim] all throws landed where the arc ended');
console.log('[shots]', files.map((f) => path.basename(f)).join(' '));
await bye(fails ? 1 : 0);
