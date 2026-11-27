// Fixed-camera screenshots on the real GPU, laid out next to reference photos in one contact sheet.
//   node tools/shots.mjs [--cams hero,wide] [--size 1280x720] [--dawn 0|1] [--query "at=end"] [--refs a.jpg,b.jpg] [--tag name] [--mobile] [--headed]
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, assertGpu, openGame, bye, arg, ROOT } from './lib.mjs';

const OUT = path.join(ROOT, '.check');
fs.mkdirSync(OUT, { recursive: true });
const [W, H] = String(arg('size', '1280x720')).split('x').map(Number);
const tag = arg('tag', 'shot');
const mobile = arg('mobile', false) === true;
const url = await serve();
const browser = await launch({ headed: arg('headed', false) === true });
const page = await openGame(url, { width: W, height: H, dpr: mobile ? 2 : 1, mobile, query: (arg('hud', false) === true ? '' : 'hud=0&') + (arg('query', '') || '') });
const gpu = await assertGpu(page);

const dawn = arg('dawn', null);
if (dawn !== null) await page.evaluate((d) => window.__worldTaste.setDawn(+d), dawn);
let cams = arg('cams', null);
cams = cams ? String(cams).split(',') : await page.evaluate(() => window.__worldTaste.cameras);

const shots = [];
for (const c of cams) {
  await page.evaluate((n) => window.__worldTaste.setCamera(n), c);
  await page.waitForTimeout(450);
  const file = path.join(OUT, `${tag}-${c}.png`);
  await page.screenshot({ path: file });
  shots.push({ name: c, file });
}
// slow-motion strip: the kid walking at quarter speed, eight frames, to judge the gait
if (arg('slowmo', false) === true) {
  await page.evaluate(() => { window.__worldTaste.setCamera('motion'); window.__worldTaste.setTimeScale(0.25); });
  await page.keyboard.down('KeyD'); await page.waitForTimeout(100); await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(900);
  for (let i = 0; i < 8; i++) { const file = path.join(OUT, `${tag}-slow${i}.png`); await page.screenshot({ path: file, clip: { x: W * 0.25, y: H * 0.2, width: W * 0.5, height: H * 0.7 } }); shots.push({ name: 'slow ' + i, file }); await page.waitForTimeout(140); }
  await page.keyboard.up('KeyD');
  await page.evaluate(() => window.__worldTaste.setTimeScale(1));
}
// frame pacing as the page sees it
const perf = await page.evaluate(() => new Promise((res) => {
  const t = []; let last = performance.now(); const t0 = last;
  const tick = (n) => { t.push(n - last); last = n; if (n - t0 < 2000) requestAnimationFrame(tick); else { t.shift(); t.sort((a, b) => a - b); res({ fps: Math.round(1000 / (t.reduce((a, b) => a + b, 0) / t.length)), p95: +t[Math.floor(t.length * 0.95)].toFixed(1) }); } };
  requestAnimationFrame(tick);
}));
console.log(`[perf] ${perf.fps} fps, p95 frame ${perf.p95} ms @ ${W}x${H}${mobile ? ' (mobile, dpr 2)' : ''}`);
if (page.errors.length) await bye(1, 'page errors:\n  ' + page.errors.join('\n  '));

// contact sheet: our shots on top, chosen references underneath
const refDir = path.join(ROOT, 'refs');
let refs = arg('refs', null);
refs = refs === null ? [] : refs === true ? fs.readdirSync(refDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : String(refs).split(',');
const data = (f) => `data:image/${path.extname(f).slice(1).replace('jpg', 'jpeg')};base64,${fs.readFileSync(f).toString('base64')}`;
const cols = +arg('cols', 3);
const sheet = await browser.newPage({ viewport: { width: 1800, height: 900 } });
const fig = (src, label) => `<figure><img src="${src}"><figcaption>${label}</figcaption></figure>`;
await sheet.setContent(`<style>body{margin:0;padding:14px;background:#15161a;color:#ddd;font:13px system-ui}
.g{display:grid;grid-template-columns:repeat(${cols},1fr);gap:10px}figure{margin:0}img{width:100%;display:block;border-radius:4px}
.r img{aspect-ratio:${W}/${H};object-fit:cover}figcaption{padding:3px 2px;color:#aaa}h2{font-size:12px;letter-spacing:.1em;color:#888;margin:14px 0 6px}</style>
<h2>PAPER SNOW · ${tag} · ${gpu} · ${perf.fps} fps</h2><div class="g">${shots.map((s) => fig(data(s.file), s.name)).join('')}</div>
${refs.length ? `<h2>REFERENCES</h2><div class="g r">${refs.map((r) => fig(data(path.join(refDir, r)), r)).join('')}</div>` : ''}`);
await sheet.waitForTimeout(200);
const sheetFile = path.join(OUT, `${tag}-sheet.jpg`);
await sheet.screenshot({ path: sheetFile, fullPage: true, type: 'jpeg', quality: 88 });
console.log('[sheet]', sheetFile);
await bye(0);
