// Bundles src/ into ONE self-contained index.html. That file is the whole game.
import { build } from 'esbuild';
import fs from 'node:fs';
import zlib from 'node:zlib';

// Shaders are minified at build time: comments and spare whitespace go, preprocessor lines keep their newline.
const glsl = {
  name: 'glsl',
  setup(b) {
    b.onLoad({ filter: /\.glsl$/ }, (a) => {
      const src = fs.readFileSync(a.path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      const out = [];
      for (let line of src.split('\n')) {
        line = line.trim();
        if (!line) continue;
        if (line[0] === '#') { out.push('\n' + line + '\n'); continue; }
        out.push(line.replace(/\s+/g, ' ').replace(/\s*([{}()\[\],;=+\-*/<>?:!&|])\s*/g, '$1'));
      }
      return { contents: out.join('').replace(/\n+/g, '\n').trim(), loader: 'text' };
    });
  },
};

const dev = process.argv.includes('--dev');
const res = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: !dev,
  format: 'iife',
  target: 'es2020',
  write: false,
  plugins: [glsl],
  legalComments: 'none',
});
const js = res.outputFiles[0].text.trim();
let html = fs.readFileSync('src/shell.html', 'utf8');
if (!dev) html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/\n\s+/g, '\n').replace(/\n+/g, '\n');
html = html.replace('/*JS*/', () => js);
fs.writeFileSync('index.html', html);

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
const raw = Buffer.byteLength(html);
console.log(`index.html  ${kb(raw)} raw · ${kb(zlib.gzipSync(html, { level: 9 }).length)} gzip · ${kb(zlib.brotliCompressSync(html).length)} brotli`);
