// Input as intents, so the game never cares whether it came from keys, a mouse or thumbs.
//   In.mx, In.my   walk (-1..1, my = forward)       In.lx, In.ly   look drag since last frame
//   In.taps        screen points tapped/clicked      In.act         "pack a snowball" was pressed
import { hypot, clamp } from './math.js';

export const In = { mx: 0, my: 0, lx: 0, ly: 0, taps: [], act: 0, zoom: 0, touch: matchMedia('(pointer:coarse)').matches, any: 0, joy: null };
const keys = {};
const ptr = new Map();   // active pointers
let joyId = null;

export function initInput(el, onFirst) {
  const first = () => { if (!In.any) { In.any = 1; onFirst(); } };
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey) return;
    if (!In.any) { first(); return; }      // the first key only starts the game
    keys[e.code] = 1;
    if (e.code == 'KeyE' || e.code == 'Space' || e.code == 'KeyF') { In.act = 1; e.preventDefault(); }
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys[e.code] = 0; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; ptr.clear(); joyId = null; In.joy = null; });

  el.addEventListener('pointerdown', (e) => {
    const t = e.pointerType == 'touch';
    if (t) In.touch = true;
    const was = In.any; first();
    if (!was) return;                       // the first touch only starts the game
    try { el.setPointerCapture(e.pointerId); } catch {}
    const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0, joy: false };
    // left side of the screen is the walking thumb
    if (t && joyId === null && e.clientX < innerWidth * 0.45) { p.joy = true; joyId = e.pointerId; In.joy = { x: p.sx, y: p.sy, dx: 0, dy: 0 }; }
    ptr.set(e.pointerId, p);
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; p.moved += hypot(dx, dy);
    if (p.joy) {
      const R = 56, jx = p.x - p.sx, jy = p.y - p.sy, l = hypot(jx, jy), k = l > R ? R / l : 1;
      In.joy.dx = jx * k; In.joy.dy = jy * k;
    } else if (p.moved > 7) { In.lx += dx; In.ly += dy; }
  });
  const up = (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    ptr.delete(e.pointerId);
    if (p.joy) { joyId = null; In.joy = null; return; }
    // a short press that barely moved is a throw at that spot
    if (e.type == 'pointerup' && p.moved < 12 && performance.now() - p.t < 450) In.taps.push([(p.x / innerWidth) * 2 - 1, 1 - (p.y / innerHeight) * 2]);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { In.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  // stop the page itself from scrolling, zooming or selecting on phones
  for (const n of ['touchstart', 'touchmove', 'gesturestart']) document.addEventListener(n, (e) => { if (e.target == el || e.target == document.body) e.preventDefault(); }, { passive: false });
}

// call once per frame before reading In
export function pollInput() {
  let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let y = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  if (In.joy) {
    // small dead zone, then full speed a little before the rim so walking is easy to hold
    const jx = In.joy.dx / 56, jy = -In.joy.dy / 56, l = hypot(jx, jy);
    if (l > 0.12) { const k = clamp((l - 0.12) / 0.7) / l; x = jx * k; y = jy * k; }
  }
  const l = hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  In.mx = x; In.my = y;
}
export function endInput() { In.lx = In.ly = 0; In.taps.length = 0; In.act = 0; In.zoom = 0; }
