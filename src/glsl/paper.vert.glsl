#version 300 es
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec4 aC;
layout(location=3) in vec2 aA;
layout(location=4) in mat4 aM;
layout(location=8) in vec4 aT;
uniform mat4 uVP, uSV;
uniform int uMode;
out vec3 vW, vL, vN;
out vec4 vC, vS;
out vec2 vA;
out float vT;
void main() {
  vec4 w = aM * vec4(aP, 1.);
  vW = w.xyz;
  vL = aP;
  vN = mat3(aM) * aN;
  vC = aC * vec4(aT.rgb, 1.);
  vA = aA;
  vT = aT.a;
  // shadow lookup is nudged along the normal so thin sheets do not shadow themselves
  vS = uSV * (w + vec4(normalize(vN) * .05, 0.));
  gl_Position = uVP * w;
  if (uMode == 2) gl_Position.z = gl_Position.w * .99999;
}
