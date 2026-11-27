#version 300 es
// Shared by the track stamps (uMode 0: positions are already clip space) and the light halos (uMode 1: billboards).
layout(location=0) in vec4 aP;   // stamp: clip xy + uv   | halo: corner xy, unused
layout(location=1) in vec4 aI;   // stamp: strength, power | halo: world position + size
layout(location=2) in vec4 aK;   // halo colour + falloff
uniform mat4 uVP;
uniform vec4 uR;                  // camera right xyz, aspect
uniform vec3 uU;                  // camera up
uniform int uMode;
out vec2 vU;
out vec4 vK;
void main() {
  if (uMode == 0) {
    vU = aP.zw;
    vK = aI;
    gl_Position = vec4(aP.xy, 0., 1.);
  } else {
    vU = aP.xy;
    vK = aK;
    gl_Position = uVP * vec4(aI.xyz + (uR.xyz * aP.x + uU * aP.y) * aI.w, 1.);
  }
}
