// Shared by the capture tools: a throwaway static server and a GPU-backed headless Chrome,
// with teardown installed before anything runs so nothing is ever left behind.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'text/javascript', '.md': 'text/plain' };

// While a critic is judging a build, it is frozen as .check/frozen.html so the builder can keep working.
// PS_PAGE=index.html (or any other page) overrides that.
const PAGE = process.env.PS_PAGE ?? (fs.existsSync(path.join(ROOT, '.check/frozen.html')) ? '.check/frozen.html' : '');
if (PAGE) console.log('[page]', PAGE);
let srv = null, browser = null;
export async function bye(code = 0, why) {
  if (why) console.error('[teardown]', why);
  try { await browser?.close(); } catch {}
  try { srv?.close(); srv?.closeAllConnections?.(); } catch {}
  process.exit(code);          // close() alone does not evict a live keep-alive socket
}
process.on('SIGINT', () => bye(130, 'interrupted'));
process.on('SIGTERM', () => bye(143, 'terminated'));
process.on('uncaughtException', (e) => bye(1, e));
process.on('unhandledRejection', (e) => bye(1, e));

export function serve() {
  return new Promise((res) => {
    srv = http.createServer((q, r) => {
      const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end('not found'); }
      r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(p).pipe(r);
    }).listen(0, '127.0.0.1', () => res(`http://127.0.0.1:${srv.address().port}/`));
  });
}

// Headless Chrome on the discrete GPU. The renderer is queried, printed and asserted on every run:
// flags alone prove nothing, and a silent software fallback would make every screenshot suspect.
export async function launch({ headed = false } = {}) {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: !headed,
    args: ['--use-angle=d3d11', '--use-gl=angle', '--enable-gpu', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--force_high_performance_gpu',
      '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion'],
  });
  // keep the machine usable: below-normal priority for the whole browser tree
  try { os.setPriority(browser.process?.()?.pid ?? 0, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
  return browser;
}

export async function assertGpu(page) {
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  console.log('[gpu]', gpu);
  if (/swiftshader|llvmpipe|software|basic render|unknown/i.test(gpu) && !process.argv.includes('--allow-software')) await bye(1, `CPU rasteriser: ${gpu}`);
  return gpu;
}

// open the game and fail loudly on any page error, console error or failed shader
export async function openGame(url, { width = 1280, height = 720, dpr = 1, mobile = false, query = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url + PAGE + (query ? '?' + query : ''), { waitUntil: 'load' });
  await page.waitForFunction(() => window.__worldTaste, null, { timeout: 15000 }).catch(() => {});
  if (errors.length) await bye(1, 'page errors:\n  ' + errors.join('\n  '));
  page.errors = errors;
  return page;
}

export const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? def : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true;
};
