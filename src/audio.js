// All sound is made here from oscillators and noise: wind, crunchy steps, the dog, and a music box
// whose arrangement fills in as the snowman is built.
let ac, out, wet, noiseBuf, windG, windF, slideG, meter, next = 0, step = 0, muted = false, endT = 0;
export const A = { level: 0, on: false };

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
// a waltz in F. One row per bar: three melody notes (0 = let it ring), then the bar's bass note and two chord tones
const SONG = [
  [69, 0, 72, 41, 60, 65], [74, 72, 69, 38, 62, 65], [67, 0, 69, 36, 60, 64], [65, 0, 0, 41, 60, 65],
  [69, 0, 72, 41, 60, 65], [77, 74, 72, 38, 62, 65], [69, 67, 69, 36, 60, 64], [67, 0, 0, 36, 55, 64],
  [69, 0, 72, 41, 60, 65], [74, 72, 69, 38, 62, 65], [67, 69, 72, 36, 60, 64], [74, 0, 0, 38, 62, 65],
  [77, 0, 74, 34, 62, 65], [72, 69, 67, 41, 60, 65], [69, 67, 0, 36, 58, 64], [65, 0, 0, 41, 60, 65],
];
const BEAT = 0.56;

export function startAudio() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  out = ac.createGain(); out.gain.value = muted ? 0 : 0.9;
  const comp = ac.createDynamicsCompressor();
  out.connect(comp).connect(ac.destination);
  meter = ac.createAnalyser(); meter.fftSize = 2048; comp.connect(meter);
  ac.onstatechange = () => { next = ac.currentTime + 0.25; };
  // a small room, built from decaying noise
  const len = ac.sampleRate * 2.2, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
  const rv = ac.createConvolver(); rv.buffer = ir;
  wet = ac.createGain(); wet.gain.value = 0.3; wet.connect(rv).connect(out);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // quiet wind: band-passed noise that swells and shifts slowly
  const ws = ac.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
  windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 320; windF.Q.value = 0.55;
  windG = ac.createGain(); windG.gain.value = 0.035;
  ws.connect(windF).connect(windG).connect(out); ws.start();
  for (const [f, depth, target] of [[0.071, 130, windF.frequency], [0.113, 0.02, windG.gain]]) {
    const l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = f; g.gain.value = depth; l.connect(g).connect(target); l.start();
  }
  // the hiss of sled runners: silent until you ride
  const ss = ac.createBufferSource(), sf = ac.createBiquadFilter(); ss.buffer = noiseBuf; ss.loop = true;
  sf.type = 'bandpass'; sf.frequency.value = 1500; sf.Q.value = 0.5;
  slideG = ac.createGain(); slideG.gain.value = 0;
  ss.connect(sf).connect(slideG).connect(out); ss.start();
  next = ac.currentTime + 0.4; step = 0;
  A.on = true;
}
export function setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 0.9, ac.currentTime, 0.05); }
export const isMuted = () => muted;
// loudest sample right now (0..1), for the play-test to prove sound is really coming out and not clipping
export function level() { if (!meter) return 0; const d = new Float32Array(2048); meter.getFloatTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m; }
export const audioState = () => (ac ? ac.state : 'none');
export function pauseAudio(p) { if (ac) { p ? ac.suspend() : ac.resume(); next = ac.currentTime + 0.3; } }

// one music-box tooth: a pure tone with a bright ping that dies quickly
function tine(note, t, vol, dur = 1.6) {
  const f = mtof(note) * (1 + (Math.random() - 0.5) * 0.003), g = ac.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  g.connect(out); g.connect(wet);
  for (const [mul, amp, d] of [[1, 1, dur], [2, 0.32, dur * 0.5], [5.4, 0.16, 0.18]]) {
    const o = ac.createOscillator(), og = ac.createGain();
    o.type = 'sine'; o.frequency.value = f * mul;
    og.gain.setValueAtTime(amp, t); og.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(og).connect(g); o.start(t); o.stop(t + d + 0.05);
  }
}
export function chime(note, vol = 0.16, delay = 0) { if (ac) tine(note, ac.currentTime + delay, vol, 2.2); }

// called every frame: keeps a quarter second of music scheduled ahead
export function tickMusic() {
  if (!ac || ac.state != 'running') return;
  const L = A.level;
  while (next < ac.currentTime + 0.25) {
    const bar = SONG[(step / 3 | 0) % 16], b = step % 3, t = next + (Math.random() - 0.5) * 0.012;
    const n = bar[b];
    // level 0: only the first note of each bar, far away. 1: the whole tune. 2: bass. 3: chords. 4 (ending): an octave of sparkle
    if (n && (L > 0 || b == 0)) tine(n, t, L ? 0.13 : 0.07);
    if (L > 1 && b == 0) tine(bar[3] + 12, t, 0.11, 2.4);
    if (L > 2 && b) tine(bar[3 + b], t + 0.01, 0.055, 1.2);
    if (L > 3 && n) tine(n + 12, t + BEAT * 0.5, 0.045, 1.4);
    // the ending slows to a stop on the last bar, then starts again gently
    const slow = L > 3 && endT && (step / 3 | 0) % 16 > 13 ? 1.18 : 1;
    next += BEAT * slow;
    step++;
  }
}
export function setLevel(l) { A.level = l; if (l > 3) endT = 1; }

function burst(freq, q, vol, dur, type = 'bandpass', t = ac.currentTime, f2 = 0) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loopStart = Math.random(); s.loop = true;
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
// a footstep in snow: a soft press followed by a short squeaky crunch. On ice it is a light tap, on floorboards a knock
export function stepSound(ice, vol = 1) {
  if (!ac) return;
  const t = ac.currentTime, v = vol * (0.8 + Math.random() * 0.4);
  if (ice == 2) { burst(170 + Math.random() * 50, 1.5, 0.2 * v, 0.07, 'lowpass', t); burst(1100, 2, 0.03 * v, 0.03, 'bandpass', t); return; }
  if (ice) { burst(2600 + Math.random() * 800, 2.5, 0.05 * v, 0.05, 'bandpass', t); return; }
  burst(520 + Math.random() * 160, 0.7, 0.13 * v, 0.11, 'lowpass', t);
  for (let i = 0; i < 3; i++) burst(1500 + Math.random() * 1400, 3.5, 0.045 * v, 0.035, 'bandpass', t + 0.02 + i * 0.022 + Math.random() * 0.008);
}
export function rollSound(vol) { if (ac) burst(260 + Math.random() * 180, 0.8, 0.07 * vol, 0.12, 'lowpass'); }
export function throwSound() { if (ac) burst(500, 1.2, 0.07, 0.2, 'bandpass', ac.currentTime, 2200); }
export function puffSound(vol = 1) { if (ac) { burst(1400, 0.6, 0.16 * vol, 0.2, 'lowpass', ac.currentTime, 300); burst(5200, 1.5, 0.04 * vol, 0.12); } }
export function slide(v) { if (slideG) slideG.gain.setTargetAtTime(Math.min(0.11, v * 0.014), ac.currentTime, 0.08); }
export function indoors(on) { if (windG) windG.gain.setTargetAtTime(on ? 0.006 : 0.035, ac.currentTime, 0.3); }
export function crackle() { if (ac) burst(2200 + Math.random() * 2600, 3, 0.035 + Math.random() * 0.03, 0.03, 'bandpass'); }
export function creak() {
  if (!ac) return;
  const t = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(215, t + 0.28);
  f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 4;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.05); g.gain.linearRampToValueAtTime(0, t + 0.32);
  o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 0.35);
}
export function thump() {
  if (!ac) return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.16);
  g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.32);
  burst(400, 0.7, 0.12, 0.16, 'lowpass', t);
}
// a small dog's yip
export function yip(delay = 0, pitch = 1) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(430 * pitch, t); o.frequency.exponentialRampToValueAtTime(820 * pitch, t + 0.04); o.frequency.exponentialRampToValueAtTime(520 * pitch, t + 0.13);
  f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.6;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  o.connect(f).connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + 0.17);
}
