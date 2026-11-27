#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 vW, vL, vN;
in vec4 vC, vS;
in vec2 vA;
in float vT;
uniform sampler2DShadow uSh;
uniform sampler2D uTr;
uniform vec3 uSun, uSunC, uSkyC, uGndC, uFogC, uCam, uSkyA, uSkyB, uSunG, uDisc;
uniform vec4 uPL[6];
uniform vec3 uPC[6];
uniform vec4 uP;      // glow, snow amount, snow 1/height, rim
uniform vec4 uQ;      // fog density, exposure, shadow texel, time
uniform float uTs;    // track map texel
uniform int uMode;    // 0 paper, 1 snow ground, 2 sky backdrop, 3 cut-out flake, 4 frozen pond
out vec4 o;

float h1(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float ns(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y);
}
// paper: long thin fibres lying in two directions, plus pulp grain
float fib(vec2 p) {
  vec2 a = vec2(p.x * .8 + p.y * .6, p.y * .8 - p.x * .6);
  vec2 b = vec2(p.x * .5 - p.y * .866, p.x * .866 + p.y * .5);
  return ns(a * vec2(6., 40.)) * .38 + ns(b * vec2(44., 7.)) * .34 + ns(p * 70.) * .28;
}
vec3 sky(vec3 d) {
  vec3 c = mix(uSkyB, uSkyA, smoothstep(-.03, .42, d.y));
  float s = max(dot(d, uDisc), 0.);
  float az = max(dot(normalize(d.xz), normalize(uDisc.xz)), 0.);
  c += uSunG * (exp(-max(d.y, 0.) * 8.) * (.2 + .8 * az * az * az) * .7 + pow(s, 6.) * .4);
  // the sun is two cut discs, a pale one behind a bright one
  c = mix(c, c + uSunG * .5, smoothstep(.99785, .99805, s));
  return mix(c, uSunG * vec3(1.9, 1.75, 1.3) + .25, smoothstep(.99905, .9992, s));
}
// folded-and-snipped paper snowflake, p in -1..1
float flake(vec2 p, float k) {
  float r = length(p), a = abs(mod(atan(p.y, p.x), 1.0472) - .5236);
  vec2 q = r * vec2(cos(a), sin(a));
  vec2 e = vec2(q.x * .866 + q.y * .5, q.y * .866 - q.x * .5);   // along the fold between two arms
  float d = r - .96;
  d = max(d, .56 + k * .16 + abs(e.y) * 2.2 - e.x);              // V notches from the rim
  d = max(d, .17 - abs(q.x - .52 - k * .1) * .9 - abs(q.y) * 2.4); // diamond holes on each arm
  d = max(d, .075 - length(e - vec2(.3, 0.)));                    // round holes near the middle
  return max(d, .06 - abs(q.y) - abs(q.x - .92) * .5);            // nick the arm tips
}
void main() {
  vec3 V = normalize(uCam - vW);
  float dist = length(uCam - vW);
  if (uMode == 2) {
    vec3 d = -V;
    vec3 c = sky(d);
    c *= 1. + (fib(vec2(atan(d.x, d.z) * 1.6, d.y * 3.)) - .5) * .07;
    c = c * uQ.y;
    o = vec4(pow(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), vec3(.4545)), 1.);
    return;
  }
  float alpha = 1.;
  if (uMode == 3) {
    float d = flake(vA, vT), w = fwidth(d) * .7 + .001;
    alpha = 1. - smoothstep(-w, w, d);
    if (alpha < .04) discard;
  }
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
  vec3 a = abs(N);
  vec2 p = a.y > a.x && a.y > a.z ? vL.xz : (a.x > a.z ? vL.zy : vL.xy);
  vec3 al = pow(vC.rgb, vec3(2.2)) * mix(vec3(1.), mix(vec3(.3, .38, .6), vec3(1.), min(uP.x, 1.)), vC.a);

  // fibres fade out once they would be thinner than a pixel
  float px = fwidth(p.x) + fwidth(p.y);
  float near = smoothstep(.07, .008, px);
  float f = fib(p);
  float mot = ns(p * 2.3) - .5;
  float kraft = uMode == 3 ? 0. : step(.5, vA.y) * step(vA.y, 1.5);
  al *= 1. + (f - .5) * (.42 + kraft * .3) * near + mot * .07;
  // the fibres also stand a little proud of the sheet, so raking light picks them out
  vec3 dpx = dFdx(vW), dpy = dFdy(vW), r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  N = normalize(N - (r1 * dFdx(f) + r2 * dFdy(f)) * sign(det) / max(abs(det), 1e-9) * .0035 * near);
  al *= 1. - kraft * step(.9, ns(p * 60.)) * .3 * near;

  // hand-cut edge: the pale core of the sheet shows, on a slightly wobbly line
  float e = uMode == 3 ? 9. : vA.x + (ns(p * 26.) - .5) * .012;
  al = mix(mix(al, vec3(.9, .88, .84), .5), al, smoothstep(.004, .02, e));

  // snow that has stuck to boots, scarf and paws
  if (uP.y > 0.) {
    float k = ns(vL.xy * 21. + vL.z * 13.) * .7 + clamp(-vL.y * uP.z, 0., 1.) * .75;
    al = mix(al, vec3(.86, .9, .97), smoothstep(1.32, 1.4, k + uP.y * 1.05));
  }

  float tr = 0.;
  if (uMode == 1 || uMode == 4) {
    // pressed tracks: footprints and snowball trails, embossed from the track map
    vec2 tu = vW.xz * (1. / 64.) + .5;
    float ts = uTs;
    tr = texture(uTr, tu).r;
    float tx = texture(uTr, tu + vec2(ts, 0.)).r - texture(uTr, tu - vec2(ts, 0.)).r;
    float tz = texture(uTr, tu + vec2(0., ts)).r - texture(uTr, tu - vec2(0., ts)).r;
    if (uMode == 1) {
      N = normalize(N + vec3(tx, 0., tz) * (.00032 / uTs));
      al *= mix(vec3(1.), vec3(.8, .87, .99), tr);
      // drifts are stacked cut sheets: each sheet's edge is pale and throws a soft shadow on the one below
      float hh = vW.y * 5.5 + ns(vW.xz * .3) * 1.6 + ns(vW.xz * 1.7) * .25;
      float g = fwidth(hh) / (px + 1e-5);
      float fr = fract(hh);
      float lo = (1. - fr) / (g + 1e-4), hi = fr / (g + 1e-4);
      float on = smoothstep(.04, .16, g) * (1. - tr);
      al *= 1. - on * smoothstep(.26, 0., lo) * vec3(.26, .22, .14);
      al = mix(al, vec3(.97), on * smoothstep(.035, 0., hi) * .5);
    }
  }

  // light: one low sun, soft wrap, a little glow through the sheet, sky fill
  float nl = dot(N, uSun);
  float sh = 1.;
  vec3 s = vS.xyz * .5 + .5;
  if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1. && s.z < 1.) {
    float t = uQ.z;
    s.z -= .0012;
    sh = (texture(uSh, s) * 2. + texture(uSh, s + vec3(t, t, 0.) * 1.4) + texture(uSh, s + vec3(-t, t, 0.) * 1.4)
      + texture(uSh, s + vec3(t, -t, 0.) * 1.4) + texture(uSh, s + vec3(-t, -t, 0.) * 1.4)) / 6.;
    sh = mix(sh, 1., smoothstep(.4, .5, max(abs(s.x - .5), abs(s.y - .5))));
  }
  float di = clamp(nl * .78 + .22, 0., 1.);
  vec3 L = uSunC * (di * sh + clamp(-nl, 0., 1.) * .16 * sh) + mix(uGndC, uSkyC, N.y * .5 + .5);
  for (int i = 0; i < 6; i++) {
    vec3 dl = uPL[i].xyz - vW;
    float q = dot(dl, dl), at = uPL[i].w / (1. + q * .3);
    L += uPC[i] * at * at * (.35 + .65 * max(dot(N, dl * inversesqrt(q)), 0.));
  }
  vec3 c = al * L + al * vC.a * uP.x * 2.6;

  float fre = pow(1. - max(dot(N, V), 0.), 3.);
  if (uMode == 4) {
    // the pond is a sheet of glossy vellum: sky in it at grazing angles, skate scratches, scuffs where you slid
    vec3 R = reflect(-V, normalize(N + vec3(ns(p * 3.) - .5, 0., ns(p * 3. + 9.) - .5) * .05));
    float scr = smoothstep(.47, .5, ns(p * vec2(1.2, 14.) + ns(p * .7) * 6.)) * smoothstep(.53, .5, ns(p * vec2(1.2, 14.) + ns(p * .7) * 6.));
    c = mix(c * vec3(.62, .78, 1.), sky(R), .12 + fre * .62) + uSunC * pow(max(dot(R, uSun), 0.), 90.) * 1.5 * sh;
    c = mix(c, vec3(.92, .96, 1.) * L * .62, scr * .6 + tr * .5);
  }
  c += uSunC * fre * uP.w * (.35 + .65 * max(dot(-V, uSun), 0.));

  float fg = 1. - exp(-dist * dist * uQ.x * uQ.x);
  c = mix(c, uFogC, fg) * uQ.y;
  o = vec4(pow(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), vec3(.4545)), alpha);
}
