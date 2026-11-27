// Lay any images out side by side in one sheet (game shots next to reference photos).
//   node tools/sheet.mjs --out .check/compare.jpg --cols 3 [--h 360] a.png b.png refs/street-01.jpg ...
import fs from 'node:fs';
import path from 'node:path';
import { launch, bye, arg, ROOT } from './lib.mjs';

const files = [];
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) { i++; continue; } files.push(a); }
const out = path.resolve(ROOT, arg('out', '.check/sheet.jpg')), cols = +arg('cols', 3), h = +arg('h', 0);
const data = (f) => `data:image/${path.extname(f).slice(1).replace('jpg', 'jpeg')};base64,${fs.readFileSync(path.resolve(ROOT, f)).toString('base64')}`;
const browser = await launch();
const page = await browser.newPage({ viewport: { width: +arg('w', 1800), height: 900 } });
await page.setContent(`<style>body{margin:0;padding:10px;background:#15161a;color:#bbb;font:12px system-ui}
.g{display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px}figure{margin:0}img{width:100%;display:block;border-radius:3px;${h ? `height:${h}px;object-fit:cover` : ''}}figcaption{padding:2px}</style>
<div class="g">${files.map((f) => `<figure><img src="${data(f)}"><figcaption>${path.basename(f)}</figcaption></figure>`).join('')}</div>`);
await page.waitForTimeout(300);
fs.mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 86 });
console.log('[sheet]', out);
await bye(0);
