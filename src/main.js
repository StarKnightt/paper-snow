// Paper Snow. One file, no assets: every model, texture and sound is made in code when the page loads.
import { initGL } from './gl.js';
import { makeWorld, H, HILL, groundY } from './world.js';
import { makeActors } from './actors.js';
import { E, setDawn } from './env.js';
import { In, initInput, pollInput, endInput } from './input.js';
import { G, initGame, update, draw, skipTo } from './game.js';
import { initUI, updateUI } from './ui.js';
import * as S from './audio.js';
import { min, max } from './math.js';

const Q = new URLSearchParams(location.search);
const cv = document.getElementById('c');
// phones get a lighter shadow and track map; everything else is the same
const low = matchMedia('(pointer:coarse)').matches || Q.has('low');
const GL = initGL(cv, low);
if (Q.has('debug')) console.log('[gpu]', GL.gpu);
const W = makeWorld(GL);
makeActors(GL);
setDawn(0);
initGame(GL, W);
if (Q.get('hud') == '0') document.body.classList.add('nohud');
if (Q.has('thumb')) document.body.classList.add('thumb');

let cap = min(devicePixelRatio || 1, 2), slow = 0;
function resize() {
  const w = Math.round(innerWidth * cap), h = Math.round(innerHeight * cap);
  if (cv.width != w || cv.height != h) { cv.width = w; cv.height = h; }
}
addEventListener('resize', resize); resize();

const begin = () => { S.startAudio(); if (G.stage == 'title') G.stage = 'play'; };
initInput(cv, begin);
initUI(G, { mute: () => S.setMuted(!S.isMuted()), keep: () => { G.card = false; G.stage = 'free'; } });
addEventListener('keydown', (e) => { if (e.code == 'KeyM') S.setMuted(!S.isMuted()); });
document.addEventListener('visibilitychange', () => { S.pauseAudio(document.hidden); last = 0; });
// the title is a tap target too
document.addEventListener('pointerdown', () => { if (!In.any) { In.any = 1; begin(); } });
// phones only let sound start from the END of a touch, so knock again on release
for (const n of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(n, () => { if (In.any) S.startAudio(); });

let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const raw = last ? (ms - last) / 1000 : 0.016;
  last = ms;
  const dt = min(raw, 0.05) * G.ts;
  // if a device cannot hold the frame rate, give up resolution (never below 1x) rather than smoothness
  if (raw > 0.024 && raw < 0.2) { if (++slow > 50 && cap > 1) { cap = max(1, cap - 0.25); slow = 0; resize(); } } else slow = max(0, slow - 2);
  resize();
  pollInput();
  E.t = G.t;
  update(dt, cv.width / cv.height);
  draw();
  GL.render(E);
  updateUI(S.isMuted());
  endInput();
}
requestAnimationFrame(frame);

// ---- fixed cameras for repeatable checks and recordings (?cam=hero, ?hud=0, ?at=end)
const g = (x, z, up) => H(x, z) + up;
const CAMS = {
  hero: [[-6.2, g(-6.2, 5.6, 1.35), 5.6], [1.2, 1.55, -1.6]],
  wide: [[-2, g(-2, 22, 7), 22], [0, 1, -4]],
  ground: [[3.5, g(3.5, 6, 0.9), 6], [-3, 1.1, -8]],
  away: [[12, g(12, -3, 1.6), -3], [-8, 1, 6]],
  houses: [[-7.2, g(-7.2, -3.4, 1.5), -3.4], [-11, 1.6, -9]],
  pond: [[-1, g(-1, 15, 1.4), 15], [-9, 0.3, 9]],
  hill: [[8, g(8, 2, 1.6), 2], [HILL[0], 2.6, HILL[1]]],
  motion: [[0.5, g(0.5, 7.5, 0.8), 7.5], [2.6, 0.6, 9.6]],
  close: [[1.2, g(1.2, 8.4, 0.75), 8.4], [2.5, 0.55, 9.5]],
  thumb: [[-4.7, g(-4.7, 4.3, 0.92), 4.3], [4.6, 2.0, -5.0], 0.84],
};
window.__worldTaste = {
  ready: new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  cameras: ['hero', 'wide', 'ground', 'away', 'motion'],
  setCamera(n) { G.cam.fix = CAMS[n] || null; if (CAMS[n] && G.stage == 'title') G.stage = 'play'; },
  setTimeScale(s) { G.ts = s; },
  setDawn,
};
window.__ps = {
  G, In, skipTo, E, S, groundY,
  // cost of one whole frame (update + draw + GPU finish), in ms, averaged over n frames
  bench(n = 120) { const t = performance.now(); for (let i = 0; i < n; i++) { update(0.016, cv.width / cv.height); draw(); GL.render(E); GL.gl.finish(); } return (performance.now() - t) / n; },
};
if (Q.get('at')) skipTo(Q.get('at'));
else if (Q.get('hud') == '0' && !Q.has('title')) G.stage = 'play';
if (Q.get('dawn')) setDawn(+Q.get('dawn'));
if (CAMS[Q.get('cam')]) window.__worldTaste.setCamera(Q.get('cam'));
