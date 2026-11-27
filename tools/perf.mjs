// Performance evidence on the real GPU.
//   1. cost of one complete frame (update + draw + gl.finish) at several resolutions, in ms
//   2. frame pacing in a visible, vsynced window while the kid walks through town
//   node tools/perf.mjs [--headed]
import { serve, launch, assertGpu, openGame, bye, arg } from './lib.mjs';

const url = await serve();
await launch({ headed: arg('headed', false) === true });
const CASES = [
  ['desktop 1920x1080, dawn', 1920, 1080, 1, false, 'hud=0'],
  ['desktop 1920x1080, sunrise with birds', 1920, 1080, 1, false, 'hud=0&at=end'],
  ['desktop 2560x1440, sunrise', 2560, 1440, 1, false, 'hud=0&at=end'],
  ['phone 390x844 at 2x, sunrise (phone settings)', 390, 844, 3, true, 'hud=0&at=end'],
  ['phone landscape 844x390 at 2x, sunrise', 844, 390, 3, true, 'hud=0&at=end'],
];
let first = true;
for (const [name, w, h, dpr, mobile, query] of CASES) {
  const page = await openGame(url, { width: w, height: h, dpr, mobile, query });
  if (first) { await assertGpu(page); first = false; }
  await page.waitForTimeout(700);
  const r = await page.evaluate(() => { const c = document.querySelector('canvas'); window.__ps.bench(30); return { ms: window.__ps.bench(200), px: `${c.width}x${c.height}` }; });
  console.log(`[frame cost] ${name}: ${r.ms.toFixed(2)} ms per frame at ${r.px} -> ${(1000 / r.ms).toFixed(0)} fps of headroom (budget for 60 fps is 16.7 ms)`);
  if (arg('headed', false) === true && !mobile) {
    await page.keyboard.down('KeyW'); await page.waitForTimeout(150);
    const p = await page.evaluate(() => new Promise((res) => {
      const t = []; let last = performance.now(); const t0 = last;
      const tick = (n) => { t.push(n - last); last = n; if (n - t0 < 5000) requestAnimationFrame(tick); else { t.shift(); t.sort((a, b) => a - b); res({ fps: 1000 / (t.reduce((a, b) => a + b, 0) / t.length), p50: t[t.length >> 1], p99: t[Math.floor(t.length * 0.99)], worst: t[t.length - 1], n: t.length }); } };
      requestAnimationFrame(tick);
    }));
    await page.keyboard.up('KeyW');
    console.log(`[pacing] ${name}: ${p.fps.toFixed(1)} fps over ${p.n} frames, median ${p.p50.toFixed(1)} ms, 99th ${p.p99.toFixed(1)} ms, worst ${p.worst.toFixed(1)} ms`);
  }
  await page.context().close();
}
await bye(0);
