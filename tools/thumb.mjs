// Renders thumbnail.png: the finished town at sunrise with the cut-paper title, straight from the game on the real GPU.
//   node tools/thumb.mjs [--size 1920x1080] [--out thumbnail.png] [--cam thumb]
import path from 'node:path';
import { serve, launch, assertGpu, openGame, bye, arg, ROOT } from './lib.mjs';

const [W, H] = String(arg('size', '1920x1080')).split('x').map(Number);
const out = path.resolve(ROOT, arg('out', 'thumbnail.png'));
const url = await serve();
await launch();
const page = await openGame(url, { width: W, height: H, dpr: 1, query: `at=end&thumb&cam=${arg('cam', 'thumb')}` });
await assertGpu(page);
// let the birds get up into the frame and the smoke curls spread out before the shutter
await page.evaluate((t) => { window.__ps.G.endT = t; }, +arg('t', 9.5));
await page.waitForTimeout(+arg('wait', 2600));
await page.screenshot({ path: out });
console.log('[thumbnail]', out);
if (page.errors.length) await bye(1, page.errors.join('\n'));
await bye(0);
