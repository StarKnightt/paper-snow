#version 300 es
layout(location=0) in vec3 aP;
layout(location=4) in mat4 aM;
uniform mat4 uSV;
void main() {
  gl_Position = uSV * (aM * vec4(aP, 1.));
}
