// Input as intents, so the game never cares whether it came from keys, a mouse or thumbs.
//   In.mx, In.my   walk (-1..1, my = forward)        In.lx, In.ly   look movement since last frame
//   In.taps        screen points tapped (phones)      In.act         "pack / let go / ride" was pressed
//   In.aim         aiming a throw right now           In.fire        throw along the aimed line
//   In.click       throw at the crosshair             In.cx, In.cy   where the pointer is (-1..1), 0,0 when locked
import { hypot, clamp } from './math.js';

export const In = {
  mx: 0, my: 0, lx: 0, ly: 0, taps: [], act: 0, zoom: 0, touch: matchMedia('(pointer:coarse)').matches, any: 0, joy: null,
  locked: false, aim: false, fire: 0, click: 0, cx: 0, cy: 0, ax: 0, ay: 0, thumb: false, lockT: 0,
};
const keys = {};
const ptr = new Map();   // active pointers
let joyId = null;

// phones: the throw button. hold to aim, drag to move the landing spot, let go to throw
export function aimButton(el) {
  let id = null, px = 0, py = 0;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; px = e.clientX; py = e.clientY; try { el.setPointerCapture(id); } catch {} In.aim = In.thumb = true; });
  el.addEventListener('pointermove', (e) => { if (e.pointerId == id) { In.ax += e.clientX - px; In.ay += e.clientY - py; px = e.clientX; py = e.clientY; } });
  const end = (e) => { if (e.pointerId != id) return; id = null; if (In.aim && e.type == 'pointerup') In.fire = 1; In.aim = false; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

export function initInput(el, onFirst) {
  const first = () => { if (!In.any) { In.any = 1; onFirst(); } };
  const lock = () => { if (!In.touch && el.requestPointerLock && !In.locked) { try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch {} } };
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey) return;
    if (!In.any) { first(); return; }      // the first key only starts the game
    keys[e.code] = 1;
    if (e.code == 'KeyE' || e.code == 'Space' || e.code == 'KeyF') { In.act = 1; e.preventDefault(); }
    if (e.code == 'Escape' && document.pointerLockElement) document.exitPointerLock();
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys[e.code] = 0; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; ptr.clear(); joyId = null; In.joy = null; In.aim = false; });
  document.addEventListener('pointerlockchange', () => { In.locked = document.pointerLockElement == el; In.lockT = performance.now(); if (!In.locked) In.aim = false; });
  // with the mouse locked, every movement turns the camera
  document.addEventListener('mousemove', (e) => {
    if (In.locked) { In.lx += e.movementX * 0.5; In.ly += e.movementY * 0.5; }
    else { In.cx = (e.clientX / innerWidth) * 2 - 1; In.cy = 1 - (e.clientY / innerHeight) * 2; }
  });

  el.addEventListener('pointerdown', (e) => {
    const t = e.pointerType == 'touch';
    if (t) In.touch = true;
    const was = In.any; first();
    if (!was) { if (!t) lock(); return; }                    // the first press only starts the game (and takes the mouse)
    e.preventDefault();
    if (!t && e.button == 2) { In.aim = true; In.thumb = false; return; }      // hold right-click to aim
    if (!t && e.button == 0 && In.aim) { In.aim = false; In.fire = 1; return; }  // left-click while aiming throws
    if (!t && In.locked) { if (e.button == 0) In.click = 1; return; }
    try { el.setPointerCapture(e.pointerId); } catch {}
    const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0, joy: false, mouse: !t };
    // left side of the screen is the walking thumb
    if (t && joyId === null && e.clientX < innerWidth * 0.45) { p.joy = true; joyId = e.pointerId; In.joy = { x: p.sx, y: p.sy, dx: 0, dy: 0 }; }
    ptr.set(e.pointerId, p);
  });
  el.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; p.moved += hypot(dx, dy);
    if (p.joy) {
      const R = 56, jx = p.x - p.sx, jy = p.y - p.sy, l = hypot(jx, jy), k = l > R ? R / l : 1;
      In.joy.dx = jx * k; In.joy.dy = jy * k;
    } else if (p.moved > 7) { In.lx += dx; In.ly += dy; }       // drag to look: the fallback when the mouse is not locked
  });
  const up = (e) => {
    if (e.pointerType != 'touch' && e.button == 2) { if (In.aim) { In.aim = false; In.fire = 1; } return; }
    const p = ptr.get(e.pointerId);
    if (!p) return;
    ptr.delete(e.pointerId);
    if (p.joy) { joyId = null; In.joy = null; return; }
    if (e.type != 'pointerup' || p.moved >= 12 || performance.now() - p.t > 450) return;
    // a short press that barely moved: on a phone it throws at that spot, with a mouse it takes the pointer
    if (p.mouse) lock(); else In.taps.push([(p.x / innerWidth) * 2 - 1, 1 - (p.y / innerHeight) * 2]);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { In.zoom += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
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
  if (In.locked) In.cx = In.cy = 0;
}
export function endInput() { In.lx = In.ly = In.ax = In.ay = 0; In.taps.length = 0; In.act = In.fire = In.click = 0; In.zoom = 0; }
