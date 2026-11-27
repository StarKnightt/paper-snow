// A tiny static server for trying the built game locally:  pnpm serve  ->  http://localhost:8080
// It serves this folder only, stops on Ctrl+C, and is never left running by the other tools.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.md': 'text/plain; charset=utf-8' };
const srv = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end('not found'); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(r);
}).listen(+process.env.PORT || 8080, () => console.log(`Paper Snow: http://localhost:${srv.address().port}  (Ctrl+C to stop)`));
const bye = (code) => { srv.close(); srv.closeAllConnections?.(); process.exit(code); };
process.on('SIGINT', () => bye(130));
process.on('SIGTERM', () => bye(143));
process.on('uncaughtException', (e) => { console.error(e); bye(1); });
process.on('unhandledRejection', (e) => { console.error(e); bye(1); });
