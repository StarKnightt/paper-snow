// Proves the "zero downloaded assets" claim: load a page, play for a few seconds, and list every network request.
// Anything other than the page itself fails the run.
//   node tools/verify.mjs [--url https://example.com/game/]      (default: the local index.html)
import fs from 'node:fs';
import path from 'node:path';
import { serve, launch, assertGpu, bye, arg, ROOT } from './lib.mjs';

const remote = arg('url', null);
const base = remote || (await serve());
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const reqs = [], errors = [];
page.on('request', (r) => { if (!r.url().startsWith('data:')) reqs.push(`${r.resourceType()} ${r.url()}`); });
page.on('pageerror', (e) => errors.push(String(e.message || e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const res = await page.goto(base, { waitUntil: 'load' });
await assertGpu(page);
await page.waitForFunction(() => window.__ps, null, { timeout: 20000 });
await page.mouse.click(640, 360);                                   // start: this is also what unlocks sound
await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
await page.keyboard.press('KeyE'); await page.mouse.click(800, 380);
await page.waitForTimeout(1500);
const st = await page.evaluate(() => ({ stage: window.__ps.G.stage, moved: window.__ps.G.moved, audio: window.__ps.S.audioState(), canvas: document.querySelector('canvas').width }));
const shot = path.join(ROOT, '.check', remote ? 'live.png' : 'local.png');
fs.mkdirSync(path.dirname(shot), { recursive: true });
await page.screenshot({ path: shot });
console.log(`[status] HTTP ${res.status()}, ${(await res.body()).length} bytes of HTML, encoding ${res.headers()['content-encoding'] || 'none'}`);
console.log(`[state] stage ${st.stage}, walked ${st.moved.toFixed(1)} units, audio ${st.audio}, canvas ${st.canvas}px wide`);
console.log(`[requests] ${reqs.length}:`); for (const r of reqs) console.log('   ', r);
console.log('[shot]', shot);
const extra = reqs.filter((r) => !r.startsWith('document '));
if (res.status() != 200 || extra.length || errors.length || st.stage != 'play' || st.moved < 2) await bye(1, `FAILED: ${JSON.stringify({ extra, errors, st })}`);
console.log('[ok] the page is the only thing downloaded, and the game runs');
await bye(0);
