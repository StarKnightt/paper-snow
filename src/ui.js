// Everything drawn over the scene is cut paper too: the title, the progress tags, hints, touch controls, the end card.
import { rng } from './math.js';
import { In, aimButton } from './input.js';

const $ = (s) => document.querySelector(s);
const R = rng(5);
// chunky hand-cut capitals on a 7-unit-tall grid: outline first, then any hole
const GLYPH = {
  P: [[0, 0, 3.4, 0, 4.6, 1, 4.6, 3.2, 3.4, 4.2, 1.6, 4.2, 1.6, 7, 0, 7], [1.6, 1.4, 3, 1.4, 3, 2.8, 1.6, 2.8]],
  A: [[1.6, 0, 3.4, 0, 5, 7, 3.4, 7, 3.05, 5.5, 1.95, 5.5, 1.6, 7, 0, 7], [2.5, 2, 2.85, 4.2, 2.15, 4.2]],
  E: [[0, 0, 4.4, 0, 4.4, 1.4, 1.6, 1.4, 1.6, 2.8, 3.8, 2.8, 3.8, 4.1, 1.6, 4.1, 1.6, 5.6, 4.4, 5.6, 4.4, 7, 0, 7]],
  R: [[0, 0, 3.4, 0, 4.6, 1, 4.6, 3.1, 3.7, 4, 4.9, 7, 3.2, 7, 2.2, 4.2, 1.6, 4.2, 1.6, 7, 0, 7], [1.6, 1.4, 3, 1.4, 3, 2.8, 1.6, 2.8]],
  S: [[0.9, 0, 4.4, 0, 4.4, 1.4, 1.6, 1.4, 1.6, 2.8, 3.6, 2.8, 4.6, 3.7, 4.6, 6.1, 3.7, 7, 0.2, 7, 0.2, 5.6, 3, 5.6, 3, 4.2, 1, 4.2, 0, 3.3, 0, 0.9]],
  N: [[0, 0, 1.5, 0, 3.3, 4.2, 3.3, 0, 4.8, 0, 4.8, 7, 3.3, 7, 1.5, 2.8, 1.5, 7, 0, 7]],
  O: [[1, 0, 3.8, 0, 4.8, 1, 4.8, 6, 3.8, 7, 1, 7, 0, 6, 0, 1], [1.6, 1.5, 3.2, 1.5, 3.2, 5.5, 1.6, 5.5]],
  W: [[0, 0, 1.5, 0, 2, 4.3, 2.8, 1.6, 3.9, 1.6, 4.7, 4.3, 5.2, 0, 6.7, 0, 5.6, 7, 4.1, 7, 3.35, 4.4, 2.6, 7, 1.1, 7]],
};
// one word as an inline SVG of cut letters, each a little crooked, each with a second sheet behind it
function word(w) {
  let x = 1, out = '';
  for (const ch of w) {
    const g = GLYPH[ch], wd = Math.max(...g[0].filter((_, i) => !(i & 1)));
    const d = g.map((p) => 'M' + p.map((v) => (v + (R() - 0.5) * 0.14).toFixed(2)).join(' ') + 'Z').join('');
    const t = `translate(${x.toFixed(2)} ${(1 + (R() - 0.5) * 0.5).toFixed(2)}) rotate(${((R() - 0.5) * 7).toFixed(1)} ${wd / 2} 3.5)`;
    out += `<g transform="${t}"><path d="${d}" fill="#4f5d95" transform="translate(.24 .34)"/><path d="${d}" fill="#fbf8f1" filter="url(#pf)"/></g>`;
    x += wd + 0.75;
  }
  return `<svg class="wm" viewBox="0 0 ${x + 0.4} 9.2" fill-rule="evenodd" aria-hidden="true">${out}</svg>`;
}
const ICON = {
  ball: '<circle cx="12" cy="12" r="7.5"/>',
  carrot: '<path d="M4 20 16 7l3 3z"/><path d="M16 7l1-4 1.5 3.2L22 5l-3 5z" class="lf"/>',
  stick: '<path d="M5 21 14 5l1.6.9-3.2 5.8 5.6-1.5.5 1.7-7.4 2.1L6.6 22z"/>',
  hat: '<path d="M7 5h10v11H7zM3 16h18v3H3z"/>',
};
const TAGS = ['ball', 'ball', 'ball', 'carrot', 'stick', 'stick', 'hat'];
// an uneven, hand-cut outline for a card
const cut = (n = 7, j = 2.2) => {
  const p = [];
  for (let i = 0; i <= n; i++) p.push(`${(i / n) * 100}% ${R() * j}%`);
  for (let i = 0; i <= n; i++) p.push(`${100 - R() * j * 0.5}% ${(i / n) * 100}%`);
  for (let i = n; i >= 0; i--) p.push(`${(i / n) * 100}% ${100 - R() * j}%`);
  for (let i = n; i >= 0; i--) p.push(`${R() * j * 0.5}% ${(i / n) * 100}%`);
  return `polygon(${p.join(',')})`;
};

let last = '', G, cb, keepCls = '', fadeA = 0;
export function initUI(game, on) {
  G = game; cb = on;
  const ui = document.createElement('div');
  ui.id = 'ui';
  ui.innerHTML = `<svg width="0" height="0" style="position:absolute"><filter id="pf" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9 .25" numOctaves="2" seed="4" result="n"/><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -.9 .62" result="a"/><feComposite in="SourceGraphic" in2="a" operator="in" result="t"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="t"/></feMerge></filter></svg>
<div id="title"><div class="lock">${word('PAPER')}${word('SNOW')}</div><p class="sub">the morning after the first snow</p><p class="go"><span></span></p></div>
<div id="bar"><div class="cut">${TAGS.map((t) => `<i><svg viewBox="0 0 24 24" class="${t}">${ICON[t]}</svg></i>`).join('')}</div></div>
<div id="hint"><div class="cut"></div></div>
<button id="snd" aria-label="sound"><svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path class="w" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke-width="1.8" stroke-linecap="round"/></svg></button>
<button id="act" aria-label="pack a snowball"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg><b>pack</b></button>
<button id="thr" aria-label="hold to aim, let go to throw"><svg viewBox="0 0 24 24"><circle cx="17" cy="7" r="4.5"/><path d="M3 20c3-7 6-9 10-10" fill="none" stroke-width="2" stroke-dasharray="1 3.2" stroke-linecap="round"/></svg><b>throw</b></button>
<div id="xh"></div>
<div id="lock"><div class="cut">click to lock mouse, Esc to release</div></div>
<div id="fade"></div>
<div id="joy"><i></i></div>
<div id="card"><div class="cut"><div class="lock sm">${word('PAPER')}${word('SNOW')}</div><p class="gm">good morning.</p><p>the whole town is awake.</p><div class="row"><button id="keep">keep playing</button><button id="again">start over</button></div></div></div>`;
  document.body.appendChild(ui);
  for (const c of ui.querySelectorAll('.cut')) c.style.clipPath = cut();
  keepCls = ['nohud', 'thumb'].filter((c) => document.body.classList.contains(c)).map((c) => ' ' + c).join('');
  $('#snd').onclick = (e) => { e.stopPropagation(); cb.mute(); };
  $('#keep').onclick = () => cb.keep();
  $('#again').onclick = () => location.reload();
  // the pack button is a thumb target; act on press, not on release
  $('#act').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); In.act = 1; });
  aimButton($('#thr'));
  for (const b of ui.querySelectorAll('button')) b.addEventListener('pointerdown', (e) => e.stopPropagation());
}

export function updateUI(muted) {
  const body = document.body, items = G.items.map((it) => it.st > 0 ? (it.st == 3 ? 2 : 1) : 0);
  if (G.fadeA != fadeA) $('#fade').style.opacity = fadeA = G.fadeA;
  // the mouse hint shows until the mouse is locked, and for a few seconds after so the Esc half is read too
  const play = G.stage == 'play' || G.stage == 'free', lh = !In.touch && play && (!In.locked || performance.now() - In.lockT < 4500);
  const sig = [G.stage, G.placed, items, G.hint, G.card, In.touch, muted, G.ball ? G.ball.ready : 0, G.ball ? G.ball.grab : 0, In.locked, lh, G.in, G.sled.on, G.near, In.aim].join('|');
  if (In.joy) { const j = $('#joy'); j.style.cssText = `display:block;left:${In.joy.x}px;top:${In.joy.y}px`; j.firstChild.style.transform = `translate(${In.joy.dx}px,${In.joy.dy}px)`; } else if ($('#joy').style.display) $('#joy').style.display = '';
  if (sig == last) return;
  last = sig;
  // the end card has buttons to click, so give the mouse back
  if (G.card && document.pointerLockElement) document.exitPointerLock();
  body.className = `${G.stage}${In.touch ? ' touch' : ''}${G.card ? ' card' : ''}${muted ? ' muted' : ''}${In.locked ? ' locked' : ''}${lh ? ' lh' : ''}${G.in ? ' in' : ''}${G.sled.on ? ' sled' : ''}${In.aim ? ' aim' : ''}${keepCls}`;
  $('.go span').textContent = In.touch ? 'tap to play' : 'click to play';
  const tags = document.querySelectorAll('#bar i');
  tags.forEach((t, i) => { t.className = i < 3 ? (i < G.placed ? 'done' : i == G.placed && G.ball && G.ball.ready ? 'have' : '') : ['', 'have', 'done'][items[i - 3]]; });
  const h = $('#hint');
  if (G.hint) { h.firstChild.textContent = G.hint; h.className = 'on'; } else h.className = '';
  $('#act').disabled = G.placed > 2 && !G.near && !G.sled.on;
  $('#act b').textContent = G.sled.on ? 'hop off' : G.near ? 'ride' : G.ball && G.ball.grab ? 'let go' : 'pack';
}
