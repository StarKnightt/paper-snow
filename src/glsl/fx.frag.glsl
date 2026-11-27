#version 300 es
precision highp float;
precision highp int;
in vec2 vU;
in vec4 vK;
uniform int uMode;
out vec4 o;
void main() {
  if (uMode == 0) {
    // a pressed mark: superellipse, soft at the rim
    float d = pow(abs(vU.x), vK.y) + pow(abs(vU.y), vK.y);
    o = vec4(vK.x * smoothstep(1., .45, d));
  } else {
    float d = max(1. - length(vU), 0.);
    o = vec4(vK.rgb * pow(d, vK.a) * d, 1.);
  }
}
