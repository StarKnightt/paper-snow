// A tiny WebGL2 renderer for paper: one material shader, one sun shadow map,
// a persistent "track map" for footprints, instanced batches and additive light halos.
import PV from './glsl/paper.vert.glsl';
import PF from './glsl/paper.frag.glsl';
import DV from './glsl/depth.vert.glsl';
import XV from './glsl/fx.vert.glsl';
import XF from './glsl/fx.frag.glsl';

export const WORLD = 64;   // the track map covers WORLD x WORLD units around the origin

export function initGL(cv, low) {
  // Always ask for the discrete GPU; the default adapter is not guaranteed to be it.
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is not available');
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);

  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, s); gl.compileShader(sh);
      // a shader that fails must stop everything: a silently missing material is worse than a crash
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const loc = {};
    return { p, u: (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) };
  };
  const paper = prog(PV, PF);
  const depth = prog(DV, '#version 300 es\nprecision highp float;void main(){}');
  const fx = prog(XV, XF);

  const F = gl.FLOAT, AB = gl.ARRAY_BUFFER, T2 = gl.TEXTURE_2D, FB = gl.FRAMEBUFFER;
  const attr = (i, n, type, norm, stride, off, div) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, type, norm, stride, off);
    if (div) gl.vertexAttribDivisor(i, 1);
  };
  const bindMesh = (vbo) => {
    gl.bindBuffer(AB, vbo);
    attr(0, 3, F, false, 36, 0); attr(1, 3, F, false, 36, 12); attr(3, 2, F, false, 36, 24);
    attr(2, 4, gl.UNSIGNED_BYTE, true, 36, 32);
  };
  // geo: { buf: ArrayBuffer of 36-byte vertices, n }
  const mesh = (geo) => {
    const vao = gl.createVertexArray(), vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    bindMesh(vbo);
    gl.bufferData(AB, geo.buf, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vbo, n: geo.n };
  };
  // many copies of one mesh: 16 floats of matrix + 4 of tint per copy
  const batch = (m, cap) => {
    const vao = gl.createVertexArray(), ib = gl.createBuffer(), d = new Float32Array(cap * 20);
    gl.bindVertexArray(vao);
    bindMesh(m.vbo);
    gl.bindBuffer(AB, ib);
    gl.bufferData(AB, d.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 5; i++) attr(4 + i, 4, F, false, 80, i * 16, 1);
    gl.bindVertexArray(null);
    return { vao, ib, d, n: m.n, c: 0, cap };
  };

  const tex = (ifmt, size, fmt, type, filter) => {
    const t = gl.createTexture();
    gl.bindTexture(T2, t);
    gl.texImage2D(T2, 0, ifmt, size, size, 0, fmt, type, null);
    gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(T2, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(T2, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T2, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  // sun shadow map, sampled with hardware comparison for soft edges
  const SH = low ? 1024 : 2048;
  const shTex = tex(gl.DEPTH_COMPONENT24, SH, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
  gl.texParameteri(T2, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const shFb = gl.createFramebuffer();
  gl.bindFramebuffer(FB, shFb);
  gl.framebufferTexture2D(FB, gl.DEPTH_ATTACHMENT, T2, shTex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  // track map: how deep the snow has been pressed at every spot in town
  const TR = low ? 2048 : 4096;
  const trTex = tex(gl.R8, TR, gl.RED, gl.UNSIGNED_BYTE, gl.LINEAR);
  const trFb = gl.createFramebuffer();
  gl.bindFramebuffer(FB, trFb);
  gl.framebufferTexture2D(FB, gl.COLOR_ATTACHMENT0, T2, trTex, 0);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(FB, null);

  // stamps (track marks) queued this frame: 6 vertices of 8 floats each
  const stD = new Float32Array(256 * 48), stV = gl.createVertexArray(), stB = gl.createBuffer();
  let stN = 0;
  gl.bindVertexArray(stV); gl.bindBuffer(AB, stB); gl.bufferData(AB, stD.byteLength, gl.DYNAMIC_DRAW);
  attr(0, 4, F, false, 32, 0); attr(1, 4, F, false, 32, 16);
  // light halos: one quad, instanced
  const haD = new Float32Array(24 * 8), haV = gl.createVertexArray(), haQ = gl.createBuffer(), haB = gl.createBuffer();
  let haN = 0;
  gl.bindVertexArray(haV); gl.bindBuffer(AB, haQ);
  gl.bufferData(AB, new Float32Array([-1, -1, 0, 0, 1, -1, 0, 0, 1, 1, 0, 0, -1, -1, 0, 0, 1, 1, 0, 0, -1, 1, 0, 0]), gl.STATIC_DRAW);
  attr(0, 4, F, false, 16, 0);
  gl.bindBuffer(AB, haB); gl.bufferData(AB, haD.byteLength, gl.DYNAMIC_DRAW);
  attr(1, 4, F, false, 32, 0, 1); attr(2, 4, F, false, 32, 16, 1);
  gl.bindVertexArray(null);

  // draw list, rebuilt every frame
  const list = [];
  let ln = 0;
  const R = {
    gl, gpu, mesh, batch, low,
    // m: matrix; mode: shader mode; cast: in the shadow pass; glow / snow / snowH: material params
    add(mesh, m, mode = 0, cast = 1, glow = 0, snow = 0, snowH = 1) {
      const it = list[ln] || (list[ln] = {});
      ln++;
      it.mesh = mesh; it.m = m; it.mode = mode; it.cast = cast; it.glow = glow; it.snow = snow; it.sh = snowH; it.b = null;
    },
    addBatch(b, mode = 0, cast = 0) {
      if (!b.c) return;
      const it = list[ln] || (list[ln] = {});
      ln++;
      it.b = b; it.mode = mode; it.cast = cast; it.glow = 0; it.snow = 0; it.sh = 1;
    },
    // press a mark into the snow at world (x, z)
    stamp(x, z, hw, hl, rot, str, pw = 2) {
      if (stN >= 256) return;
      const c = Math.cos(rot), s = Math.sin(rot), k = 2 / WORLD, o = stN++ * 48;
      const P = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
      for (let i = 0; i < 6; i++) {
        const u = P[i][0], v = P[i][1], lx = u * hw, lz = v * hl;
        stD.set([(x + lx * c + lz * s) * k, (z - lx * s + lz * c) * k, u, v, str, pw, 0, 0], o + i * 8);
      }
    },
    halo(x, y, z, size, r, g, b, fall = 2) {
      if (haN < 24) haD.set([x, y, z, size, r, g, b, fall], haN++ * 8);
    },
    clearTracks() {
      gl.bindFramebuffer(FB, trFb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(FB, null);
    },
    render(E) {
      // 1. press this frame's marks into the track map (deepest mark wins)
      if (stN) {
        gl.bindFramebuffer(FB, trFb); gl.viewport(0, 0, TR, TR);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(fx.p); gl.uniform1i(fx.u('uMode'), 0);
        gl.bindVertexArray(stV); gl.bindBuffer(AB, stB); gl.bufferSubData(AB, 0, stD, 0, stN * 48);
        gl.drawArrays(gl.TRIANGLES, 0, stN * 6);
        gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
        stN = 0;
      }
      for (let i = 0; i < ln; i++) {
        const b = list[i].b;
        if (b) { gl.bindBuffer(AB, b.ib); gl.bufferSubData(AB, 0, b.d, 0, b.c * 20); }
      }
      const draw = (it, p) => {
        if (it.b) {
          gl.bindVertexArray(it.b.vao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, it.b.n, it.b.c);
        } else {
          const m = it.m;
          gl.bindVertexArray(it.mesh.vao);
          gl.vertexAttrib4f(4, m[0], m[1], m[2], m[3]); gl.vertexAttrib4f(5, m[4], m[5], m[6], m[7]);
          gl.vertexAttrib4f(6, m[8], m[9], m[10], m[11]); gl.vertexAttrib4f(7, m[12], m[13], m[14], m[15]);
          gl.vertexAttrib4f(8, 1, 1, 1, 0);
          gl.drawArrays(gl.TRIANGLES, 0, it.mesh.n);
        }
      };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      // 2. shadow map
      gl.bindFramebuffer(FB, shFb); gl.viewport(0, 0, SH, SH);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(depth.p); gl.uniformMatrix4fv(depth.u('uSV'), false, E.sv);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2.5, 6);
      for (let i = 0; i < ln; i++) if (list[i].cast) draw(list[i]);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      // 3. the scene
      gl.bindFramebuffer(FB, null); gl.viewport(0, 0, cv.width, cv.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const u = paper.u;
      gl.useProgram(paper.p);
      gl.uniformMatrix4fv(u('uVP'), false, E.vp); gl.uniformMatrix4fv(u('uSV'), false, E.sv);
      gl.uniform3fv(u('uSun'), E.sun); gl.uniform3fv(u('uDisc'), E.disc); gl.uniform3fv(u('uSunC'), E.sunC); gl.uniform3fv(u('uSkyC'), E.skyC);
      gl.uniform3fv(u('uGndC'), E.gndC); gl.uniform3fv(u('uFogC'), E.fogC); gl.uniform3fv(u('uCam'), E.cam);
      gl.uniform3fv(u('uSkyA'), E.skyA); gl.uniform3fv(u('uSkyB'), E.skyB); gl.uniform3fv(u('uSunG'), E.sunG);
      gl.uniform4fv(u('uPL'), E.pl); gl.uniform3fv(u('uPC'), E.pc);
      gl.uniform4f(u('uQ'), E.fog, E.exp, 1 / SH, E.soft);
      gl.uniform1f(u('uTs'), 1 / TR);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T2, shTex); gl.uniform1i(u('uSh'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(T2, trTex); gl.uniform1i(u('uTr'), 1);
      for (let i = 0; i < ln; i++) {
        const it = list[i];
        gl.uniform1i(u('uMode'), it.mode);
        gl.uniform4f(u('uP'), it.glow, it.snow, it.sh, E.rim);
        if (it.mode == 3) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        draw(it);
        if (it.mode == 3) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      // 4. halos around real light sources: windows, the lamp, the sun
      if (haN) {
        gl.useProgram(fx.p); gl.uniform1i(fx.u('uMode'), 1);
        gl.uniformMatrix4fv(fx.u('uVP'), false, E.vp);
        gl.uniform4f(fx.u('uR'), E.right[0], E.right[1], E.right[2], 0); gl.uniform3fv(fx.u('uU'), E.up);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
        gl.bindVertexArray(haV); gl.bindBuffer(AB, haB); gl.bufferSubData(AB, 0, haD, 0, haN * 8);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, haN);
        gl.disable(gl.BLEND); gl.depthMask(true);
        haN = 0;
      }
      gl.bindVertexArray(null);
      ln = 0;
    },
  };
  return R;
}
