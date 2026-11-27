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
// paper: short fibres lying every which way (three families at 60 degrees), sparse, like handmade stock
float fib(vec2 p) {
  // bend the sheet's coordinates so no two fibres are parallel or straight
  p += (vec2(ns(p * 5.), ns(p * 5. + 31.)) - .5) * .32;
  vec2 b = vec2(p.x * .5 - p.y * .866, p.x * .866 + p.y * .5), c = vec2(p.x * .5 + p.y * .866, p.y * .5 - p.x * .866);
  return smoothstep(.66, .88, ns(p * vec2(13., 58.))) + smoothstep(.66, .88, ns(b * vec2(13., 58.) + 17.)) + smoothstep(.66, .88, ns(c * vec2(13., 58.) + 41.));
}
vec3 sky(vec3 d) {
  vec3 c = mix(uSkyB, uSkyA, smoothstep(-.03, .4, d.y));
  float s = max(dot(d, uDisc), 0.);
  float az = max(dot(normalize(d.xz), normalize(uDisc.xz)), 0.);
  // warm band along the horizon, strongest towards the sun
  c += uSunG * (exp(-max(d.y, 0.) * 7.) * (.16 + .84 * az * az * az) + pow(s, 8.) * .3);
  // the sun is two cut discs of card, a pale one behind a bright one
  c = mix(c, c + uSunG * .7, smoothstep(.99715, .9973, s));
  return mix(c, uSunG * vec3(2.6, 2.9, 2.2) + .25, smoothstep(.9987, .9988, s));
}
// a six-armed paper snowflake: spokes with two barbs each round a little ring, p in -1..1
float flake(vec2 p, float k) {
  float r = length(p), a = abs(mod(atan(p.y, p.x), 1.0472) - .5236);
  vec2 q = r * vec2(cos(a), sin(a)), b = vec2(.5, .866);
  float d = max(q.y - .075, q.x - .97);
  vec2 w = q - vec2(.36 + k * .1, 0.);
  d = min(d, length(w - b * clamp(dot(w, b), 0., .3)) - .055);
  w = q - vec2(.66, 0.);
  d = min(d, length(w - b * clamp(dot(w, b), 0., .19 - k * .06)) - .05);
  return min(d, max(r - .27 - k * .07, .13 - r));
}
void main() {
  vec3 V = normalize(uCam - vW);
  float dist = length(uCam - vW);
  if (uMode == 2) {
    vec3 d = -V;
    vec3 c = sky(d);
    vec2 sp = vec2(atan(d.x, d.z) * 2.2, d.y * 4.);
    c *= 1. + (fib(sp * .35) - .3) * .035 + (ns(sp * 2.) - .5) * .05;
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
  vec3 al = pow(vC.rgb, vec3(2.2));
  // panes of a window nobody has lit yet are dusky blue
  if (vC.a > 0.) al = mix(vec3(.07, .1, .2), al, min(uP.x, 1.));

  // fibres and pulp grain fade out once they would be thinner than a pixel
  float px = fwidth(p.x) + fwidth(p.y);
  float near = smoothstep(.07, .008, px), flat_ = uMode == 3 ? 0. : 1.;
  float kraft = flat_ * step(.5, vA.y) * step(vA.y, 1.5);
  float f = fib(p);
  al *= 1. + ((f - .2) * (.085 + kraft * .1) + (ns(p * 150.) - .5) * .08) * near * flat_ + (ns(p * 2.3) - .5) * .07;
  al *= 1. - smoothstep(.8 - kraft * .06, .88, ns(p * 95. + 7.)) * .13 * near * flat_;
  // the fibres stand a little proud of the sheet, so raking light picks them out
  vec3 dpx = dFdx(vW), dpy = dFdy(vW), r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  N = normalize(N - (r1 * dFdx(f) + r2 * dFdy(f)) * sign(det) / max(abs(det), 1e-9) * .0015 * near * flat_);

  // a cut edge shows the pale core of the sheet as a hair-thin, slightly fuzzy line
  float e = flat_ > 0. ? vA.x + (ns(p * 30.) - .5) * .005 + (ns(p * 130.) - .5) * .004 : 9.;
  al = mix(mix(al, vec3(.9, .88, .84), .46), al, smoothstep(.0015, .0085, e));

  // snow that has stuck to boots, scarf ends and paws: thick at the bottom, patchy higher up
  if (uP.y > 0.) {
    float k = clamp(-vL.y * uP.z, 0., 1.) + ns(vL.xy * 21. + vL.z * 13.) * .5, th = 1.3 - uP.y * .75;
    al = mix(al, vec3(.86, .9, .97), smoothstep(th, th + .07, k));
  }

  float tr = 0.;
  if (uMode == 1 || uMode == 4) {
    // pressed tracks: footprints and snowball trails, embossed from the track map
    vec2 tu = vW.xz * (1. / 64.) + .5;
    tr = texture(uTr, tu).r;
    float tx = texture(uTr, tu + vec2(uTs, 0.)).r - texture(uTr, tu - vec2(uTs, 0.)).r;
    float tz = texture(uTr, tu + vec2(0., uTs)).r - texture(uTr, tu - vec2(0., uTs)).r;
    if (uMode == 1) {
      N = normalize(N + vec3(tx, 0., tz) * (.00034 / uTs));
      al *= mix(vec3(1.), vec3(.74, .82, .98), tr);
      // drifts are stacked cut sheets: each sheet has a pale lip and throws a tight shadow on the one below
      float hh = vW.y * 3.2 + ns(vW.xz * .3) * 2.2 + ns(vW.xz * 1.7) * .3;
      float g = fwidth(hh) / (px + 1e-5);
      float fr = fract(hh);
      float lo = (1. - fr) / (g + 1e-4), hi = fr / (g + 1e-4);
      float on = smoothstep(.03, .12, g) * (1. - tr);
      al *= 1. - on * (smoothstep(.34, 0., lo) * .22 + smoothstep(.07, 0., lo) * .3) * vec3(1., .88, .62);
      al = mix(al, vec3(1.), on * smoothstep(.05, 0., hi) * .6);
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
    float q = dot(dl, dl), at = uPL[i].w / (1. + q * .22);
    L += uPC[i] * at * at * (.4 + .6 * max(dot(N, dl * inversesqrt(q)), 0.));
  }
  vec3 c = al * L + al * vC.a * uP.x * 2.8;

  float fre = pow(1. - max(dot(N, V), 0.), 3.);
  if (uMode == 4) {
    // the pond is a sheet of glossy vellum: sky in it at grazing angles, skate scratches, scuffs where you slid
    vec3 R = reflect(-V, normalize(N + vec3(ns(p * 3.) - .5, 0., ns(p * 3. + 9.) - .5) * .05));
    float sc = ns(p * vec2(1.2, 14.) + ns(p * .7) * 6.);
    float scr = smoothstep(.47, .5, sc) * smoothstep(.53, .5, sc);
    c = mix(c * vec3(.62, .78, 1.), sky(R), .12 + fre * .62) + uSunC * pow(max(dot(R, uSun), 0.), 90.) * 1.5 * sh;
    c = mix(c, vec3(.92, .96, 1.) * L * .62, scr * .6 + tr * .5);
  }
  c += uSunC * fre * uP.w * (.35 + .65 * max(dot(-V, uSun), 0.));

  float fg = 1. - exp(-dist * dist * uQ.x * uQ.x);
  c = mix(c, uFogC, fg) * uQ.y;
  o = vec4(pow(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), vec3(.4545)), alpha);
}
